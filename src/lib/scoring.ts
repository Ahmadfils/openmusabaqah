import type { ScoringCriterion } from '@/lib/types';

export const DEFAULT_CRITERIA: ScoringCriterion[] = [
    { key: 'tajweed', label: 'Tajweed', max: 30, weight: 30 },
    { key: 'memorization', label: 'Memorization', max: 70, weight: 70 },
];

const CRITERION_KEY = /^[a-z0-9_]+$/;

export function normalizeCriteria(raw: unknown): ScoringCriterion[] {
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_CRITERIA.map((c) => ({ ...c }));

    const seen = new Set<string>();
    const criteria: ScoringCriterion[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') return DEFAULT_CRITERIA.map((c) => ({ ...c }));
        const record = item as Record<string, unknown>;
        const key = typeof record.key === 'string' ? record.key.trim().toLowerCase() : '';
        const label = typeof record.label === 'string' ? record.label.trim() : '';
        const max = Number(record.max);
        const weight = Number(record.weight);
        if (!CRITERION_KEY.test(key) || seen.has(key) || !label) {
            return DEFAULT_CRITERIA.map((c) => ({ ...c }));
        }
        if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(weight) || weight < 0) {
            return DEFAULT_CRITERIA.map((c) => ({ ...c }));
        }
        seen.add(key);
        criteria.push({ key, label, max, weight });
    }
    return criteria;
}

export function criteriaFor(competition: { scoringCriteria: unknown }): ScoringCriterion[] {
    return normalizeCriteria(competition.scoringCriteria);
}

export function scoreMaximum(criteria: ScoringCriterion[], mode: 'FIXED' | 'PERCENT'): number {
    if (mode === 'PERCENT') return 100;
    return criteria.reduce((sum, criterion) => sum + criterion.max, 0);
}

export function sanitizeCriteriaInput(raw: unknown): { criteria: ScoringCriterion[]; error?: string } {
    if (!Array.isArray(raw) || raw.length === 0) {
        return { criteria: DEFAULT_CRITERIA.map((c) => ({ ...c })), error: 'At least one scoring criterion is required' };
    }

    const seen = new Set<string>();
    const criteria: ScoringCriterion[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') return { criteria: DEFAULT_CRITERIA.map((c) => ({ ...c })), error: 'Invalid criterion' };
        const record = item as Record<string, unknown>;
        const key = typeof record.key === 'string' ? record.key.trim().toLowerCase() : '';
        const label = typeof record.label === 'string' ? record.label.trim() : '';
        const max = Number(record.max);
        const weight = Number(record.weight);
        if (!CRITERION_KEY.test(key)) return { criteria, error: `Invalid criterion key "${key}"` };
        if (seen.has(key)) return { criteria, error: `Duplicate criterion key "${key}"` };
        if (!label) return { criteria, error: 'Criterion label is required' };
        if (!Number.isFinite(max) || max <= 0) return { criteria, error: `Maximum for "${label}" must be greater than 0` };
        if (!Number.isFinite(weight) || weight < 0) return { criteria, error: `Weight for "${label}" must be 0 or more` };
        seen.add(key);
        criteria.push({ key, label, max, weight });
    }

    return { criteria };
}

export function calculateScore(
    criteria: ScoringCriterion[],
    mode: 'FIXED' | 'PERCENT',
    values: Record<string, number>,
): { points: number; breakdown: Record<string, number>; maxPoints: number } {
    if (!values || typeof values !== 'object') throw new Error('criteria scores are required');

    const breakdown: Record<string, number> = {};
    let total = 0;
    const weightSum = criteria.reduce((sum, criterion) => sum + criterion.weight, 0);

    for (const criterion of criteria) {
        const value = Number(values[criterion.key]);
        if (!Number.isFinite(value) || value < 0) {
            throw new Error(`Invalid score for ${criterion.label}`);
        }

        if (mode === 'PERCENT') {
            if (value > 100) throw new Error(`Score for ${criterion.label} cannot exceed 100%`);
            const normalizedWeight = weightSum > 0 ? criterion.weight / weightSum : 1 / criteria.length;
            total += value * normalizedWeight;
        } else {
            if (value > criterion.max) {
                throw new Error(`Score for ${criterion.label} cannot exceed ${criterion.max}`);
            }
            total += value;
        }
        breakdown[criterion.key] = round2(value);
    }

    return {
        points: round2(total),
        breakdown,
        maxPoints: scoreMaximum(criteria, mode),
    };
}

export function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

export function criterionCap(criterion: Pick<ScoringCriterion, 'max'>, mode: 'FIXED' | 'PERCENT'): number {
    return mode === 'PERCENT' ? 100 : criterion.max;
}

function numeric(value: unknown): number {
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && value.trim() !== '') return Number(value);
    return NaN;
}

export function initialScoreValues(
    criteria: ScoringCriterion[],
    mode: 'FIXED' | 'PERCENT',
    saved?: Record<string, unknown> | null,
): Record<string, string> {
    const values: Record<string, string> = {};
    for (const criterion of criteria) {
        const cap = criterionCap(criterion, mode);
        const parsed = numeric(saved?.[criterion.key]);
        const value = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), cap) : cap;
        values[criterion.key] = String(round2(value));
    }
    return values;
}

export function resetToFullMarks(criteria: ScoringCriterion[], mode: 'FIXED' | 'PERCENT'): Record<string, string> {
    return initialScoreValues(criteria, mode, null);
}

/** Judges start at the maximum and step down; +0.5 restores a deduction. */
export function scoreStep(current: string | number | null | undefined, delta: number, cap: number): string {
    const parsed = numeric(current);
    const base = Number.isFinite(parsed) ? parsed : cap;
    return String(round2(Math.min(Math.max(base + delta, 0), cap)));
}

export function averagePoints(points: number[]): number | null {
    if (points.length === 0) return null;
    return round2(points.reduce((sum, value) => sum + value, 0) / points.length);
}

export function participantProgress(submittedCount: number, judgeCount: number) {
    return {
        submittedCount,
        judgeCount,
        complete: judgeCount > 0 && submittedCount >= judgeCount,
    };
}

type AttemptScore = { points: number; updatedAt: Date; judge?: { role: string } | null };

/**
 * Scores submitted before a participant was reopened belong to a previous attempt.
 * `JudgeScore.updatedAt` changes on every resubmission, so this also treats a
 * re-scored row as part of the current attempt.
 */
export function scoresSince<T extends { updatedAt: Date }>(scores: T[], reopenedAt: Date | null): T[] {
    if (!reopenedAt) return scores;
    const since = reopenedAt.getTime();
    return scores.filter((score) => score.updatedAt.getTime() >= since);
}

/** Only assigned judges drive automatic completion; admin scores are official but optional. */
export function judgeSubmissions(scores: { judge?: { role: string } | null }[]): number {
    return scores.filter((score) => !score.judge || score.judge.role === 'JUDGE').length;
}

export function summarizeScores<T extends AttemptScore>(
    scores: T[],
    options: { reopenedAt: Date | null; judgeCount: number; judged: boolean },
) {
    const currentScores = scoresSince(scores, options.reopenedAt);
    const submittedCount = judgeSubmissions(currentScores);
    const progress = participantProgress(submittedCount, options.judgeCount);
    const average =
        options.judged || progress.complete
            ? averagePoints(currentScores.map((score) => score.points))
            : null;

    return {
        currentScores,
        submittedCount,
        judgeCount: options.judgeCount,
        complete: progress.complete,
        judged: options.judged,
        average,
    };
}
