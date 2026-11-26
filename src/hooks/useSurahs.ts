'use client';

import { useEffect, useState } from 'react';

export type Surah = { surahName: string; surahNameArabic: string; totalAyah: number };

let cached: Surah[] | null = null;
let pending: Promise<Surah[]> | null = null;

export function loadSurahs(): Promise<Surah[]> {
    if (cached) return Promise.resolve(cached);
    if (!pending) {
        pending = fetch('https://quranapi.pages.dev/api/surah.json')
            .then(async (response) => (response.ok ? ((await response.json()) as Surah[]) : []))
            .then((data) => {
                if (Array.isArray(data) && data.length > 0) {
                    cached = data;
                    return data;
                }
                return [];
            })
            .catch(() => [])
            .finally(() => {
                pending = null;
            });
    }
    return pending;
}

export function useSurahs() {
    const [surahs, setSurahs] = useState<Surah[]>(cached ?? []);
    const [loading, setLoading] = useState(!cached);

    useEffect(() => {
        if (cached) return;
        let cancelled = false;
        loadSurahs().then((data) => {
            if (cancelled) return;
            setSurahs(data);
            setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    return { surahs, loading };
}
