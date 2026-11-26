import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError, optionalInt, readJson, requiredString } from '@/lib/http';
import { requireCompetitionAccess, requireCompetitionManager, hasCompetitionAccess } from '@/lib/access';
import { getSession } from '@/lib/auth';
import { hasLiveStageAccessCookie } from '@/lib/live-access';
import { activeJudgeCount } from '@/lib/participants';
import { summarizeScores } from '@/lib/scoring';
import {
    activateParticipant,
    closeTurn,
    getAvailableBatches,
    getBatchQuestions,
    resetStage,
    selectBatch,
} from '@/lib/live';

const ACTIONS = ['activate', 'select_batch', 'assign_batch', 'close', 'reset'] as const;
type Action = (typeof ACTIONS)[number];

function parseAction(value: unknown): Action {
    if (typeof value !== 'string' || !ACTIONS.includes(value as Action)) {
        throw new HttpError(400, `action must be one of: ${ACTIONS.join(', ')}`);
    }
    return value as Action;
}

/** Legacy turns can still be in `batch_selected`; treat them as judging. */
function normalizeStatus(status: string | undefined): string {
    if (!status) return 'inactive';
    return status === 'batch_selected' ? 'judging' : status;
}

async function statePayload(competitionId: string) {
    const [state, judgeCount, assignments] = await Promise.all([
        prisma.liveState.findUnique({ where: { competitionId } }),
        activeJudgeCount(competitionId),
        prisma.judgeAssignment.findMany({
            where: { competitionId, isActive: true, user: { isActive: true } },
            select: { user: { select: { id: true, username: true, displayName: true } } },
            orderBy: { createdAt: 'asc' },
        }),
    ]);

    const participantId = state?.currentParticipantId ?? null;
    const groupId = state?.currentGroupId ?? null;
    const batchNumber = state?.currentBatchNumber ?? null;

    const [participant, batches, questions] = await Promise.all([
        participantId
            ? prisma.participant.findUnique({
                  where: { id: participantId },
                  select: {
                      id: true,
                      name: true,
                      identifier: true,
                      status: true,
                      isJudged: true,
                      reopenedAt: true,
                      groupId: true,
                      batchNumber: true,
                      group: { select: { name: true } },
                      judgeScores: {
                          select: {
                              judgeId: true,
                              points: true,
                              updatedAt: true,
                              judge: { select: { role: true } },
                          },
                          orderBy: { updatedAt: 'asc' },
                      },
                  },
              })
            : null,
        getAvailableBatches(competitionId, groupId),
        batchNumber && groupId
            ? getBatchQuestions(competitionId, groupId, batchNumber)
            : Promise.resolve([]),
    ]);

    const summary = participant
        ? summarizeScores(participant.judgeScores, {
              reopenedAt: participant.reopenedAt,
              judgeCount,
              judged: participant.isJudged,
          })
        : null;

    return {
        competitionId,
        state: state
            ? { ...state, status: normalizeStatus(state.status) }
            : {
                  competitionId,
                  currentGroupId: null,
                  currentParticipantId: null,
                  currentBatchNumber: null,
                  status: 'inactive',
                  updatedAt: new Date().toISOString(),
              },
        judgeCount,
        judges: assignments.map((assignment) => assignment.user),
        participant:
            participant && summary
                ? {
                      id: participant.id,
                      name: participant.name,
                      identifier: participant.identifier,
                      status: participant.status,
                      groupId: participant.groupId,
                      batchNumber: participant.batchNumber,
                      group: participant.group,
                      isJudged: summary.judged,
                      submittedCount: summary.submittedCount,
                      complete: summary.complete,
                      average: summary.average,
                  }
                : null,
        batches,
        questions,
        updatedAt: new Date().toISOString(),
    };
}

export async function GET(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const competitionId = searchParams.get('competitionId');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');

        const competition = await prisma.competition.findUnique({
            where: { id: competitionId },
            select: {
                id: true,
                organizationId: true,
                publicLiveStage: true,
                liveStageCode: true,
                organization: { select: { isActive: true } },
            },
        });
        if (!competition || !competition.organization.isActive) {
            throw new HttpError(404, 'Competition not found');
        }

        const user = await getSession();
        let allowed = user ? await hasCompetitionAccess(user, competition) : false;
        if (!allowed && competition.publicLiveStage) {
            allowed = await hasLiveStageAccessCookie(competition.id, competition.liveStageCode);
        }
        if (!allowed) throw new HttpError(403, 'Stage access required');

        return NextResponse.json(await statePayload(competitionId));
    });
}

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const competitionId = requiredString(body.competitionId, 'competitionId');
        const action = parseAction(body.action);

        if (action === 'close') {
            await requireCompetitionManager(competitionId);
            const state = await prisma.liveState.findUnique({ where: { competitionId } });
            if (!state?.currentParticipantId) {
                throw new HttpError(409, 'No participant is active on the live stage');
            }
            await closeTurn(competitionId, state.currentParticipantId, state.currentBatchNumber);
            return NextResponse.json(await statePayload(competitionId));
        }

        await requireCompetitionAccess(competitionId);

        if (action === 'activate') {
            const participantId = requiredString(body.currentParticipantId, 'currentParticipantId');
            await activateParticipant(competitionId, participantId);
            return NextResponse.json(await statePayload(competitionId));
        }

        if (action === 'select_batch') {
            const batchNumber = optionalInt(body.batchNumber, 'batchNumber', { min: 1, max: 999 });
            if (!batchNumber) throw new HttpError(400, 'batchNumber is required');
            await selectBatch(competitionId, batchNumber);
            return NextResponse.json(await statePayload(competitionId));
        }

        if (action === 'assign_batch') {
            const batchNumber = optionalInt(body.batchNumber, 'batchNumber', { min: 1, max: 999 });
            if (!batchNumber) throw new HttpError(400, 'batchNumber is required');
            await selectBatch(competitionId, batchNumber, { allowJudgingStatus: true });
            return NextResponse.json(await statePayload(competitionId));
        }

        await resetStage(competitionId);
        return NextResponse.json(await statePayload(competitionId));
    });
}
