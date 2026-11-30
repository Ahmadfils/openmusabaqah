import 'server-only';

import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, type Locale } from './config';
import { getDictionary } from './dictionaries';

function fromAcceptLanguage(value: string | null): Locale | null {
    if (!value) return null;
    const tags = value
        .split(',')
        .map((part) => part.trim().split(';')[0]?.toLowerCase())
        .filter(Boolean);

    for (const tag of tags) {
        if (tag.startsWith('fr')) return 'fr';
        if (tag.startsWith('rn') || tag.startsWith('run')) return 'rn';
        if (tag.startsWith('sw')) return 'sw';
        if (tag.startsWith('en')) return 'en';
    }
    return null;
}

export const getLocale = cache(async (): Promise<Locale> => {
    const cookieStore = await cookies();
    const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;
    if (isLocale(cookieLocale)) return cookieLocale;

    const headerStore = await headers();
    return fromAcceptLanguage(headerStore.get('accept-language')) ?? DEFAULT_LOCALE;
});

export async function getI18n() {
    const locale = await getLocale();
    return { locale, dict: getDictionary(locale) };
}
