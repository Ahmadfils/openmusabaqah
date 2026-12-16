export type MushafFormat = 'png' | 'webp';

export type EditionMeta = {
    id: string;
    format: MushafFormat;
    version: string;
    label: string;
    sourceRepo: string;
    attribution: string;
    licenseNote: string;
};

export type PageMeta = {
    /** Mushaf page number, 1..604. */
    page: number;
    /** Surah containing the first ayah on this page. */
    surah: number;
    /** First ayah (within `surah`) on this page. */
    ayahStart: number;
    /** Surah containing the last ayah on this page (differs on boundaries). */
    surahEnd: number;
    /** Last ayah (within `surahEnd`) on this page. */
    ayahEnd: number;
    /** Global ayah index (1..6236) of the first ayah on this page. */
    absoluteStart: number;
    /** Global ayah index (1..6236) of the last ayah on this page. */
    absoluteEnd: number;
    /** Juz numbers touched by this page (1 or 2). */
    juzs: number[];
    /** Hizb numbers touched by this page (1 or 2). */
    hizbs: number[];
    width: number;
    height: number;
    bytes: number;
};

export type SurahMeta = {
    number: number;
    name: string;
    arabicName: string;
    englishName: string;
    ayahCount: number;
    startPage: number;
    endPage: number;
    revelation: string;
};

export type JuzMeta = {
    number: number;
    startPage: number;
    endPage: number;
    surah: number;
    ayah: number;
};

export type HizbMeta = {
    number: number;
    startPage: number;
    endPage: number;
    /** Hizb-quarter numbers (1..240) that make up this hizb. */
    quarters: number[];
};

export type MushafManifest = {
    schema: 1;
    edition: EditionMeta;
    generatedAt: string;
    sources: {
        meta: string;
        images: string;
    };
    counts: {
        pages: number;
        surahs: number;
        juzs: number;
        hizbs: number;
        quarters: number;
        ayahs: number;
    };
    surahs: SurahMeta[];
    juzs: JuzMeta[];
    hizbs: HizbMeta[];
    pages: PageMeta[];
};
