/**
 * Realtime patch shapes and the judge-console reducer.
 *
 * This module is framework-free so it can be unit tested with `node --test`.
 * The judge console subscribes to the shared `staff` topic but must not replace
 * its group-filtered workspace wholesale: the broadcast payload only carries the
 * active participant's aggregate progress.
 */

export type RealtimeParticipantChange = {
    id: string;
    isJudged: boolean;
    judgedAt?: string | null;
    reopenedAt?: string | null;
    batchNumber?: number | null;
    updatedAt: string;
};

export type LivePatch<T = unknown> = {
    v: 1;
    competitionId: string;
    revision: string;
    updatedAt: string;
    payload: T;
    participantChange?: RealtimeParticipantChange;
};

export type LiveParticipantPatch = {
    id: string;
    name?: string;
    identifier?: string | null;
    status?: string;
    groupId?: string | null;
    batchNumber?: number | null;
    group?: { name: string } | null;
    isJudged?: boolean;
    submittedCount?: number;
    complete?: boolean;
    average?: number | null;
    reopenedAt?: string | null;
    judgedAt?: string | null;
};

export type LiveStatePatch = {
    currentParticipantId: string | null;
    currentGroupId?: string | null;
    currentBatchNumber: number | null;
    status: string;
    updatedAt?: string | Date;
};

export type JudgeLivePatchPayload = {
    state: LiveStatePatch;
    judgeCount: number;
    participant: LiveParticipantPatch | null;
};

export type JudgeLivePatch = LivePatch<JudgeLivePatchPayload>;

export type JudgeWorkspaceParticipant = {
    id: string;
    name?: string;
    identifier?: string | null;
    status?: string;
    groupId?: string | null;
    group?: { name: string } | null;
    batchNumber?: number | null;
    isJudged?: boolean;
    judged?: boolean;
    submittedCount?: number;
    complete?: boolean;
    average?: number | null;
    reopenedAt?: string | null;
    judgedAt?: string | null;
    myScore?: unknown;
    [key: string]: unknown;
};

export type JudgeWorkspaceBatch = {
    groupId: string;
    batchNumber: number;
    isUsed: boolean;
    [key: string]: unknown;
};

export type JudgeWorkspace = {
    participants: JudgeWorkspaceParticipant[];
    batches: JudgeWorkspaceBatch[];
    liveState: (LiveStatePatch & { [key: string]: unknown }) | null;
    judgeCount?: number;
    [key: string]: unknown;
};

const MERGE_KEYS = [
    'name',
    'identifier',
    'status',
    'groupId',
    'batchNumber',
    'group',
    'average',
    'submittedCount',
    'complete',
    'reopenedAt',
    'judgedAt',
] as const;

export function applyJudgeWorkspacePatch(
    workspace: JudgeWorkspace | null,
    patch: JudgeLivePatch,
): JudgeWorkspace | null {
    if (!workspace) return workspace;

    const { state, judgeCount, participant } = patch.payload;
    const next: JudgeWorkspace = { ...workspace, liveState: state };
    if (typeof judgeCount === 'number') next.judgeCount = judgeCount;

    let participants = workspace.participants;
    let batches = workspace.batches;
    let participantsChanged = false;
    let batchesChanged = false;

    if (participant) {
        const index = participants.findIndex((row) => row.id === participant.id);
        if (index !== -1) {
            const existing = participants[index];
            const reopenedChanged =
                'reopenedAt' in participant && participant.reopenedAt !== existing.reopenedAt;
            const merged: JudgeWorkspaceParticipant = { ...existing };

            for (const key of MERGE_KEYS) {
                if (key in participant) {
                    (merged as Record<string, unknown>)[key] = (
                        participant as Record<string, unknown>
                    )[key];
                }
            }
            if (typeof participant.isJudged === 'boolean') {
                merged.isJudged = participant.isJudged;
                merged.judged = participant.isJudged;
            }
            if (reopenedChanged) merged.myScore = null;

            participants = participants.slice();
            participants[index] = merged;
            participantsChanged = true;

            if (
                state.status === 'completed' &&
                state.currentBatchNumber !== null &&
                merged.groupId
            ) {
                const updatedBatches = batches.map((batch) =>
                    batch.groupId === merged.groupId &&
                    batch.batchNumber === state.currentBatchNumber &&
                    !batch.isUsed
                        ? { ...batch, isUsed: true }
                        : batch,
                );
                if (updatedBatches.some((batch, position) => batch !== batches[position])) {
                    batches = updatedBatches;
                    batchesChanged = true;
                }
            }
        }
    }

    const change = patch.participantChange;
    if (change) {
        const index = participants.findIndex((row) => row.id === change.id);
        if (index !== -1) {
            const existing = participants[index];
            const merged: JudgeWorkspaceParticipant = {
                ...existing,
                isJudged: change.isJudged,
                judged: change.isJudged,
            };
            if ('judgedAt' in change) merged.judgedAt = change.judgedAt ?? null;
            if ('reopenedAt' in change) {
                if (change.reopenedAt !== existing.reopenedAt) merged.myScore = null;
                merged.reopenedAt = change.reopenedAt ?? null;
            }
            if ('batchNumber' in change) merged.batchNumber = change.batchNumber ?? null;

            if (!participantsChanged) participants = participants.slice();
            participants[index] = merged;
            participantsChanged = true;
        }
    }

    if (participantsChanged) next.participants = participants;
    if (batchesChanged) next.batches = batches;
    return next;
}