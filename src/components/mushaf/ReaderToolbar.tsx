'use client';

import {
    BookOpen,
    Calculator,
    Compass,
    Download,
    Maximize2,
    Minimize2,
    Minus,
    Plus,
    RotateCcw,
    X,
} from 'lucide-react';

export default function ReaderToolbar({
    page,
    total,
    zoom,
    fullscreen,
    scoreAvailable,
    scoreOpen,
    source,
    onJump,
    onDownload,
    onToggleScore,
    onZoomIn,
    onZoomOut,
    onZoomReset,
    onToggleFullscreen,
    onClose,
}: {
    page: number;
    total: number;
    zoom: number;
    fullscreen: boolean;
    scoreAvailable: boolean;
    scoreOpen: boolean;
    source?: 'cache' | 'network' | null;
    onJump: () => void;
    onDownload: () => void;
    onToggleScore: () => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onZoomReset: () => void;
    onToggleFullscreen: () => void;
    onClose: () => void;
}) {
    const button =
        'rounded-lg border border-white/10 bg-white/5 p-2 text-turquoise-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40';

    return (
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-turquoise-950/95 px-3 py-2 backdrop-blur">
            <div className="flex items-center gap-2 pr-1">
                <BookOpen size={16} className="text-gold-400" />
                <span className="text-xs font-bold uppercase tracking-widest text-white">Mushaf</span>
                <span className="rounded-full border border-gold-500/30 bg-gold-500/10 px-2 py-0.5 text-[11px] font-bold text-gold-300">
                    {page} / {total}
                </span>
                {source && (
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-turquoise-300">
                        {source === 'cache' ? 'Offline copy' : 'Saved for offline'}
                    </span>
                )}
            </div>

            <div className="flex items-center gap-1">
                {scoreAvailable && (
                    <button
                        type="button"
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-2 text-[10px] font-bold uppercase tracking-widest transition ${
                            scoreOpen
                                ? 'border-gold-500/60 bg-gold-500/30 text-gold-100'
                                : 'border-gold-500/40 bg-gold-500/15 text-gold-300 hover:bg-gold-500/25 hover:text-white'
                        }`}
                        onClick={onToggleScore}
                        title={scoreOpen ? 'Hide score sheet' : 'Show score sheet'}
                    >
                        <Calculator size={15} /> Score
                    </button>
                )}
                <button type="button" className={button} onClick={onJump} title="Jump to page, surah, juz or hizb">
                    <Compass size={15} />
                </button>
                <button type="button" className={button} onClick={onDownload} title="Download pages for offline reading">
                    <Download size={15} />
                </button>
            </div>

            <div className="ml-auto flex items-center gap-1">
                <button type="button" className={button} onClick={onZoomOut} title="Zoom out" aria-label="Zoom out">
                    <Minus size={15} />
                </button>
                <button
                    type="button"
                    onClick={onZoomReset}
                    className="min-w-[52px] rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-bold text-turquoise-200 transition hover:bg-white/10 hover:text-white"
                    title="Reset zoom"
                >
                    {Math.round(zoom * 100)}%
                </button>
                <button type="button" className={button} onClick={onZoomIn} title="Zoom in" aria-label="Zoom in">
                    <Plus size={15} />
                </button>
                <button
                    type="button"
                    className={button}
                    onClick={onZoomReset}
                    title="Reset zoom"
                    aria-label="Reset zoom"
                >
                    <RotateCcw size={15} />
                </button>
                <button
                    type="button"
                    className={button}
                    onClick={onToggleFullscreen}
                    title={fullscreen ? 'Exit full screen' : 'Full screen'}
                >
                    {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-white/10 bg-white/5 p-2 text-turquoise-300 transition hover:bg-red-500/20 hover:text-white"
                    title="Close Mushaf"
                    aria-label="Close Mushaf"
                >
                    <X size={16} />
                </button>
            </div>
        </div>
    );
}
