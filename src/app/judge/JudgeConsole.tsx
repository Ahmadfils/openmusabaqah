'use client';

import SearchableSelect from '@/components/SearchableSelect';
import RealtimeBadge from '@/components/RealtimeBadge';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import ParticipantPhotoInput from '@/components/ParticipantPhotoInput';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
    ArrowLeft,
    BookOpen,
    ChevronRight,
    Download,
    Layers,
    Loader2,
    LogOut,
    Search,
    Trash2,
    Trophy,
    UserPlus,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import { del, errorMessage, post, put } from '@/lib/client-api';
import { usePolling } from '@/hooks/usePolling';
import { useRealtimeChannel } from '@/hooks/useRealtimeChannel';
import { useSurahs } from '@/hooks/useSurahs';
import { isRevisionCurrent } from '@/lib/live-revision';
import { criterionCap, initialScoreValues, resetToFullMarks } from '@/lib/scoring';
import { formatBirthdayInput, isValidBirthday, normalizeBirthday } from '@/lib/birthday';
import { DEFAULT_COUNTRY, getCountries } from '@/lib/countries';
import { participantPhotoDownloadUrl, participantPhotoUrl } from '@/lib/photo-url';
import {
    MAX_CITY_LENGTH,
    MAX_IDENTIFIER_LENGTH,
    MAX_NAME_LENGTH,
    MAX_PHONE_LENGTH,
    PHONE_ERROR_MESSAGE,
    PHONE_PATTERN,
    PHONE_PLACEHOLDER,
    formatPhoneInput,
    isValidPhone,
} from '@/lib/validation';
import {
    applyJudgeWorkspacePatch,
    type JudgeLivePatch,
    type JudgeLivePatchPayload,
} from '@/lib/realtime-patch';
import PassageViewer, { type PassageQuestion } from '@/components/PassageViewer';
import ReaderErrorBoundary from '@/components/mushaf/ReaderErrorBoundary';
import type { MushafContext } from '@/components/mushaf/MushafReader';
import GroupsTab from '@/app/admin/tabs/GroupsTab';
import QuestionsTab from '@/app/admin/tabs/QuestionsTab';
import ScoreControl, { type ScoreCriterion } from './ScoreControl';

const MushafReader = dynamic(() => import('@/components/mushaf/MushafReader'), { ssr: false });

type Criterion = ScoreCriterion;

const EMPTY_LIST: any[] = [];
const EMPTY_VALUES: Record<string, string> = {};

const statusLabel: Record<string, string> = {
    inactive: 'Inactive',
    waiting_batch: 'Waiting for batch',
    batch_selected: 'Judging',
    judging: 'Judging',
    completed: 'Turn completed',
};

const statusTone: Record<string, string> = {
    inactive: 'border-white/10 bg-white/5 text-turquoise-400',
    waiting_batch: 'border-gold-500/30 bg-gold-500/10 text-gold-300',
    batch_selected: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    judging: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    completed: 'border-turquoise-500/30 bg-turquoise-500/10 text-turquoise-300',
};

export default function JudgeConsole({
    user,
    mushafEnabled = true,
}: {
    user: {
        username: string;
        displayName: string | null;
        role: 'JUDGE' | 'ADMIN' | 'SUPERADMIN';
        homeHref: string | null;
    };
    mushafEnabled?: boolean;
}) {
    const router = useRouter();
    const [competitions, setCompetitions] = useState<any[]>([]);
    const [competitionId, setCompetitionId] = useState('');
    const [groupId, setGroupId] = useState('');
    const [workspace, setWorkspace] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState('');
    const [view, setView] = useState<'scoring' | 'content'>('scoring');
    const [contentTab, setContentTab] = useState<'groups' | 'questions'>('groups');
    const [contentGroups, setContentGroups] = useState<any[]>([]);
    const [contentLoading, setContentLoading] = useState(false);
    const contentRequestRef = useRef(0);

    const [nextParticipantId, setNextParticipantId] = useState('');

    const [scoringParticipant, setScoringParticipant] = useState<any>(null);
    const [scoreBatch, setScoreBatch] = useState('');
    const [values, setValues] = useState<Record<string, string>>({});
    const [notes, setNotes] = useState('');
    const [previewBatch, setPreviewBatch] = useState<{ groupId: string; batchNumber: number } | null>(null);
    const [mushafContext, setMushafContext] = useState<MushafContext | null>(null);

    const [showAdd, setShowAdd] = useState(false);
    const [addForm, setAddForm] = useState({
        name: '',
        identifier: '',
        birthday: '',
        country: DEFAULT_COUNTRY,
        city: '',
        phone: '',
        groupId: '',
        surahNumber: '',
        surahName: '',
        photo: '',
    });
    const countries = getCountries();
    const [participantSearch, setParticipantSearch] = useState('');
    const [judgedFilter, setJudgedFilter] = useState<'all' | 'no' | 'yes'>('all');
    const { surahs, loading: surahLoading } = useSurahs();
    const lastRevisionRef = useRef('');
    const lastPatchRef = useRef<JudgeLivePatch | null>(null);
    const liveStatusRef = useRef('inactive');

    const surahNameFor = (value: string) => {
        const index = Number(value);
        return Number.isInteger(index) && index >= 1 ? surahs[index - 1]?.surahName || '' : '';
    };

    const resetScoring = useCallback(() => {
        setScoringParticipant(null);
        setScoreBatch('');
        setValues({});
        setNotes('');
        setPreviewBatch(null);
    }, []);

    useEffect(() => {
        (async () => {
            try {
                const data = await fetch('/api/judge/competitions', { credentials: 'same-origin' }).then(async (res) => {
                    const payload = await res.json();
                    if (!res.ok) throw new Error(payload.error || 'Unable to load competitions');
                    return payload as any[];
                });
                setCompetitions(data);
                if (data[0]) setCompetitionId(data[0].id);
            } catch (err) {
                setError(errorMessage(err));
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const loadWorkspace = useCallback(
        async (quiet = false) => {
            if (!competitionId) return;
            if (!quiet) setRefreshing(true);
            try {
                const res = await fetch(`/api/judge/workspace?competitionId=${competitionId}${groupId ? `&groupId=${groupId}` : ''}`, {
                    credentials: 'same-origin',
                });
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || 'Unable to load workspace');
                const revision = typeof payload.revision === 'string' ? payload.revision : '';
                const stale = !isRevisionCurrent(revision, lastRevisionRef.current);
                const next =
                    stale && lastPatchRef.current
                        ? applyJudgeWorkspacePatch(payload, lastPatchRef.current)
                        : payload;
                if (!stale) lastRevisionRef.current = revision;
                setWorkspace(next);
                setError('');
            } catch (err) {
                if (!quiet) setError(errorMessage(err));
            } finally {
                if (!quiet) setRefreshing(false);
            }
        },
        [competitionId, groupId],
    );

    useEffect(() => {
        if (!competitionId) return;
        void loadWorkspace();
    }, [competitionId, groupId, loadWorkspace]);

    useEffect(() => {
        lastRevisionRef.current = '';
        lastPatchRef.current = null;
    }, [competitionId]);

    const applyPatch = useCallback((patch: JudgeLivePatch) => {
        if (!isRevisionCurrent(patch.revision, lastRevisionRef.current)) return;
        lastRevisionRef.current = patch.revision;
        lastPatchRef.current = patch;
        setWorkspace((current: any) => applyJudgeWorkspacePatch(current, patch));
    }, []);

    const { status } = useRealtimeChannel<JudgeLivePatchPayload>({
        competitionId,
        surface: 'staff',
        enabled: Boolean(competitionId),
        onPatch: applyPatch,
        onResync: () => {
            void loadWorkspace(true);
        },
    });

    usePolling(() => loadWorkspace(true), status === 'live' ? 15_000 : 3_000, {
        enabled: Boolean(competitionId),
        immediate: false,
    });

    const competition = workspace?.competition;
    const selectedCompetition = competitions.find((item) => item.id === competitionId);
    const canManageContent = selectedCompetition?.canManageContent === true;
    const contentView = view === 'content' && canManageContent;
    const contentCompetition = useMemo(
        () => ({
            id: competitionId,
            name: selectedCompetition?.name ?? '',
            organization: workspace?.competition?.organization ?? null,
            groups: contentGroups,
        }),
        [competitionId, selectedCompetition?.name, workspace?.competition?.organization, contentGroups],
    );

    const loadContentGroups = useCallback(async () => {
        if (!competitionId) return;
        const request = ++contentRequestRef.current;
        setContentLoading(true);
        try {
            const res = await fetch(`/api/admin/groups?competitionId=${competitionId}`, {
                credentials: 'same-origin',
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to load groups');
            if (request === contentRequestRef.current) setContentGroups(payload);
        } catch (err) {
            if (request === contentRequestRef.current) setError(errorMessage(err));
        } finally {
            if (request === contentRequestRef.current) setContentLoading(false);
        }
    }, [competitionId]);

    useEffect(() => {
        if (!canManageContent) {
            setView('scoring');
            setContentGroups([]);
        }
    }, [canManageContent]);

    useEffect(() => {
        if (view === 'content' && canManageContent) void loadContentGroups();
    }, [view, canManageContent, loadContentGroups]);

    const participants: any[] = workspace?.participants ?? EMPTY_LIST;
    const batches: any[] = workspace?.batches ?? EMPTY_LIST;
    const liveState = workspace?.liveState;
    const liveStatus: string = liveState?.status || 'inactive';
    const liveBatchNumber: number | null = liveState?.currentBatchNumber ?? null;
    const activeParticipant =
        liveStatus === 'completed'
            ? null
            : participants.find((participant) => participant.id === liveState?.currentParticipantId) || null;

    const criteria: Criterion[] = competition?.scoringCriteria || [];
    const pointsMode: 'FIXED' | 'PERCENT' = competition?.pointsMode || 'FIXED';
    const maxPoints = pointsMode === 'PERCENT' ? 100 : criteria.reduce((sum, criterion) => sum + criterion.max, 0);

    const selectableParticipants = useMemo(
        () => participants.filter((participant) => participant.status === 'APPROVED' && !participant.judged),
        [participants],
    );

    const visibleParticipants = useMemo(() => {
        const query = participantSearch.trim().toLowerCase();
        return participants.filter((participant) => {
            if (judgedFilter === 'no' && participant.judged) return false;
            if (judgedFilter === 'yes' && !participant.judged) return false;
            if (!query) return true;
            return [participant.name, participant.identifier, participant.registrationCode]
                .filter(Boolean)
                .some((value: string) => value.toLowerCase().includes(query));
        });
    }, [participants, participantSearch, judgedFilter]);

    const batchesFor = (participant: any) =>
        batches.filter((batch) => (participant?.groupId ? batch.groupId === participant.groupId : true));

    const displayTarget = scoringParticipant ?? activeParticipant;
    const groupBatches = useMemo(() => {
        if (!displayTarget) return batches;
        return batches.filter((batch) => (displayTarget.groupId ? batch.groupId === displayTarget.groupId : true));
    }, [batches, displayTarget]);

    const passageParticipant = scoringParticipant ?? activeParticipant;
    const passageQuestions = useMemo<PassageQuestion[]>(() => {
        if (passageParticipant) {
            const groupId = passageParticipant.groupId;
            return batches
                .filter((batch) => (groupId ? batch.groupId === groupId : true))
                .flatMap((batch) => batch.questions ?? []);
        }
        if (previewBatch) {
            const batch = batches.find(
                (item) => item.groupId === previewBatch.groupId && item.batchNumber === previewBatch.batchNumber,
            );
            return batch?.questions ?? [];
        }
        return [];
    }, [batches, passageParticipant, previewBatch]);

    const passageBatch = passageParticipant
        ? scoringParticipant?.id === passageParticipant.id && scoreBatch
            ? Number(scoreBatch)
            : passageParticipant.batchNumber ?? null
        : previewBatch?.batchNumber ?? null;

    const headerMushafQuestion = useMemo(
        () => passageQuestions.find((question) => question.number === passageBatch) ?? passageQuestions[0],
        [passageQuestions, passageBatch],
    );

    const openMushaf = (question: PassageQuestion) => {
        const ayah = question.startAyah ?? 1;
        const range =
            question.endAyah && question.endAyah !== ayah ? `${ayah}–${question.endAyah}` : String(ayah);
        setMushafContext({
            label: `Batch #${question.number} · ${question.surah} · ${range}`,
            surahNumber: question.surahNumber,
            ayah,
        });
    };

    const startScoring = (participant: any, batchNumber?: number | null) => {
        setNotice('');
        setPreviewBatch(null);
        const batch =
            batchNumber ??
            participant.batchNumber ??
            (participant.id === liveState?.currentParticipantId ? liveState?.currentBatchNumber : null);
        setScoringParticipant(participant);
        setScoreBatch(batch ? String(batch) : '');
        setValues(initialScoreValues(criteria, pointsMode, participant.myScore?.criteria ?? null));
        setNotes(participant.myScore?.notes || '');
    };

    useEffect(() => {
        if (!scoringParticipant) return;
        const fresh = participants.find((participant) => participant.id === scoringParticipant.id);
        if (fresh && fresh !== scoringParticipant) setScoringParticipant(fresh);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [participants]);

    useEffect(() => {
        const previous = liveStatusRef.current;
        liveStatusRef.current = liveStatus;
        if (liveStatus === 'completed' && previous !== 'completed') resetScoring();
    }, [liveStatus, resetScoring]);

    // Show the active participant in Score Control as soon as they are on stage.
    useEffect(() => {
        if (!activeParticipant) return;
        if (scoringParticipant?.id === activeParticipant.id) return;
        if (scoringParticipant && !scoringParticipant.judged) return;
        startScoring(activeParticipant, activeParticipant.batchNumber ?? liveBatchNumber);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeParticipant?.id]);

    // Follow the stage automatically once the participant picks a batch.
    useEffect(() => {
        if (!activeParticipant || liveStatus !== 'judging' || !liveBatchNumber) return;
        if (scoringParticipant && scoringParticipant.id !== activeParticipant.id && !scoringParticipant.judged) return;
        if (scoringParticipant?.id === activeParticipant.id && scoreBatch === String(liveBatchNumber)) return;
        startScoring(activeParticipant, liveBatchNumber);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeParticipant?.id, liveStatus, liveBatchNumber, scoringParticipant?.id, scoringParticipant?.judged, scoreBatch]);

    const chooseBatch = async (batch: any) => {
        setError('');
        setPreviewBatch(null);

        if (activeParticipant && !activeParticipant.judged) {
            startScoring(activeParticipant, batch.batchNumber);
            if (liveStatus === 'waiting_batch') {
                setBusy('batch');
                setNotice('');
                try {
                    await post('/api/live', {
                        competitionId,
                        action: 'assign_batch',
                        batchNumber: batch.batchNumber,
                    });
                    setNotice(`Batch #${batch.batchNumber} is now being judged.`);
                    await loadWorkspace();
                } catch (err) {
                    setError(errorMessage(err));
                } finally {
                    setBusy('');
                }
            }
            return;
        }

        if (scoringParticipant) {
            setScoreBatch(String(batch.batchNumber));
            return;
        }

        setPreviewBatch({ groupId: batch.groupId, batchNumber: batch.batchNumber });
    };

    const handleScoreBatchChange = (value: string) => {
        if (!value) {
            setScoreBatch('');
            return;
        }
        if (displayTarget && activeParticipant && displayTarget.id === activeParticipant.id && liveStatus === 'waiting_batch') {
            const batch = batchesFor(displayTarget).find((item) => String(item.batchNumber) === value);
            if (batch && !batch.isUsed) {
                void chooseBatch(batch);
                return;
            }
        }
        setScoreBatch(value);
    };

    const setActiveParticipant = async () => {
        if (!nextParticipantId) {
            setError('Select a participant first.');
            return;
        }
        setBusy('active');
        setError('');
        try {
            await post('/api/live', {
                competitionId,
                action: 'activate',
                currentParticipantId: nextParticipantId,
            });
            setNextParticipantId('');
            setScoringParticipant(null);
            setScoreBatch('');
            setValues({});
            setNotes('');
            setPreviewBatch(null);
            setNotice('Active participant updated. The internal stage now shows the batch numbers.');
            await loadWorkspace();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const closeStage = async () => {
        if (!activeParticipant) {
            setError('No participant is active on the stage.');
            return;
        }
        if (
            !window.confirm(
                `Close the stage and mark ${activeParticipant.name} as judged? Judges who have not submitted will be skipped.`,
            )
        ) {
            return;
        }
        setBusy('close');
        setError('');
        setNotice('');
        try {
            await post('/api/live', { competitionId, action: 'close' });
            resetScoring();
            setNotice(`${activeParticipant.name} is now judged.`);
            await loadWorkspace();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const updateParticipantBatch = async (participant: any, value: string) => {
        setBusy(`batch-${participant.id}`);
        setError('');
        try {
            await put('/api/judge/participants', {
                id: participant.id,
                batchNumber: value ? Number(value) : null,
            });
            await loadWorkspace();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const submitScore = async () => {
        if (!scoringParticipant) return;
        setBusy('score');
        setError('');
        setNotice('');
        try {
            const payload = {
                competitionId,
                participantId: scoringParticipant.id,
                criteria: Object.fromEntries(
                    criteria.map((criterion) => [criterion.key, Number(values[criterion.key] || criterionCap(criterion, pointsMode))]),
                ),
                notes: notes.trim() || undefined,
                batchNumber: scoreBatch ? Number(scoreBatch) : undefined,
            };
            const result = await post<any>('/api/judge/score', payload);
            if (result.completedNow) resetScoring();
            setNotice(
                result.completedNow
                    ? `All judges submitted. Final average: ${result.average ?? result.score.points}`
                    : `Score saved (${result.score.points} pts). Waiting for the other judges (${result.progress.submittedCount}/${result.progress.judgeCount}).`,
            );
            await loadWorkspace();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const clearScore = () => {
        setValues(resetToFullMarks(criteria, pointsMode));
    };

    const addParticipant = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!addForm.name.trim()) return;
        if (addForm.birthday && !isValidBirthday(addForm.birthday)) {
            setError('Birthday must use DD/MM/YYYY format.');
            return;
        }
        if (addForm.phone && !isValidPhone(addForm.phone)) {
            setError(PHONE_ERROR_MESSAGE);
            return;
        }
        setBusy('add');
        setError('');
        try {
            await post('/api/judge/participants', {
                competitionId,
                name: addForm.name,
                identifier: addForm.identifier || undefined,
                birthday: addForm.birthday ? normalizeBirthday(addForm.birthday) : undefined,
                country: addForm.country || undefined,
                city: addForm.city || undefined,
                phone: addForm.phone || undefined,
                photo: addForm.photo || undefined,
                groupId: addForm.groupId || undefined,
                surahNumber: addForm.surahNumber ? Number(addForm.surahNumber) : undefined,
                surahName: addForm.surahNumber ? addForm.surahName || undefined : undefined,
            });
            setAddForm({
                name: '',
                identifier: '',
                birthday: '',
                country: DEFAULT_COUNTRY,
                city: '',
                phone: '',
                groupId: '',
                surahNumber: '',
                surahName: '',
                photo: '',
            });
            setShowAdd(false);
            setNotice('Participant added.');
            await loadWorkspace();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const removeParticipant = async (participant: any) => {
        if (!window.confirm(`Delete ${participant.name}? Their scores will also be removed.`)) return;
        setBusy(`delete-${participant.id}`);
        setError('');
        try {
            await del(`/api/judge/participants?id=${participant.id}`);
            if (scoringParticipant?.id === participant.id) {
                setScoringParticipant(null);
                setScoreBatch('');
                setValues({});
                setNotes('');
            }
            setNotice(`${participant.name} deleted.`);
            await loadWorkspace();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const logout = async () => {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
        router.push('/login');
        router.refresh();
    };

    if (loading) {
        return <div className="flex min-h-screen items-center justify-center text-turquoise-400">Loading judge console...</div>;
    }

    const judgeCount = workspace?.judgeCount ?? 0;

    const scoreControl = (
        <ScoreControl
            criteria={criteria}
            pointsMode={pointsMode}
            values={scoringParticipant ? values : EMPTY_VALUES}
            notes={scoringParticipant ? notes : ''}
            busy={busy === 'score'}
            disabled={!scoringParticipant || !scoreBatch}
            disabledHint={displayTarget ? 'Waiting for the participant to pick a batch.' : undefined}
            submitLabel={scoringParticipant?.myScore ? 'Update score' : 'Submit score'}
            onValueChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
            onNotesChange={setNotes}
            onSubmit={submitScore}
            onClear={clearScore}
        />
    );

    const readerScorePanel = (
        <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Trophy size={16} className="text-gold-400" /> Score
                </h2>
                <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-turquoise-400">
                    {pointsMode === 'PERCENT' ? 'Percent' : 'Fixed'} · {maxPoints}
                </span>
            </div>
            {displayTarget ? (
                <div className="rounded-xl border border-gold-500/20 bg-gold-500/5 p-3">
                    <div className="flex items-center gap-2.5">
                        <ParticipantAvatar
                            src={participantPhotoUrl(displayTarget.id, displayTarget.photoKey, displayTarget.photoUpdatedAt)}
                            name={displayTarget.name}
                            size="sm"
                        />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-white">{displayTarget.name}</p>
                            <p className="mt-0.5 text-[10px] text-turquoise-400">
                                {displayTarget.group?.name || 'No group'} ·{' '}
                                {scoreBatch ? `Batch #${scoreBatch}` : 'No batch'} · submitted{' '}
                                {displayTarget.submittedCount}/{judgeCount}
                            </p>
                        </div>
                        {(() => {
                            const photoUrl = participantPhotoUrl(displayTarget.id, displayTarget.photoKey, displayTarget.photoUpdatedAt);
                            return photoUrl ? (
                                <a
                                    href={participantPhotoDownloadUrl(photoUrl)}
                                    title="Download passport photo"
                                    className="rounded-lg border border-gold-500/30 p-1.5 text-gold-300 hover:bg-gold-500/10"
                                >
                                    <Download size={13} />
                                </a>
                            ) : null;
                        })()}
                    </div>
                </div>
            ) : (
                <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-turquoise-400">
                    Start scoring a participant from the console, then the score sheet appears here while the
                    Mushaf stays open.
                </p>
            )}
            {scoreControl}
        </div>
    );

    return (
        <>
        <main className="min-h-screen p-3 md:p-5">
            <div className="mx-auto max-w-7xl space-y-4">
                <header className="glass-card flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                    <div className="flex flex-wrap items-center gap-4">
                        <Link href="/" className="gold-text flex items-center gap-2 font-bold">
                            <BookOpen size={16} /> OpenMusabaqa
                        </Link>
                        <div className="h-6 w-px bg-white/10" />
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">Competition</span>
                            <SearchableSelect
                                value={competitionId}
                                onChange={(event) => {
                                    setCompetitionId(event.target.value);
                                    setGroupId('');
                                    setWorkspace(null);
                                    setScoringParticipant(null);
                                    setScoreBatch('');
                                    setValues({});
                                    setNotes('');
                                    setPreviewBatch(null);
                                    setView('scoring');
                                    setContentGroups([]);
                                }}
                                className="cursor-pointer border-b border-gold-500/30 bg-transparent px-2 py-1 text-sm font-bold text-white focus:outline-none"
                            >
                                {competitions.length === 0 && <option value="">No competitions assigned</option>}
                                {competitions.map((item) => (
                                    <option key={item.id} value={item.id} className="bg-turquoise-950">
                                        {item.name}
                                    </option>
                                ))}
                            </SearchableSelect>
                        </div>
                        {competition && view === 'scoring' && (
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">Group</span>
                                <SearchableSelect
                                    value={groupId}
                                    onChange={(event) => {
                                        setGroupId(event.target.value);
                                        setScoringParticipant(null);
                                        setScoreBatch('');
                                        setValues({});
                                        setNotes('');
                                        setPreviewBatch(null);
                                    }}
                                    className="cursor-pointer border-b border-turquoise-700/40 bg-transparent px-2 py-1 text-sm text-white focus:outline-none"
                                >
                                    <option value="" className="bg-turquoise-950">
                                        All groups
                                    </option>
                                    {competition.groups?.map((group: any) => (
                                        <option key={group.id} value={group.id} className="bg-turquoise-950">
                                            {group.name}
                                        </option>
                                    ))}
                                </SearchableSelect>
                            </div>
                        )}
                    </div>
                    <div className="flex items-center gap-4">
                        <RealtimeBadge status={status} />
                        {refreshing && <Loader2 size={14} className="animate-spin text-turquoise-500" />}
                        {user.homeHref && (
                            <Link
                                href={user.homeHref}
                                className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-turquoise-300 hover:bg-white/10 hover:text-white"
                            >
                                <ArrowLeft size={13} /> Dashboard
                            </Link>
                        )}
                        <div className="text-right">
                            <p className="text-xs font-bold text-white">{user.displayName || user.username}</p>
                            <p className="text-[10px] uppercase tracking-widest text-turquoise-500">
                                {user.role === 'JUDGE' ? 'Judge' : user.role === 'ADMIN' ? 'Administrator' : 'Superadmin'}
                            </p>
                        </div>
                        <button
                            onClick={logout}
                            className="rounded-lg border border-white/10 p-2 text-turquoise-400 transition hover:bg-white/10 hover:text-white"
                            title="Sign out"
                        >
                            <LogOut size={16} />
                        </button>
                    </div>
                </header>

                {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
                {notice && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{notice}</div>}

                {!competitionId ? (
                    <div className="glass-card p-10 text-center text-turquoise-400">
                        No competition is assigned to your account yet. Ask your organization admin to assign you.
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                onClick={() => setView('scoring')}
                                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all ${
                                    view === 'scoring'
                                        ? 'bg-gold-500 text-turquoise-950 shadow-lg shadow-gold-500/20'
                                        : 'glass-card text-turquoise-300 hover:text-white'
                                }`}
                            >
                                <Trophy size={15} /> Scoring
                            </button>
                            {canManageContent && (
                                <button
                                    onClick={() => setView('content')}
                                    className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all ${
                                        view === 'content'
                                            ? 'bg-gold-500 text-turquoise-950 shadow-lg shadow-gold-500/20'
                                            : 'glass-card text-turquoise-300 hover:text-white'
                                    }`}
                                >
                                    <Layers size={15} /> Content
                                </button>
                            )}
                            {mushafEnabled && headerMushafQuestion && (
                                <button
                                    onClick={() => openMushaf(headerMushafQuestion)}
                                    title="Open the current passage in the Mushaf reader"
                                    className="glass-card ml-auto flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-turquoise-300 transition hover:text-white"
                                >
                                    <BookOpen size={15} /> Mushaf
                                </button>
                            )}
                        </div>

                        {view === 'content' && canManageContent && (
                            <div className="space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => setContentTab('groups')}
                                            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                                                contentTab === 'groups'
                                                    ? 'border-turquoise-500/40 bg-turquoise-500/15 text-turquoise-200'
                                                    : 'border-white/10 bg-white/5 text-turquoise-400 hover:text-white'
                                            }`}
                                        >
                                            Groups
                                        </button>
                                        <button
                                            onClick={() => setContentTab('questions')}
                                            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                                                contentTab === 'questions'
                                                    ? 'border-turquoise-500/40 bg-turquoise-500/15 text-turquoise-200'
                                                    : 'border-white/10 bg-white/5 text-turquoise-400 hover:text-white'
                                            }`}
                                        >
                                            Questions
                                        </button>
                                    </div>
                                    {user.role === 'JUDGE' && (
                                        <p className="text-[10px] uppercase tracking-widest text-turquoise-500">
                                            Showing only content you created
                                        </p>
                                    )}
                                </div>
                                {contentLoading && contentGroups.length === 0 ? (
                                    <div className="glass-card flex justify-center p-10">
                                        <Loader2 className="animate-spin text-gold-500" size={26} />
                                    </div>
                                ) : contentTab === 'groups' ? (
                                    <GroupsTab competition={contentCompetition} onChanged={loadContentGroups} />
                                ) : (
                                    <QuestionsTab competition={contentCompetition} onChanged={loadContentGroups} />
                                )}
                            </div>
                        )}
                        <div
                            className={`grid gap-4 lg:grid-cols-12 lg:items-start ${contentView ? 'hidden' : ''}`}
                        >
                            <div className="space-y-4 lg:col-span-3">
                                <div className="glass-card p-4">
                                    <div className="mb-4 flex items-center justify-between gap-2">
                                        <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                                            <ChevronRight size={16} className="text-gold-400" /> Turn Control
                                        </h2>
                                        <span
                                            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest ${
                                                statusTone[liveStatus] || statusTone.inactive
                                            }`}
                                        >
                                            {statusLabel[liveStatus] || liveStatus}
                                        </span>
                                    </div>

                                    <label
                                        htmlFor="next-participant"
                                        className="mb-1 block text-[9px] font-bold uppercase tracking-widest text-turquoise-500"
                                    >
                                        Select participant
                                    </label>
                                    <SearchableSelect
                                        id="next-participant"
                                        value={nextParticipantId}
                                        onChange={(event) => setNextParticipantId(event.target.value)}
                                        className="mb-2 w-full rounded-xl border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    >
                                        <option value="">-- Select participant --</option>
                                        {selectableParticipants.map((participant) => (
                                            <option key={participant.id} value={participant.id} className="bg-turquoise-950">
                                                {participant.name}
                                                {participant.group?.name ? ` · ${participant.group.name}` : ''}
                                            </option>
                                        ))}
                                    </SearchableSelect>
                                    <button
                                        onClick={setActiveParticipant}
                                        disabled={busy !== '' || !nextParticipantId}
                                        className="btn-gold flex w-full items-center justify-center gap-2 px-4 py-2 text-sm disabled:opacity-50"
                                    >
                                        {busy === 'active' ? (
                                            <Loader2 size={14} className="animate-spin" />
                                        ) : (
                                            <ChevronRight size={14} />
                                        )}
                                        Set active participant
                                    </button>

                                    <div className="mt-4 border-t border-white/10 pt-3">
                                        <p className="text-[9px] font-bold uppercase tracking-widest text-turquoise-500">Judges scoring</p>
                                        <p className="mt-1 text-xs text-turquoise-300">
                                            {(workspace?.judges || [])
                                                .map((judge: any) => judge.displayName || judge.username)
                                                .join(', ') || '—'}
                                        </p>
                                    </div>

                                    {user.role !== 'JUDGE' && (
                                        <div className="mt-3 border-t border-white/10 pt-3">
                                            <button
                                                onClick={closeStage}
                                                disabled={!activeParticipant || activeParticipant.judged || busy !== ''}
                                                className="flex w-full items-center justify-center gap-2 rounded-xl border border-gold-500/30 px-4 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40"
                                            >
                                                {busy === 'close' ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <XCircle size={14} />
                                                )}
                                                Close stage &amp; mark judged
                                            </button>
                                            <p className="mt-2 text-[9px] text-turquoise-500">
                                                Admin only. Judges who have not submitted are skipped.
                                            </p>
                                        </div>
                                    )}
                                </div>

                                <div className="glass-card p-4">
                                    <div className="mb-3 flex items-center justify-between gap-2">
                                        <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                                            <Layers size={16} className="text-gold-400" /> Batches
                                        </h2>
                                        <span className="text-[9px] font-bold uppercase tracking-widest text-turquoise-500">
                                            {displayTarget?.group?.name || 'All groups'}
                                        </span>
                                    </div>

                                    {groupBatches.length === 0 ? (
                                        <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-turquoise-500">
                                            No batches are available for this group.
                                        </p>
                                    ) : (
                                        <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                                            {groupBatches.map((batch) => {
                                                const isCurrent =
                                                    liveState?.currentParticipantId === displayTarget?.id &&
                                                    liveState?.currentBatchNumber === batch.batchNumber &&
                                                    liveStatus !== 'inactive';
                                                const isSelected = displayTarget
                                                    ? scoreBatch === String(batch.batchNumber) &&
                                                      (!displayTarget.groupId || displayTarget.groupId === batch.groupId)
                                                    : previewBatch?.batchNumber === batch.batchNumber &&
                                                      previewBatch?.groupId === batch.groupId;
                                                const stageLocked = Boolean(
                                                    displayTarget &&
                                                        activeParticipant &&
                                                        displayTarget.id === activeParticipant.id &&
                                                        (liveStatus === 'judging' || activeParticipant.judged),
                                                );
                                                const disabled = batch.isUsed || (stageLocked && !isCurrent);
                                                return (
                                                    <button
                                                        key={`${batch.groupId}-${batch.batchNumber}`}
                                                        type="button"
                                                        onClick={() => void chooseBatch(batch)}
                                                        disabled={disabled || busy === 'batch'}
                                                        className={`w-full rounded-xl border p-3 text-left transition ${
                                                            disabled
                                                                ? 'cursor-not-allowed border-turquoise-700/20 bg-white/[0.02] opacity-50'
                                                                : isSelected
                                                                  ? 'border-gold-500 bg-gold-500/10'
                                                                  : isCurrent
                                                                    ? 'border-emerald-500/60 bg-emerald-500/10'
                                                                    : 'border-turquoise-700/20 bg-white/5 hover:bg-white/10'
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="flex items-center gap-2 text-sm font-bold text-white">
                                                                <Layers size={13} className="text-gold-400/60" /> Batch #{batch.batchNumber}
                                                            </span>
                                                            <span className="text-[9px] font-bold text-turquoise-500">
                                                                {batch.questions.length}Q
                                                            </span>
                                                        </div>
                                                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[9px] font-bold uppercase tracking-widest">
                                                            <span className={batch.isUsed ? 'text-turquoise-600' : 'text-turquoise-400'}>
                                                                {batch.isUsed ? 'Used' : 'Available'}
                                                            </span>
                                                            {!displayTarget && <span className="text-turquoise-600">· {batch.groupName}</span>}
                                                            {isCurrent && <span className="text-emerald-400">· Participant&apos;s choice</span>}
                                                            {isSelected && <span className="text-gold-400">· Selected</span>}
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    <p className="mt-3 text-[10px] leading-relaxed text-turquoise-500">
                                        {displayTarget
                                            ? liveStatus === 'waiting_batch'
                                                ? 'Tap the batch the participant announces to start judging.'
                                                : 'Tap a batch to show its passage and score sheet.'
                                            : 'Tap a batch to preview its passage, then set an active participant to score.'}
                                    </p>
                                </div>
                            </div>

                            <div className="lg:col-span-5 xl:col-span-6">
                                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1">
                                    <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                                        <BookOpen size={16} className="text-gold-400" /> Current recitation
                                    </h2>
                                    {passageParticipant ? (
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                                            {passageParticipant.name} · {passageParticipant.group?.name || 'No group'} ·{' '}
                                            {passageBatch ? `Batch #${passageBatch}` : 'Waiting for batch'}
                                        </span>
                                    ) : previewBatch ? (
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">
                                            Batch #{previewBatch.batchNumber} preview
                                        </span>
                                    ) : null}
                                </div>

                                {passageBatch !== null && passageQuestions.length > 0 ? (
                                    <PassageViewer
                                        questions={passageQuestions}
                                        batchNumber={passageBatch}
                                        onOpenMushaf={mushafEnabled ? openMushaf : undefined}
                                        className="min-h-[420px] lg:max-h-[calc(100vh-9rem)]"
                                    />
                                ) : (
                                    <div className="glass-card flex min-h-[420px] flex-col items-center justify-center border-2 border-dashed border-turquoise-500/20 p-8 text-center">
                                        <BookOpen size={56} className="mb-4 text-turquoise-800" />
                                        <h3 className="text-2xl font-black uppercase tracking-tight text-white">
                                            {passageParticipant || activeParticipant ? 'Waiting for batch' : 'Session inactive'}
                                        </h3>
                                        <p className="mt-2 max-w-sm text-xs leading-relaxed text-turquoise-500">
                                            {passageParticipant
                                                ? 'Choose a batch in Score Control or tap one in Batches to display its passage.'
                                                : activeParticipant
                                                  ? `${activeParticipant.name} is waiting to pick a batch on the stage.`
                                                  : 'Set an active participant, then tap a batch to display its passage.'}
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="lg:col-span-4 xl:col-span-3">
                                <div className="glass-card p-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
                                    <div className="mb-2 flex items-start justify-between gap-2">
                                        <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                                            <Trophy size={16} className="text-gold-400" /> Score Control
                                        </h2>
                                        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-turquoise-400">
                                            {pointsMode === 'PERCENT' ? 'Percent' : 'Fixed'} · {maxPoints}
                                        </span>
                                    </div>

                                    {displayTarget ? (
                                        <>
                                            <div className="mb-3 rounded-xl border border-gold-500/20 bg-gold-500/5 p-3">
                                                <div className="flex items-center gap-2.5">
                                                    <ParticipantAvatar
                                                        src={participantPhotoUrl(displayTarget.id, displayTarget.photoKey, displayTarget.photoUpdatedAt)}
                                                        name={displayTarget.name}
                                                        size="sm"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <p className="truncate text-sm font-bold text-white">{displayTarget.name}</p>
                                                            {liveStatus === 'judging' && displayTarget.id === activeParticipant?.id && (
                                                                <span className="flex shrink-0 items-center gap-1 text-[8px] font-bold uppercase tracking-widest text-emerald-300">
                                                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Live
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-[10px] text-turquoise-400">
                                                            {displayTarget.group?.name || 'No group'} · submitted{' '}
                                                            {displayTarget.submittedCount}/{judgeCount}
                                                        </p>
                                                    </div>
                                                    {(() => {
                                                        const photoUrl = participantPhotoUrl(displayTarget.id, displayTarget.photoKey, displayTarget.photoUpdatedAt);
                                                        return photoUrl ? (
                                                            <a
                                                                href={participantPhotoDownloadUrl(photoUrl)}
                                                                title="Download passport photo"
                                                                className="rounded-lg border border-gold-500/30 p-1.5 text-gold-300 hover:bg-gold-500/10"
                                                            >
                                                                <Download size={13} />
                                                            </a>
                                                        ) : null;
                                                    })()}
                                                </div>
                                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                                    {displayTarget.judged && (
                                                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest text-emerald-300">
                                                            Judged
                                                        </span>
                                                    )}
                                                    {displayTarget.myScore && (
                                                        <span className="rounded-full border border-gold-500/30 bg-gold-500/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest text-gold-300">
                                                            My score {displayTarget.myScore.points}
                                                        </span>
                                                    )}
                                                    {typeof displayTarget.average === 'number' && (
                                                        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest text-turquoise-300">
                                                            Avg {displayTarget.average}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="mb-3">
                                                <label
                                                    htmlFor="score-batch"
                                                    className="mb-1 block text-[9px] font-bold uppercase tracking-widest text-turquoise-500"
                                                >
                                                    Batch
                                                </label>
                                                <SearchableSelect
                                                    id="score-batch"
                                                    value={scoreBatch}
                                                    onChange={(event) => handleScoreBatchChange(event.target.value)}
                                                    disabled={!scoringParticipant}
                                                    className="w-full rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none disabled:opacity-40"
                                                >
                                                    <option value="">No batch</option>
                                                    {batchesFor(displayTarget).map((batch) => (
                                                        <option
                                                            key={`${batch.groupId}-${batch.batchNumber}`}
                                                            value={batch.batchNumber}
                                                            className="bg-turquoise-950"
                                                        >
                                                            Batch #{batch.batchNumber}
                                                            {batch.isUsed ? ' (used)' : ''}
                                                        </option>
                                                    ))}
                                                </SearchableSelect>
                                            </div>
                                        </>
                                    ) : (
                                        <p className="mb-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-turquoise-500">
                                            Select the participant on stage or from the list to score.
                                        </p>
                                    )}

                                    {scoreControl}
                                </div>
                            </div>
                        </div>

                        <div className={`glass-card p-5 ${contentView ? 'hidden' : ''}`}>
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                                    <Users size={16} className="text-gold-400" /> Participants
                                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-turquoise-500">
                                        {visibleParticipants.length}
                                    </span>
                                </h2>
                                <button
                                    onClick={() => setShowAdd((value) => !value)}
                                    className="flex items-center gap-1 rounded-lg border border-gold-500/30 px-3 py-1.5 text-xs font-semibold text-gold-400 hover:bg-gold-500/10"
                                >
                                    {showAdd ? <X size={13} /> : <UserPlus size={13} />}
                                    {showAdd ? 'Cancel' : 'Add participant'}
                                </button>
                            </div>

                            {showAdd && (
                                <form onSubmit={addParticipant} className="mb-5 grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2 xl:grid-cols-4">
                                    <input
                                        required
                                        maxLength={MAX_NAME_LENGTH}
                                        placeholder="Full name"
                                        value={addForm.name}
                                        onChange={(event) => setAddForm({ ...addForm, name: event.target.value })}
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    />
                                    <input
                                        maxLength={MAX_IDENTIFIER_LENGTH}
                                        placeholder="Identifier (optional)"
                                        value={addForm.identifier}
                                        onChange={(event) => setAddForm({ ...addForm, identifier: event.target.value })}
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    />
                                    <input
                                        placeholder="Birthday (DD/MM/YYYY)"
                                        value={addForm.birthday}
                                        onChange={(event) =>
                                            setAddForm({ ...addForm, birthday: formatBirthdayInput(event.target.value) })
                                        }
                                        inputMode="numeric"
                                        maxLength={10}
                                        title="Format: DD/MM/YYYY"
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    />
                                    <input
                                        placeholder={PHONE_PLACEHOLDER}
                                        value={addForm.phone}
                                        onChange={(event) => setAddForm({ ...addForm, phone: formatPhoneInput(event.target.value) })}
                                        inputMode="tel"
                                        autoComplete="tel"
                                        maxLength={MAX_PHONE_LENGTH}
                                        pattern={PHONE_PATTERN}
                                        title={`Format: ${PHONE_PLACEHOLDER}`}
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    />
                                    <SearchableSelect
                                        value={addForm.country}
                                        onChange={(event) => setAddForm({ ...addForm, country: event.target.value })}
                                        placeholder="Country"
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    >
                                        <option value="">No country</option>
                                        {countries.map((country) => (
                                            <option key={country.code} value={country.name} className="bg-turquoise-950">
                                                {country.name}
                                            </option>
                                        ))}
                                    </SearchableSelect>
                                    <input
                                        placeholder="Bujumbura"
                                        maxLength={MAX_CITY_LENGTH}
                                        value={addForm.city}
                                        onChange={(event) => setAddForm({ ...addForm, city: event.target.value })}
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    />
                                    <SearchableSelect
                                        value={addForm.groupId}
                                        onChange={(event) => setAddForm({ ...addForm, groupId: event.target.value })}
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    >
                                        <option value="">No group</option>
                                        {competition?.groups?.map((group: any) => (
                                            <option key={group.id} value={group.id} className="bg-turquoise-950">
                                                {group.name}
                                            </option>
                                        ))}
                                    </SearchableSelect>
                                    <SearchableSelect
                                        value={addForm.surahNumber}
                                        aria-label="Level"
                                        onChange={(event) => {
                                            const value = event.target.value;
                                            setAddForm({ ...addForm, surahNumber: value, surahName: surahNameFor(value) });
                                        }}
                                        className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                    >
                                        <option value="">{surahLoading ? 'Loading surahs…' : 'No level'}</option>
                                        {surahs.map((surah, index) => (
                                            <option key={index} value={index + 1}>
                                                {index + 1}. {surah.surahName}
                                                {surah.surahNameArabic ? ` — ${surah.surahNameArabic}` : ''}
                                            </option>
                                        ))}
                                    </SearchableSelect>
                                    <div className="sm:col-span-2">
                                        <ParticipantPhotoInput
                                            photo={addForm.photo}
                                            onPhotoChange={(dataUrl) => setAddForm({ ...addForm, photo: dataUrl })}
                                            onRemove={() => setAddForm({ ...addForm, photo: '' })}
                                            disabled={busy !== ''}
                                        />
                                    </div>
                                    <div className="flex items-end sm:col-span-2">
                                        <button
                                            type="submit"
                                            disabled={busy !== ''}
                                            className="btn-gold flex w-full items-center justify-center gap-2 px-4 py-2 text-sm disabled:opacity-50"
                                        >
                                            {busy === 'add' && <Loader2 size={14} className="animate-spin" />} Add participant
                                        </button>
                                    </div>
                                </form>
                            )}

                            <div className="mb-3 flex flex-col gap-2 sm:flex-row">
                                <div className="relative flex-1">
                                    <label htmlFor="judge-participant-search" className="sr-only">
                                        Search participants
                                    </label>
                                    <Search
                                        size={14}
                                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-turquoise-500"
                                    />
                                    <input
                                        id="judge-participant-search"
                                        value={participantSearch}
                                        onChange={(event) => setParticipantSearch(event.target.value)}
                                        placeholder="Search participants…"
                                        type="search"
                                        className="w-full rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 py-2 pl-9 pr-3 text-sm text-white focus:outline-none"
                                    />
                                </div>
                                <SearchableSelect
                                    value={judgedFilter}
                                    onChange={(event) => setJudgedFilter(event.target.value as 'all' | 'no' | 'yes')}
                                    className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-3 py-2 text-sm text-white focus:outline-none"
                                >
                                    <option value="all" className="bg-turquoise-950">All participants</option>
                                    <option value="no" className="bg-turquoise-950">Not judged</option>
                                    <option value="yes" className="bg-turquoise-950">Judged</option>
                                </SearchableSelect>
                            </div>

                            <div className="grid max-h-[560px] gap-2 overflow-y-auto pr-1 xl:grid-cols-2">
                                {visibleParticipants.length === 0 && (
                                    <p className="rounded-xl border border-white/10 bg-white/5 p-6 text-center text-sm text-turquoise-500 xl:col-span-2">
                                        No participants match this view.
                                    </p>
                                )}
                                {visibleParticipants.map((participant) => (
                                    <div
                                        key={participant.id}
                                        className={`rounded-xl border px-4 py-3 ${
                                            participant.id === liveState?.currentParticipantId
                                                ? 'border-emerald-500/40 bg-emerald-500/10'
                                                : 'border-white/10 bg-white/5'
                                        }`}
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex min-w-0 items-start gap-2.5">
                                                <ParticipantAvatar
                                                    src={participantPhotoUrl(participant.id, participant.photoKey, participant.photoUpdatedAt)}
                                                    name={participant.name}
                                                    size="sm"
                                                />
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-white">
                                                        {participant.name}
                                                        {participant.identifier && (
                                                            <span className="ml-2 text-xs text-turquoise-500">({participant.identifier})</span>
                                                        )}
                                                        {participant.judged && (
                                                            <span className="ml-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-emerald-300">
                                                                Judged
                                                            </span>
                                                        )}
                                                    </p>
                                                    <p className="mt-0.5 text-[11px] text-turquoise-500">
                                                        {participant.group?.name || 'No group'} · {participant.status}
                                                        {participant.surahName || participant.surahNumber
                                                            ? ` · Level ${participant.surahName || `#${participant.surahNumber}`}`
                                                            : ''}
                                                        {participant.birthday ? ` · Born ${participant.birthday}` : ''}
                                                        {participant.city || participant.country
                                                            ? ` · ${[participant.city, participant.country].filter(Boolean).join(', ')}`
                                                            : ''}
                                                        {participant.phone ? ` · ${participant.phone}` : ''}
                                                        {participant.id === liveState?.currentParticipantId ? ' · LIVE' : ''}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-turquoise-300">
                                                    {participant.submittedCount}/{judgeCount} judges
                                                </span>
                                                {participant.myScore && (
                                                    <span className="rounded-full border border-gold-500/30 bg-gold-500/10 px-2 py-1 text-[10px] font-bold text-gold-300">
                                                        My score: {participant.myScore.points}
                                                    </span>
                                                )}
                                                <SearchableSelect
                                                    value={participant.batchNumber ?? ''}
                                                    onChange={(event) => updateParticipantBatch(participant, event.target.value)}
                                                    disabled={busy !== ''}
                                                    className="rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-2 py-1 text-[11px] text-white focus:outline-none disabled:opacity-40"
                                                    title="Assign batch"
                                                >
                                                    <option value="">No batch</option>
                                                    {batchesFor(participant).map((batch) => (
                                                        <option
                                                            key={`${batch.groupId}-${batch.batchNumber}`}
                                                            value={batch.batchNumber}
                                                            className="bg-turquoise-950"
                                                        >
                                                            #{batch.batchNumber}
                                                        </option>
                                                    ))}
                                                </SearchableSelect>
                                                <button
                                                    onClick={() => startScoring(participant)}
                                                    className="shrink-0 whitespace-nowrap rounded-lg bg-gold-500 px-3 py-1.5 text-[11px] font-bold text-gray-900 hover:brightness-110"
                                                >
                                                    Score
                                                </button>
                                                {(() => {
                                                    const photoUrl = participantPhotoUrl(participant.id, participant.photoKey, participant.photoUpdatedAt);
                                                    return photoUrl ? (
                                                        <a
                                                            href={participantPhotoDownloadUrl(photoUrl)}
                                                            title="Download passport photo"
                                                            className="rounded-lg border border-gold-500/30 p-1.5 text-gold-300 hover:bg-gold-500/10"
                                                        >
                                                            <Download size={13} />
                                                        </a>
                                                    ) : null;
                                                })()}
                                                <button
                                                    onClick={() => removeParticipant(participant)}
                                                    disabled={busy !== ''}
                                                    className="rounded-lg border border-red-500/30 p-1.5 text-red-300 hover:bg-red-500/10 disabled:opacity-40"
                                                    title="Delete participant"
                                                >
                                                    {busy === `delete-${participant.id}` ? (
                                                        <Loader2 size={13} className="animate-spin" />
                                                    ) : (
                                                        <Trash2 size={13} />
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                        {participant.complete && (
                                            <p className="mt-2 text-[11px] text-emerald-400">
                                                All judges submitted
                                                {typeof participant.average === 'number' ? ` · average ${participant.average}` : ''}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </>
                )}
            </div>
        </main>
            {mushafEnabled && mushafContext && (
                <ReaderErrorBoundary onClose={() => setMushafContext(null)}>
                    <MushafReader
                        context={mushafContext}
                        scorePanel={readerScorePanel}
                        onClose={() => setMushafContext(null)}
                    />
                </ReaderErrorBoundary>
            )}
        </>
    );
}
