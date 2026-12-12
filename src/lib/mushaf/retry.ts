export class TimeoutError extends Error {
    constructor(message = 'Operation timed out') {
        super(message);
        this.name = 'TimeoutError';
    }
}

export class AbortError extends Error {
    constructor(message = 'Operation aborted') {
        super(message);
        this.name = 'AbortError';
    }
}

export async function withTimeout<T>(
    task: (signal: AbortSignal) => Promise<T>,
    timeoutMs: number,
    externalSignal?: AbortSignal,
): Promise<T> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, Math.max(1, timeoutMs));

    const onAbort = () => controller.abort();
    if (externalSignal) {
        if (externalSignal.aborted) controller.abort();
        else externalSignal.addEventListener('abort', onAbort, { once: true });
    }

    try {
        return await task(controller.signal);
    } catch (error) {
        if (timedOut) throw new TimeoutError();
        if (externalSignal?.aborted) throw new AbortError();
        throw error;
    } finally {
        clearTimeout(timer);
        externalSignal?.removeEventListener('abort', onAbort);
    }
}

export function isRetryableStatus(status: number | undefined): boolean {
    if (status === undefined) return true;
    return status !== 400 && status !== 401 && status !== 403 && status !== 404 && status !== 410;
}

export type RetryOptions = {
    attempts: number;
    baseDelayMs: number;
    maxDelayMs?: number;
    shouldRetry?: (error: unknown, attempt: number) => boolean;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
};

export async function withRetries<T>(task: (attempt: number) => Promise<T>, options: RetryOptions): Promise<T> {
    const attempts = Math.max(1, Math.trunc(options.attempts));
    const baseDelayMs = Math.max(0, options.baseDelayMs);
    const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 4_000);
    const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const random = options.random ?? Math.random;
    const shouldRetry = options.shouldRetry ?? (() => true);

    let lastError: unknown;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
        try {
            return await task(attempt);
        } catch (error) {
            lastError = error;
            if (attempt >= attempts || !shouldRetry(error, attempt)) break;
            const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
            const jittered = exponential * (0.5 + random() * 0.5);
            if (jittered > 0) await sleep(jittered);
        }
    }
    throw lastError;
}

export type CircuitBreaker = {
    canAttempt(id: string): boolean;
    recordSuccess(id: string): void;
    recordFailure(id: string): void;
};

type BreakerEntry = { failures: number; openedAt: number | null };

export function createCircuitBreaker(options: {
    threshold?: number;
    cooldownMs?: number;
    now?: () => number;
} = {}): CircuitBreaker {
    const threshold = Math.max(1, options.threshold ?? 3);
    const cooldownMs = Math.max(0, options.cooldownMs ?? 30_000);
    const now = options.now ?? Date.now;
    const entries = new Map<string, BreakerEntry>();

    return {
        canAttempt(id: string): boolean {
            const entry = entries.get(id);
            if (!entry || entry.openedAt === null) return true;
            if (now() - entry.openedAt >= cooldownMs) {
                entry.openedAt = null;
                entry.failures = 0;
                return true;
            }
            return false;
        },
        recordSuccess(id: string): void {
            entries.delete(id);
        },
        recordFailure(id: string): void {
            const entry = entries.get(id) ?? { failures: 0, openedAt: null };
            entry.failures += 1;
            if (entry.failures >= threshold) entry.openedAt = now();
            entries.set(id, entry);
        },
    };
}
