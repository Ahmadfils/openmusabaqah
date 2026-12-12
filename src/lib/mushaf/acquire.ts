import 'server-only';

import { createHash } from 'node:crypto';

import { HttpError } from '@/lib/http';
import { buildImageUrl, type ImageProviderId } from './editions';
import { validateMushafImage } from './image-signature';
import { contentTypeForFormat, storageObjectPath } from './keys';
import { createCircuitBreaker, isRetryableStatus, withRetries } from './retry';
import {
    checksumVerificationEnabled,
    getImageProviders,
    getMushafEdition,
    getMushafPage,
    getPageChecksum,
    getSupabaseStorageConfig,
    storageRepairEnabled,
} from './server';
import { readStorageObject, writeStorageObject } from './storage-supabase';

export type StorageStatus = 'hit' | 'stored' | 'exists' | 'degraded' | 'disabled' | 'invalid';

export type AcquiredPage = {
    page: number;
    bytes: Uint8Array;
    source: 'storage' | ImageProviderId;
    sha256: string;
    storage: StorageStatus;
    repaired: boolean;
};

export class MushafUnavailableError extends HttpError {
    constructor(message: string) {
        super(502, message);
        this.name = 'MushafUnavailableError';
    }
}

const breaker = createCircuitBreaker({ threshold: 3, cooldownMs: 30_000 });
const inFlight = new Map<number, Promise<AcquiredPage>>();
let storageCooldownUntil = 0;

function sha256(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

function verifyBytes(page: number, bytes: Uint8Array): { sha256: string } {
    const meta = getMushafPage(page);
    if (!meta) throw new MushafUnavailableError(`Unknown Mushaf page ${page}`);
    const edition = getMushafEdition();
    const validation = validateMushafImage(bytes, {
        format: edition.format,
        width: meta.width,
        height: meta.height,
        maxBytes: 8 * 1024 * 1024,
    });
    if (!validation.ok) throw new Error(`Page ${page} rejected: ${validation.reason}`);

    const digest = sha256(bytes);
    if (checksumVerificationEnabled()) {
        const expected = getPageChecksum(page);
        if (!expected) throw new Error(`Page ${page} has no committed checksum`);
        if (expected.sha256 !== digest) throw new Error(`Page ${page} checksum mismatch`);
        if (expected.bytes !== bytes.length) throw new Error(`Page ${page} byte length mismatch`);
    }
    return { sha256: digest };
}

async function fetchProviderPage(provider: ImageProviderId, page: number): Promise<{ bytes: Uint8Array; sha256: string }> {
    if (!breaker.canAttempt(provider)) {
        throw new Error(`${provider} circuit is open`);
    }

    const url = buildImageUrl(provider, getMushafEdition(), page);
    try {
        const result = await withRetries(
            async () => {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 8_000);
                try {
                    const response = await fetch(url, {
                        headers: { accept: 'image/png,image/webp' },
                        cache: 'no-store',
                        signal: controller.signal,
                    });
                    if (!response.ok) {
                        const error = new Error(`${provider} responded ${response.status}`);
                        (error as Error & { status?: number }).status = response.status;
                        throw error;
                    }
                    const bytes = new Uint8Array(await response.arrayBuffer());
                    return { bytes, ...verifyBytes(page, bytes) };
                } finally {
                    clearTimeout(timer);
                }
            },
            {
                attempts: 3,
                baseDelayMs: 400,
                maxDelayMs: 2_000,
                shouldRetry: (error) =>
                    (error as Error & { status?: number }).status === undefined ||
                    isRetryableStatus((error as Error & { status?: number }).status),
            },
        );
        breaker.recordSuccess(provider);
        return result;
    } catch (error) {
        breaker.recordFailure(provider);
        throw error;
    }
}

async function acquire(page: number): Promise<AcquiredPage> {
    const edition = getMushafEdition();
    const path = storageObjectPath(edition.id, edition.version, edition.format, page);
    let storage: StorageStatus = 'disabled';
    let storageProblem: string | null = null;

    if (!getSupabaseStorageConfig()) {
        storageProblem = null;
    } else if (Date.now() < storageCooldownUntil) {
        storage = 'degraded';
        storageProblem = 'storage cooldown';
    } else {
        try {
            const stored = await readStorageObject(path);
            if (stored) {
                try {
                    const { sha256: digest } = verifyBytes(page, stored);
                    return {
                        page,
                        bytes: stored,
                        source: 'storage',
                        sha256: digest,
                        storage: 'hit',
                        repaired: false,
                    };
                } catch (error) {
                    storage = 'invalid';
                    storageProblem = error instanceof Error ? error.message : String(error);
                }
            } else {
                storage = 'stored';
                storageProblem = 'missing';
            }
        } catch (error) {
            storage = 'degraded';
            storageProblem = error instanceof Error ? error.message : String(error);
            storageCooldownUntil = Date.now() + 30_000;
        }
    }

    if (storageProblem && storageProblem !== 'missing') {
        console.warn(`Mushaf page ${page}: storage ${storage} (${storageProblem}); falling back to providers`);
    }

    const providers = getImageProviders();
    const order: ImageProviderId[] = providers.fallback
        ? [providers.primary, providers.fallback]
        : [providers.primary];
    const failures: string[] = [];
    for (const provider of order) {
        try {
            const { bytes, sha256: digest } = await fetchProviderPage(provider, page);
            const repaired = storage === 'invalid' && storageRepairEnabled();
            let upload: StorageStatus = storage;
            const written =
                Date.now() < storageCooldownUntil
                    ? 'failed'
                    : await writeStorageObject(path, bytes, contentTypeForFormat(edition.format), {
                          upsert: repaired,
                      });
            if (written === 'created') upload = 'stored';
            else if (written === 'exists') upload = 'exists';
            else upload = storage === 'disabled' ? 'disabled' : 'degraded';

            return { page, bytes, source: provider, sha256: digest, storage: upload, repaired };
        } catch (error) {
            failures.push(`${provider}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    throw new MushafUnavailableError(
        `Mushaf page ${page} is unavailable (${failures.join('; ') || 'no providers'})`,
    );
}

/** Deduplicates concurrent acquisitions of the same page within one server instance. */
export function acquirePage(page: number): Promise<AcquiredPage> {
    const existing = inFlight.get(page);
    if (existing) return existing;
    const task = acquire(page).finally(() => inFlight.delete(page));
    inFlight.set(page, task);
    return task;
}
