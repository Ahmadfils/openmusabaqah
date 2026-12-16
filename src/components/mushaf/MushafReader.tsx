'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

import { useReaderPrefs } from '@/hooks/useReaderPrefs';
import { getMushafCache } from '@/lib/mushaf/cache/store';
import { keyboardPageDelta, visibleWindow } from '@/lib/mushaf/carousel';
import { pageCacheKey } from '@/lib/mushaf/keys';
import { pageForAyah } from '@/lib/mushaf/navigation';
import { MUSHAF_MANIFEST } from '@/lib/mushaf/data/active.generated';
import PageCarousel, { type PageCarouselHandle } from './PageCarousel';
import ReaderToolbar from './ReaderToolbar';
import JumpPanel from './JumpPanel';
import DownloadPanel from './DownloadPanel';
import ReaderStatus from './ReaderStatus';

export type MushafContext = {
    label: string;
    surahNumber?: number;
    ayah?: number | null;
    page?: number | null;
};

export default function MushafReader({
    initialPage,
    context,
    scorePanel,
    onClose,
}: {
    initialPage?: number | null;
    context?: MushafContext | null;
    scorePanel?: ReactNode;
    onClose: () => void;
}) {
    const manifest = MUSHAF_MANIFEST;
    const edition = manifest.edition;
    const cache = getMushafCache();
    const { zoom, zoomIn, zoomOut, resetZoom } = useReaderPrefs();
    const carouselRef = useRef<PageCarouselHandle>(null);
    const overlayRef = useRef<HTMLDivElement>(null);
    const activeRef = useRef(1);

    const contextPage = useMemo(() => {
        if (initialPage && Number.isInteger(initialPage)) return initialPage;
        if (context?.page && Number.isInteger(context.page)) return context.page;
        if (context?.surahNumber) {
            return pageForAyah(manifest, context.surahNumber, context.ayah ?? 1) ?? null;
        }
        return null;
    }, [context, initialPage, manifest]);

    const [resolvedPage, setResolvedPage] = useState<number | null>(
        contextPage ? Math.min(manifest.counts.pages, Math.max(1, contextPage)) : null,
    );
    const [activePage, setActivePage] = useState(resolvedPage ?? 1);
    const [pageSource, setPageSource] = useState<'cache' | 'network' | null>(null);
    const [jumpOpen, setJumpOpen] = useState(false);
    const [downloadOpen, setDownloadOpen] = useState(false);
    const [scoreOpen, setScoreOpen] = useState(true);
    const [fullscreen, setFullscreen] = useState(false);
    const [contextDismissed, setContextDismissed] = useState(false);

    useEffect(() => {
        if (resolvedPage !== null) return;
        let cancelled = false;
        cache
            .getProgress(edition.id)
            .then((progress) => progress?.page ?? 1)
            .catch(() => 1)
            .then((page) => {
                if (cancelled) return;
                const safe = Math.min(manifest.counts.pages, Math.max(1, page));
                setResolvedPage(safe);
                setActivePage(safe);
            });
        return () => {
            cancelled = true;
        };
    }, [cache, edition.id, manifest.counts.pages, resolvedPage]);

    useEffect(() => {
        activeRef.current = activePage;
    }, [activePage]);

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, []);

    useEffect(() => {
        const onChange = () => setFullscreen(document.fullscreenElement === overlayRef.current);
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
            const delta = keyboardPageDelta(event.key);
            if (delta !== 0) {
                event.preventDefault();
                carouselRef.current?.scrollToPage(activeRef.current + delta);
                return;
            }
            if (event.key === 'Escape' && !document.fullscreenElement) {
                event.preventDefault();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    useEffect(() => {
        if (resolvedPage === null) return;
        const timer = setTimeout(() => {
            void cache.setProgress(edition.id, activePage).catch(() => undefined);
        }, 600);
        return () => clearTimeout(timer);
    }, [activePage, cache, edition.id, resolvedPage]);

    const handleActivePage = useCallback((page: number) => setActivePage(page), []);

    const protectedKeys = useMemo(() => {
        return visibleWindow(activePage, 1).map((page) =>
            pageCacheKey(edition.id, edition.version, edition.format, page),
        );
    }, [activePage, edition]);

    const toggleFullscreen = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await overlayRef.current?.requestFullscreen();
        } catch {
            // Some embedded browsers refuse fullscreen; the reader still works.
        }
    };

    return (
        <div
            ref={overlayRef}
            className="fixed inset-0 z-[120] flex flex-col bg-turquoise-950"
            role="dialog"
            aria-modal="true"
            aria-label="Mushaf reader"
        >
            <ReaderToolbar
                page={activePage}
                total={manifest.counts.pages}
                zoom={zoom}
                fullscreen={fullscreen}
                scoreAvailable={Boolean(scorePanel)}
                scoreOpen={scoreOpen}
                source={pageSource}
                onJump={() => setJumpOpen(true)}
                onDownload={() => setDownloadOpen(true)}
                onToggleScore={() => setScoreOpen((value) => !value)}
                onZoomIn={zoomIn}
                onZoomOut={zoomOut}
                onZoomReset={resetZoom}
                onToggleFullscreen={() => void toggleFullscreen()}
                onClose={onClose}
            />

            {context && !contextDismissed && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold-500/20 bg-gold-500/[0.06] px-3 py-1.5">
                    <p className="text-[11px] font-bold text-gold-300">{context.label}</p>
                    <button
                        type="button"
                        onClick={() => {
                            setContextDismissed(true);
                            onClose();
                        }}
                        className="rounded-md border border-gold-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-gold-300 transition hover:bg-gold-500/10"
                    >
                        Back to question
                    </button>
                </div>
            )}

            <div className="relative flex min-h-0 flex-1 overflow-hidden">
                <div className="relative min-w-0 flex-1 overflow-hidden">
                    {resolvedPage === null ? (
                        <div className="flex h-full items-center justify-center gap-2 text-[#8a744a]">
                            <Loader2 size={18} className="animate-spin" /> Opening Mushaf…
                        </div>
                    ) : (
                        <PageCarousel
                            ref={carouselRef}
                            pages={manifest.pages}
                            edition={edition}
                            initialPage={resolvedPage}
                            zoom={zoom}
                            protectedKeys={protectedKeys}
                            onActivePageChange={handleActivePage}
                            onSourceChange={setPageSource}
                        />
                    )}
                    <ReaderStatus />
                    <button
                        type="button"
                        onClick={() => carouselRef.current?.scrollToPage(activePage - 1)}
                        disabled={activePage <= 1}
                        aria-label="Previous page"
                        title="Previous page"
                        className="absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full border border-gold-500/40 bg-turquoise-950/85 p-2.5 text-gold-200 shadow-lg backdrop-blur transition hover:bg-gold-500/20 hover:text-white disabled:opacity-30"
                    >
                        <ChevronLeft size={20} />
                    </button>
                    <button
                        type="button"
                        onClick={() => carouselRef.current?.scrollToPage(activePage + 1)}
                        disabled={activePage >= manifest.counts.pages}
                        aria-label="Next page"
                        title="Next page"
                        className="absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full border border-gold-500/40 bg-turquoise-950/85 p-2.5 text-gold-200 shadow-lg backdrop-blur transition hover:bg-gold-500/20 hover:text-white disabled:opacity-30"
                    >
                        <ChevronRight size={20} />
                    </button>
                    {jumpOpen && (
                        <JumpPanel
                            manifest={manifest}
                            currentPage={activePage}
                            onJump={(page) => {
                                setJumpOpen(false);
                                carouselRef.current?.scrollToPage(page);
                            }}
                            onClose={() => setJumpOpen(false)}
                        />
                    )}
                    {downloadOpen && (
                        <DownloadPanel
                            edition={edition}
                            pages={manifest.pages}
                            currentPage={activePage}
                            onClose={() => setDownloadOpen(false)}
                        />
                    )}
                </div>
                {scorePanel && scoreOpen && (
                    <aside className="absolute inset-y-0 right-0 z-30 w-full max-w-sm overflow-y-auto border-l border-gold-500/25 bg-turquoise-950 p-3 shadow-2xl md:static md:z-auto md:w-[380px] md:max-w-none md:shrink-0">
                        {scorePanel}
                    </aside>
                )}
            </div>
        </div>
    );
}
