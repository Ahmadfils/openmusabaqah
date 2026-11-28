import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError, optionalInt, optionalString, readJson, requiredString } from '@/lib/http';
import { requireScoringAccess } from '@/lib/access';
import { activeJudgeCount } from '@/lib/participants';
import { calculateScore, normalizeCriteria, summarizeScores } from '@/lib/scoring';
import { closeTurn, statePayload } from '@/lib/live';
import { publishLive } from '@/lib/realtime-publish';

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const competitionId = requiredString(body.competitionId, 'competitionId');
        const participantId = requiredString(body.participantId, 'participantId');
        const user = await requireScoringAccess(competitionId);

        const competition = await prisma.competition.findUnique({
            where: { id: competitionId },
            select: { id: true, pointsMode: true, scoringCriteria: true },
        });
        if (!competition) throw new HttpError(404, 'Competition not found');

        const participant = await prisma.participant.findUnique({
            where: { id: participantId },
            select: {
                id: true,
                competitionId: true,
                name: true,
                groupId: true,
                batchNumber: true,
                status: true,
                isJudged: true,
                reopenedAt: true,
            },
        });
        if (!participant || participant.competitionId !== competitionId) {
            throw new HttpError(404, 'Participant not found in this competition');
        }
        if (participant.status === 'REJECTED') {
            throw new HttpError(409, 'This participant has been rejected');
        }

        const criteria = normalizeCriteria(competition.scoringCriteria);
        let calculated: { points: number; breakdown: Record<string, number>; maxPoints: number };
        try {
            calculated = calculateScore(
                criteria,
                competition.pointsMode,
                (body.criteria ?? {}) as Record<string, number>,
            );
        } catch (error) {
            throw new HttpError(400, error instanceof Error ? error.message : 'Invalid score');
        }

        const batchNumber = optionalInt(body.batchNumber, 'batchNumber', { min: 1, max: 999 }) ?? participant.batchNumber;
        const notes = optionalString(body.notes, 'notes', { max: 2000 });

        const score = await prisma.judgeScore.upsert({
            where: { participantId_judgeId: { participantId, judgeId: user.id } },
            update: {
                points: calculated.points,
                criteria: calculated.breakdown,
                notes,
                batchNumber,
                competitionId,
            },
            create: {
                participantId,
                judgeId: user.id,
                competitionId,
                points: calculated.points,
                criteria: calculated.breakdown,
                notes,
                batchNumber,
            },
            select: {
                id: true,
                participantId: true,
                judgeId: true,
                points: true,
                criteria: true,
                notes: true,
                batchNumber: true,
                submittedAt: true,
                updatedAt: true,
            },
        });

        const [judgeCount, allScores] = await Promise.all([
            activeJudgeCount(competitionId),
            prisma.judgeScore.findMany({
                where: { participantId },
                select: {
                    judgeId: true,
                    points: true,
                    updatedAt: true,
                    judge: { select: { role: true } },
                },
            }),
        ]);

        const summary = summarizeScores(allScores, {
            reopenedAt: participant.reopenedAt,
            judgeCount,
            judged: participant.isJudged,
        });
        const progress = {
            submittedCount: summary.submittedCount,
            judgeCount: summary.judgeCount,
            complete: summary.complete,
        };
        const completedNow = summary.complete && !participant.isJudged;

        if (completedNow) {
            await closeTurn(competitionId, participantId, batchNumber);
        }

        after(async () => {
            try {
                const payload = await statePayload(competitionId);
                await publishLive(competitionId, payload);
            } catch (error) {
                console.warn('[realtime] score publish failed', error);
            }
        });

        return NextResponse.json({
            score,
            progress,
            completedNow,
            judged: participant.isJudged || completedNow,
            maxPoints: calculated.maxPoints,
            average: summary.average,
        });
    });
}
