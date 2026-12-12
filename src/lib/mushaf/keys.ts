import type { MushafFormat } from './types';

export function padPage(page: number): string {
    return String(page).padStart(3, '0');
}

/** Canonical IndexedDB/memory cache key. Edition, version and format are part of identity. */
export function pageCacheKey(edition: string, version: string, format: MushafFormat, page: number): string {
    return `${edition}@${version}:${format}:p${padPage(page)}`;
}

export type ParsedPageCacheKey = {
    edition: string;
    version: string;
    format: MushafFormat;
    page: number;
};

export function parsePageCacheKey(key: string): ParsedPageCacheKey | null {
    const at = key.indexOf('@');
    if (at <= 0) return null;
    const edition = key.slice(0, at);
    const rest = key.slice(at + 1);
    const parts = rest.split(':');
    if (parts.length !== 3) return null;
    const [version, format, pagePart] = parts;
    if (!version || (format !== 'png' && format !== 'webp')) return null;
    const match = /^p(\d{3})$/.exec(pagePart);
    if (!match) return null;
    const page = Number(match[1]);
    if (!Number.isInteger(page) || page < 1) return null;
    return { edition, version, format, page };
}

/** Path inside the private Supabase Storage bucket. */
export function storageObjectPath(edition: string, version: string, format: MushafFormat, page: number): string {
    return `${edition}/${version}/${format}/p${padPage(page)}.${format}`;
}

export function contentTypeForFormat(format: MushafFormat): 'image/png' | 'image/webp' {
    return format === 'png' ? 'image/png' : 'image/webp';
}
