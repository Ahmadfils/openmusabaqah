import 'server-only';

import crypto from 'node:crypto';
import { cookies } from 'next/headers';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const LIVE_STAGE_CODE_LENGTH = 6;

export function generateLiveStageCode(): string {
    let code = '';
    for (let index = 0; index < LIVE_STAGE_CODE_LENGTH; index += 1) {
        code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    }
    return code;
}

export function normalizeLiveStageCode(value: unknown): string {
    return String(value ?? '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
}

export function isLiveStageCode(value: string): boolean {
    return new RegExp(`^[A-Z0-9]{${LIVE_STAGE_CODE_LENGTH}}$`).test(value);
}

export function liveStageCookieName(competitionId: string): string {
    return `om_live_${competitionId}`;
}

function signingSecret(): string {
    const secret = process.env.AUTH_SECRET;
    if (!secret) throw new Error('AUTH_SECRET is required to sign live stage access');
    return secret;
}

/** Static per competition + code, so regenerating the code invalidates old cookies. */
export function liveStageToken(competitionId: string, code: string): string {
    return crypto
        .createHmac('sha256', signingSecret())
        .update(`${competitionId}:${normalizeLiveStageCode(code)}`)
        .digest('base64url');
}

export function isValidLiveStageToken(competitionId: string, code: string, token: string): boolean {
    const expected = Buffer.from(liveStageToken(competitionId, code));
    const provided = Buffer.from(token);
    return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

export function codesMatch(expected: string, provided: string): boolean {
    const a = Buffer.from(normalizeLiveStageCode(expected));
    const b = Buffer.from(normalizeLiveStageCode(provided));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function hasLiveStageAccessCookie(competitionId: string, code: string | null | undefined): Promise<boolean> {
    if (!code) return false;
    const store = await cookies();
    const token = store.get(liveStageCookieName(competitionId))?.value;
    return Boolean(token && isValidLiveStageToken(competitionId, code, token));
}
