// Shared client/server validation for participant birthdays in DD/MM/YYYY format.

export const BIRTHDAY_REGEX = /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/(\d{4})$/;

/** Formats partial digit input as DD/MM/YYYY while typing (slashes are inserted automatically). */
export function formatBirthdayInput(value: string): string {
    const digits = value.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Accepts DD/MM/YYYY or bare DDMMYYYY (and dash/dot separators) and returns DD/MM/YYYY when possible. */
export function normalizeBirthday(value: string): string {
    const trimmed = value.trim();
    if (BIRTHDAY_REGEX.test(trimmed)) return trimmed;
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 8) {
        return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    }
    return trimmed;
}

export function isValidBirthday(value: string): boolean {
    const trimmed = normalizeBirthday(value);
    if (!BIRTHDAY_REGEX.test(trimmed)) return false;
    const [dayPart, monthPart, yearPart] = trimmed.split('/');
    const day = Number(dayPart);
    const month = Number(monthPart);
    const year = Number(yearPart);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        return false;
    }
    const today = new Date();
    const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    return date.getTime() <= todayUtc && year >= 1900;
}
