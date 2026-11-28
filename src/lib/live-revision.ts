/**
 * Live payload revisions.
 *
 * A revision is the newest database timestamp that can change a live payload.
 * It is deliberately derived from Postgres/Prisma `@updatedAt` values rather
 * than from the moment the payload was assembled, so a slow snapshot cannot
 * overwrite a newer broadcast patch.
 */

export type RevisionSource = {
    liveStateUpdatedAt?: Date | string | null;
    participant?: {
        updatedAt?: Date | string | null;
        judgedAt?: Date | string | null;
        reopenedAt?: Date | string | null;
        judgeScores?: { updatedAt?: Date | string | null }[] | null;
    } | null;
};

export const EPOCH_REVISION = new Date(0).toISOString();

function toMillis(value: Date | string | null | undefined): number {
    if (!value) return 0;
    const parsed = value instanceof Date ? value.getTime() : Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

/** null means "not a usable revision"; unlike toMillis, epoch 0 stays valid. */
function parseRevision(value: Date | string | null | undefined): number | null {
    if (!value) return null;
    const parsed = value instanceof Date ? value.getTime() : Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
}

export function computeLiveRevision(source: RevisionSource): string {
    const times = [toMillis(source.liveStateUpdatedAt)];
    const participant = source.participant;
    if (participant) {
        times.push(
            toMillis(participant.updatedAt),
            toMillis(participant.judgedAt),
            toMillis(participant.reopenedAt),
        );
        for (const score of participant.judgeScores ?? []) {
            times.push(toMillis(score.updatedAt));
        }
    }
    const newest = Math.max(...times);
    return newest > 0 ? new Date(newest).toISOString() : EPOCH_REVISION;
}

/** True when `candidate` may be applied over `reference` (equal revisions apply). */
export function isRevisionCurrent(
    candidate: string | null | undefined,
    reference: string | null | undefined,
): boolean {
    const candidateMs = parseRevision(candidate);
    if (candidateMs === null) return false;
    return candidateMs >= (parseRevision(reference) ?? 0);
}

/** Strictly newer, used when re-applying a patch over a snapshot. */
export function isNewerRevision(
    candidate: string | null | undefined,
    reference: string | null | undefined,
): boolean {
    const candidateMs = parseRevision(candidate);
    if (candidateMs === null) return false;
    return candidateMs > (parseRevision(reference) ?? 0);
}