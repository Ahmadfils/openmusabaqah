import assert from 'node:assert/strict';
import test from 'node:test';

import {
    detectImageFormat,
    isImageContentType,
    readImageDimensions,
    validateMushafImage,
} from '../src/lib/mushaf/image-signature.ts';

function png(width, height) {
    const buffer = Buffer.alloc(33);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(buffer, 0);
    buffer.writeUInt32BE(13, 8);
    buffer.write('IHDR', 12, 'ascii');
    buffer.writeUInt32BE(width, 16);
    buffer.writeUInt32BE(height, 20);
    return buffer;
}

function webpVp8x(width, height) {
    const buffer = Buffer.alloc(30);
    buffer.write('RIFF', 0, 'ascii');
    buffer.writeUInt32LE(22, 4);
    buffer.write('WEBP', 8, 'ascii');
    buffer.write('VP8X', 12, 'ascii');
    buffer.writeUInt32LE(10, 16);
    buffer.writeUIntLE(width - 1, 24, 3);
    buffer.writeUIntLE(height - 1, 27, 3);
    return buffer;
}

test('detects PNG and WebP signatures', () => {
    assert.equal(detectImageFormat(png(482, 790)), 'png');
    assert.equal(detectImageFormat(webpVp8x(1080, 1440)), 'webp');
    assert.equal(detectImageFormat(Buffer.from('<html>not found</html>')), null);
});

test('reads dimensions from PNG IHDR and WebP VP8X', () => {
    assert.deepEqual(readImageDimensions(png(482, 790)), { format: 'png', width: 482, height: 790 });
    assert.deepEqual(readImageDimensions(webpVp8x(1080, 1440)), {
        format: 'webp',
        width: 1080,
        height: 1440,
    });
});

test('rejects truncated and non-image bodies', () => {
    assert.equal(readImageDimensions(png(482, 790).subarray(0, 12)), null);
    assert.equal(readImageDimensions(Buffer.from('RIFF0000WEBP')), null);
    assert.equal(readImageDimensions(Buffer.alloc(0)), null);
});

test('validation enforces format, exact dimensions and size ceiling', () => {
    const page = png(482, 790);
    assert.deepEqual(
        validateMushafImage(page, { format: 'png', width: 482, height: 790 }),
        { ok: true, width: 482, height: 790, format: 'png' },
    );
    assert.equal(validateMushafImage(page, { format: 'webp', width: 482, height: 790 }).ok, false);
    assert.equal(validateMushafImage(page, { format: 'png', width: 483, height: 790 }).ok, false);
    assert.equal(validateMushafImage(page, { format: 'png', width: 482, height: 791 }).ok, false);
    assert.equal(validateMushafImage(page, { format: 'png', width: 0, height: 0, maxBytes: 10 }).ok, false);
    assert.equal(validateMushafImage(Buffer.alloc(0), { format: 'png', width: 0, height: 0 }).ok, false);
});

test('content type accepts parameters and octet-stream only when expected', () => {
    assert.equal(isImageContentType('image/png; charset=binary', 'png'), true);
    assert.equal(isImageContentType('application/octet-stream', 'webp'), true);
    assert.equal(isImageContentType('image/jpeg', 'png'), false);
    assert.equal(isImageContentType(null, 'png'), false);
});
