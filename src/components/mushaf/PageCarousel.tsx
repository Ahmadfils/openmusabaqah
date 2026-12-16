'use client';

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';

import { pageFromScroll, scrollOffsetForPage, visibleWindow } from '@/lib/mushaf/carousel';
import type { PageEdition } from '@/lib/mushaf/client/page-source';
import type { PageMeta } from '@/lib/mushaf/types';
import PageSlide from './PageSlide';

export type PageCarouselHandle = {
    scrollToPage: (page: number, behavior?: ScrollBehavior) => void;
};

type Props = {
    pages: PageMeta[];
    edition: PageEdition;
    initialPage: number;
    zoom: number;
    protectedKeys: string[];
    onActivePageChange?: (page: number) => void;
    onSourceChange?: (source: 'cache' | 'network' | null) => void;
};

const PageCarousel = memo(
    forwardRef<PageCarouselHandle, Props>(function PageCarousel(
    { pages, edition, initialPage, zoom, protectedKeys, onActivePageChange, onSourceChange },
    ref,
) {
    const containerRef = useRef<HTMLDivElement>(null);
    const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const activeRef = useRef(initialPage);
    const [active, setActive] = useState(initialPage);
    const [windowPages, setWindowPages] = useState<number[]>(() => visibleWindow(initialPage));

    const scrollToPage = useCallback((page: number, behavior: ScrollBehavior = 'smooth') => {
        const container = containerRef.current;
        if (!container) return;
        const target = Math.min(pages.length, Math.max(1, Math.trunc(page)));
        container.scrollTo({ left: scrollOffsetForPage(target, container.clientWidth), behavior });
        setActive(target);
        setWindowPages(visibleWindow(target));
    }, [pages.length]);

    useImperativeHandle(ref, () => ({ scrollToPage }), [scrollToPage]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        container.scrollLeft = scrollOffsetForPage(initialPage, container.clientWidth);
        setActive(initialPage);
        setWindowPages(visibleWindow(initialPage));
        // Only the initial mount page positions the carousel.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        onActivePageChange?.(active);
    }, [active, onActivePageChange]);

    useEffect(() => {
        activeRef.current = active;
    }, [active]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container || typeof ResizeObserver === 'undefined') return;
        let lastWidth = container.clientWidth;
        const observer = new ResizeObserver(() => {
            const width = container.clientWidth;
            if (!width || width === lastWidth) return;
            lastWidth = width;
            container.scrollLeft = scrollOffsetForPage(activeRef.current, width);
        });
        observer.observe(container);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        return () => {
            if (settleRef.current) clearTimeout(settleRef.current);
        };
    }, []);

    const windowSet = useMemo(() => new Set(windowPages), [windowPages]);

    return (
        <div
            ref={containerRef}
            role="region"
            aria-label="Mushaf pages"
            tabIndex={-1}
            onScroll={(event) => {
                const container = event.currentTarget;
                const page = pageFromScroll(container.scrollLeft, container.clientWidth, pages.length);
                if (page !== active) setActive(page);
                if (settleRef.current) clearTimeout(settleRef.current);
                settleRef.current = setTimeout(() => {
                    setWindowPages(visibleWindow(page));
                }, 150);
            }}
            className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain bg-[#e9dcc0] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
            {pages.map((meta) =>
                windowSet.has(meta.page) ? (
                    <PageSlide
                        key={meta.page}
                        page={meta.page}
                        meta={meta}
                        edition={edition}
                        active={meta.page === active}
                        mounted
                        zoom={zoom}
                        protectedKeys={protectedKeys}
                        onSourceChange={onSourceChange}
                    />
                ) : (
                    <div
                        key={meta.page}
                        className="flex h-full w-full shrink-0 snap-center items-center justify-center"
                        style={{ flex: '0 0 100%' }}
                        aria-hidden
                    >
                        <span className="text-[10px] font-bold uppercase tracking-widest text-[#8a744a]">
                            {meta.page}
                        </span>
                    </div>
                ),
            )}
        </div>
    );
}));

export default PageCarousel;