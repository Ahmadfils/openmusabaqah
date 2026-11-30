export const LOCALES = ['en', 'fr', 'rn', 'sw'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'om_locale';

export const LOCALE_LABELS: Record<Locale, string> = {
    en: 'English',
    fr: 'Français',
    rn: 'Ikirundi',
    sw: 'Kiswahili',
};

export const LOCALE_TAGS: Record<Locale, string> = {
    en: 'en',
    fr: 'fr',
    rn: 'rn-BI',
    sw: 'sw',
};

export const OG_LOCALES: Record<Locale, string> = {
    en: 'en_US',
    fr: 'fr_FR',
    rn: 'rn_BI',
    sw: 'sw_KE',
};

export function isLocale(value: unknown): value is Locale {
    return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
