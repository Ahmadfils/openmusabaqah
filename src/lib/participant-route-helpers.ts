import 'server-only';

import { HttpError, optionalString, requiredString } from '@/lib/http';
import { isValidBirthday, normalizeBirthday } from '@/lib/birthday';
import {
    parsePhotoDataUrl,
    removeParticipantPhoto,
    storeParticipantPhoto,
    type ParsedPhoto,
} from '@/lib/participant-photo';

export function parseRequiredBirthday(value: unknown): string {
    const birthday = normalizeBirthday(requiredString(value, 'birthday', { max: 20 }));
    if (!isValidBirthday(birthday)) throw new HttpError(400, 'birthday must use DD/MM/YYYY format');
    return birthday;
}

export function parseOptionalBirthday(value: unknown): string | null {
    if (value === undefined || value === null || value === '') return null;
    const raw = optionalString(value, 'birthday', { max: 20 });
    if (!raw) return null;
    const birthday = normalizeBirthday(raw);
    if (!isValidBirthday(birthday)) throw new HttpError(400, 'birthday must use DD/MM/YYYY format');
    return birthday;
}

export function parseOptionalPhoto(value: unknown): ParsedPhoto | null {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string') throw new HttpError(400, 'photo must be a data URL');
    return parsePhotoDataUrl(value);
}

export async function applyParticipantPhotoChange(params: {
    competitionId: string;
    participantId: string;
    existingKey?: string | null;
    photo?: ParsedPhoto | null;
    removePhoto?: boolean;
}): Promise<{ photoKey: string | null; photoUpdatedAt: Date | null } | null> {
    if (params.photo) {
        const key = await storeParticipantPhoto(params.competitionId, params.participantId, params.photo);
        if (!key) return null;
        if (params.existingKey && params.existingKey !== key) await removeParticipantPhoto(params.existingKey);
        return { photoKey: key, photoUpdatedAt: new Date() };
    }
    if (params.removePhoto && params.existingKey) {
        await removeParticipantPhoto(params.existingKey);
        return { photoKey: null, photoUpdatedAt: null };
    }
    if (params.removePhoto) {
        return { photoKey: null, photoUpdatedAt: null };
    }
    return null;
}
