import assert from 'node:assert/strict';
import test from 'node:test';
import {
    criterionCap,
    initialScoreValues,
    resetToFullMarks,
    scoreStep,
} from '../src/lib/scoring.ts';

const criteria = [
    { key: 'tajweed', label: 'Tajweed', max: 30, weight: 30 },
    { key: 'memorization', label: 'Memorization', max: 70, weight: 70 },
];

test('caps follow the points mode', () => {
    assert.equal(criterionCap(criteria[0], 'FIXED'), 30);
    assert.equal(criterionCap(criteria[1], 'FIXED'), 70);
    assert.equal(criterionCap(criteria[0], 'PERCENT'), 100);
    assert.equal(criterionCap(criteria[1], 'PERCENT'), 100);
});

test('new scores start at full marks', () => {
    assert.deepEqual(initialScoreValues(criteria, 'FIXED', null), {
        tajweed: '30',
        memorization: '70',
    });
    assert.deepEqual(initialScoreValues(criteria, 'PERCENT'), {
        tajweed: '100',
        memorization: '100',
    });
});

test('saved values are restored, clamped, and defaults fill blanks', () => {
    assert.deepEqual(
        initialScoreValues(criteria, 'FIXED', { tajweed: 29.37 }),
        { tajweed: '29.37', memorization: '70' },
    );
    assert.deepEqual(
        initialScoreValues(criteria, 'FIXED', { tajweed: 120, memorization: -3 }),
        { tajweed: '30', memorization: '0' },
    );
    assert.deepEqual(
        initialScoreValues(criteria, 'FIXED', { tajweed: 0 }),
        { tajweed: '0', memorization: '70' },
    );
    assert.deepEqual(
        initialScoreValues(criteria, 'FIXED', { tajweed: '', memorization: null }),
        { tajweed: '30', memorization: '70' },
    );
});

test('deduction steps clamp at zero and the cap', () => {
    assert.equal(scoreStep('30', -0.5, 30), '29.5');
    assert.equal(scoreStep('29.5', -1, 30), '28.5');
    assert.equal(scoreStep('0', -1, 30), '0');
    assert.equal(scoreStep('30', 0.5, 30), '30');
    assert.equal(scoreStep('', -1, 30), '29');
    assert.equal(scoreStep('29.37', 0.5, 30), '29.87');
    assert.equal(scoreStep('29.8', -0.5, 30), '29.3');
    assert.equal(scoreStep(null, 0.5, 30), '30');
});

test('reset restores full marks regardless of prior values', () => {
    assert.deepEqual(resetToFullMarks(criteria, 'FIXED'), {
        tajweed: '30',
        memorization: '70',
    });
    assert.deepEqual(resetToFullMarks(criteria, 'PERCENT'), {
        tajweed: '100',
        memorization: '100',
    });
});
