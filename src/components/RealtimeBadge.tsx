'use client';

import type { RealtimeStatus } from '@/hooks/useRealtimeChannel';

const STYLES: Record<Exclude<RealtimeStatus, 'disabled'>, { label: string; className: string; dot: string }> = {
    live: {
        label: 'Realtime',
        className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
        dot: 'bg-emerald-400',
    },
    connecting: {
        label: 'Connecting',
        className: 'border-gold-500/30 bg-gold-500/10 text-gold-300',
        dot: 'animate-pulse bg-gold-400',
    },
    fallback: {
        label: 'Polling',
        className: 'border-turquoise-500/30 bg-turquoise-500/10 text-turquoise-300',
        dot: 'bg-turquoise-400',
    },
};

export default function RealtimeBadge({
    status,
    className = '',
}: {
    status: RealtimeStatus;
    className?: string;
}) {
    if (status === 'disabled') return null;
    const style = STYLES[status];
    const title =
        status === 'live'
            ? 'Supabase Realtime connected'
            : status === 'connecting'
              ? 'Connecting to Realtime'
              : 'Realtime unavailable; using 3s polling';

    return (
        <span
            title={title}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest ${style.className} ${className}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
            {style.label}
        </span>
    );
}