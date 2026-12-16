import 'server-only';

import { createHash, createHmac } from 'node:crypto';

const READ_TIMEOUT_MS = 8_000;
const WRITE_TIMEOUT_MS = 12_000;

type SupabasePhotoConfig = {
    provider: 'supabase';
    url: string;
    key: string;
    bucket: string;
};

type CloudflareR2PhotoConfig = {
    provider: 'cloudflare';
    accountId: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
};

export type PhotoStorageConfig = SupabasePhotoConfig | CloudflareR2PhotoConfig;

export function getPhotoStorageConfig(): PhotoStorageConfig | null {
    const requested = process.env.PHOTO_STORAGE_PROVIDER?.trim().toLowerCase();

    const r2Account = process.env.CLOUDFLARE_R2_ACCOUNT_ID?.trim();
    const r2Access = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim();
    const r2Secret = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim();
    const r2Bucket = process.env.CLOUDFLARE_R2_BUCKET?.trim() || 'participant-photos';
    const r2: CloudflareR2PhotoConfig | null =
        r2Account && r2Access && r2Secret
            ? { provider: 'cloudflare', accountId: r2Account, accessKeyId: r2Access, secretAccessKey: r2Secret, bucket: r2Bucket }
            : null;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
    const supabaseKey = process.env.SUPABASE_SECRET_KEY?.trim();
    const supabaseBucket = process.env.PARTICIPANT_PHOTOS_BUCKET?.trim() || 'participant-photos';
    const supabase: SupabasePhotoConfig | null =
        supabaseUrl && supabaseKey ? { provider: 'supabase', url: supabaseUrl, key: supabaseKey, bucket: supabaseBucket } : null;

    if (requested === 'cloudflare') return r2;
    if (requested === 'supabase') return supabase;
    if (requested === 'none') return null;
    if (requested && requested !== 'auto') return r2 ?? supabase;
    return r2 ?? supabase;
}

export function isPhotoStorageConfigured(): boolean {
    return getPhotoStorageConfig() !== null;
}

async function timedFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
    } finally {
        clearTimeout(timer);
    }
}

function supabasePath(bucket: string, path: string): string {
    return `${encodeURIComponent(bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

function sha256Hex(data: string | Uint8Array): string {
    return createHash('sha256').update(data).digest('hex');
}

function hmac(key: string | Buffer, data: string): Buffer {
    return createHmac('sha256', key).update(data).digest();
}

async function r2Request(
    config: CloudflareR2PhotoConfig,
    method: 'GET' | 'PUT' | 'DELETE',
    key: string,
    body?: Uint8Array,
    contentType?: string,
): Promise<Response> {
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeURIComponent(config.bucket)}/${key
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
    const payload = body ?? new Uint8Array(0);
    const payloadHash = sha256Hex(payload);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const region = 'auto';
    const service = 's3';

    const canonicalHeaderEntries: [string, string][] = [
        ['host', host],
        ['x-amz-content-sha256', payloadHash],
        ['x-amz-date', amzDate],
    ];
    if (contentType) canonicalHeaderEntries.push(['content-type', contentType]);
    canonicalHeaderEntries.sort(([left], [right]) => left.localeCompare(right));

    const canonicalHeaders = canonicalHeaderEntries.map(([name, value]) => `${name}:${value}\n`).join('');
    const signedHeaders = canonicalHeaderEntries.map(([name]) => name).join(';');
    const canonicalRequest = `${method}\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${sha256Hex(canonicalRequest)}`;
    const signingKey = hmac(hmac(hmac(hmac(`AWS4${config.secretAccessKey}`, dateStamp), region), service), 'aws4_request');
    const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

    const headers: Record<string, string> = {
        authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
    };
    if (contentType) headers['content-type'] = contentType;

    return timedFetch(
        `https://${host}${canonicalUri}`,
        {
            method,
            headers,
            body: method === 'PUT' ? (payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength) as ArrayBuffer) : undefined,
        },
        method === 'GET' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS,
    );
}

export async function putPhotoObject(key: string, bytes: Uint8Array, contentType: string): Promise<boolean> {
    const config = getPhotoStorageConfig();
    if (!config) return false;
    try {
        if (config.provider === 'supabase') {
            const response = await timedFetch(
                `${config.url}/storage/v1/object/${supabasePath(config.bucket, key)}`,
                {
                    method: 'POST',
                    headers: {
                        authorization: `Bearer ${config.key}`,
                        apikey: config.key,
                        'content-type': contentType,
                        'cache-control': 'private, max-age=31536000, immutable',
                        'x-upsert': 'true',
                    },
                    body: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
                },
                WRITE_TIMEOUT_MS,
            );
            return response.ok;
        }
        const response = await r2Request(config, 'PUT', key, bytes, contentType);
        return response.ok;
    } catch (error) {
        console.warn('[photos] upload failed', error);
        return false;
    }
}

export async function getPhotoObject(key: string): Promise<Uint8Array | null> {
    const config = getPhotoStorageConfig();
    if (!config) return null;
    try {
        if (config.provider === 'supabase') {
            const response = await timedFetch(
                `${config.url}/storage/v1/object/authenticated/${supabasePath(config.bucket, key)}`,
                {
                    headers: {
                        authorization: `Bearer ${config.key}`,
                        apikey: config.key,
                    },
                },
                READ_TIMEOUT_MS,
            );
            if (response.status === 404 || response.status === 400) return null;
            if (!response.ok) return null;
            return new Uint8Array(await response.arrayBuffer());
        }
        const response = await r2Request(config, 'GET', key);
        if (!response.ok) return null;
        return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
        console.warn('[photos] read failed', error);
        return null;
    }
}

export async function deletePhotoObject(key: string): Promise<void> {
    const config = getPhotoStorageConfig();
    if (!config) return;
    try {
        if (config.provider === 'supabase') {
            await timedFetch(
                `${config.url}/storage/v1/object/${supabasePath(config.bucket, key)}`,
                {
                    method: 'DELETE',
                    headers: {
                        authorization: `Bearer ${config.key}`,
                        apikey: config.key,
                    },
                },
                WRITE_TIMEOUT_MS,
            );
            return;
        }
        await r2Request(config, 'DELETE', key);
    } catch (error) {
        console.warn('[photos] delete failed', error);
    }
}
