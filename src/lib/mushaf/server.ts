import 'server-only';

import { MUSHAF_MANIFEST } from './data/active.generated';
import { PAGE_CHECKSUMS } from './data/checksums.generated';
import { resolveImageProviders, type ImageEdition, type ImageProviderId } from './editions';
import type { PageMeta } from './types';

export function isMushafEnabled(): boolean {
    return process.env.MUSHAF_ENABLED !== 'false';
}

export function getMushafEdition(): ImageEdition {
    return MUSHAF_MANIFEST.edition;
}

export function getMushafManifest() {
    return MUSHAF_MANIFEST;
}

export function getMushafPage(page: number): PageMeta | null {
    if (!Number.isInteger(page) || page < 1 || page > MUSHAF_MANIFEST.counts.pages) return null;
    return MUSHAF_MANIFEST.pages[page - 1] ?? null;
}

export function getPageChecksum(page: number): { sha256: string; bytes: number } | null {
    return PAGE_CHECKSUMS[page] ?? null;
}

export function checksumVerificationEnabled(): boolean {
    return process.env.MUSHAF_VERIFY_CHECKSUM !== 'false';
}

export function storageRepairEnabled(): boolean {
    return process.env.MUSHAF_ALLOW_REPAIR === 'true';
}

export function getStorageBucket(): string {
    return process.env.MUSHAF_STORAGE_BUCKET?.trim() || 'mushaf';
}

export function getSupabaseStorageConfig(): { url: string; key: string; bucket: string } | null {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
    const key = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!url || !key) return null;
    return { url, key, bucket: getStorageBucket() };
}

export function getImageProviders(): { primary: ImageProviderId; fallback: ImageProviderId | null } {
    return resolveImageProviders(
        process.env.MUSHAF_IMAGE_PRIMARY,
        process.env.MUSHAF_IMAGE_FALLBACK,
    );
}

export function mushafHealth() {
    const storage = getSupabaseStorageConfig();
    return {
        enabled: isMushafEnabled(),
        edition: {
            id: MUSHAF_MANIFEST.edition.id,
            version: MUSHAF_MANIFEST.edition.version,
            format: MUSHAF_MANIFEST.edition.format,
            label: MUSHAF_MANIFEST.edition.label,
            generatedAt: MUSHAF_MANIFEST.generatedAt,
        },
        counts: MUSHAF_MANIFEST.counts,
        providers: getImageProviders(),
        storage: {
            configured: Boolean(storage),
            bucket: storage?.bucket ?? getStorageBucket(),
            repairEnabled: storageRepairEnabled(),
        },
        checksumVerification: checksumVerificationEnabled(),
    };
}
