'use client';

import SearchableSelect from '@/components/SearchableSelect';
import RealtimeBadge from '@/components/RealtimeBadge';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, KeyRound, Loader2, Lock, Radio, RotateCcw, UserCheck, XCircle } from 'lucide-react';
import { errorMessage, post } from '@/lib/client-api';
import { usePolling } from '@/hooks/usePolling';
import { useRealtimeChannel } from '@/hooks/useRealtimeChannel';
import { isRevisionCurrent } from '@/lib/live-revision';

type LivePayload = {
    revision: string;
    state: {
        currentParticipantId: string | null;
        currentGroupId: string | null;
        currentBatchNumber: number | null;
        status: string;
    };
    judgeCount: number;
    judges: { id: string; username: string; displayName: string | null }[];
    participant: {
        id: string;
        name: string;
        identifier: string | null;
        group?: { name: string } | null;
        isJudged: boolean;
        submittedCount: number;
        complete: boolean;
        average: number | null;
    } | null;
    batches: { batchNumber: number; isUsed: boolean }[];
};

const statusLabels: Record<string, string> = {
    inactive: 'Inactive',
    waiting_batch: 'Waiting for batch selection',
    batch_selected: 'Judging in progress',
    judging: 'Judging in progress',
    completed: 'Turn completed',
};

export default function LiveTab({ competition, onChanged }: { competition: any; onChanged?: () => Promise<void> | void }) {
    const [live, setLive] = useState<LivePayload | null>(null);
    const [participants, setParticipants] = useState<any[]>([]);
    const [participantId, setParticipantId] = useState('');
    const [batchNumber, setBatchNumber] = useState('');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [liveCode, setLiveCode] = useState<string | null>(competition.liveStageCode || null);
    const [codeCopied, setCodeCopied] = useState(false);

    const competitionId = competition.id;
    const base = process.env.NEXT_PUBLIC_APP_URL || (typeof window !== 'undefined' ? window.location.origin : '');
    const lastRevisionRef = useRef('');

    const applyPayload = useCallback((payload: LivePayload) => {
        if (!isRevisionCurrent(payload.revision, lastRevisionRef.current)) return;
        lastRevisionRef.current = payload.revision;
        setLive(payload);
    }, []);

    const loadLive = useCallback(async () => {
        try {
            const res = await fetch(`/api/live?competitionId=${competitionId}`, { credentials: 'same-origin' });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to load live state');
            applyPayload(payload);
        } catch (err) {
            setError(errorMessage(err));
        }
    }, [competitionId, applyPayload]);

    const loadParticipants = useCallback(async () => {
        try {
            const res = await fetch(
                `/api/admin/participants?competitionId=${competitionId}&status=APPROVED&judged=false&pageSize=100`,
                { credentials: 'same-origin' },
            );
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to load participants');
            setParticipants(Array.isArray(payload) ? payload : payload.items ?? []);
        } catch (err) {
            setError(errorMessage(err));
        }
    }, [competitionId]);

    useEffect(() => {
        setLive(null);
        setParticipants([]);
        lastRevisionRef.current = '';
    }, [competitionId]);

    useEffect(() => {
        setLiveCode(competition.liveStageCode || null);
    }, [competition.liveStageCode]);

    useEffect(() => {
        void loadParticipants();
    }, [loadParticipants]);

    const activeJudged = live?.participant?.isJudged ?? false;
    useEffect(() => {
        if (activeJudged) void loadParticipants();
    }, [activeJudged, loadParticipants]);

    const { status } = useRealtimeChannel<LivePayload>({
        competitionId,
        surface: 'staff',
        onPatch: (patch) => applyPayload(patch.payload),
        onResync: () => {
            void loadLive();
        },
    });

    usePolling(loadLive, status === 'live' ? 15_000 : 3_000);

    const active = live?.participant || null;

    const runAction = async (action: string, payload: Record<string, unknown>, busyKey: string) => {
        setBusy(busyKey);
        setError('');
        setNotice('');
        try {
            const result = await post<LivePayload>('/api/live', { competitionId, action, ...payload });
            applyPayload(result);
            await loadParticipants();
            return result;
        } catch (err) {
            setError(errorMessage(err));
            return null;
        } finally {
            setBusy('');
        }
    };

    const setActive = async () => {
        if (!participantId) {
            setError('Select a participant first.');
            return;
        }
        const result = await runAction('activate', { currentParticipantId: participantId }, 'participant');
        if (result) {
            setParticipantId('');
            setBatchNumber('');
            setNotice('Participant is on stage. The stage now shows the available batch numbers.');
        }
    };

    const applyBatch = async () => {
        if (!batchNumber) {
            setError('Choose a batch number.');
            return;
        }
        const result = await runAction('assign_batch', { batchNumber: Number(batchNumber) }, 'batch');
        if (result) {
            setBatchNumber('');
            setNotice('Batch assigned and judging started.');
        }
    };

    const closeStage = async () => {
        const target = active?.name ?? 'the active participant';
        if (!window.confirm(`Close the stage and mark ${target} as judged? Judges who have not submitted will be skipped.`)) {
            return;
        }
        const result = await runAction('close', {}, 'close');
        if (result) setNotice(`${target} is now judged.`);
    };

    const resetAll = async () => {
        if (!window.confirm('Reset the live stage? The active participant and selected batch will be cleared.')) return;
        const result = await runAction('reset', {}, 'reset');
        if (result) setNotice('Live stage reset.');
    };

    const regenerateCode = async () => {
        if (!window.confirm('Generate a new stage code? Everyone using the previous code will have to enter the new one.')) return;
        setBusy('code');
        setError('');
        setNotice('');
        try {
            const result = await post<{ liveStageCode: string }>(`/api/admin/competitions/${competitionId}/live-code`, {});
            setLiveCode(result.liveStageCode);
            setNotice('A new live stage code was generated.');
            await onChanged?.();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const copyCode = async () => {
        if (!liveCode) return;
        try {
            await navigator.clipboard.writeText(liveCode);
            setCodeCopied(true);
            setTimeout(() => setCodeCopied(false), 1800);
        } catch {
            setError('Could not copy the code');
        }
    };

    return (
        <div className="space-y-6">
            {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>
            )}
            {notice && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{notice}</div>
            )}

            <div className="grid gap-6 lg:grid-cols-5">
                <div className="glass-card p-6 lg:col-span-2">
                    <h2 className="mb-4 flex flex-wrap items-center gap-2 font-bold text-white">
                        <Radio size={18} className="text-gold-400" /> Live stage <RealtimeBadge status={status} />
                    </h2>
                    <div className="space-y-4 text-sm">
                        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">Status</p>
                            <p className="mt-1 text-lg font-bold text-white">
                                {statusLabels[live?.state.status || 'inactive'] || live?.state.status || 'Loading...'}
                            </p>
                            {active && (
                                <p className="mt-1 text-turquoise-300">
                                    {active.name}
                                    {active.identifier ? ` (${active.identifier})` : ''}
                                    {active.group?.name ? ` · ${active.group.name}` : ''}
                                </p>
                            )}
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">Judge progress</p>
                            {active ? (
                                <>
                                    <p className="mt-1 font-bold text-white">
                                        {active.submittedCount} / {live?.judgeCount ?? 0} submitted
                                    </p>
                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-turquoise-500 to-gold-500 transition-all"
                                            style={{
                                                width: `${live?.judgeCount ? Math.min(100, (active.submittedCount / live.judgeCount) * 100) : 0}%`,
                                            }}
                                        />
                                    </div>
                                    <p className="mt-2 text-xs text-turquoise-400">
                                        {active.isJudged
                                            ? `Judged${active.average !== null ? ` · average ${active.average}` : ''}`
                                            : active.complete
                                              ? 'All judges submitted. Closing the turn…'
                                              : 'Waiting for the remaining judges.'}
                                    </p>
                                </>
                            ) : (
                                <p className="mt-1 text-turquoise-500">No participant is active.</p>
                            )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <button
                                onClick={closeStage}
                                disabled={!live?.state.currentParticipantId || active?.isJudged || busy !== ''}
                                className="flex items-center gap-2 rounded-xl border border-gold-500/30 px-3 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40"
                            >
                                {busy === 'close' ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                                Close stage &amp; mark judged
                            </button>
                            <button
                                onClick={resetAll}
                                disabled={busy !== ''}
                                className="flex items-center gap-2 rounded-xl border border-red-500/30 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-40"
                            >
                                {busy === 'reset' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Reset stage
                            </button>
                        </div>
                    </div>
                </div>

                <div className="space-y-6 lg:col-span-3">
                    <div className="glass-card p-6">
                        <h3 className="mb-4 flex items-center gap-2 font-bold text-white">
                            <UserCheck size={18} className="text-gold-400" /> Set the active participant
                        </h3>
                        <div className="flex flex-col gap-3 sm:flex-row">
                            <SearchableSelect
                                value={participantId}
                                onChange={(event) => setParticipantId(event.target.value)}
                                className="w-full rounded-xl border border-turquoise-700/40 bg-turquoise-900/30 px-4 py-2 text-sm text-white focus:outline-none focus:border-gold-500/50"
                            >
                                <option value="">-- Select approved, not judged participant --</option>
                                {participants.map((participant) => (
                                    <option key={participant.id} value={participant.id} className="bg-turquoise-950">
                                        {participant.name}
                                        {participant.identifier ? ` (${participant.identifier})` : ''}
                                        {participant.group?.name ? ` · ${participant.group.name}` : ''}
                                    </option>
                                ))}
                            </SearchableSelect>
                            <button
                                onClick={setActive}
                                disabled={busy !== ''}
                                className="btn-gold flex items-center justify-center gap-2 whitespace-nowrap px-4 py-2 text-sm disabled:opacity-50"
                            >
                                {busy === 'participant' && <Loader2 size={14} className="animate-spin" />} Set active
                            </button>
                        </div>
                        <p className="mt-3 text-xs text-turquoise-500">
                            The participant picks a number on the internal stage. The turn closes automatically when every assigned
                            judge has submitted, or when you close it manually.
                        </p>
                    </div>

                    <div className="glass-card p-6">
                        <h3 className="mb-4 text-white font-bold">Assign a batch (optional override)</h3>
                        <div className="flex flex-col gap-3 sm:flex-row">
                            <SearchableSelect
                                value={batchNumber}
                                onChange={(event) => setBatchNumber(event.target.value)}
                                disabled={!live?.state.currentParticipantId}
                                className="w-full rounded-xl border border-turquoise-700/40 bg-turquoise-900/30 px-4 py-2 text-sm text-white focus:outline-none focus:border-gold-500/50 disabled:opacity-40"
                            >
                                <option value="">-- Select batch --</option>
                                {(live?.batches ?? []).map((batch) => (
                                    <option
                                        key={batch.batchNumber}
                                        value={batch.batchNumber}
                                        disabled={batch.isUsed}
                                        className="bg-turquoise-950"
                                    >
                                        Batch #{batch.batchNumber}
                                        {batch.isUsed ? ' (used)' : ''}
                                    </option>
                                ))}
                            </SearchableSelect>
                            <button
                                onClick={applyBatch}
                                disabled={!live?.state.currentParticipantId || busy !== ''}
                                className="btn-turquoise flex items-center justify-center gap-2 whitespace-nowrap px-4 py-2 text-sm disabled:opacity-40"
                            >
                                {busy === 'batch' && <Loader2 size={14} className="animate-spin" />} Assign
                            </button>
                        </div>
                        {live?.state.currentBatchNumber && (
                            <p className="mt-3 text-xs text-turquoise-400">
                                Current batch: <span className="font-bold text-gold-400">#{live.state.currentBatchNumber}</span>
                            </p>
                        )}
                    </div>

                    <div className="glass-card p-6">
                        <h3 className="mb-2 flex items-center gap-2 font-bold text-white">
                            <KeyRound size={16} className="text-gold-400" /> Public stage access
                        </h3>
                        <p className="text-xs text-turquoise-500">
                            {competition.publicLiveStage
                                ? 'The Live stage button is visible on the public competition cards. Viewers must enter this code.'
                                : 'The public Live stage button is hidden. Enable it in Setup to share the stage.'}
                        </p>
                        <div className="mt-4 flex items-center gap-2">
                            <span className="rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-2 font-mono text-lg font-black tracking-[0.3em] text-gold-300">
                                {liveCode || '------'}
                            </span>
                            <button
                                onClick={copyCode}
                                disabled={!liveCode}
                                className="rounded-lg border border-white/10 p-2 text-turquoise-300 hover:bg-white/10 disabled:opacity-40"
                                title="Copy code"
                            >
                                <Copy size={14} />
                            </button>
                            <button
                                onClick={regenerateCode}
                                disabled={busy !== ''}
                                className="flex items-center gap-2 rounded-lg border border-gold-500/30 px-3 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40"
                            >
                                {busy === 'code' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                                {liveCode ? 'Regenerate' : 'Generate'}
                            </button>
                        </div>
                        {codeCopied && <p className="mt-2 text-xs text-emerald-300">Code copied.</p>}
                    </div>

                    <div className="glass-card p-6">
                        <h3 className="mb-2 flex items-center gap-2 font-bold text-white">
                            <Lock size={16} className="text-gold-400" /> Internal pages
                        </h3>
                        <p className="mb-4 text-xs text-turquoise-500">
                            Staff keep their signed-in control. Public viewers enter the code above to watch the same stage read-only.
                        </p>
                        <div className="grid gap-2 sm:grid-cols-3">
                            {[
                                { href: `/live/${competition.slug}`, label: 'Internal stage' },
                                { href: `/leaderboard/${competition.slug}`, label: 'Leaderboard' },
                                { href: `/register/${competition.slug}`, label: 'Registration' },
                            ].map((link) => (
                                <a
                                    key={link.href}
                                    href={`${base}${link.href}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-turquoise-300 hover:bg-white/10"
                                >
                                    {link.label} <ExternalLink size={12} />
                                </a>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
