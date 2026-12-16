'use client';

import { useCallback, useState } from 'react';

const ZOOM_KEY = 'om.mushaf.zoom';
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 3;
const STEP = 0.25;

function readZoom(): number {
    if (typeof window === 'undefined') return 1;
    const value = Number(window.localStorage.getItem(ZOOM_KEY));
    if (!Number.isFinite(value)) return 1;
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

export function useReaderPrefs() {
    const [zoom, setZoom] = useState<number>(readZoom);

    const updateZoom = useCallback((next: number) => {
        const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 100) / 100));
        setZoom(clamped);
        try {
            window.localStorage.setItem(ZOOM_KEY, String(clamped));
        } catch {
            // Private mode or disabled storage: zoom still works for this session.
        }
    }, []);

    const zoomIn = useCallback(() => updateZoom(zoom + STEP), [updateZoom, zoom]);
    const zoomOut = useCallback(() => updateZoom(zoom - STEP), [updateZoom, zoom]);
    const resetZoom = useCallback(() => updateZoom(1), [updateZoom]);

    return { zoom, zoomIn, zoomOut, resetZoom, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM };
}
