export type RateLimitAttempt = { count: number; resetAt: number };

const PRUNE_THRESHOLD = 1000;
const MAX_TRACKED_KEYS = 5000;

const globalStores = globalThis as typeof globalThis & {
    __omRateLimitStores?: Map<string, Map<string, RateLimitAttempt>>;
};

function allStores(): Map<string, Map<string, RateLimitAttempt>> {
    if (!globalStores.__omRateLimitStores) {
        globalStores.__omRateLimitStores = new Map();
    }
    return globalStores.__omRateLimitStores;
}

export function getRateLimitStore(name: string): Map<string, RateLimitAttempt> {
    const stores = allStores();
    let store = stores.get(name);
    if (!store) {
        store = new Map();
        stores.set(name, store);
    }
    return store;
}

function pruneStore(store: Map<string, RateLimitAttempt>, now: number): void {
    if (store.size < PRUNE_THRESHOLD) return;
    for (const [key, attempt] of store) {
        if (attempt.resetAt <= now) store.delete(key);
    }
    while (store.size >= MAX_TRACKED_KEYS) {
        const oldest = store.keys().next().value;
        if (oldest === undefined) break;
        store.delete(oldest);
    }
}

export function limitedMinutes(
    store: Map<string, RateLimitAttempt>,
    key: string,
    maxAttempts: number,
    now = Date.now(),
): number | null {
    const attempt = store.get(key);
    if (!attempt || attempt.resetAt <= now) return null;
    if (attempt.count < maxAttempts) return null;
    return Math.max(1, Math.ceil((attempt.resetAt - now) / 60000));
}

export function recordAttempt(
    store: Map<string, RateLimitAttempt>,
    key: string,
    windowMs: number,
    now = Date.now(),
): void {
    const attempt = store.get(key);
    if (!attempt || attempt.resetAt <= now) {
        pruneStore(store, now);
        store.set(key, { count: 1, resetAt: now + windowMs });
        return;
    }
    attempt.count += 1;
}

export function clearAttempts(store: Map<string, RateLimitAttempt>, key: string): void {
    store.delete(key);
}
