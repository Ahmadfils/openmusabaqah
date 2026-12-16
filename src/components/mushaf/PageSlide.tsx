'use client';

import { useEffect, useRef } from 'react';
import { AlertCircle, Loader2, RefreshCw, WifiOff } from 'lucide-react';

import { useMushafPage } from '@/hooks/useMushafPage';
import type { ImageExpectation } from '@/lib/mushaf/image-signature';
import type { PageEdition } from '@/lib/mushaf/client/page-source';
import type { PageMeta } from '@/lib/mushaf/types';

export default function PageSlide({
    page,
    meta,
    edition,
    active,
    mounted,
    zoom,
    protectedKeys,
    onSourceChange,
}: {
    page: number;
    meta: PageMeta;
    edition: PageEdition;
    active: boolean;
    mounted: boolean;
    zoom: number;
    protectedKeys: string[];
    onSourceChange?: (source: 'cache' | 'network' | null) => void;
}) {
    const expectation: ImageExpectation = {
        format: edition.format,
        width: meta.width,
        height: meta.height,
        maxBytes: 8 * 1024 * 1024,
    };
    const state = useMushafPage({
        page,
        edition,
        expectation,
        enabled: mounted,
        protectedKeys,
    });
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = scrollRef.current;
        if (!el || !active) return;
        el.scrollTop = 0;
        el.scrollLeft = 0;
    }, [zoom, active]);

    useEffect(() => {
        if (!active) return;
        onSourceChange?.(state.source);
    }, [active, state.source, onSourceChange]);

    return (
        <div
            className="flex h-full w-full shrink-0 snap-center items-center justify-center px-2 py-2 sm:px-4"
            style={{ flex: '0 0 100%' }}
            aria-label={`Mushaf page ${page}`}
            aria-current={active ? 'page' : undefined}
        >
            {!mounted ? (
                <div className="flex h-full w-full items-center justify-center rounded-xl border border-white/5 bg-white/[0.02]">
                    <span className="text-xs font-bold uppercase tracking-widest text-turquoise-700">
                        Page {page}
                    </span>
                </div>
            ) : state.status === 'error' ? (
                <div className="mx-auto flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-gold-500/20 bg-turquoise-950/80 p-6 text-center">
                    {state.offline ? (
                        <WifiOff size={22} className="text-gold-400" />
                    ) : (
                        <AlertCircle size={22} className="text-gold-400" />
                    )}
                    <p className="text-sm font-bold text-white">
                        {state.offline ? 'Page not cached' : 'Page unavailable'}
                    </p>
                    <p className="text-xs leading-relaxed text-turquoise-400">{state.error}</p>
                    <p className="text-[11px] text-turquoise-500">
                        This reader never substitutes a different page or edition.
                    </p>
                    <button
                        type="button"
                        onClick={state.reload}
                        className="mt-1 inline-flex items-center gap-2 rounded-lg border border-gold-500/30 bg-gold-500/10 px-3 py-1.5 text-xs font-bold text-gold-300 transition hover:bg-gold-500/20"
                    >
                        <RefreshCw size={13} /> Retry
                    </button>
                </div>
            ) : (
                <div
                    ref={scrollRef}
                    className="flex h-full w-full overflow-auto overscroll-contain bg-[radial-gradient(ellipse_at_top,#fbf6e8_0%,#efe3c8_45%,#e2d2ae_100%)] p-2 sm:p-4"
                >
                    {state.status !== 'ready' || !state.url ? (
                        <div className="m-auto flex flex-col items-center gap-2 text-[#8a744a]">
                            <Loader2 size={22} className="animate-spin" />
                            <span className="text-[10px] font-bold uppercase tracking-widest">Loading page {page}</span>
                        </div>
                    ) : (
                        // Blob URLs from IndexedDB cannot be optimized by next/image.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={state.url}
                            alt={`Mushaf page ${page}`}
                            draggable={false}
                            className="m-auto block select-none object-contain"
                            style={{
                                height: zoom <= 1 ? 'auto' : `${zoom * 100}%`,
                                width: 'auto',
                                maxWidth: zoom <= 1 ? '100%' : 'none',
                                maxHeight: zoom <= 1 ? '100%' : undefined,
                                backgroundColor: '#fdf8ec',
                                boxShadow:
                                    '0 0 0 1px rgba(178,145,79,.9), 0 0 0 7px #fdf8ec, 0 0 0 8px rgba(178,145,79,.55), 0 24px 60px rgba(0,0,0,.45)',
                            }}
                        />
                    )}
                </div>
            )}
        </div>
    );
}
