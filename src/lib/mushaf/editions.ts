import type { MushafFormat } from './types';

/** The image set is immutable at this commit. Never point production at a moving branch. */
export const MUSHAF_IMAGE_COMMIT = 'cca352724b9f29e326e077ce142172ddd9006368';

export type ImageEdition = {
    id: string;
    format: MushafFormat;
    version: string;
    label: string;
    sourceRepo: string;
    attribution: string;
    licenseNote: string;
};

const ATTRIBUTION =
    'Pages packaged by Miftah Fentaw (MIT); original high-resolution pages from Quran-PNG (GovarJabbar) generated with quran.com-images; Mushaf pages and fonts originate from the King Fahd Glorious Quran Printing Complex (KFGQPC).';
const LICENSE_NOTE =
    'The packaging repository is MIT-licensed. KFGQPC retains rights to the printed Mushaf pages and fonts; that licence does not grant redistribution rights. Attribute the source, do not modify or resell the pages, and obtain legal confirmation before commercial use.';

export const MUSHAF_EDITIONS: Record<string, ImageEdition> = {
    'madinah-compact': {
        id: 'madinah-compact',
        format: 'png',
        version: MUSHAF_IMAGE_COMMIT,
        label: 'Madinah Mushaf (compact PNG)',
        sourceRepo: 'https://github.com/Miftah-Fentaw/Quran-Images',
        attribution: ATTRIBUTION,
        licenseNote: LICENSE_NOTE,
    },
    'madinah-ink': {
        id: 'madinah-ink',
        format: 'webp',
        version: MUSHAF_IMAGE_COMMIT,
        label: 'Madinah Mushaf (ink WebP)',
        sourceRepo: 'https://github.com/Miftah-Fentaw/Quran-Images',
        attribution: ATTRIBUTION,
        licenseNote: LICENSE_NOTE,
    },
};

export function getImageEdition(id: string | undefined | null): ImageEdition {
    if (id && MUSHAF_EDITIONS[id]) return MUSHAF_EDITIONS[id];
    return MUSHAF_EDITIONS['madinah-compact'];
}

export type ImageProviderId = 'jsdelivr' | 'raw-github';

export const IMAGE_PROVIDER_LABELS: Record<ImageProviderId, string> = {
    jsdelivr: 'jsDelivr',
    'raw-github': 'GitHub raw',
};

export function isImageProviderId(value: string | undefined | null): value is ImageProviderId {
    return value === 'jsdelivr' || value === 'raw-github';
}

/**
 * PNG files are unpadded (`png/7.png`); WebP files are three-digit and 1-based
 * (`webp/007.webp`). `webp/000.webp` is a decorative plate, never page 1.
 */
export function buildImageUrl(provider: ImageProviderId, edition: ImageEdition, page: number): string {
    if (!Number.isInteger(page) || page < 1 || page > 604) {
        throw new Error(`Invalid Mushaf page: ${page}`);
    }
    const file =
        edition.format === 'png'
            ? `png/${page}.png`
            : `webp/${String(page).padStart(3, '0')}.webp`;

    if (provider === 'jsdelivr') {
        return `https://cdn.jsdelivr.net/gh/Miftah-Fentaw/Quran-Images@${edition.version}/${file}`;
    }
    return `https://raw.githubusercontent.com/Miftah-Fentaw/Quran-Images/${edition.version}/${file}`;
}

export function resolveImageProviders(
    primary: string | undefined | null,
    fallback: string | undefined | null,
): { primary: ImageProviderId; fallback: ImageProviderId | null } {
    const primaryId: ImageProviderId = isImageProviderId(primary) ? primary : 'jsdelivr';
    const fallbackId: ImageProviderId | null = isImageProviderId(fallback) ? fallback : 'raw-github';
    return {
        primary: primaryId,
        fallback: fallbackId && fallbackId !== primaryId ? fallbackId : null,
    };
}
