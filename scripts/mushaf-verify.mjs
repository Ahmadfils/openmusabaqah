#!/usr/bin/env node
/**
 * Verifies the committed Mushaf manifest and checksums.
 *
 *   node scripts/mushaf-verify.mjs
 *   node scripts/mushaf-verify.mjs --remote
 *   node scripts/mushaf-verify.mjs --storage
 *
 * --remote re-downloads sample pages and compares sha256/bytes.
 * --storage checks the private bucket sample objects when Supabase env is set.
 */
import { createHash } from 'node:crypto';

import { MUSHAF_MANIFEST } from '../src/lib/mushaf/data/active.generated.ts';
import { PAGE_CHECKSUMS } from '../src/lib/mushaf/data/checksums.generated.ts';
import { buildImageUrl, MUSHAF_EDITIONS } from '../src/lib/mushaf/editions.ts';
import { readImageDimensions } from '../src/lib/mushaf/image-signature.ts';
import { storageObjectPath } from '../src/lib/mushaf/keys.ts';

const args = process.argv.slice(2);
const manifest = MUSHAF_MANIFEST;

function fail(message) {
    console.error(`FAIL ${message}`);
    process.exitCode = 1;
}

function assert(condition, message) {
    if (!condition) fail(message);
}

assert(manifest.schema === 1, `unexpected schema ${manifest.schema}`);
assert(manifest.counts.pages === 604, `expected 604 pages, got ${manifest.counts.pages}`);
assert(manifest.pages.length === 604, `expected 604 page entries, got ${manifest.pages.length}`);
assert(manifest.surahs.length === 114, `expected 114 surahs, got ${manifest.surahs.length}`);
assert(manifest.juzs.length === 30, `expected 30 juz, got ${manifest.juzs.length}`);
assert(manifest.hizbs.length === 60, `expected 60 hizb, got ${manifest.hizbs.length}`);
assert(manifest.counts.ayahs === 6236, `expected 6236 ayahs, got ${manifest.counts.ayahs}`);

let previousStart = 0;
for (const [index, page] of manifest.pages.entries()) {
    assert(page.page === index + 1, `page ${index + 1} is numbered ${page.page}`);
    assert(page.width > 0 && page.height > 0 && page.bytes > 0, `page ${page.page} has empty image metadata`);
    assert(page.absoluteStart === previousStart + 1, `page ${page.page} does not continue the ayah index`);
    assert(page.absoluteEnd >= page.absoluteStart, `page ${page.page} has an inverted range`);
    previousStart = page.absoluteEnd;

    const checksum = PAGE_CHECKSUMS[page.page];
    assert(Boolean(checksum?.sha256), `page ${page.page} has no checksum`);
    assert(checksum?.bytes === page.bytes, `page ${page.page} checksum bytes disagree with manifest`);
}
assert(manifest.pages.at(-1).absoluteEnd === manifest.counts.ayahs, 'pages do not cover every ayah');
assert(PAGE_CHECKSUMS[1] && PAGE_CHECKSUMS[604], 'checksums must cover pages 1..604');

const anchors = [
    [1, 1, 1, 1, 7],
    [2, 2, 1, 2, 5],
    [604, 112, 1, 114, 6],
];
for (const [page, surah, ayahStart, surahEnd, ayahEnd] of anchors) {
    const entry = manifest.pages[page - 1];
    assert(
        entry.surah === surah && entry.ayahStart === ayahStart && entry.surahEnd === surahEnd && entry.ayahEnd === ayahEnd,
        `page ${page} anchor mismatch`,
    );
}

async function checkRemote() {
    const edition = MUSHAF_EDITIONS[manifest.edition.id];
    assert(Boolean(edition), `unknown edition ${manifest.edition.id}`);
    for (const page of [1, 302, 604]) {
        const url = buildImageUrl('jsdelivr', edition, page);
        const response = await fetch(url, { headers: { accept: 'image/png,image/webp' } });
        assert(response.ok, `remote page ${page} responded ${response.status}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        const dimensions = readImageDimensions(buffer);
        const meta = manifest.pages[page - 1];
        assert(
            dimensions?.width === meta.width && dimensions?.height === meta.height,
            `remote page ${page} dimensions differ`,
        );
        const sha256 = createHash('sha256').update(buffer).digest('hex');
        assert(sha256 === PAGE_CHECKSUMS[page].sha256, `remote page ${page} checksum differs`);
        console.log(`ok remote page ${page} (${sha256.slice(0, 12)}…)`);
    }
}

async function checkStorage() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
    const key = process.env.SUPABASE_SECRET_KEY;
    const bucket = process.env.MUSHAF_STORAGE_BUCKET || 'mushaf';
    if (!url || !key) {
        console.log('skip storage check (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY unset)');
        return;
    }
    const edition = manifest.edition;
    for (const page of [1, 302, 604]) {
        const path = storageObjectPath(edition.id, edition.version, edition.format, page);
        const objectUrl = `${url}/storage/v1/object/authenticated/${bucket}/${path}`;
        const response = await fetch(objectUrl, { headers: { authorization: `Bearer ${key}`, apikey: key } });
        if (response.status === 404) {
            console.log(`skip storage page ${page} (not prewarmed yet)`);
            continue;
        }
        assert(response.ok, `storage page ${page} responded ${response.status}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        const sha256 = createHash('sha256').update(buffer).digest('hex');
        assert(sha256 === PAGE_CHECKSUMS[page].sha256, `storage page ${page} checksum differs`);
        console.log(`ok storage page ${page}`);
    }
}

try {
    if (args.includes('--remote')) await checkRemote();
    if (args.includes('--storage')) await checkStorage();
    if (process.exitCode) console.error('Mushaf verification failed.');
    else {
        console.log(
            `Mushaf manifest ok: edition=${manifest.edition.id}@${manifest.edition.version.slice(0, 12)} pages=${manifest.counts.pages} checksums=604`,
        );
    }
} catch (error) {
    console.error(error);
    process.exitCode = 1;
}
