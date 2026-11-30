import { DEFAULT_LOCALE, type Locale } from './config';
import { en } from './en';
import { fr } from './fr';
import { rn } from './rn';
import { sw } from './sw';
import type { Dictionary } from './types';

const dictionaries: Record<Locale, Dictionary> = { en, fr, rn, sw };

export function getDictionary(locale: Locale | null | undefined): Dictionary {
    return dictionaries[locale ?? DEFAULT_LOCALE] ?? dictionaries[DEFAULT_LOCALE];
}
