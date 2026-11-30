'use client';

import { ChevronDown, Globe2 } from 'lucide-react';
import { LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config';
import { useI18n } from '@/i18n/client';

export default function LanguageSwitcher({ className = '' }: { className?: string }) {
    const { locale, dict, setLocale } = useI18n();

    return (
        <label className={`relative inline-flex items-center ${className}`}>
            <Globe2 size={14} className="pointer-events-none absolute left-2.5 text-turquoise-400" />
            <select
                aria-label={dict.common.language}
                value={locale}
                onChange={(event) => setLocale(event.target.value as Locale)}
                className="min-w-[7.5rem] cursor-pointer appearance-none rounded-lg border border-white/10 bg-white/5 py-1.5 pl-7 pr-6 text-xs font-semibold text-turquoise-200 outline-none transition hover:bg-white/10 focus:border-gold-500/60"
            >
                {LOCALES.map((code) => (
                    <option key={code} value={code} className="bg-[#042f2e] text-white">
                        {LOCALE_LABELS[code]}
                    </option>
                ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-2 text-turquoise-400" />
        </label>
    );
}
