#!/usr/bin/env node
/**
 * Ensures the private participant-photos Supabase Storage bucket exists.
 * Runs automatically during `npm run build`; skips silently when photo storage
 * is not configured or another provider is selected, so deploys never break.
 * Equivalent SQL lives in supabase/participant-photos-storage.sql.
 *
 *   node scripts/participant-photos-storage-setup.mjs
 */
const requested = (process.env.PHOTO_STORAGE_PROVIDER || 'auto').trim().toLowerCase();

const r2Configured = Boolean(
    process.env.CLOUDFLARE_R2_ACCOUNT_ID?.trim() &&
        process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim() &&
        process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim(),
);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
const key = process.env.SUPABASE_SECRET_KEY?.trim();
const supabaseConfigured = Boolean(url && key);
const bucket = process.env.PARTICIPANT_PHOTOS_BUCKET?.trim() || 'participant-photos';

let provider = 'auto';
if (requested === 'none') provider = 'none';
else if (requested === 'cloudflare') provider = 'cloudflare';
else if (requested === 'supabase') provider = 'supabase';
else if (requested === 'auto') provider = r2Configured ? 'cloudflare' : supabaseConfigured ? 'supabase' : 'none';
else provider = r2Configured ? 'cloudflare' : supabaseConfigured ? 'supabase' : 'none';

if (provider === 'none') {
    console.log('[participant-photos] storage not configured; skipping bucket setup.');
    process.exit(0);
}
if (provider === 'cloudflare') {
    console.log('[participant-photos] Cloudflare R2 selected; create the R2 bucket manually and skip Supabase setup.');
    process.exit(0);
}
if (!supabaseConfigured) {
    console.warn('[participant-photos] Supabase credentials missing; skipping bucket setup (registrations remain enabled).');
    process.exit(0);
}

try {
    const response = await fetch(`${url}/storage/v1/bucket`, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
            authorization: `Bearer ${key}`,
            apikey: key,
            'content-type': 'application/json',
        },
        body: JSON.stringify({
            id: bucket,
            name: bucket,
            public: false,
            file_size_limit: 2 * 1024 * 1024,
            allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
        }),
    });

    if (response.ok) {
        console.log(`[participant-photos] Created private bucket "${bucket}".`);
    } else {
        const body = await response.text();
        if (/exists|duplicate/i.test(body)) {
            console.log(`[participant-photos] Bucket "${bucket}" already exists.`);
        } else {
            console.warn(`[participant-photos] Bucket setup skipped (${response.status}): ${body}`);
        }
    }
} catch (error) {
    console.warn('[participant-photos] Bucket setup skipped:', error instanceof Error ? error.message : error);
}

process.exit(0);
