import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError, optionalString } from '@/lib/http';
import { requireScoringAccess } from '@/lib/access';
import { activeJudgeCount } from '@/lib/participants';
import { normalizeCriteria, summarizeScores } from '@/lib/scoring';
import { questionRefSelect } from '@/lib/live';
import { computeLiveRevision } from '@/lib/live-revision';

export async function GET(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const competitionId = searchParams.get('competitionId');
        const groupId = searchParams.get('groupId');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');

        const user = await requireScoringAccess(competitionId);

        const competition = await prisma.competition.findUnique({
            where: { id: competitionId },
            select: {
                id: true,
                name: true,
                slug: true,
                description: true,
                status: true,
                pointsMode: true,
                scoringCriteria: true,
                leaderboardVisibility: true,
                organization: { select: { name: true } },
                groups: { select: { id: true, name: true, description: true }, orderBy: { createdAt: 'asc' } },
            },
        });
        if (!competition) throw new HttpError(404, 'Competition not found');

        const selectedGroupId = optionalString(groupId, 'groupId');
        if (selectedGroupId && !competition.groups.some((group) => group.id === selectedGroupId)) {
            throw new HttpError(400, 'The selected group does not belong to this competition');
        }

        const [judgeCount, participants, questions, liveState, assignments] = await Promise.all([
            activeJudgeCount(competitionId),
            prisma.participant.findMany({
                where: {
                    competitionId,
                    status: { not: 'REJECTED' },
                    ...(selectedGroupId ? { groupId: selectedGroupId } : {}),
                },
                select: {
                    id: true,
                    name: true,
                    identifier: true,
                    registrationCode: true,
                    birthday: true,
                    country: true,
                    city: true,
                    phone: true,
                    photoKey: true,
                    photoUpdatedAt: true,
                    desiredGroupIds: true,
                    groupId: true,
                    batchNumber: true,
                    surahNumber: true,
                    surahName: true,
                    status: true,
                    source: true,
                    isJudged: true,
                    judgedAt: true,
                    reopenedAt: true,
                    group: { select: { id: true, name: true } },
                    judgeScores: {
                        select: {
                            judgeId: true,
                            points: true,
                            submittedAt: true,
                            updatedAt: true,
                            criteria: true,
                            notes: true,
                            batchNumber: true,
                            judge: { select: { role: true } },
                        },
                    },
                },
                orderBy: { name: 'asc' },
            }),
            prisma.question.findMany({
                where: { competitionId, ...(selectedGroupId ? { groupId: selectedGroupId } : {}) },
                select: {
                    ...questionRefSelect,
                    groupId: true,
                    group: { select: { id: true, name: true } },
                },
                orderBy: [{ groupId: 'asc' }, { number: 'asc' }, { createdAt: 'asc' }],
            }),
            prisma.liveState.findUnique({ where: { competitionId } }),
            prisma.judgeAssignment.findMany({
                where: { competitionId, isActive: true, user: { isActive: true } },
                select: {
                    user: { select: { id: true, username: true, displayName: true, role: true } },
                },
                orderBy: { createdAt: 'asc' },
            }),
        ]);

        type Batch = {
            batchNumber: number;
            groupId: string;
            groupName: string;
            questions: typeof questions;
            isUsed: boolean;
        };

        const activeParticipant =
            liveState?.currentParticipantId
                ? participants.find((participant) => participant.id === liveState.currentParticipantId) ?? null
                : null;
        const revision = computeLiveRevision({
            liveStateUpdatedAt: liveState?.updatedAt ?? null,
            participant: activeParticipant,
        });

        const batchMap = new Map<string, Batch>();
        for (const question of questions) {
            const key = `${question.groupId}:${question.number}`;
            const existing = batchMap.get(key);
            if (existing) {
                existing.questions.push(question);
                existing.isUsed = existing.isUsed || question.isUsed;
            } else {
                batchMap.set(key, {
                    batchNumber: question.number,
                    groupId: question.groupId,
                    groupName: question.group.name,
                    questions: [question],
                    isUsed: question.isUsed,
                });
            }
        }

        return NextResponse.json({
            competition: {
                ...competition,
                scoringCriteria: normalizeCriteria(competition.scoringCriteria),
            },
            groupId: selectedGroupId,
            judgeCount,
            participants: participants.map((participant) => {
                const summary = summarizeScores(participant.judgeScores, {
                    reopenedAt: participant.reopenedAt,
                    judgeCount,
                    judged: participant.isJudged,
                });
                const myScore = summary.currentScores.find((score) => score.judgeId === user.id) ?? null;
                const { judgeScores, ...rest } = participant;
                return {
                    ...rest,
                    submittedCount: summary.submittedCount,
                    complete: summary.complete,
                    judged: participant.isJudged,
                    average: summary.average,
                    myScore,
                };
            }),
            batches: Array.from(batchMap.values()).sort(
                (left, right) =>
                    left.groupName.localeCompare(right.groupName) || left.batchNumber - right.batchNumber,
            ),
            liveState: liveState
                ? {
                      ...liveState,
                      status: liveState.status === 'batch_selected' ? 'judging' : liveState.status,
                  }
                : null,
            judges: assignments.map((assignment) => assignment.user),
            revision,
            updatedAt: new Date().toISOString(),
        });
    });
}
