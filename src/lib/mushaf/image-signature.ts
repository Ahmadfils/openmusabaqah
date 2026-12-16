export type ImageFormat = 'png' | 'webp';

export type ImageDimensions = {
    format: ImageFormat;
    width: number;
    height: number;
};

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
    let value = '';
    for (let index = 0; index < length; index += 1) {
        value += String.fromCharCode(bytes[offset + index] ?? 0);
    }
    return value;
}

function readUInt32BE(bytes: Uint8Array, offset: number): number {
    return (
        ((bytes[offset] ?? 0) << 24) |
        ((bytes[offset + 1] ?? 0) << 16) |
        ((bytes[offset + 2] ?? 0) << 8) |
        (bytes[offset + 3] ?? 0)
    ) >>> 0;
}

function readUInt16LE(bytes: Uint8Array, offset: number): number {
    return ((bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8)) & 0xffff;
}

function readUInt24LE(bytes: Uint8Array, offset: number): number {
    return ((bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16)) & 0xffffff;
}

export function detectImageFormat(bytes: Uint8Array): ImageFormat | null {
    if (bytes.length >= 8) {
        const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
        let matches = true;
        for (let index = 0; index < pngSignature.length; index += 1) {
            if (bytes[index] !== pngSignature[index]) {
                matches = false;
                break;
            }
        }
        if (matches) return 'png';
    }
    if (bytes.length >= 12 && readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
        return 'webp';
    }
    return null;
}

function readPngDimensions(bytes: Uint8Array): ImageDimensions | null {
    if (bytes.length < 24 || readAscii(bytes, 12, 4) !== 'IHDR') return null;
    const width = readUInt32BE(bytes, 16);
    const height = readUInt32BE(bytes, 20);
    if (!width || !height) return null;
    return { format: 'png', width, height };
}

function readWebpDimensions(bytes: Uint8Array): ImageDimensions | null {
    if (bytes.length < 30) return null;
    const chunk = readAscii(bytes, 12, 4);
    if (chunk === 'VP8X') {
        // Extended format: flags (4 bytes), canvas width-1 (3 bytes), canvas height-1 (3 bytes).
        const width = 1 + readUInt24LE(bytes, 24);
        const height = 1 + readUInt24LE(bytes, 27);
        if (!width || !height) return null;
        return { format: 'webp', width, height };
    }
    if (chunk === 'VP8L') {
        if (bytes[20] !== 0x2f) return null;
        const bits =
            ((bytes[21] ?? 0) | ((bytes[22] ?? 0) << 8) | ((bytes[23] ?? 0) << 16) | ((bytes[24] ?? 0) << 24)) >>> 0;
        const width = 1 + (bits & 0x3fff);
        const height = 1 + ((bits >>> 14) & 0x3fff);
        if (!width || !height) return null;
        return { format: 'webp', width, height };
    }
    if (chunk === 'VP8 ') {
        // Lossy frame header: 3-byte frame tag, 3-byte sync code, then 14-bit dimensions.
        if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
        const width = readUInt16LE(bytes, 26) & 0x3fff;
        const height = readUInt16LE(bytes, 28) & 0x3fff;
        if (!width || !height) return null;
        return { format: 'webp', width, height };
    }
    return null;
}

export function readImageDimensions(bytes: Uint8Array): ImageDimensions | null {
    const format = detectImageFormat(bytes);
    if (format === 'png') return readPngDimensions(bytes);
    if (format === 'webp') return readWebpDimensions(bytes);
    return null;
}

export function isImageContentType(contentType: string | null | undefined, format: ImageFormat): boolean {
    if (!contentType) return false;
    const normalized = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
    const expected = format === 'png' ? 'image/png' : 'image/webp';
    return normalized === expected || normalized === 'application/octet-stream';
}

export type ImageExpectation = {
    format: ImageFormat;
    width: number;
    height: number;
    maxBytes?: number;
};

export type ImageValidation =
    | { ok: true; width: number; height: number; format: ImageFormat }
    | { ok: false; reason: string };

export function validateMushafImage(bytes: Uint8Array, expected: ImageExpectation): ImageValidation {
    if (bytes.length === 0) return { ok: false, reason: 'empty-body' };
    if (expected.maxBytes && bytes.length > expected.maxBytes) {
        return { ok: false, reason: `image-too-large:${bytes.length}` };
    }
    const dimensions = readImageDimensions(bytes);
    if (!dimensions) return { ok: false, reason: 'unrecognised-image' };
    if (dimensions.format !== expected.format) {
        return { ok: false, reason: `format-mismatch:${dimensions.format}` };
    }
    if (expected.width > 0 && dimensions.width !== expected.width) {
        return { ok: false, reason: `width-mismatch:${dimensions.width}` };
    }
    if (expected.height > 0 && dimensions.height !== expected.height) {
        return { ok: false, reason: `height-mismatch:${dimensions.height}` };
    }
    return { ok: true, width: dimensions.width, height: dimensions.height, format: dimensions.format };
}
