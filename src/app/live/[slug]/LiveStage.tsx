'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { usePolling } from '@/hooks/usePolling';
import { useRealtimeChannel } from '@/hooks/useRealtimeChannel';
import { isRevisionCurrent } from '@/lib/live-revision';

type LivePayload = {
    revision: string;
    state: {
        status: string;
        currentGroupId: string | null;
        currentParticipantId: string | null;
        currentBatchNumber: number | null;
    };
    participant: {
        id: string;
        name: string;
        identifier: string | null;
        group?: { name: string } | null;
        batchNumber: number | null;
        isJudged: boolean;
        submittedCount: number;
        complete: boolean;
    } | null;
    judgeCount: number;
    batches: { batchNumber: number; isUsed: boolean }[];
};

export default function LiveStage({
    competition,
    canControl,
}: {
    competition: { id: string; name: string; slug: string; status: string; organizationName: string };
    canControl: boolean;
}) {
    const [data, setData] = useState<LivePayload | null>(null);
    const [error, setError] = useState('');
    const [selecting, setSelecting] = useState<number | null>(null);
    const lastRevisionRef = useRef('');

    const applyPayload = useCallback((payload: LivePayload) => {
        if (!isRevisionCurrent(payload.revision, lastRevisionRef.current)) return;
        lastRevisionRef.current = payload.revision;
        setData(payload);
        setError('');
    }, []);

    useEffect(() => {
        lastRevisionRef.current = '';
        setData(null);
    }, [competition.id]);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/live?competitionId=${competition.id}&stage=1`, {
                credentials: 'same-origin',
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to load the live stage');
            applyPayload(payload);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load the live stage');
        }
    }, [competition.id, applyPayload]);

    const { status } = useRealtimeChannel<LivePayload>({
        competitionId: competition.id,
        surface: 'stage',
        onPatch: (patch) => applyPayload(patch.payload),
        onResync: () => {
            void load();
        },
    });

    usePolling(load, status === 'live' ? 15_000 : 3_000);

    const selectBatch = async (batchNumber: number) => {
        setSelecting(batchNumber);
        setError('');
        try {
            const res = await fetch('/api/live', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ competitionId: competition.id, action: 'select_batch', batchNumber }),
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to select this batch');
            applyPayload(payload);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to select this batch');
            await load();
        } finally {
            setSelecting(null);
        }
    };

    const participant = data?.participant ?? null;
    const selectedBatch = data?.state.currentBatchNumber ?? null;
    const completed = data?.state.status === 'completed';
    const pendingJudges = Math.max(0, (data?.judgeCount ?? 0) - (participant?.submittedCount ?? 0));
    const availableBatches = (data?.batches ?? []).filter((batch) => !batch.isUsed);

    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden p-6">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-turquoise-900/40 via-turquoise-950 to-black/80" />
            <div className="relative z-10 w-full max-w-5xl text-center">
                <div className="mb-12 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-turquoise-500">
                        {competition.organizationName}
                    </p>
                    {participant?.group?.name && !completed && (
                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-500/80">
                            {participant.group.name}
                        </p>
                    )}
                </div>

                {error && (
                    <p className="mx-auto mb-6 max-w-md rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
                        {error}
                    </p>
                )}

                {!data ? (
                    <Loader2 className="mx-auto animate-spin text-gold-500" size={40} />
                ) : !participant || completed ? (
                    <section className="animate-slide-up">
                        <div className="mx-auto mb-8 flex h-36 w-36 animate-pulse items-center justify-center rounded-full border-2 border-gold-500/20 bg-gold-500/10 shadow-2xl">
                            <Clock size={64} className="text-gold-400" />
                        </div>
                        <h1 className="text-5xl font-black uppercase tracking-tight text-white md:text-7xl">
                            Waiting <span className="gold-text">for Questions</span>
                        </h1>
                    </section>
                ) : selectedBatch !== null ? (
                    <section className="animate-fade-in">
                        <div className="mx-auto mb-8 flex h-36 w-36 items-center justify-center rounded-full border-2 border-emerald-500/20 bg-emerald-500/10 shadow-2xl">
                            <CheckCircle2 size={64} className="text-emerald-400" />
                        </div>
                        <h1 className="text-8xl font-black leading-none tracking-tighter text-white md:text-[11rem]">
                            <span className="text-gold-400">#</span>
                            {selectedBatch}
                        </h1>
                        {pendingJudges > 0 && (
                            <p className="mt-10 text-sm font-bold uppercase tracking-[0.25em] text-turquoise-400">
                                Waiting for {pendingJudges} judge{pendingJudges === 1 ? '' : 's'} to submit
                            </p>
                        )}
                    </section>
                ) : (
                    <section className="animate-fade-in">
                        {availableBatches.length === 0 ? (
                            <p className="text-xs font-bold uppercase tracking-[0.3em] text-turquoise-600">
                                No batches available
                            </p>
                        ) : (
                            <div className="flex flex-wrap items-center justify-center gap-4">
                                {availableBatches.map((batch) =>
                                    canControl ? (
                                        <button
                                            key={batch.batchNumber}
                                            onClick={() => selectBatch(batch.batchNumber)}
                                            disabled={selecting !== null}
                                            className="number-tile-available !h-24 !w-24 !rounded-2xl !text-3xl sm:!h-28 sm:!w-28 sm:!text-4xl"
                                            aria-label={`Batch ${batch.batchNumber}`}
                                        >
                                            {selecting === batch.batchNumber ? (
                                                <Loader2 size={28} className="animate-spin" />
                                            ) : (
                                                batch.batchNumber
                                            )}
                                        </button>
                                    ) : (
                                        <div
                                            key={batch.batchNumber}
                                            className="number-tile-available !h-24 !w-24 cursor-default !rounded-2xl !text-3xl sm:!h-28 sm:!w-28 sm:!text-4xl"
                                            aria-label={`Batch ${batch.batchNumber}`}
                                        >
                                            {batch.batchNumber}
                                        </div>
                                    ),
                                )}
                            </div>
                        )}
                    </section>
                )}
            </div>
        </main>
    );
}
