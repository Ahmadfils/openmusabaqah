import assert from 'node:assert/strict';
import test from 'node:test';

import { MUSHAF_MANIFEST } from '../src/lib/mushaf/data/active.generated.ts';
import { PAGE_CHECKSUMS } from '../src/lib/mushaf/data/checksums.generated.ts';

test('manifest describes the complete Madinah Mushaf', () => {
    assert.equal(MUSHAF_MANIFEST.schema, 1);
    assert.equal(MUSHAF_MANIFEST.counts.pages, 604);
    assert.equal(MUSHAF_MANIFEST.counts.surahs, 114);
    assert.equal(MUSHAF_MANIFEST.counts.juzs, 30);
    assert.equal(MUSHAF_MANIFEST.counts.hizbs, 60);
    assert.equal(MUSHAF_MANIFEST.counts.ayahs, 6236);
    assert.equal(MUSHAF_MANIFEST.pages.length, 604);
});

test('pages are contiguous and cover every ayah exactly once', () => {
    let previousEnd = 0;
    for (const [index, page] of MUSHAF_MANIFEST.pages.entries()) {
        assert.equal(page.page, index + 1);
        assert.equal(page.absoluteStart, previousEnd + 1, `page ${page.page} starts after a gap`);
        assert.ok(page.absoluteEnd >= page.absoluteStart);
        assert.ok(page.width > 0 && page.height > 0 && page.bytes > 0);
        previousEnd = page.absoluteEnd;
    }
    assert.equal(MUSHAF_MANIFEST.pages[0].absoluteStart, 1);
    assert.equal(MUSHAF_MANIFEST.pages.at(-1).absoluteEnd, 6236);
});

test('every page has a committed checksum matching its byte size', () => {
    for (const page of MUSHAF_MANIFEST.pages) {
        const checksum = PAGE_CHECKSUMS[page.page];
        assert.ok(checksum, `missing checksum for page ${page.page}`);
        assert.match(checksum.sha256, /^[0-9a-f]{64}$/);
        assert.equal(checksum.bytes, page.bytes);
    }
});

test('anchor pages match the standard Madinah layout', () => {
    const page1 = MUSHAF_MANIFEST.pages[0];
    const page2 = MUSHAF_MANIFEST.pages[1];
    const page604 = MUSHAF_MANIFEST.pages[603];
    assert.deepEqual(
        [page1.surah, page1.ayahStart, page1.surahEnd, page1.ayahEnd],
        [1, 1, 1, 7],
    );
    assert.deepEqual(
        [page2.surah, page2.ayahStart, page2.surahEnd, page2.ayahEnd],
        [2, 1, 2, 5],
    );
    assert.deepEqual(
        [page604.surah, page604.ayahStart, page604.surahEnd, page604.ayahEnd],
        [112, 1, 114, 6],
    );
});

test('surah, juz and hizb indexes point at real pages', () => {
    for (const surah of MUSHAF_MANIFEST.surahs) {
        assert.ok(surah.startPage >= 1 && surah.startPage <= 604);
        assert.ok(surah.endPage >= surah.startPage && surah.endPage <= 604);
    }
    for (const juz of MUSHAF_MANIFEST.juzs) {
        assert.ok(juz.startPage >= 1 && juz.startPage <= 604);
        assert.ok(juz.endPage >= juz.startPage && juz.endPage <= 604);
    }
    for (const hizb of MUSHAF_MANIFEST.hizbs) {
        assert.equal(hizb.quarters.length, 4);
        assert.ok(hizb.startPage >= 1 && hizb.startPage <= 604);
        assert.ok(hizb.endPage >= hizb.startPage && hizb.endPage <= 604);
    }
});
