#!/usr/bin/env node
/**
 * Prewarms the private Supabase Storage bucket with verified Mushaf pages.
 *
 *   node scripts/mushaf-prewarm.mjs --from 1 --to 604 --concurrency 4
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY. Existing objects
 * are never overwritten; every downloaded page is validated against the
 * committed dimensions and sha256 before upload.
 */
import { createHash } from 'node:crypto';

import { MUSHAF_MANIFEST } from '../src/lib/mushaf/data/active.generated.ts';
import { PAGE_CHECKSUMS } from '../src/lib/mushaf/data/checksums.generated.ts';
import { buildImageUrl, MUSHAF_EDITIONS } from '../src/lib/mushaf/editions.ts';
import { readImageDimensions } from '../src/lib/mushaf/image-signature.ts';
import { storageObjectPath } from '../src/lib/mushaf/keys.ts';

const args = process.argv.slice(2);
function argValue(name, fallback) {
    const index = args.indexOf(name);
    return index >= 0 ? Number(args[index + 1]) : fallback;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
const key = process.env.SUPABASE_SECRET_KEY;
const bucket = process.env.MUSHAF_STORAGE_BUCKET || 'mushaf';
if (!url || !key) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required.');
    process.exit(1);
}

const manifest = MUSHAF_MANIFEST;
const edition = MUSHAF_EDITIONS[manifest.edition.id];
if (!edition) {
    console.error(`Unknown edition ${manifest.edition.id}`);
    process.exit(1);
}

const from = Math.max(1, Math.min(604, argValue('--from', 1)));
const to = Math.max(from, Math.min(604, argValue('--to', 604)));
const concurrency = Math.max(1, Math.min(8, argValue('--concurrency', 4)));

const auth = { authorization: `Bearer ${key}`, apikey: key };

async function exists(path) {
    const response = await fetch(`${url}/storage/v1/object/authenticated/${bucket}/${path}`, {
        headers: auth,
        method: 'HEAD',
    });
    return response.ok;
}

async function download(page) {
    let lastError;
    for (const provider of ['jsdelivr', 'raw-github']) {
        for (let attempt = 1; attempt <= 3; attempt += 1) {
            try {
                const response = await fetch(buildImageUrl(provider, edition, page), {
                    headers: { accept: 'image/png,image/webp' },
                });
                if (!response.ok) throw new Error(`${provider} HTTP ${response.status}`);
                const buffer = Buffer.from(await response.arrayBuffer());
                const dimensions = readImageDimensions(buffer);
                const meta = manifest.pages[page - 1];
                if (!dimensions || dimensions.format !== edition.format) throw new Error('not an image');
                if (dimensions.width !== meta.width || dimensions.height !== meta.height) {
                    throw new Error(`dimensions ${dimensions.width}x${dimensions.height}`);
                }
                const sha256 = createHash('sha256').update(buffer).digest('hex');
                if (sha256 !== PAGE_CHECKSUMS[page].sha256) throw new Error('checksum mismatch');
                return buffer;
            } catch (error) {
                lastError = error;
                if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
            }
        }
    }
    throw new Error(`page ${page}: ${lastError?.message ?? lastError}`);
}

async function upload(path, buffer) {
    const response = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, {
        method: 'POST',
        headers: {
            ...auth,
            'content-type': edition.format === 'png' ? 'image/png' : 'image/webp',
            'cache-control': 'public, max-age=31536000, immutable',
            'x-upsert': 'false',
        },
        body: buffer,
    });
    if (response.ok) return 'uploaded';
    if (response.status === 400 || response.status === 409) return 'exists';
    throw new Error(`upload HTTP ${response.status}`);
}

let next = from;
let uploaded = 0;
let skipped = 0;
let completed = 0;

async function worker() {
    while (true) {
        const page = next;
        next += 1;
        if (page > to) return;
        const path = storageObjectPath(edition.id, edition.version, edition.format, page);
        try {
            if (await exists(path)) {
                skipped += 1;
            } else {
                const buffer = await download(page);
                const result = await upload(path, buffer);
                if (result === 'uploaded') uploaded += 1;
                else skipped += 1;
            }
        } catch (error) {
            console.error(`FAIL page ${page}: ${error.message}`);
            process.exitCode = 1;
        }
        completed += 1;
        if (completed % 25 === 0 || page === to) {
            process.stdout.write(`  ${completed}/${to - from + 1} (uploaded=${uploaded} skipped=${skipped})\n`);
        }
    }
}

console.log(`Prewarming ${from}..${to} into ${bucket} (${edition.id}@${edition.version.slice(0, 12)})`);
await Promise.all(Array.from({ length: concurrency }, () => worker()));
console.log(process.exitCode ? 'Prewarm finished with failures.' : 'Prewarm complete.');
