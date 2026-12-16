import 'server-only';

import { getSupabaseStorageConfig } from './server';

export type StorageWriteResult = 'created' | 'exists' | 'failed';

const READ_TIMEOUT_MS = 6_000;
const WRITE_TIMEOUT_MS = 10_000;

function authHeaders(key: string, extra: Record<string, string> = {}): Record<string, string> {
    return {
        authorization: `Bearer ${key}`,
        apikey: key,
        ...extra,
    };
}

async function timedFetch(
    url: string,
    init: RequestInit,
    timeoutMs: number,
): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
    } finally {
        clearTimeout(timer);
    }
}

/** Reads a private object. Returns null when the object does not exist. */
export async function readStorageObject(path: string): Promise<Uint8Array | null> {
    const config = getSupabaseStorageConfig();
    if (!config) return null;

    const url = `${config.url}/storage/v1/object/authenticated/${encodeURIComponent(config.bucket)}/${path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
    const response = await timedFetch(url, { headers: authHeaders(config.key) }, READ_TIMEOUT_MS);
    if (response.status === 404 || response.status === 400) return null;
    if (!response.ok) throw new Error(`Storage read responded ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
}

/**
 * Uploads a verified page without overwriting an existing object.
 * Duplicate writes are treated as success: the object was acquired already.
 */
export async function writeStorageObject(
    path: string,
    bytes: Uint8Array,
    contentType: string,
    options: { upsert?: boolean } = {},
): Promise<StorageWriteResult> {
    const config = getSupabaseStorageConfig();
    if (!config) return 'failed';

    const upsert = options.upsert === true;
    const url = `${config.url}/storage/v1/object/${encodeURIComponent(config.bucket)}/${path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
    try {
        const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const response = await timedFetch(
            url,
            {
                method: 'POST',
                headers: authHeaders(config.key, {
                    'content-type': contentType,
                    'cache-control': 'public, max-age=31536000, immutable',
                    'x-upsert': upsert ? 'true' : 'false',
                }),
                body,
            },
            WRITE_TIMEOUT_MS,
        );
        if (response.ok) return 'created';
        // Supabase returns 400/409 for an existing object when upsert is off.
        if (!upsert && (response.status === 409 || response.status === 400)) return 'exists';
        return 'failed';
    } catch {
        return 'failed';
    }
}
