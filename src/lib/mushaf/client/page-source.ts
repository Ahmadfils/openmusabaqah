import { validateMushafImage, type ImageExpectation } from '../image-signature';
import { contentTypeForFormat, pageCacheKey } from '../keys';
import type { MushafFormat } from '../types';
import type { MushafCache } from '../cache/store';

export class MushafEditionMismatchError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'MushafEditionMismatchError';
    }
}

export class MushafOfflineError extends Error {
    constructor(message = 'This page is not cached and the server is unreachable') {
        super(message);
        this.name = 'MushafOfflineError';
    }
}

export type PageEdition = {
    id: string;
    version: string;
    format: MushafFormat;
};

export type LoadedMushafPage = {
    blob: Blob;
    source: 'cache' | 'network';
    sha256?: string;
};

async function blobToBytes(blob: Blob): Promise<Uint8Array> {
    return new Uint8Array(await blob.arrayBuffer());
}

function assertValid(bytes: Uint8Array, expectation: ImageExpectation): void {
    const validation = validateMushafImage(bytes, expectation);
    if (!validation.ok) throw new Error(`Invalid Mushaf image: ${validation.reason}`);
}

export async function loadMushafPage(options: {
    page: number;
    edition: PageEdition;
    expectation: ImageExpectation;
    cache: MushafCache;
    signal?: AbortSignal;
    protectedKeys?: Iterable<string>;
    fetchImpl?: typeof fetch;
}): Promise<LoadedMushafPage> {
    const { page, edition, expectation, cache, signal } = options;
    const fetchImpl = options.fetchImpl ?? fetch;
    const key = pageCacheKey(edition.id, edition.version, edition.format, page);

    const cached = await cache.get(key);
    if (cached) {
        try {
            assertValid(await blobToBytes(cached), expectation);
            return { blob: cached, source: 'cache' };
        } catch {
            await cache.remove(key);
        }
    }

    let response: Response;
    try {
        response = await fetchImpl(`/api/mushaf/pages/${page}`, {
            credentials: 'same-origin',
            cache: 'no-store',
            signal,
        });
    } catch (error) {
        if ((error as Error).name === 'AbortError') throw error;
        throw new MushafOfflineError();
    }

    if (!response.ok) {
        const message =
            response.status === 401
                ? 'Your session expired. Sign in again to load Mushaf pages.'
                : `Mushaf page ${page} is unavailable (HTTP ${response.status})`;
        throw new Error(message);
    }

    const remotePage = Number(response.headers.get('x-mushaf-page'));
    const remoteEdition = response.headers.get('x-mushaf-edition');
    const remoteVersion = response.headers.get('x-mushaf-version');
    const remoteFormat = response.headers.get('x-mushaf-format');
    if (remotePage !== page) {
        throw new MushafEditionMismatchError(`Server returned page ${remotePage} instead of ${page}`);
    }
    if (remoteEdition !== edition.id || remoteVersion !== edition.version || remoteFormat !== edition.format) {
        throw new MushafEditionMismatchError(
            `Server returned ${remoteEdition}@${remoteVersion}:${remoteFormat}; expected ${edition.id}@${edition.version}:${edition.format}`,
        );
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    assertValid(bytes, expectation);
    const blob = new Blob([bytes], { type: contentTypeForFormat(edition.format) });

    try {
        await cache.put(
            {
                key,
                page,
                edition: edition.id,
                version: edition.version,
                format: edition.format,
                blob,
            },
            { protectedKeys: options.protectedKeys },
        );
    } catch (error) {
        console.warn('Mushaf page could not be cached:', error);
    }

    return { blob, source: 'network', sha256: response.headers.get('x-mushaf-sha256') ?? undefined };
}

export async function isPageCached(cache: MushafCache, edition: PageEdition, page: number): Promise<boolean> {
    return Boolean(await cache.get(pageCacheKey(edition.id, edition.version, edition.format, page)));
}
