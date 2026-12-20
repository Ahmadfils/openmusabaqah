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
export const MAX_PHONE_LENGTH = 16;

export const PHONE_PREFIX = '+257';
export const PHONE_PLACEHOLDER = '+257 69 35 23 15';
export const PHONE_PATTERN = '\\+257 [1-9][0-9] [0-9]{2} [0-9]{2} [0-9]{2}';
export const PHONE_ERROR_MESSAGE = `Phone must use the format ${PHONE_PLACEHOLDER}`;

const PHONE_REGEX = new RegExp(`^${PHONE_PATTERN}$`);

export function phoneDigits(value: string): string {
    let digits = String(value ?? '').replace(/\D/g, '');
    if (digits.startsWith('257')) digits = digits.slice(3);
    digits = digits.replace(/^0+/, '');
    return digits.slice(0, 8);
}

export function formatPhoneInput(value: string): string {
    const raw = String(value ?? '');
    if (!raw.trim()) return '';
    const digits = phoneDigits(raw);
    if (!digits) return '';
    const groups = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 6), digits.slice(6, 8)].filter(Boolean);
    return `${PHONE_PREFIX} ${groups.join(' ')}`;
}

export function isValidPhone(value: string): boolean {
    return PHONE_REGEX.test(String(value ?? '').trim());
}

export function validatePhone(value: string): string | null {
    const phone = String(value ?? '').trim();
    if (!phone) return 'Phone is required';
    return isValidPhone(phone) ? null : PHONE_ERROR_MESSAGE;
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
