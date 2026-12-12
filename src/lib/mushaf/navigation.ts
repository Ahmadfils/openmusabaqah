import type { MushafManifest, PageMeta } from './types';

export const MUSHAF_PAGE_COUNT = 604;

export function clampPage(page: number): number {
    if (!Number.isFinite(page)) return 1;
    return Math.min(MUSHAF_PAGE_COUNT, Math.max(1, Math.trunc(page)));
}

export function nextPage(page: number): number {
    return clampPage(clampPage(page) + 1);
}

export function previousPage(page: number): number {
    return clampPage(clampPage(page) - 1);
}

export function isPageInRange(page: number): boolean {
    return Number.isInteger(page) && page >= 1 && page <= MUSHAF_PAGE_COUNT;
}

export function pageMeta(manifest: MushafManifest, page: number): PageMeta | null {
    if (!isPageInRange(page)) return null;
    const entry = manifest.pages[page - 1];
    if (entry && entry.page === page) return entry;
    return manifest.pages.find((candidate) => candidate.page === page) ?? null;
}

export function absoluteAyah(manifest: MushafManifest, surah: number, ayah: number): number | null {
    if (!Number.isInteger(surah) || surah < 1 || surah > manifest.surahs.length) return null;
    const meta = manifest.surahs[surah - 1];
    if (!meta || !Number.isInteger(ayah) || ayah < 1 || ayah > meta.ayahCount) return null;
    let offset = 0;
    for (let index = 0; index < surah - 1; index += 1) {
        offset += manifest.surahs[index].ayahCount;
    }
    return offset + ayah;
}

export function pageForAyah(manifest: MushafManifest, surah: number, ayah: number): number | null {
    const absolute = absoluteAyah(manifest, surah, ayah);
    if (absolute === null) return null;
    return pageForAbsolute(manifest, absolute);
}

export function pageForAbsolute(manifest: MushafManifest, absolute: number): number | null {
    if (!Number.isInteger(absolute) || absolute < 1 || absolute > manifest.counts.ayahs) return null;
    let low = 0;
    let high = manifest.pages.length - 1;
    let result = -1;
    while (low <= high) {
        const middle = (low + high) >> 1;
        if (manifest.pages[middle].absoluteStart <= absolute) {
            result = middle;
            low = middle + 1;
        } else {
            high = middle - 1;
        }
    }
    if (result < 0) return null;
    const entry = manifest.pages[result];
    return absolute <= entry.absoluteEnd ? entry.page : null;
}

export function pageForSurah(manifest: MushafManifest, surah: number): number | null {
    if (!Number.isInteger(surah) || surah < 1 || surah > manifest.surahs.length) return null;
    return manifest.surahs[surah - 1]?.startPage ?? null;
}

export function pageForJuz(manifest: MushafManifest, juz: number): number | null {
    if (!Number.isInteger(juz) || juz < 1 || juz > manifest.juzs.length) return null;
    return manifest.juzs[juz - 1]?.startPage ?? null;
}

export function pageForHizb(manifest: MushafManifest, hizb: number): number | null {
    if (!Number.isInteger(hizb) || hizb < 1 || hizb > manifest.hizbs.length) return null;
    return manifest.hizbs[hizb - 1]?.startPage ?? null;
}

export function pagesForRange(
    manifest: MushafManifest,
    surah: number,
    startAyah: number | null,
    endAyah: number | null,
): number[] {
    if (!Number.isInteger(surah) || surah < 1 || surah > manifest.surahs.length) return [];
    const meta = manifest.surahs[surah - 1];
    const start = Math.min(meta.ayahCount, Math.max(1, Math.trunc(startAyah ?? 1)));
    const end = Math.min(meta.ayahCount, Math.max(start, Math.trunc(endAyah ?? start)));
    const first = pageForAyah(manifest, surah, start);
    const last = pageForAyah(manifest, surah, end);
    if (first === null || last === null) return [];
    const pages: number[] = [];
    for (let page = first; page <= last; page += 1) pages.push(page);
    return pages;
}

export type QuestionReference = {
    surahNumber: number;
    startAyah?: number | null;
    endAyah?: number | null;
};

export function resolveQuestionPage(manifest: MushafManifest, question: QuestionReference): number | null {
    return pageForAyah(manifest, question.surahNumber, Math.trunc(question.startAyah ?? 1));
}

export function resolveQuestionPages(manifest: MushafManifest, question: QuestionReference): number[] {
    return pagesForRange(manifest, question.surahNumber, question.startAyah ?? null, question.endAyah ?? null);
}

export function surahName(manifest: MushafManifest, surah: number): string {
    if (!Number.isInteger(surah) || surah < 1 || surah > manifest.surahs.length) return `Surah ${surah}`;
    return manifest.surahs[surah - 1]?.englishName || manifest.surahs[surah - 1]?.name || `Surah ${surah}`;
}
