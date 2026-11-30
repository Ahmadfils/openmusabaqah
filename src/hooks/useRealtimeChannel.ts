'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { LivePatch } from '@/lib/realtime-patch';

export type RealtimeStatus = 'disabled' | 'connecting' | 'live' | 'fallback';
export type RealtimeSurface = 'staff' | 'stage';

const REALTIME_ENABLED = process.env.NEXT_PUBLIC_REALTIME_ENABLED === 'true';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient | null {
    if (!REALTIME_ENABLED || !SUPABASE_URL || !SUPABASE_KEY) return null;
    if (!client) {
        try {
            client = createClient(SUPABASE_URL, SUPABASE_KEY, {
                auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
            });
        } catch (error) {
            console.warn('[realtime] could not create the Supabase client', error);
            return null;
        }
    }
    return client;
}

type Options<T> = {
    competitionId: string;
    surface: RealtimeSurface;
    enabled?: boolean;
    onPatch: (patch: LivePatch<T>) => void;
    onResync?: () => void;
};

/**
 * Subscribes to a private competition channel. Polling remains the snapshot and
 * fallback source; this hook only reports connection status and forwards patches.
 * A missing feature flag, URL, or key is a no-op (`disabled`).
 */
export function useRealtimeChannel<T>({
    competitionId,
    surface,
    enabled = true,
    onPatch,
    onResync,
}: Options<T>) {
    const canConnect =
        REALTIME_ENABLED && enabled && Boolean(competitionId) && Boolean(SUPABASE_URL && SUPABASE_KEY);
    const [connectionStatus, setConnectionStatus] = useState<RealtimeStatus>(
        canConnect ? 'connecting' : 'disabled',
    );
    const onPatchRef = useRef(onPatch);
    const onResyncRef = useRef(onResync);

    useEffect(() => {
        onPatchRef.current = onPatch;
    }, [onPatch]);
    useEffect(() => {
        onResyncRef.current = onResync;
    }, [onResync]);

    useEffect(() => {
        const supabase = getClient();
        if (!canConnect || !supabase) return;

        let cancelled = false;
        let channel: ReturnType<SupabaseClient['channel']> | null = null;
        let refreshTimer: ReturnType<typeof setTimeout> | null = null;
        let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
        let tokenAbort: AbortController | null = null;
        let connectedOnce = false;
        let failures = 0;

        const topic = `competition:${competitionId}:${surface}`;

        const clearRefresh = () => {
            if (refreshTimer) clearTimeout(refreshTimer);
            refreshTimer = null;
        };
        const clearReconnect = () => {
            if (reconnectTimer) clearTimeout(reconnectTimer);
            reconnectTimer = null;
        };

        async function fetchToken(): Promise<{ token: string; expiresIn: number } | null> {
            tokenAbort?.abort();
            const controller = new AbortController();
            tokenAbort = controller;
            try {
                const response = await fetch(
                    `/api/realtime/token?competitionId=${encodeURIComponent(competitionId)}&surface=${surface}`,
                    { credentials: 'same-origin', cache: 'no-store', signal: controller.signal },
                );
                if (!response.ok) return null;
                const data = (await response.json()) as { token?: unknown; expiresIn?: unknown };
                if (typeof data.token !== 'string' || !data.token) return null;
                const expiresIn =
                    typeof data.expiresIn === 'number' && Number.isFinite(data.expiresIn)
                        ? data.expiresIn
                        : 600;
                return { token: data.token, expiresIn };
            } catch {
                return null;
            }
        }

        async function refresh(expiresIn: number) {
            if (cancelled) return;
            const next = await fetchToken();
            if (cancelled) return;
            if (!next) {
                clearRefresh();
                refreshTimer = setTimeout(() => {
                    void refresh(expiresIn);
                }, 30_000);
                return;
            }
            try {
                await supabase!.realtime.setAuth(next.token);
            } catch {
                // The socket may already be gone; polling covers this window.
            }
            if (!cancelled) scheduleRefresh(next.expiresIn);
        }

        function scheduleRefresh(expiresIn: number) {
            clearRefresh();
            refreshTimer = setTimeout(
                () => {
                    void refresh(expiresIn);
                },
                Math.max(60, expiresIn - 120) * 1_000,
            );
        }

        function scheduleReconnect() {
            clearReconnect();
            reconnectTimer = setTimeout(() => {
                if (!cancelled) void connect();
            }, 30_000);
        }

        async function connect() {
            if (cancelled) return;
            if (channel) {
                void supabase!.removeChannel(channel);
                channel = null;
            }
            setConnectionStatus('connecting');

            const first = await fetchToken();
            if (cancelled) return;
            if (!first) {
                setConnectionStatus('fallback');
                scheduleReconnect();
                return;
            }

            try {
                await supabase!.realtime.setAuth(first.token);
            } catch {
                if (!cancelled) setConnectionStatus('fallback');
                return;
            }
            if (cancelled) return;

            channel = supabase!
                .channel(topic, { config: { private: true } })
                .on('broadcast', { event: 'live.patch' }, ({ payload }) => {
                    if (!cancelled && payload && typeof payload === 'object') {
                        onPatchRef.current(payload as LivePatch<T>);
                    }
                })
                .subscribe((state) => {
                    if (cancelled) return;
                    if (state === 'SUBSCRIBED') {
                        failures = 0;
                        clearReconnect();
                        setConnectionStatus('live');
                        if (connectedOnce) onResyncRef.current?.();
                        connectedOnce = true;
                        scheduleRefresh(first.expiresIn);
                        return;
                    }
                    if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
                        failures += 1;
                        if (failures >= 3) {
                            setConnectionStatus('fallback');
                            clearRefresh();
                            if (channel) {
                                void supabase!.removeChannel(channel);
                                channel = null;
                            }
                            scheduleReconnect();
                        } else {
                            setConnectionStatus('connecting');
                        }
                        return;
                    }
                    if (state === 'CLOSED') {
                        setConnectionStatus('fallback');
                        clearRefresh();
                        if (channel) {
                            void supabase!.removeChannel(channel);
                            channel = null;
                        }
                        scheduleReconnect();
                    }
                });
        }

        void connect();

        return () => {
            cancelled = true;
            tokenAbort?.abort();
            clearRefresh();
            clearReconnect();
            if (channel) void supabase.removeChannel(channel);
        };
        // onPatch/onResync are read through refs so changing closures do not reconnect.
    }, [competitionId, surface, enabled, canConnect]);

    return { status: canConnect ? connectionStatus : 'disabled' };
}