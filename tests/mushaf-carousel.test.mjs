import assert from 'node:assert/strict';
import test from 'node:test';

import {
    keyboardPageDelta,
    pageFromScroll,
    scrollOffsetForPage,
    visibleWindow,
} from '../src/lib/mushaf/carousel.ts';

test('scroll position maps to the nearest page', () => {
    assert.equal(pageFromScroll(0, 1000), 1);
    assert.equal(pageFromScroll(400, 1000), 1);
    assert.equal(pageFromScroll(500, 1000), 2);
    assert.equal(pageFromScroll(1000, 1000), 2);
    assert.equal(pageFromScroll(603 * 1000, 1000), 604);
    assert.equal(pageFromScroll(999999, 1000), 604);
    assert.equal(pageFromScroll(-50, 1000), 1);
    assert.equal(pageFromScroll(100, 0), 1);
});

test('page offsets are the inverse of scroll mapping', () => {
    assert.equal(scrollOffsetForPage(1, 800), 0);
    assert.equal(scrollOffsetForPage(2, 800), 800);
    assert.equal(scrollOffsetForPage(604, 800), 603 * 800);
    assert.equal(scrollOffsetForPage(700, 800), 603 * 800);
    assert.equal(pageFromScroll(scrollOffsetForPage(42, 800), 800), 42);
});

test('only the active window mounts images', () => {
    assert.deepEqual(visibleWindow(1, 2), [1, 2, 3]);
    assert.deepEqual(visibleWindow(2, 2), [1, 2, 3, 4]);
    assert.deepEqual(visibleWindow(300, 2), [298, 299, 300, 301, 302]);
    assert.deepEqual(visibleWindow(604, 2), [602, 603, 604]);
    assert.deepEqual(visibleWindow(1, 0), [1]);
});

test('keyboard arrows move one page in carousel order', () => {
    assert.equal(keyboardPageDelta('ArrowRight'), 1);
    assert.equal(keyboardPageDelta('ArrowLeft'), -1);
    assert.equal(keyboardPageDelta('PageDown'), 1);
    assert.equal(keyboardPageDelta('PageUp'), -1);
    assert.equal(keyboardPageDelta('Escape'), 0);
});
