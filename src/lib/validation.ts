import {
    AsYouType,
    Metadata,
    getCountryCallingCode,
    isSupportedCountry,
    parsePhoneNumberFromString,
} from 'libphonenumber-js';
import type { CountryCode } from 'libphonenumber-js';

export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 32;
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_EMAIL_LENGTH = 200;
export const MAX_NAME_LENGTH = 120;
export const MAX_ORGANIZATION_NAME_LENGTH = 120;
export const MAX_DISPLAY_NAME_LENGTH = 120;
export const MAX_COUNTRY_LENGTH = 80;
export const MAX_CITY_LENGTH = 80;
export const MAX_ADDRESS_LENGTH = 200;
export const MAX_IDENTIFIER_LENGTH = 80;
export const MAX_SURAH_NAME_LENGTH = 80;
export const MAX_TOKEN_LENGTH = 200;
export const MAX_PHONE_LENGTH = 24;
export const PHONE_COUNTRY_REQUIRED_MESSAGE = 'Select a country before entering a phone number';

const phoneMetadata = new Metadata();
const maxNationalDigitsCache = new Map<CountryCode, number>();

function supportedCountry(countryCode: string | null | undefined): CountryCode | null {
    const code = String(countryCode ?? '').trim().toUpperCase();
    if (!code || !isSupportedCountry(code as CountryCode)) return null;
    return code as CountryCode;
}

export function maxNationalDigits(countryCode: string | null | undefined): number | null {
    const code = supportedCountry(countryCode);
    if (!code) return null;
    const cached = maxNationalDigitsCache.get(code);
    if (cached !== undefined) return cached;
    try {
        phoneMetadata.selectNumberingPlan(code);
        const lengths = phoneMetadata.numberingPlan?.possibleLengths?.() ?? [];
        const max = lengths.length ? Math.max(...lengths) : null;
        if (max && Number.isFinite(max)) {
            maxNationalDigitsCache.set(code, max);
            return max;
        }
    } catch {
        return null;
    }
    return null;
}

export function supportsPhoneCountry(countryCode: string | null | undefined): boolean {
    return supportedCountry(countryCode) !== null;
}

export function phonePlaceholder(countryCode: string | null | undefined): string {
    const code = supportedCountry(countryCode);
    if (!code) return 'Select a country first';
    if (code === 'BI') return '+257 69 35 23 15';
    try {
        return `+${getCountryCallingCode(code)} ...`;
    } catch {
        return 'Phone number';
    }
}

export function formatPhoneInput(value: string, countryCode?: string | null): string {
    const raw = String(value ?? '');
    const code = supportedCountry(countryCode);
    if (!code) return '';
    if (!raw.trim()) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';

    const callingCode = getCountryCallingCode(code);
    const maxDigits = maxNationalDigits(code);
    let national: string;
    if (raw.trim().startsWith('+')) {
        if (!digits.startsWith(callingCode)) return '';
        national = digits.slice(callingCode.length);
    } else {
        const maybeInternational = digits.startsWith(callingCode)
            ? parsePhoneNumberFromString(`+${digits}`)
            : undefined;
        if (maybeInternational && maybeInternational.isValid() && maybeInternational.country === code) {
            national = digits.slice(callingCode.length);
        } else {
            national = digits.replace(/^0+/, '');
            if (!national) return '';
        }
    }
    if (maxDigits !== null) national = national.slice(0, maxDigits);
    if (!national) return `+${callingCode}`;
    return new AsYouType(code).input(`+${callingCode}${national}`);
}

export function validatePhone(value: string, countryCode: string | null | undefined): string | null {
    const phone = String(value ?? '').trim();
    if (!phone) return 'Phone is required';
    if (!String(countryCode ?? '').trim()) return PHONE_COUNTRY_REQUIRED_MESSAGE;
    const code = supportedCountry(countryCode);
    if (!code) return 'Phone numbers are not supported for the selected country';

    const parsed = parsePhoneNumberFromString(phone);
    if (!parsed || !parsed.isValid() || parsed.ext) {
        return `Enter a valid phone number for the selected country (format: ${phonePlaceholder(code)})`;
    }
    if (parsed.country !== code) {
        return 'Phone number does not match the selected country';
    }
    const canonical = parsed.formatInternational();
    if (phone !== canonical) {
        return `Phone must use the format ${canonical}`;
    }
    return null;
}

export function isValidPhone(value: string, countryCode?: string | null): boolean {
    return validatePhone(value, countryCode) === null;
}

const EMAIL_REGEX = /^(?=.{3,200}$)(?=.{1,64}@)(?!.*\.\.)[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,59})$/i;

const DISPOSABLE_EMAIL_DOMAINS = new Set([
    '10minutemail.com',
    '20minutemail.com',
    '33mail.com',
    'burnermail.io',
    'discard.email',
    'dispostable.com',
    'dropmail.me',
    'e4ward.com',
    'emailfake.com',
    'emailondeck.com',
    'fakeinbox.com',
    'generator.email',
    'getnada.com',
    'grr.la',
    'guerrillamail.biz',
    'guerrillamail.com',
    'guerrillamail.de',
    'guerrillamail.info',
    'guerrillamail.net',
    'guerrillamail.org',
    'inboxkitten.com',
    'mail.tm',
    'mailcatch.com',
    'maildrop.cc',
    'mailinator.com',
    'mailinator.net',
    'mailinator.org',
    'mailnesia.com',
    'mailnull.com',
    'mintemail.com',
    'moakt.com',
    'mohmal.com',
    'mytemp.email',
    'nada.email',
    'sharklasers.com',
    'spam4.me',
    'spamgourmet.com',
    'temp-mail.io',
    'temp-mail.org',
    'tempmail.com',
    'tempmail.org',
    'tempr.email',
    'throwawaymail.com',
    'trashmail.com',
    'trashmail.net',
    'trashmail.org',
    'yopmail.com',
    'yopmail.fr',
    'yopmail.net',
]);

const RESERVED_EMAIL_DOMAINS = new Set(['example.com', 'example.net', 'example.org', 'example.edu']);
const RESERVED_EMAIL_TLDS = new Set(['example', 'internal', 'invalid', 'local', 'localhost', 'test']);

export function isDisposableEmailDomain(domain: string): boolean {
    const normalized = String(domain ?? '').trim().toLowerCase().replace(/\.+$/, '');
    if (!normalized) return true;
    if (RESERVED_EMAIL_DOMAINS.has(normalized)) return true;
    const tld = normalized.slice(normalized.lastIndexOf('.') + 1);
    if (RESERVED_EMAIL_TLDS.has(tld)) return true;
    for (const blocked of DISPOSABLE_EMAIL_DOMAINS) {
        if (normalized === blocked || normalized.endsWith(`.${blocked}`)) return true;
    }
    return false;
}

export function isValidEmail(value: string): boolean {
    return EMAIL_REGEX.test(String(value ?? '').trim());
}

export function validateEmailAddress(value: string): string | null {
    const email = String(value ?? '').trim().toLowerCase();
    if (!email) return 'Email is required';
    if (email.length > MAX_EMAIL_LENGTH) return `Email must be at most ${MAX_EMAIL_LENGTH} characters`;
    if (!EMAIL_REGEX.test(email)) return 'Enter a valid email address';
    const domain = email.slice(email.lastIndexOf('@') + 1);
    if (isDisposableEmailDomain(domain)) return 'Temporary or disposable email addresses are not allowed';
    return null;
}

export function isValidRealEmail(value: string): boolean {
    return validateEmailAddress(value) === null;
}
