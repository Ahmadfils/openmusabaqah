import assert from 'node:assert/strict';
import test from 'node:test';

import {
    contentTypeForFormat,
    padPage,
    pageCacheKey,
    parsePageCacheKey,
    storageObjectPath,
} from '../src/lib/mushaf/keys.ts';

test('pages are padded in keys and storage paths', () => {
    assert.equal(padPage(1), '001');
    assert.equal(padPage(604), '604');
    assert.equal(pageCacheKey('madinah-compact', 'abc123', 'png', 7), 'madinah-compact@abc123:png:p007');
    assert.equal(
        storageObjectPath('madinah-compact', 'abc123', 'webp', 42),
        'madinah-compact/abc123/webp/p042.webp',
    );
});

test('cache keys round-trip', () => {
    const key = pageCacheKey('madinah-ink', 'deadbeef', 'webp', 302);
    assert.deepEqual(parsePageCacheKey(key), {
        edition: 'madinah-ink',
        version: 'deadbeef',
        format: 'webp',
        page: 302,
    });
});

test('malformed cache keys are rejected', () => {
    assert.equal(parsePageCacheKey(''), null);
    assert.equal(parsePageCacheKey('no-at-sign'), null);
    assert.equal(parsePageCacheKey('edition@version:gif:p001'), null);
    assert.equal(parsePageCacheKey('edition@version:png:1'), null);
    assert.equal(parsePageCacheKey('edition@version:png:p0000'), null);
});

test('content types follow the edition format', () => {
    assert.equal(contentTypeForFormat('png'), 'image/png');
    assert.equal(contentTypeForFormat('webp'), 'image/webp');
});
