import assert from 'node:assert/strict';
import test from 'node:test';

import { MUSHAF_MANIFEST } from '../src/lib/mushaf/data/active.generated.ts';
import {
    absoluteAyah,
    clampPage,
    nextPage,
    pageForAbsolute,
    pageForAyah,
    pageForHizb,
    pageForJuz,
    pageForSurah,
    pagesForRange,
    previousPage,
    resolveQuestionPage,
    resolveQuestionPages,
} from '../src/lib/mushaf/navigation.ts';

const manifest = MUSHAF_MANIFEST;

test('page boundaries match the standard layout', () => {
    assert.equal(pageForAyah(manifest, 1, 1), 1);
    assert.equal(pageForAyah(manifest, 1, 7), 1);
    assert.equal(pageForAyah(manifest, 2, 1), 2);
    assert.equal(pageForAyah(manifest, 2, 5), 2);
    assert.equal(pageForAyah(manifest, 2, 6), 3);
    assert.equal(pageForAyah(manifest, 112, 1), 604);
    assert.equal(pageForAyah(manifest, 114, 6), 604);
    assert.equal(pageForAyah(manifest, 115, 1), null);
    assert.equal(pageForAyah(manifest, 1, 8), null);
});

test('absolute indexes and binary search agree', () => {
    assert.equal(absoluteAyah(manifest, 1, 1), 1);
    assert.equal(pageForAbsolute(manifest, 1), 1);
    assert.equal(pageForAbsolute(manifest, 7), 1);
    assert.equal(pageForAbsolute(manifest, 8), 2);
    assert.equal(pageForAbsolute(manifest, 6236), 604);
    assert.equal(pageForAbsolute(manifest, 6237), null);
    assert.equal(pageForAbsolute(manifest, 0), null);
});

test('surah, juz and hizb starts resolve to their manifest pages', () => {
    assert.equal(pageForSurah(manifest, 1), manifest.surahs[0].startPage);
    assert.equal(pageForSurah(manifest, 114), manifest.surahs[113].startPage);
    assert.equal(pageForSurah(manifest, 0), null);
    assert.equal(pageForJuz(manifest, 1), manifest.juzs[0].startPage);
    assert.equal(pageForJuz(manifest, 30), manifest.juzs[29].startPage);
    assert.equal(pageForJuz(manifest, 31), null);
    assert.equal(pageForHizb(manifest, 1), manifest.hizbs[0].startPage);
    assert.equal(pageForHizb(manifest, 60), manifest.hizbs[59].startPage);
    assert.equal(pageForHizb(manifest, 61), null);
});

test('ranges spanning a page boundary return both pages', () => {
    assert.deepEqual(pagesForRange(manifest, 2, 1, 5), [2]);
    assert.deepEqual(pagesForRange(manifest, 2, 1, 6), [2, 3]);
    assert.deepEqual(pagesForRange(manifest, 2, null, null), [2]);
    assert.deepEqual(pagesForRange(manifest, 0, 1, 1), []);
});

test('question references with null ayahs start at the surah beginning', () => {
    assert.equal(resolveQuestionPage(manifest, { surahNumber: 2 }), 2);
    assert.equal(resolveQuestionPage(manifest, { surahNumber: 2, startAyah: 6 }), 3);
    assert.deepEqual(resolveQuestionPages(manifest, { surahNumber: 2, startAyah: 1, endAyah: 6 }), [2, 3]);
});

test('page clamping and stepping stop at 1 and 604', () => {
    assert.equal(clampPage(-4), 1);
    assert.equal(clampPage(0), 1);
    assert.equal(clampPage(605), 604);
    assert.equal(clampPage(Number.NaN), 1);
    assert.equal(nextPage(1), 2);
    assert.equal(nextPage(604), 604);
    assert.equal(previousPage(604), 603);
    assert.equal(previousPage(1), 1);
});
