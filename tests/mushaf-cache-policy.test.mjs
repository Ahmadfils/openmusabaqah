import assert from 'node:assert/strict';
import test from 'node:test';

import { cacheUsage, selectEvictions } from '../src/lib/mushaf/cache/policy.ts';
import { MemoryMushafCache } from '../src/lib/mushaf/cache/memory.ts';

function entry(key, size, lastAccess, pinned = false) {
    return {
        key,
        page: Number(key.slice(-3)),
        edition: 'madinah-compact',
        version: 'v1',
        format: 'png',
        size,
        lastAccess,
        pinned,
    };
}

test('usage totals bytes, count and pinned bytes', () => {
    const usage = cacheUsage([entry('a', 100, 1), entry('b', 250, 2, true)]);
    assert.deepEqual(usage, { count: 2, bytes: 350, pinnedBytes: 250 });
});

test('evicts least-recently-used entries down to the target', () => {
    const entries = [entry('a', 40, 1), entry('b', 40, 2), entry('c', 40, 3)];
    const evicted = selectEvictions(entries, { budgetBytes: 100 });
    assert.deepEqual(evicted, ['a']);
});

test('never evicts pinned or protected entries', () => {
    const entries = [
        entry('a', 60, 1, true),
        entry('b', 30, 2),
        entry('c', 20, 3),
    ];
    assert.deepEqual(selectEvictions(entries, { budgetBytes: 100 }), ['b']);
    assert.deepEqual(
        selectEvictions(entries, { budgetBytes: 100, protectedKeys: ['b'] }),
        ['c'],
    );
});

test('leaves the cache alone when it fits the budget', () => {
    assert.deepEqual(selectEvictions([entry('a', 10, 1)], { budgetBytes: 100 }), []);
});

test('memory adapter stores blobs, entries and meta', async () => {
    const adapter = new MemoryMushafCache();
    const blob = new Blob([new Uint8Array([1, 2, 3])]);
    await adapter.put({ ...entry('p001', 3, 10), blob });
    assert.equal((await adapter.get('p001')).size, 3);
    assert.equal((await adapter.entries()).length, 1);
    await adapter.setLastAccess('p001', 99);
    assert.equal((await adapter.get('p001')).lastAccess, 99);
    await adapter.setMeta('progress:madinah-compact', { page: 42 });
    assert.deepEqual(await adapter.getMeta('progress:madinah-compact'), { page: 42 });
    await adapter.delete('p001');
    assert.equal(await adapter.get('p001'), null);
});
