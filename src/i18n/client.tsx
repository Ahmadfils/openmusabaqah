'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, LOCALE_TAGS, type Locale } from './config';
import type { Dictionary } from './types';

type I18nValue = {
    locale: Locale;
    dict: Dictionary;
    setLocale: (locale: Locale) => void;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
    locale,
    dict,
    children,
}: {
    locale: Locale;
    dict: Dictionary;
    children: ReactNode;
}) {
    const router = useRouter();
    const value = useMemo<I18nValue>(
        () => ({
            locale,
            dict,
            setLocale(next: Locale) {
                document.cookie = `${LOCALE_COOKIE}=${next};path=/;max-age=31536000;samesite=lax`;
                document.documentElement.lang = LOCALE_TAGS[next];
                document.documentElement.dir = 'ltr';
                router.refresh();
            },
        }),
        [locale, dict, router],
    );

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
    const value = useContext(I18nContext);
    if (!value) throw new Error('useI18n must be used inside I18nProvider');
    return value;
}
