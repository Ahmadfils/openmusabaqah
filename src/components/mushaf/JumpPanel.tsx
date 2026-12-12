'use client';

import { useState } from 'react';
import { Compass, X } from 'lucide-react';

import type { MushafManifest } from '@/lib/mushaf/types';

type Mode = 'page' | 'surah' | 'juz' | 'hizb';

export default function JumpPanel({
    manifest,
    currentPage,
    onJump,
    onClose,
}: {
    manifest: MushafManifest;
    currentPage: number;
    onJump: (page: number) => void;
    onClose: () => void;
}) {
    const [mode, setMode] = useState<Mode>('page');
    const [pageValue, setPageValue] = useState(String(currentPage));
    const [selection, setSelection] = useState('1');

    const submit = () => {
        if (mode === 'page') {
            const page = Number(pageValue);
            if (Number.isInteger(page) && page >= 1 && page <= manifest.counts.pages) onJump(page);
            return;
        }
        const index = Number(selection);
        if (!Number.isInteger(index)) return;
        const target =
            mode === 'surah'
                ? manifest.surahs[index - 1]?.startPage
                : mode === 'juz'
                  ? manifest.juzs[index - 1]?.startPage
                  : manifest.hizbs[index - 1]?.startPage;
        if (target) onJump(target);
    };

    const tabs: { id: Mode; label: string }[] = [
        { id: 'page', label: 'Page' },
        { id: 'surah', label: 'Surah' },
        { id: 'juz', label: 'Juz' },
        { id: 'hizb', label: 'Hizb' },
    ];

    return (
        <div className="absolute inset-0 z-30 flex items-start justify-center bg-black/60 p-4 pt-20 backdrop-blur-sm" onClick={onClose}>
            <div
                className="w-full max-w-md rounded-2xl border border-gold-500/20 bg-turquoise-950 p-4 shadow-2xl"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
                aria-label="Jump to a Mushaf page"
            >
                <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                        <Compass size={16} className="text-gold-400" /> Jump
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-white/10 p-1.5 text-turquoise-400 hover:bg-white/10 hover:text-white"
                        aria-label="Close jump panel"
                    >
                        <X size={14} />
                    </button>
                </div>

                <div className="mb-3 flex gap-1">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                                setMode(tab.id);
                                setSelection('1');
                            }}
                            className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-bold uppercase tracking-widest transition ${
                                mode === tab.id
                                    ? 'bg-gold-500 text-turquoise-950'
                                    : 'border border-white/10 bg-white/5 text-turquoise-400 hover:text-white'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {mode === 'page' ? (
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                        Page (1–{manifest.counts.pages})
                        <input
                            type="number"
                            min={1}
                            max={manifest.counts.pages}
                            value={pageValue}
                            onChange={(event) => setPageValue(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') submit();
                            }}
                            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-bold text-white outline-none focus:border-gold-500/40"
                            autoFocus
                        />
                    </label>
                ) : (
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                        {mode === 'surah' ? 'Surah' : mode === 'juz' ? 'Juz' : 'Hizb'}
                        <select
                            value={selection}
                            onChange={(event) => setSelection(event.target.value)}
                            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-bold text-white outline-none focus:border-gold-500/40"
                        >
                            {mode === 'surah' &&
                                manifest.surahs.map((surah) => (
                                    <option key={surah.number} value={surah.number}>
                                        {surah.number}. {surah.englishName} — p.{surah.startPage}
                                    </option>
                                ))}
                            {mode === 'juz' &&
                                manifest.juzs.map((juz) => (
                                    <option key={juz.number} value={juz.number}>
                                        Juz {juz.number} — p.{juz.startPage}
                                    </option>
                                ))}
                            {mode === 'hizb' &&
                                manifest.hizbs.map((hizb) => (
                                    <option key={hizb.number} value={hizb.number}>
                                        Hizb {hizb.number} — p.{hizb.startPage}
                                    </option>
                                ))}
                        </select>
                    </label>
                )}

                <button
                    type="button"
                    onClick={submit}
                    className="mt-4 w-full rounded-lg bg-gold-500 px-3 py-2 text-sm font-black uppercase tracking-widest text-turquoise-950 transition hover:bg-gold-400"
                >
                    Go
                </button>
            </div>
        </div>
    );
}
