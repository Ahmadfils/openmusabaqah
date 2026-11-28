import 'server-only';

import { prisma } from '@/lib/prisma';
import { HttpError } from '@/lib/http';
import { generateLiveStageCode } from '@/lib/live-access';
import { activeJudgeCount } from '@/lib/participants';
import { summarizeScores } from '@/lib/scoring';
import { computeLiveRevision } from '@/lib/live-revision';

export type LiveBatch = { batchNumber: number; isUsed: boolean };

export const questionRefSelect = {
    id: true,
    number: true,
    surah: true,
    surahArabic: true,
    surahNumber: true,
    startAyah: true,
    endAyah: true,
    difficulty: true,
    isUsed: true,
} as const;

export async function getAvailableBatches(
    competitionId: string,
    groupId: string | null,
): Promise<LiveBatch[]> {
    if (!groupId) return [];
    const questions = await prisma.question.findMany({
        where: { competitionId, groupId },
        select: { number: true, isUsed: true },
        orderBy: { number: 'asc' },
    });

    const used = new Map<number, boolean>();
    for (const question of questions) {
        used.set(question.number, (used.get(question.number) ?? false) || question.isUsed);
    }

    return Array.from(used.entries())
        .map(([batchNumber, isUsed]) => ({ batchNumber, isUsed }))
        .sort((left, right) => left.batchNumber - right.batchNumber);
}

export async function getBatchQuestions(competitionId: string, groupId: string, batchNumber: number) {
    return prisma.question.findMany({
        where: { competitionId, groupId, number: batchNumber },
        select: questionRefSelect,
        orderBy: [{ surahNumber: 'asc' }, { startAyah: 'asc' }, { createdAt: 'asc' }],
    });
}

export async function activateParticipant(competitionId: string, participantId: string) {
    const participant = await prisma.participant.findUnique({
        where: { id: participantId },
        select: { id: true, competitionId: true, groupId: true, status: true, isJudged: true },
    });
    if (!participant || participant.competitionId !== competitionId) {
        throw new HttpError(404, 'Participant not found in this competition');
    }
    if (participant.status !== 'APPROVED') {
        throw new HttpError(409, 'Only approved participants can be on stage');
    }
    if (participant.isJudged) {
        throw new HttpError(409, 'This participant is already judged. Reopen them first.');
    }
    if (!participant.groupId) {
        throw new HttpError(400, 'Assign the participant to a group before activating them');
    }

    await prisma.$transaction([
        prisma.participant.update({ where: { id: participantId }, data: { batchNumber: null } }),
        prisma.liveState.upsert({
            where: { competitionId },
            update: {
                currentParticipantId: participantId,
                currentGroupId: participant.groupId,
                currentBatchNumber: null,
                status: 'waiting_batch',
            },
            create: {
                competitionId,
                currentParticipantId: participantId,
                currentGroupId: participant.groupId,
                currentBatchNumber: null,
                status: 'waiting_batch',
            },
        }),
    ]);
}

export async function selectBatch(
    competitionId: string,
    batchNumber: number,
    options: { allowJudgingStatus?: boolean } = {},
) {
    const state = await prisma.liveState.findUnique({ where: { competitionId } });
    if (!state?.currentParticipantId || !state.currentGroupId) {
        throw new HttpError(409, 'No participant is active on the live stage');
    }
    if (state.status === 'completed') {
        throw new HttpError(409, 'This turn is already closed');
    }
    if (!options.allowJudgingStatus && state.status !== 'waiting_batch') {
        throw new HttpError(409, 'A batch has already been selected for this turn');
    }

    const questions = await prisma.question.findMany({
        where: {
            competitionId,
            groupId: state.currentGroupId,
            number: batchNumber,
        },
        select: { id: true, isUsed: true },
    });
    if (questions.length === 0) throw new HttpError(404, 'This batch does not exist');
    if (questions.some((question) => question.isUsed)) {
        throw new HttpError(409, 'This batch has already been used');
    }

    await prisma.$transaction([
        prisma.participant.update({
            where: { id: state.currentParticipantId },
            data: { batchNumber },
        }),
        prisma.liveState.update({
            where: { competitionId },
            data: { currentBatchNumber: batchNumber, status: 'judging' },
        }),
    ]);
}

export async function closeTurn(
    competitionId: string,
    participantId: string,
    batchNumber?: number | null,
) {
    const participant = await prisma.participant.findUnique({
        where: { id: participantId },
        select: { id: true, competitionId: true, groupId: true, batchNumber: true },
    });
    if (!participant || participant.competitionId !== competitionId) {
        throw new HttpError(404, 'Participant not found in this competition');
    }

    const finalBatch = batchNumber ?? participant.batchNumber;
    const judgedAt = new Date();

    await prisma.$transaction(async (tx) => {
        await tx.participant.update({
            where: { id: participantId },
            data: { isJudged: true, judgedAt },
        });
        if (finalBatch && participant.groupId) {
            await tx.question.updateMany({
                where: { competitionId, groupId: participant.groupId, number: finalBatch },
                data: { isUsed: true },
            });
        }
        await tx.liveState.updateMany({
            where: { competitionId, currentParticipantId: participantId },
            data: { status: 'completed', currentBatchNumber: finalBatch },
        });
    });

    return { batchNumber: finalBatch, judgedAt };
}

export async function resetStage(competitionId: string) {
    await prisma.liveState.upsert({
        where: { competitionId },
        update: {
            currentGroupId: null,
            currentParticipantId: null,
            currentBatchNumber: null,
            status: 'inactive',
        },
        create: { competitionId, status: 'inactive' },
    });
}

export async function reopenParticipant(participantId: string) {
    const participant = await prisma.participant.findUnique({
        where: { id: participantId },
        select: { id: true, competitionId: true },
    });
    if (!participant) throw new HttpError(404, 'Participant not found');

    const reopenedAt = new Date();

    return prisma.$transaction(async (tx) => {
        const updated = await tx.participant.update({
            where: { id: participantId },
            data: {
                isJudged: false,
                judgedAt: null,
                reopenedAt,
                batchNumber: null,
            },
            include: { group: { select: { id: true, name: true } } },
        });
        await tx.liveState.updateMany({
            where: { competitionId: participant.competitionId, currentParticipantId: participantId },
            data: {
                currentParticipantId: null,
                currentGroupId: null,
                currentBatchNumber: null,
                status: 'inactive',
            },
        });
        return updated;
    });
}

export async function markParticipantJudged(participantId: string) {
    const participant = await prisma.participant.findUnique({
        where: { id: participantId },
        select: { id: true, competitionId: true, groupId: true, batchNumber: true, isJudged: true },
    });
    if (!participant) throw new HttpError(404, 'Participant not found');
    if (participant.isJudged) return;

    await closeTurn(participant.competitionId, participant.id, participant.batchNumber);
}

export async function generateUniqueLiveStageCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
        const code = generateLiveStageCode();
        const existing = await prisma.competition.findFirst({
            where: { liveStageCode: code },
            select: { id: true },
        });
        if (!existing) return code;
    }
    throw new HttpError(500, 'Unable to generate a unique live stage code');
}

/** Legacy turns can still be in `batch_selected`; treat them as judging. */
function normalizeStatus(status: string | undefined): string {
    if (!status) return 'inactive';
    return status === 'batch_selected' ? 'judging' : status;
}

export async function statePayload(competitionId: string) {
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
                      judgedAt: true,
                      reopenedAt: true,
                      updatedAt: true,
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

    const revision = computeLiveRevision({
        liveStateUpdatedAt: state?.updatedAt ?? null,
        participant,
    });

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
                      judgedAt: participant.judgedAt?.toISOString() ?? null,
                      reopenedAt: participant.reopenedAt?.toISOString() ?? null,
                      submittedCount: summary.submittedCount,
                      complete: summary.complete,
                      average: summary.average,
                  }
                : null,
        batches,
        questions,
        revision,
        updatedAt: new Date().toISOString(),
    };
}

export type LiveStatePayload = Awaited<ReturnType<typeof statePayload>>;

export type StageLivePayload = {
    competitionId: string;
    state: LiveStatePayload['state'];
    judgeCount: number;
    participant: {
        id: string;
        name: string;
        identifier: string | null;
        status: string;
        groupId: string | null;
        batchNumber: number | null;
        group: { name: string } | null;
        isJudged: boolean;
        submittedCount: number;
        complete: boolean;
    } | null;
    batches: LiveStatePayload['batches'];
    revision: string;
    updatedAt: string;
};

/**
 * The venue payload never carries judge identities, passage rows, or points.
 * Filtering is applied on both the HTTP snapshot (code holders) and the stage
 * topic, so omitting a query parameter cannot widen access.
 */
export function filterStagePayload(payload: LiveStatePayload): StageLivePayload {
    const participant = payload.participant;
    return {
        competitionId: payload.competitionId,
        state: payload.state,
        judgeCount: payload.judgeCount,
        participant: participant
            ? {
                  id: participant.id,
                  name: participant.name,
                  identifier: participant.identifier,
                  status: participant.status,
                  groupId: participant.groupId,
                  batchNumber: participant.batchNumber,
                  group: participant.group,
                  isJudged: participant.isJudged,
                  submittedCount: participant.submittedCount,
                  complete: participant.complete,
              }
            : null,
        batches: payload.batches,
        revision: payload.revision,
        updatedAt: payload.updatedAt,
    };
}
