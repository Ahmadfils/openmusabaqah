'use client';

import { useEffect, useRef } from 'react';

type PollingOptions = {
    enabled?: boolean;
    immediate?: boolean;
};

/**
 * Polls a callback without overlapping requests and pauses while the tab is
 * hidden. The callback may change on every render; the latest one is used.
 */
export function usePolling(
    callback: () => Promise<void> | void,
    intervalMs: number,
    options: PollingOptions = {},
) {
    const { enabled = true, immediate = true } = options;
    const callbackRef = useRef(callback);
    callbackRef.current = callback;

    useEffect(() => {
        if (!enabled) return;

        let cancelled = false;
        let running = false;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const schedule = () => {
            if (cancelled) return;
            timer = setTimeout(tick, intervalMs);
        };

        const tick = async () => {
            if (cancelled) return;
            if (document.visibilityState === 'visible' && !running) {
                running = true;
                try {
                    await callbackRef.current();
                } finally {
                    running = false;
                }
            }
            schedule();
        };

        const onVisibilityChange = () => {
            if (document.visibilityState !== 'visible' || cancelled) return;
            if (timer) clearTimeout(timer);
            void tick();
        };

        if (immediate) {
            void tick();
        } else {
            schedule();
        }
        document.addEventListener('visibilitychange', onVisibilityChange);

        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [enabled, immediate, intervalMs]);
}
