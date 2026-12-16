import 'server-only';

import { randomUUID } from 'node:crypto';

import { HttpError } from '@/lib/http';
import { deletePhotoObject, isPhotoStorageConfigured, putPhotoObject } from '@/lib/photo-storage';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const DATA_URL_REGEX = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/;

const EXTENSIONS: Record<string, string> = {
    jpeg: 'jpg',
    png: 'png',
    webp: 'webp',
};

export type ParsedPhoto = { bytes: Uint8Array; contentType: string; extension: string };

export function parsePhotoDataUrl(value: string): ParsedPhoto {
    const match = DATA_URL_REGEX.exec(value.trim());
    if (!match) {
        throw new HttpError(400, 'Photo must be a compressed JPEG, PNG or WebP image');
    }
    const subtype = match[1];
    const bytes = new Uint8Array(Buffer.from(match[2].replace(/\s+/g, ''), 'base64'));
    if (bytes.byteLength === 0) throw new HttpError(400, 'Photo is empty');
    if (bytes.byteLength > MAX_PHOTO_BYTES) {
        throw new HttpError(400, 'Photo is too large (maximum 2 MB after compression)');
    }
    return {
        bytes,
        contentType: `image/${subtype}`,
        extension: EXTENSIONS[subtype] ?? 'jpg',
    };
}

/** Uploads a compressed participant photo. Storage being unconfigured never blocks registration. */
export async function storeParticipantPhoto(
    competitionId: string,
    participantId: string,
    photo: ParsedPhoto,
): Promise<string | null> {
    if (!isPhotoStorageConfigured()) return null;
    const key = `${competitionId}/${participantId}/${randomUUID()}.${photo.extension}`;
    const ok = await putPhotoObject(key, photo.bytes, photo.contentType);
    return ok ? key : null;
}

export async function removeParticipantPhoto(key: string | null | undefined): Promise<void> {
    if (!key) return;
    await deletePhotoObject(key);
}

export function photoContentType(key: string): string {
    const extension = key.split('.').pop()?.toLowerCase();
    if (extension === 'png') return 'image/png';
    if (extension === 'webp') return 'image/webp';
    return 'image/jpeg';
}
