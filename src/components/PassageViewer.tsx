'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, BookOpen, ChevronLeft, ChevronRight, Loader2, Undo2 } from 'lucide-react';
import { useSurahs } from '@/hooks/useSurahs';

export type PassageQuestion = {
    id: string;
    number: number;
    surah: string;
    surahArabic: string | null;
    surahNumber: number;
    startAyah: number | null;
    endAyah: number | null;
    difficulty: string;
};

type SurahText = { arabic1?: string[] };
type Ayah = { number: number; arabic: string };

const surahCache = new Map<number, Promise<SurahText>>();

function loadSurah(surahNumber: number): Promise<SurahText> {
    const cached = surahCache.get(surahNumber);
    if (cached) return cached;

    const promise = fetch(`https://quranapi.pages.dev/api/${surahNumber}.json`)
        .then(async (response) => {
            if (!response.ok) throw new Error(`Quran API responded ${response.status}`);
            return (await response.json()) as SurahText;
        })
        .catch((error: unknown) => {
            surahCache.delete(surahNumber);
            throw error;
        });

    surahCache.set(surahNumber, promise);
    return promise;
}

function firstIndexOfBatch(questions: PassageQuestion[], batchNumber: number | null): number {
    if (!batchNumber) return 0;
    const index = questions.findIndex((question) => question.number === batchNumber);
    return index >= 0 ? index : 0;
}

export default function PassageViewer({
    questions,
    batchNumber,
    className = '',
}: {
    questions: PassageQuestion[];
    batchNumber: number | null;
    className?: string;
}) {
    const ordered = useMemo(
        () =>
            [...questions].sort(
                (left, right) =>
                    left.number - right.number ||
                    left.surahNumber - right.surahNumber ||
                    (left.startAyah ?? 0) - (right.startAyah ?? 0),
            ),
        [questions],
    );

    const signature = useMemo(
        () => `${batchNumber ?? ''}:${questions.map((question) => question.id).join(',')}`,
        [batchNumber, questions],
    );

    const orderedRef = useRef(ordered);
    orderedRef.current = ordered;

    const { surahs } = useSurahs();
    const [index, setIndex] = useState(0);
    const [browsingSurah, setBrowsingSurah] = useState<number | null>(null);
    useEffect(() => {
        setIndex(firstIndexOfBatch(orderedRef.current, batchNumber));
        setBrowsingSurah(null);
        // The signature intentionally ignores fresh poll payloads with the same content.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signature]);

    const current = ordered[index] ?? null;
    const displayedSurahNumber = browsingSurah ?? current?.surahNumber ?? null;
    const displayedStartAyah = browsingSurah ? null : current?.startAyah ?? null;
    const displayedEndAyah = browsingSurah ? null : current?.endAyah ?? null;
    const [text, setText] = useState<{ loading: boolean; error: string; ayahs: Ayah[] }>({
        loading: false,
        error: '',
        ayahs: [],
    });

    useEffect(() => {
        if (!displayedSurahNumber) {
            setText({ loading: false, error: '', ayahs: [] });
            return;
        }

        let cancelled = false;
        setText({ loading: true, error: '', ayahs: [] });

        loadSurah(displayedSurahNumber)
            .then((data) => {
                if (cancelled) return;
                const arabic = data.arabic1 ?? [];
                const start = displayedStartAyah ?? 1;
                const end = displayedEndAyah ?? arabic.length;
                const ayahs = arabic
                    .slice(Math.max(0, start - 1), Math.max(0, end))
                    .map((value, offset) => ({ number: start + offset, arabic: value }));
                setText({ loading: false, error: '', ayahs });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                setText({
                    loading: false,
                    error: error instanceof Error ? error.message : 'Unable to load the Arabic text',
                    ayahs: [],
                });
            });

        return () => {
            cancelled = true;
        };
    }, [displayedSurahNumber, displayedStartAyah, displayedEndAyah]);

    const batchIndexes = current
        ? ordered.reduce<number[]>((indexes, question, position) => {
              if (question.number === current.number) indexes.push(position);
              return indexes;
          }, [])
        : [];
    const batchPosition = batchIndexes.indexOf(index);
    const moveQuestion = (delta: number) => {
        const target = batchIndexes[batchPosition + delta];
        if (target === undefined) return;
        setIndex(target);
        setBrowsingSurah(null);
    };

    const surahName = (surahNumber: number) => surahs[surahNumber - 1]?.surahName ?? `Surah ${surahNumber}`;
    const previousSurahNumber = displayedSurahNumber && displayedSurahNumber > 1 ? displayedSurahNumber - 1 : null;
    const nextSurahNumber = displayedSurahNumber && displayedSurahNumber < 114 ? displayedSurahNumber + 1 : null;

    if (!current) {
        return (
            <div className={`glass-card p-5 text-sm text-turquoise-500 ${className}`}>
                No passage is available for this batch.
            </div>
        );
    }

    const startAyah = current.startAyah ?? 1;
    const endAyah = current.endAyah ?? text.ayahs.at(-1)?.number ?? startAyah;
    const displayedSurah = browsingSurah ? surahs[browsingSurah - 1] : null;
    const displayedName = browsingSurah ? displayedSurah?.surahName ?? `Surah ${browsingSurah}` : current.surah;
    const displayedArabic = browsingSurah ? displayedSurah?.surahNameArabic ?? null : current.surahArabic;
    const fullSurahAyahs = displayedSurah?.totalAyah ?? text.ayahs.length;

    return (
        <section
            tabIndex={0}
            onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    moveQuestion(-1);
                } else if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    moveQuestion(1);
                }
            }}
            aria-label="Quran passage"
            className={`glass-card p-5 focus:outline-none focus:ring-2 focus:ring-gold-500/40 ${className}`}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                    <BookOpen size={16} className="text-gold-400" /> Passage
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                    Question {index + 1} of {ordered.length}
                </span>
            </div>

            <div className="mt-3 rounded-xl border border-gold-500/20 bg-gold-500/5 p-4" aria-live="polite">
                <div className="flex items-center justify-between gap-3">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                        Reference
                        {batchPosition >= 0 && (
                            <span className="ml-2 text-turquoise-600">
                                {batchPosition + 1}/{batchIndexes.length} in batch
                            </span>
                        )}
                    </span>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => moveQuestion(-1)}
                            disabled={batchPosition <= 0}
                            aria-label="Previous question in this batch"
                            title="Previous question in this batch"
                            className="rounded-lg border border-white/10 p-1.5 text-turquoise-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                        >
                            <ChevronLeft size={14} />
                        </button>
                        <button
                            type="button"
                            onClick={() => moveQuestion(1)}
                            disabled={batchPosition < 0 || batchPosition >= batchIndexes.length - 1}
                            aria-label="Next question in this batch"
                            title="Next question in this batch"
                            className="rounded-lg border border-white/10 p-1.5 text-turquoise-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                        >
                            <ChevronRight size={14} />
                        </button>
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="rounded-lg bg-gold-500/20 px-2 py-1 text-xs font-bold text-gold-300">
                        Batch #{current.number}
                    </span>
                    {browsingSurah && (
                        <span className="rounded-lg border border-turquoise-500/30 bg-turquoise-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-turquoise-300">
                            Browsing surah {browsingSurah}
                        </span>
                    )}
                    <div className="min-w-0">
                        <p className="text-lg font-bold text-white">{displayedName}</p>
                        {displayedArabic && (
                            <p className="font-arabic text-xl leading-tight text-gold-300" dir="rtl">
                                {displayedArabic}
                            </p>
                        )}
                    </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-turquoise-400">
                        {browsingSurah
                            ? `Full surah · ${fullSurahAyahs} ayahs · Surah ${browsingSurah} · batch unchanged`
                            : `Ayah ${startAyah}–${endAyah} · ${current.difficulty} · Surah ${current.surahNumber}`}
                    </p>
                    {browsingSurah && (
                        <button
                            type="button"
                            onClick={() => setBrowsingSurah(null)}
                            className="flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-turquoise-300 transition hover:bg-white/10 hover:text-white"
                        >
                            <Undo2 size={12} /> Back to question
                        </button>
                    )}
                </div>
            </div>

            <div className="mt-3 space-y-2" aria-live="polite">
                {text.loading && (
                    <p className="flex items-center gap-2 text-xs text-turquoise-500">
                        <Loader2 size={14} className="animate-spin" /> Loading Arabic text…
                    </p>
                )}
                {!text.loading && text.error && (
                    <p className="flex items-center gap-2 rounded-lg border border-gold-500/20 bg-gold-500/5 px-3 py-2 text-xs text-gold-300">
                        <AlertCircle size={14} /> Arabic text unavailable. The reference above is authoritative.
                    </p>
                )}
                {!text.loading && !text.error && text.ayahs.length === 0 && (
                    <p className="text-xs text-turquoise-500">No ayahs found for this range.</p>
                )}
                {text.ayahs.map((ayah) => (
                    <p
                        key={ayah.number}
                        className="rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-right font-arabic text-xl leading-loose text-white"
                        dir="rtl"
                    >
                        <span className="ml-2 align-middle font-sans text-[10px] text-turquoise-500">{ayah.number}</span>
                        {ayah.arabic}
                    </p>
                ))}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => previousSurahNumber && setBrowsingSurah(previousSurahNumber)}
                    disabled={!previousSurahNumber}
                    title={previousSurahNumber ? `Previous surah: ${surahName(previousSurahNumber)}` : 'No previous surah'}
                    className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold text-turquoise-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                >
                    <ChevronLeft size={14} />
                    <span className="text-left">
                        <span className="block text-[9px] uppercase tracking-widest text-turquoise-500">Previous surah</span>
                        <span className="block">{previousSurahNumber ? surahName(previousSurahNumber) : '—'}</span>
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => nextSurahNumber && setBrowsingSurah(nextSurahNumber)}
                    disabled={!nextSurahNumber}
                    title={nextSurahNumber ? `Next surah: ${surahName(nextSurahNumber)}` : 'No next surah'}
                    className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-1.5 text-right text-xs font-semibold text-turquoise-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                >
                    <span>
                        <span className="block text-[9px] uppercase tracking-widest text-turquoise-500">Next surah</span>
                        <span className="block">{nextSurahNumber ? surahName(nextSurahNumber) : '—'}</span>
                    </span>
                    <ChevronRight size={14} />
                </button>
            </div>
        </section>
    );
}
