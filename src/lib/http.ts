import { NextResponse } from 'next/server';
import { countryCodeFor } from '@/lib/countries';
import {
    MAX_COUNTRY_LENGTH,
    MAX_EMAIL_LENGTH,
    MAX_PASSWORD_LENGTH,
    MAX_PHONE_LENGTH,
    MAX_USERNAME_LENGTH,
    MIN_PASSWORD_LENGTH,
    MIN_USERNAME_LENGTH,
    PHONE_COUNTRY_REQUIRED_MESSAGE,
    validateEmailAddress,
    validatePhone,
} from '@/lib/validation';

export class HttpError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export async function handleRoute(handler: () => Promise<Response>): Promise<Response> {
    try {
        return await handler();
    } catch (error) {
        if (error instanceof HttpError) {
            return NextResponse.json({ error: error.message }, { status: error.status });
        }
        console.error('Unhandled API error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T> {
    try {
        return (await request.json()) as T;
    } catch {
        throw new HttpError(400, 'Invalid JSON body');
    }
}

export function requiredString(
    value: unknown,
    field: string,
    options: { min?: number; max?: number } = {},
): string {
    if (typeof value !== 'string' || !value.trim()) {
        throw new HttpError(400, `${field} is required`);
    }
    const trimmed = value.trim();
    if (options.min && trimmed.length < options.min) {
        throw new HttpError(400, `${field} must be at least ${options.min} characters`);
    }
    if (options.max && trimmed.length > options.max) {
        throw new HttpError(400, `${field} must be at most ${options.max} characters`);
    }
    return trimmed;
}

export function optionalString(
    value: unknown,
    field: string,
    options: { max?: number } = {},
): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') throw new HttpError(400, `${field} must be a string`);
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (options.max && trimmed.length > options.max) {
        throw new HttpError(400, `${field} must be at most ${options.max} characters`);
    }
    return trimmed;
}

export function optionalInt(
    value: unknown,
    field: string,
    options: { min?: number; max?: number } = {},
): number | null {
    if (value === undefined || value === null || value === '') return null;
    const parsed = Number(value);
    if (!Number.isInteger(parsed)) throw new HttpError(400, `${field} must be an integer`);
    if (options.min !== undefined && parsed < options.min) {
        throw new HttpError(400, `${field} must be at least ${options.min}`);
    }
    if (options.max !== undefined && parsed > options.max) {
        throw new HttpError(400, `${field} must be at most ${options.max}`);
    }
    return parsed;
}

export function requiredInt(
    value: unknown,
    field: string,
    options: { min?: number; max?: number } = {},
): number {
    const parsed = optionalInt(value, field, options);
    if (parsed === null) throw new HttpError(400, `${field} is required`);
    return parsed;
}

export function optionalFloat(
    value: unknown,
    field: string,
    options: { min?: number; max?: number } = {},
): number | null {
    if (value === undefined || value === null || value === '') return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) throw new HttpError(400, `${field} must be a number`);
    if (options.min !== undefined && parsed < options.min) {
        throw new HttpError(400, `${field} must be at least ${options.min}`);
    }
    if (options.max !== undefined && parsed > options.max) {
        throw new HttpError(400, `${field} must be at most ${options.max}`);
    }
    return parsed;
}

export function normalizeEmail(value: unknown, field = 'email'): string {
    const email = requiredString(value, field, { max: MAX_EMAIL_LENGTH }).toLowerCase();
    const error = validateEmailAddress(email);
    if (error) throw new HttpError(400, error);
    return email;
}

export function optionalEmail(value: unknown, field = 'email'): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') throw new HttpError(400, `${field} must be a string`);
    const email = value.trim().toLowerCase();
    if (!email) return null;
    if (email.length > MAX_EMAIL_LENGTH) {
        throw new HttpError(400, `${field} must be at most ${MAX_EMAIL_LENGTH} characters`);
    }
    const error = validateEmailAddress(email);
    if (error) throw new HttpError(400, error);
    return email;
}

export function requiredCountry(value: unknown, field = 'country'): string {
    const country = requiredString(value, field, { min: 2, max: MAX_COUNTRY_LENGTH });
    if (!countryCodeFor(country)) throw new HttpError(400, 'Select a valid country');
    return country;
}

export function optionalCountry(value: unknown, field = 'country'): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') throw new HttpError(400, `${field} must be a string`);
    const country = value.trim();
    if (!country) return null;
    if (country.length > MAX_COUNTRY_LENGTH) {
        throw new HttpError(400, `${field} must be at most ${MAX_COUNTRY_LENGTH} characters`);
    }
    if (!countryCodeFor(country)) throw new HttpError(400, 'Select a valid country');
    return country;
}

export function optionalPhone(value: unknown, field = 'phone', country?: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') throw new HttpError(400, `${field} must be a string`);
    const phone = value.trim();
    if (!phone) return null;
    if (phone.length > MAX_PHONE_LENGTH) {
        throw new HttpError(400, `${field} must be at most ${MAX_PHONE_LENGTH} characters`);
    }
    const countryValue = typeof country === 'string' ? country.trim() : '';
    if (!countryValue) throw new HttpError(400, PHONE_COUNTRY_REQUIRED_MESSAGE);
    const countryCode = countryCodeFor(countryValue);
    if (!countryCode) throw new HttpError(400, 'Select a valid country before entering a phone number');
    const error = validatePhone(phone, countryCode);
    if (error) throw new HttpError(400, error);
    return phone;
}

export function requestIp(request: Request): string {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) {
        const first = forwarded.split(',')[0]?.trim();
        if (first) return first;
    }
    return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function normalizeUsername(value: unknown): string {
    const username = requiredString(value, 'username', { min: MIN_USERNAME_LENGTH, max: MAX_USERNAME_LENGTH }).toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(username)) {
        throw new HttpError(400, 'username may only contain letters, numbers, dots, underscores and dashes');
    }
    return username;
}

export function validatePassword(value: unknown): string {
    return requiredString(value, 'password', { min: MIN_PASSWORD_LENGTH, max: MAX_PASSWORD_LENGTH });
}

export function slugify(value: string): string {
    return value
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'competition';
}
