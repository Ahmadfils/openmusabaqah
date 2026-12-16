export const MUSHAF_PAGE_COUNT = 604;

function clampPageValue(page: number, pageCount = MUSHAF_PAGE_COUNT): number {
    if (!Number.isFinite(page)) return 1;
    return Math.min(pageCount, Math.max(1, Math.trunc(page)));
}

/** Active page for a carousel scrolled to `scrollLeft`, with 1-based pages. */
export function pageFromScroll(scrollLeft: number, viewportWidth: number, pageCount = MUSHAF_PAGE_COUNT): number {
    if (!Number.isFinite(scrollLeft) || viewportWidth <= 0) return 1;
    return clampPageValue(Math.round(Math.max(0, scrollLeft) / viewportWidth) + 1, pageCount);
}

export function scrollOffsetForPage(page: number, viewportWidth: number, pageCount = MUSHAF_PAGE_COUNT): number {
    return (clampPageValue(page, pageCount) - 1) * Math.max(0, viewportWidth);
}

/** Pages whose images should be mounted around the active page. */
export function visibleWindow(page: number, radius = 2, pageCount = MUSHAF_PAGE_COUNT): number[] {
    const center = clampPageValue(page, pageCount);
    const start = Math.max(1, center - Math.max(0, radius));
    const end = Math.min(pageCount, center + Math.max(0, radius));
    const pages: number[] = [];
    for (let value = start; value <= end; value += 1) pages.push(value);
    return pages;
}

/** ArrowRight advances, ArrowLeft goes back; anything else returns 0. */
export function keyboardPageDelta(key: string): -1 | 0 | 1 {
    if (key === 'ArrowRight' || key === 'PageDown') return 1;
    if (key === 'ArrowLeft' || key === 'PageUp') return -1;
    return 0;
}
