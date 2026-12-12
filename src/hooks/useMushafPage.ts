'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { ImageExpectation } from '@/lib/mushaf/image-signature';
import { getMushafCache } from '@/lib/mushaf/cache/store';
import {
    MushafOfflineError,
    loadMushafPage,
    type PageEdition,
} from '@/lib/mushaf/client/page-source';

export type MushafPageState = {
    status: 'idle' | 'loading' | 'ready' | 'error';
    url: string | null;
    source: 'cache' | 'network' | null;
    error: string | null;
    offline: boolean;
};

const INITIAL: MushafPageState = {
    status: 'idle',
    url: null,
    source: null,
    error: null,
    offline: false,
};

export function useMushafPage(options: {
    page: number;
    edition: PageEdition;
    expectation: ImageExpectation;
    enabled?: boolean;
    protectedKeys?: string[];
}): MushafPageState & { reload: () => void } {
    const { page, edition, expectation, enabled = true } = options;
    const [state, setState] = useState<MushafPageState>(INITIAL);
    const [attempt, setAttempt] = useState(0);
    const urlRef = useRef<string | null>(null);
    const protectedRef = useRef<string[]>([]);

    useEffect(() => {
        protectedRef.current = options.protectedKeys ?? [];
    }, [options.protectedKeys]);

    const editionId = edition.id;
    const editionVersion = edition.version;
    const editionFormat = edition.format;
    const expectedFormat = expectation.format;
    const expectedWidth = expectation.width;
    const expectedHeight = expectation.height;

    useEffect(() => {
        if (!enabled) return;

        let cancelled = false;
        const controller = new AbortController();

        loadMushafPage({
            page,
            edition: { id: editionId, version: editionVersion, format: editionFormat },
            expectation: { format: expectedFormat, width: expectedWidth, height: expectedHeight },
            cache: getMushafCache(),
            signal: controller.signal,
            protectedKeys: protectedRef.current,
        })
            .then((result) => {
                if (cancelled) return;
                if (urlRef.current) URL.revokeObjectURL(urlRef.current);
                const url = URL.createObjectURL(result.blob);
                urlRef.current = url;
                setState({
                    status: 'ready',
                    url,
                    source: result.source,
                    error: null,
                    offline: false,
                });
            })
            .catch((error: unknown) => {
                if (cancelled || (error as Error).name === 'AbortError') return;
                setState({
                    status: 'error',
                    url: null,
                    source: null,
                    error: error instanceof Error ? error.message : 'Unable to load this page',
                    offline: error instanceof MushafOfflineError,
                });
            });

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [page, editionId, editionVersion, editionFormat, expectedFormat, expectedWidth, expectedHeight, enabled, attempt]);

    useEffect(() => {
        return () => {
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
            urlRef.current = null;
        };
    }, []);

    const reload = useCallback(() => setAttempt((value) => value + 1), []);
    return { ...state, reload };
}
