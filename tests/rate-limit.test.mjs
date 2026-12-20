import assert from 'node:assert/strict';
import test from 'node:test';
import {
    clearAttempts,
    getRateLimitStore,
    limitedMinutes,
    recordAttempt,
} from '../src/lib/rate-limit.ts';

test('rate limit tracks failures and resets after the window', () => {
    const store = getRateLimitStore('unit-test-limiter');
    const now = 1_000_000;

    assert.equal(limitedMinutes(store, 'key', 3, now), null);
    recordAttempt(store, 'key', 60_000, now);
    recordAttempt(store, 'key', 60_000, now);
    assert.equal(limitedMinutes(store, 'key', 3, now), null);

    recordAttempt(store, 'key', 60_000, now);
    assert.equal(limitedMinutes(store, 'key', 3, now), 1);
    assert.equal(limitedMinutes(store, 'key', 3, now + 60_000), null);

    recordAttempt(store, 'key', 60_000, now + 60_000);
    assert.equal(limitedMinutes(store, 'key', 3, now + 60_000), null);

    clearAttempts(store, 'key');
    assert.equal(limitedMinutes(store, 'key', 1, now + 60_000), null);
});

test('rate limit stores are shared by name', () => {
    assert.equal(getRateLimitStore('shared-name'), getRateLimitStore('shared-name'));
});
