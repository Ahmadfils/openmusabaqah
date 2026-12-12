'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, HardDrive, Loader2, X } from 'lucide-react';

import { getMushafCache } from '@/lib/mushaf/cache/store';
import { pageCacheKey } from '@/lib/mushaf/keys';
import { loadMushafPage, type PageEdition } from '@/lib/mushaf/client/page-source';
import type { PageMeta } from '@/lib/mushaf/types';

export default function DownloadPanel({
    edition,
    pages,
    currentPage,
    onClose,
}: {
    edition: PageEdition;
    pages: PageMeta[];
    currentPage: number;
    onClose: () => void;
}) {
    const cache = getMushafCache();
    const [from, setFrom] = useState(currentPage);
    const [count, setCount] = useState(10);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(0);
    const [error, setError] = useState('');
    const [usage, setUsage] = useState({ count: 0, bytes: 0 });
    const cancelled = useRef(false);

    const refreshUsage = useCallback(async () => {
        try {
            const result = await cache.usage();
            setUsage({ count: result.count, bytes: result.bytes });
        } catch {
            // Usage is informational only.
        }
    }, [cache]);

    useEffect(() => {
        void refreshUsage();
        void navigator.storage?.persist?.().catch(() => undefined);
    }, [refreshUsage]);

    useEffect(() => {
        cancelled.current = false;
        return () => {
            cancelled.current = true;
        };
    }, []);

    const start = async () => {
        setError('');
        const startPage = Math.max(1, Math.min(pages.length, Math.trunc(from) || 1));
        const total = Math.max(1, Math.min(200, Math.trunc(count) || 1));
        const targets: number[] = [];
        for (let page = startPage; page <= Math.min(pages.length, startPage + total - 1); page += 1) {
            targets.push(page);
        }

        setBusy(true);
        setDone(0);
        try {
            for (const page of targets) {
                if (cancelled.current) break;
                const meta = pages[page - 1];
                if (!meta) continue;
                try {
                    await loadMushafPage({
                        page,
                        edition,
                        expectation: {
                            format: edition.format,
                            width: meta.width,
                            height: meta.height,
                            maxBytes: 8 * 1024 * 1024,
                        },
                        cache,
                    });
                    await cache.setPinned(pageCacheKey(edition.id, edition.version, edition.format, page), true);
                } catch (pageError) {
                    if (cancelled.current) break;
                    setError(
                        `Page ${page}: ${pageError instanceof Error ? pageError.message : 'download failed'}`,
                    );
                    break;
                }
                setDone((value) => value + 1);
            }
            await refreshUsage();
        } finally {
            setBusy(false);
        }
    };

    const megabytes = (usage.bytes / (1024 * 1024)).toFixed(1);

    return (
        <div className="absolute inset-0 z-30 flex items-start justify-center bg-black/60 p-4 pt-20 backdrop-blur-sm" onClick={busy ? undefined : onClose}>
            <div
                className="w-full max-w-sm rounded-2xl border border-gold-500/20 bg-turquoise-950 p-4 shadow-2xl"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
                aria-label="Download Mushaf pages"
            >
                <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                        <Download size={16} className="text-gold-400" /> Offline pages
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        className="rounded-lg border border-white/10 p-1.5 text-turquoise-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
                        aria-label="Close download panel"
                    >
                        <X size={14} />
                    </button>
                </div>

                <div className="mb-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-turquoise-400">
                    <HardDrive size={14} className="text-turquoise-500" />
                    <span>
                        {usage.count} cached pages · {megabytes} MB of 120 MB
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                        From page
                        <input
                            type="number"
                            min={1}
                            max={pages.length}
                            value={from}
                            onChange={(event) => setFrom(Number(event.target.value))}
                            disabled={busy}
                            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-bold text-white outline-none focus:border-gold-500/40 disabled:opacity-50"
                        />
                    </label>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                        How many
                        <input
                            type="number"
                            min={1}
                            max={200}
                            value={count}
                            onChange={(event) => setCount(Number(event.target.value))}
                            disabled={busy}
                            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-bold text-white outline-none focus:border-gold-500/40 disabled:opacity-50"
                        />
                    </label>
                </div>

                <p className="mt-2 text-[10px] leading-relaxed text-turquoise-500">
                    Downloaded pages are pinned and never evicted automatically. The whole Mushaf is never
                    downloaded without asking.
                </p>

                {busy && (
                    <p className="mt-2 flex items-center gap-2 text-xs text-turquoise-300">
                        <Loader2 size={13} className="animate-spin" /> {done} downloaded…
                    </p>
                )}
                {error && <p className="mt-2 text-xs text-gold-300">{error}</p>}

                <button
                    type="button"
                    onClick={start}
                    disabled={busy}
                    className="mt-4 w-full rounded-lg bg-gold-500 px-3 py-2 text-sm font-black uppercase tracking-widest text-turquoise-950 transition hover:bg-gold-400 disabled:opacity-60"
                >
                    {busy ? 'Downloading…' : 'Download'}
                </button>
            </div>
        </div>
    );
}
