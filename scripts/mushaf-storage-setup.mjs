#!/usr/bin/env node
/**
 * Creates the private Mushaf Storage bucket via the Supabase Storage API.
 * Equivalent SQL lives in supabase/mushaf-storage.sql.
 *
 *   node scripts/mushaf-storage-setup.mjs
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
const key = process.env.SUPABASE_SECRET_KEY;
const bucket = process.env.MUSHAF_STORAGE_BUCKET || 'mushaf';

if (!url || !key) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required.');
    process.exit(1);
}

const response = await fetch(`${url}/storage/v1/bucket`, {
    method: 'POST',
    headers: {
        authorization: `Bearer ${key}`,
        apikey: key,
        'content-type': 'application/json',
    },
    body: JSON.stringify({
        id: bucket,
        name: bucket,
        public: false,
        file_size_limit: 8 * 1024 * 1024,
        allowed_mime_types: ['image/png', 'image/webp'],
    }),
});

if (response.ok) {
    console.log(`Created private bucket "${bucket}".`);
} else {
    const body = await response.text();
    if (/exists|duplicate/i.test(body)) {
        console.log(`Bucket "${bucket}" already exists; verify it is private.`);
    } else {
        console.error(`Bucket creation failed (${response.status}): ${body}`);
        process.exitCode = 1;
    }
}
