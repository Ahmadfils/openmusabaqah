import assert from 'node:assert/strict';
import test from 'node:test';
import {
    DEFAULT_STATS_RANGE,
    activityRangeEnd,
    activityRangeStart,
    buildActivitySeries,
    incrementActivity,
    parseStatsRange,
} from '../src/lib/superadmin-stats.ts';

test('stats range accepts only supported windows', () => {
    assert.equal(parseStatsRange('7'), 7);
    assert.equal(parseStatsRange('30'), 30);
    assert.equal(parseStatsRange('90'), 90);
    assert.equal(parseStatsRange('14'), DEFAULT_STATS_RANGE);
    assert.equal(parseStatsRange(null), DEFAULT_STATS_RANGE);
    assert.equal(parseStatsRange('abc'), DEFAULT_STATS_RANGE);
});

test('activity series builds contiguous UTC days ending today', () => {
    const series = buildActivitySeries(new Date('2026-12-20T15:45:00.000Z'), 7);
    assert.equal(series.length, 7);
    assert.equal(series[0].date, '2026-12-14');
    assert.equal(series[6].date, '2026-12-20');
    assert.deepEqual(series[0], {
        date: '2026-12-14',
        users: 0,
        organizations: 0,
        competitions: 0,
        participants: 0,
        scores: 0,
    });

    const today = new Date('2026-12-20T15:45:00.000Z');
    assert.equal(activityRangeStart(today, 7).toISOString(), '2026-12-14T00:00:00.000Z');
    assert.equal(activityRangeEnd(today).toISOString(), '2026-12-21T00:00:00.000Z');
});

test('activity increments only matching in-range days', () => {
    const series = buildActivitySeries(new Date('2026-12-20T15:45:00.000Z'), 7);
    incrementActivity(series, 'users', [
        new Date('2026-12-18T01:00:00.000Z'),
        new Date('2026-12-18T23:59:59.000Z'),
        new Date('2026-12-20T12:00:00.000Z'),
        new Date('2026-12-13T12:00:00.000Z'),
    ]);
    incrementActivity(series, 'scores', [new Date('2026-12-18T10:00:00.000Z')]);

    const dec18 = series.find((point) => point.date === '2026-12-18');
    const dec20 = series.find((point) => point.date === '2026-12-20');
    assert.equal(dec18?.users, 2);
    assert.equal(dec18?.scores, 1);
    assert.equal(dec20?.users, 1);
    assert.equal(series.reduce((sum, point) => sum + point.users, 0), 3);
});
