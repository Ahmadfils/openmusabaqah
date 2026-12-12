import type { CacheEntry } from './adapter';

export const DEFAULT_CACHE_BUDGET_BYTES = 120 * 1024 * 1024;

export type EvictionOptions = {
    budgetBytes: number;
    protectedKeys?: Iterable<string>;
    /** Fraction of the budget to return to after a quota failure. */
    targetRatio?: number;
};

/**
 * Chooses least-recently-used, unpinned, unprotected entries until usage fits
 * the target. Protected keys (current page ±1, active downloads) are never
 * returned.
 */
export function selectEvictions(entries: CacheEntry[], options: EvictionOptions): string[] {
    const budget = Math.max(0, options.budgetBytes);
    const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.size), 0);
    if (total <= budget) return [];

    const protectedKeys = new Set(options.protectedKeys ?? []);
    const ratio = Math.min(1, Math.max(0, options.targetRatio ?? 0.8));
    const target = total <= budget ? total : budget * ratio;

    const candidates = entries
        .filter((entry) => !entry.pinned && !protectedKeys.has(entry.key))
        .sort((left, right) => left.lastAccess - right.lastAccess);

    const evicted: string[] = [];
    let remaining = total;
    for (const entry of candidates) {
        if (remaining <= target) break;
        evicted.push(entry.key);
        remaining -= Math.max(0, entry.size);
    }
    return evicted;
}

export function cacheUsage(entries: CacheEntry[]): { count: number; bytes: number; pinnedBytes: number } {
    let bytes = 0;
    let pinnedBytes = 0;
    for (const entry of entries) {
        const size = Math.max(0, entry.size);
        bytes += size;
        if (entry.pinned) pinnedBytes += size;
    }
    return { count: entries.length, bytes, pinnedBytes };
}
