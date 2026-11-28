import assert from 'node:assert/strict';
import test from 'node:test';

import {
    EPOCH_REVISION,
    computeLiveRevision,
    isNewerRevision,
    isRevisionCurrent,
} from '../src/lib/live-revision.ts';

test('uses the newest live state, participant and score timestamp', () => {
    const revision = computeLiveRevision({
        liveStateUpdatedAt: new Date('2026-01-01T00:00:10.000Z'),
        participant: {
            updatedAt: '2026-01-01T00:00:12.000Z',
            judgedAt: null,
            reopenedAt: null,
            judgeScores: [
                { updatedAt: '2026-01-01T00:00:11.000Z' },
                { updatedAt: new Date('2026-01-01T00:00:15.000Z') },
            ],
        },
    });
    assert.equal(revision, '2026-01-01T00:00:15.000Z');
});

test('ignores missing and invalid timestamps', () => {
    const revision = computeLiveRevision({
        liveStateUpdatedAt: 'not-a-date',
        participant: {
            updatedAt: null,
            judgedAt: 'still-not-a-date',
            reopenedAt: undefined,
            judgeScores: null,
        },
    });
    assert.equal(revision, EPOCH_REVISION);

    assert.equal(computeLiveRevision({}), EPOCH_REVISION);
    assert.equal(computeLiveRevision({ participant: null }), EPOCH_REVISION);
});

test('equal revisions are current but not newer', () => {
    const revision = '2026-01-01T00:00:10.000Z';
    assert.equal(isRevisionCurrent(revision, revision), true);
    assert.equal(isNewerRevision(revision, revision), false);

    assert.equal(isRevisionCurrent('2026-01-01T00:00:11.000Z', revision), true);
    assert.equal(isRevisionCurrent('2026-01-01T00:00:09.000Z', revision), false);

    assert.equal(isNewerRevision('2026-01-01T00:00:11.000Z', revision), true);
    assert.equal(isNewerRevision('2026-01-01T00:00:09.000Z', revision), false);
});

test('invalid or missing candidates are never current', () => {
    assert.equal(isRevisionCurrent(null, null), false);
    assert.equal(isRevisionCurrent(undefined, '2026-01-01T00:00:00.000Z'), false);
    assert.equal(isRevisionCurrent('nope', null), false);
    assert.equal(isRevisionCurrent(EPOCH_REVISION, null), true);
});