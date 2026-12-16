// Shared client/server validation for participant birthdays in DD/MM/YYYY format.

export const BIRTHDAY_REGEX = /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/(\d{4})$/;

export function isValidBirthday(value: string): boolean {
    const trimmed = value.trim();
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
