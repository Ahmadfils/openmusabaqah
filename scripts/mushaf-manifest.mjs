#!/usr/bin/env node
/**
 * Generates the committed Mushaf manifest and per-page checksums.
 *
 *   node scripts/mushaf-manifest.mjs --edition madinah-compact
 *   node scripts/mushaf-manifest.mjs --edition madinah-ink --no-images
 *
 * The image set is pinned to MUSHAF_IMAGE_COMMIT. Do not use a moving branch:
 * the manifest records exact dimensions and SHA-256 checksums for every page.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MUSHAF_EDITIONS, buildImageUrl } from '../src/lib/mushaf/editions.ts';
import { readImageDimensions } from '../src/lib/mushaf/image-signature.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src/lib/mushaf/data');
const ACTIVE_PATH = path.join(DATA_DIR, 'active.generated.ts');
const CHECKSUMS_PATH = path.join(DATA_DIR, 'checksums.generated.ts');
const META_URL = 'https://api.alquran.cloud/v1/meta';

const args = process.argv.slice(2);
function argValue(name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}

const editionId = argValue('--edition') ?? process.env.MUSHAF_EDITION ?? 'madinah-compact';
const baseEdition = MUSHAF_EDITIONS[editionId];
if (!baseEdition) {
    throw new Error(`Unknown edition "${editionId}". Use madinah-compact or madinah-ink.`);
}
const edition = {
    ...baseEdition,
    version: argValue('--commit') ?? process.env.MUSHAF_IMAGE_COMMIT ?? baseEdition.version,
};
const noImages = args.includes('--no-images');
const concurrency = Math.max(1, Number(argValue('--concurrency') ?? 4));

function absoluteAyah(surahs, surah, ayah) {
    let offset = 0;
    for (let index = 0; index < surah - 1; index += 1) offset += surahs[index].ayahCount;
    return offset + ayah;
}

function unique(values) {
    return [...new Set(values)].sort((left, right) => left - right);
}

function lastStartAtOrBefore(starts, value) {
    let low = 0;
    let high = starts.length - 1;
    let result = 0;
    while (low <= high) {
        const middle = (low + high) >> 1;
        if (starts[middle] <= value) {
            result = middle;
            low = middle + 1;
        } else {
            high = middle - 1;
        }
    }
    return result;
}

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

async function fetchMeta() {
    const response = await fetch(META_URL, { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`AlQuran Cloud /meta responded ${response.status}`);
    const payload = await response.json();
    if (payload.status !== 'OK' || !payload.data) throw new Error('AlQuran Cloud /meta returned an unexpected payload');
    return payload.data;
}

async function fetchAssetFrom(provider, page) {
    const url = buildImageUrl(provider, edition, page);
    const response = await fetch(url, { headers: { accept: 'image/png,image/webp' } });
    if (!response.ok) {
        const error = new Error(`${provider} HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const dimensions = readImageDimensions(buffer);
    if (!dimensions) throw new Error(`${provider} returned a non-image body`);
    if (dimensions.format !== edition.format) {
        throw new Error(`${provider} returned ${dimensions.format}, expected ${edition.format}`);
    }
    if (edition.format === 'webp') {
        assert(
            dimensions.width === 1080 && dimensions.height === 1440,
            `WebP page ${page} is ${dimensions.width}x${dimensions.height}, expected 1080x1440`,
        );
    } else {
        assert(
            dimensions.width >= 300 && dimensions.width <= 800 && dimensions.height >= 500 && dimensions.height <= 1200,
            `PNG page ${page} has unexpected dimensions ${dimensions.width}x${dimensions.height}`,
        );
    }
    return {
        page,
        width: dimensions.width,
        height: dimensions.height,
        bytes: buffer.length,
        sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    };
}

async function fetchAsset(page) {
    let lastError;
    for (const provider of ['jsdelivr', 'raw-github']) {
        for (let attempt = 1; attempt <= 3; attempt += 1) {
            try {
                return await fetchAssetFrom(provider, page);
            } catch (error) {
                lastError = error;
                if (attempt < 3) {
                    const delay = 500 * attempt + Math.floor(Math.random() * 250);
                    await new Promise((resolve) => setTimeout(resolve, delay));
                }
            }
        }
    }
    throw new Error(`Page ${page}: ${lastError?.message ?? lastError}`);
}

async function fetchImages() {
    const images = new Array(604);
    let next = 1;
    let completed = 0;
    async function worker() {
        while (true) {
            const page = next;
            next += 1;
            if (page > 604) return;
            images[page - 1] = await fetchAsset(page);
            completed += 1;
            if (completed % 40 === 0 || completed === 604) {
                process.stdout.write(`  images ${completed}/604\n`);
            }
        }
    }
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return images;
}

async function readExistingImages() {
    try {
        const loaded = await import(pathToFileURL(ACTIVE_PATH).href);
        const manifest = loaded.MUSHAF_MANIFEST;
        if (!manifest?.pages || manifest.pages.length !== 604) return null;
        return manifest.pages.map((page) => ({
            page: page.page,
            width: page.width,
            height: page.height,
            bytes: page.bytes,
            sha256: sha256FromChecksums(page.page),
        }));
    } catch {
        return null;
    }
}

let existingChecksums = null;
async function loadExistingChecksums() {
    if (existingChecksums) return existingChecksums;
    try {
        const loaded = await import(pathToFileURL(CHECKSUMS_PATH).href);
        existingChecksums = loaded.PAGE_CHECKSUMS ?? null;
    } catch {
        existingChecksums = null;
    }
    return existingChecksums;
}

function sha256FromChecksums(page) {
    const entry = existingChecksums?.[page];
    if (!entry?.sha256) throw new Error(`Missing existing checksum for page ${page}; run without --no-images.`);
    return entry.sha256;
}

async function verifyMirrorParity(images) {
    for (const page of [1, 302, 604]) {
        const response = await fetch(buildImageUrl('raw-github', edition, page), {
            headers: { accept: 'image/png,image/webp' },
        });
        if (!response.ok) throw new Error(`Fallback mirror page ${page} responded ${response.status}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        const dimensions = readImageDimensions(buffer);
        assert(dimensions, `Fallback mirror page ${page} is not an image`);
        const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
        assert(
            images[page - 1]?.sha256 === sha256,
            `Fallback mirror page ${page} differs from the primary bytes`,
        );
    }
    process.stdout.write('  fallback mirror matches primary bytes for samples 1, 302, 604\n');
}

function buildManifest(meta, images) {
    const surahs = (meta.surahs?.references ?? []).map((entry) => ({
        number: entry.number,
        name: entry.name,
        arabicName: entry.name,
        englishName: entry.englishName,
        ayahCount: entry.numberOfAyahs,
        revelation: entry.revelationType,
    }));
    assert(surahs.length === 114, `Expected 114 surahs, got ${surahs.length}`);
    const totalAyahs = surahs.reduce((sum, entry) => sum + entry.ayahCount, 0);
    assert(totalAyahs === 6236, `Expected 6236 ayahs, got ${totalAyahs}`);

    const pageRefs = meta.pages?.references ?? [];
    const juzRefs = meta.juzs?.references ?? [];
    const quarterRefs = meta.hizbQuarters?.references ?? [];
    assert(pageRefs.length === 604, `Expected 604 page references, got ${pageRefs.length}`);
    assert(juzRefs.length === 30, `Expected 30 juz references, got ${juzRefs.length}`);
    assert(quarterRefs.length === 240, `Expected 240 hizb quarters, got ${quarterRefs.length}`);

    const location = new Array(totalAyahs + 1);
    for (const surah of surahs) {
        for (let ayah = 1; ayah <= surah.ayahCount; ayah += 1) {
            location[absoluteAyah(surahs, surah.number, ayah)] = { surah: surah.number, ayah };
        }
    }

    const pageStarts = pageRefs.map((entry) => absoluteAyah(surahs, entry.surah, entry.ayah));
    const juzStarts = juzRefs.map((entry) => absoluteAyah(surahs, entry.surah, entry.ayah));
    const quarterStarts = quarterRefs.map((entry) => absoluteAyah(surahs, entry.surah, entry.ayah));
    assert(pageStarts[0] === 1, 'Page 1 must start at 1:1');
    assert(pageStarts[603] === absoluteAyah(surahs, 112, 1), 'Page 604 must start at 112:1');
    for (let index = 1; index < pageStarts.length; index += 1) {
        assert(pageStarts[index] > pageStarts[index - 1], `Page starts are not increasing at page ${index + 1}`);
    }
    for (let index = 1; index < juzStarts.length; index += 1) {
        assert(juzStarts[index] > juzStarts[index - 1], `Juz starts are not increasing at juz ${index + 1}`);
    }
    for (let index = 1; index < quarterStarts.length; index += 1) {
        assert(
            quarterStarts[index] > quarterStarts[index - 1],
            `Hizb quarter starts are not increasing at quarter ${index + 1}`,
        );
    }

    const pageAt = (absolute) => lastStartAtOrBefore(pageStarts, absolute) + 1;
    const juzAt = (absolute) => lastStartAtOrBefore(juzStarts, absolute) + 1;
    const quarterAt = (absolute) => lastStartAtOrBefore(quarterStarts, absolute) + 1;
    const hizbAt = (absolute) => Math.ceil(quarterAt(absolute) / 4);

    const pages = pageStarts.map((startAbsolute, index) => {
        const endAbsolute = index < 603 ? pageStarts[index + 1] - 1 : totalAyahs;
        const start = location[startAbsolute];
        const end = location[endAbsolute];
        const image = images[index];
        assert(image, `Missing image metadata for page ${index + 1}`);
        assert(image.width > 0 && image.height > 0 && image.bytes > 0, `Invalid image metadata for page ${index + 1}`);
        return {
            page: index + 1,
            surah: start.surah,
            ayahStart: start.ayah,
            surahEnd: end.surah,
            ayahEnd: end.ayah,
            absoluteStart: startAbsolute,
            absoluteEnd: endAbsolute,
            juzs: unique([juzAt(startAbsolute), juzAt(endAbsolute)]),
            hizbs: unique([hizbAt(startAbsolute), hizbAt(endAbsolute)]),
            width: image.width,
            height: image.height,
            bytes: image.bytes,
        };
    });

    for (let index = 1; index < pages.length; index += 1) {
        assert(pages[index].absoluteStart === pages[index - 1].absoluteEnd + 1, `Page gap at page ${index + 1}`);
        assert(pages[index].absoluteStart > pages[index - 1].absoluteStart, `Page overlap at page ${index + 1}`);
    }
    assert(pages[0].absoluteStart === 1 && pages[603].absoluteEnd === totalAyahs, 'Page coverage mismatch');
    assert(
        pages[0].surah === 1 && pages[0].ayahStart === 1 && pages[0].ayahEnd === 7,
        'Page 1 anchor mismatch',
    );
    assert(pages[1].surah === 2 && pages[1].ayahStart === 1 && pages[1].ayahEnd === 5, 'Page 2 anchor mismatch');
    assert(
        pages[603].surah === 112 && pages[603].ayahStart === 1 && pages[603].surahEnd === 114 && pages[603].ayahEnd === 6,
        'Page 604 anchor mismatch',
    );

    const surahMeta = surahs.map((surah) => {
        const startAbsolute = absoluteAyah(surahs, surah.number, 1);
        const endAbsolute = absoluteAyah(surahs, surah.number, surah.ayahCount);
        return {
            number: surah.number,
            name: surah.name,
            arabicName: surah.arabicName,
            englishName: surah.englishName,
            ayahCount: surah.ayahCount,
            startPage: pageAt(startAbsolute),
            endPage: pageAt(endAbsolute),
            revelation: surah.revelation,
        };
    });

    const juzs = juzStarts.map((startAbsolute, index) => {
        const endAbsolute = index < juzStarts.length - 1 ? juzStarts[index + 1] - 1 : totalAyahs;
        const start = location[startAbsolute];
        return {
            number: index + 1,
            startPage: pageAt(startAbsolute),
            endPage: pageAt(endAbsolute),
            surah: start.surah,
            ayah: start.ayah,
        };
    });

    const hizbs = Array.from({ length: 60 }, (_, index) => {
        const startAbsolute = quarterStarts[index * 4];
        const endAbsolute = index < 59 ? quarterStarts[(index + 1) * 4] - 1 : totalAyahs;
        return {
            number: index + 1,
            startPage: pageAt(startAbsolute),
            endPage: pageAt(endAbsolute),
            quarters: [index * 4 + 1, index * 4 + 2, index * 4 + 3, index * 4 + 4],
        };
    });

    return {
        schema: 1,
        edition,
        generatedAt: new Date().toISOString(),
        sources: {
            meta: META_URL,
            images: edition.sourceRepo,
        },
        counts: {
            pages: pages.length,
            surahs: surahMeta.length,
            juzs: juzs.length,
            hizbs: hizbs.length,
            quarters: quarterStarts.length,
            ayahs: totalAyahs,
        },
        surahs: surahMeta,
        juzs,
        hizbs,
        pages,
    };
}

async function main() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    process.stdout.write(`Edition: ${edition.id} (${edition.format}) @ ${edition.version}\n`);
    process.stdout.write('Fetching AlQuran Cloud metadata...\n');
    const meta = await fetchMeta();

    let images;
    if (noImages) {
        await loadExistingChecksums();
        images = await readExistingImages();
        assert(images, '--no-images requires an existing active.generated.ts and checksums.generated.ts');
        process.stdout.write('Reusing existing image dimensions and checksums (--no-images).\n');
    } else {
        process.stdout.write('Downloading and validating 604 images...\n');
        images = await fetchImages();
        process.stdout.write('Checking fallback mirror parity...\n');
        await verifyMirrorParity(images);
    }

    const manifest = buildManifest(meta, images);
    const checksums = Object.fromEntries(images.map((image) => [image.page, { sha256: image.sha256, bytes: image.bytes }]));

    fs.writeFileSync(
        ACTIVE_PATH,
        `// GENERATED — do not edit. Regenerate with: npm run mushaf:manifest -- --edition ${edition.id}\n` +
            `import type { MushafManifest } from '../types';\n\n` +
            `export const MUSHAF_MANIFEST: MushafManifest = ${JSON.stringify(manifest, null, 2)};\n`,
        'utf8',
    );
    fs.writeFileSync(
        CHECKSUMS_PATH,
        `// GENERATED — do not edit. Server/scripts only; never import into client code.\n` +
            `export const PAGE_CHECKSUMS: Readonly<Record<number, { sha256: string; bytes: number }>> = ${JSON.stringify(
                checksums,
                null,
                2,
            )};\n`,
        'utf8',
    );

    process.stdout.write(
        `Wrote ${path.relative(ROOT, ACTIVE_PATH)} and ${path.relative(ROOT, CHECKSUMS_PATH)}\n` +
            `  pages=${manifest.counts.pages} surahs=${manifest.counts.surahs} juzs=${manifest.counts.juzs} ` +
            `hizbs=${manifest.counts.hizbs} ayahs=${manifest.counts.ayahs}\n`,
    );
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
