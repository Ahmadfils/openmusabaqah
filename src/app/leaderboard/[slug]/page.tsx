'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, EyeOff, Loader2, Lock, Medal, Radio, UserPlus } from 'lucide-react';
import GroupTabs from '@/components/GroupTabs';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { usePolling } from '@/hooks/usePolling';
import { formatMessage } from '@/i18n/format';
import { LOCALE_TAGS } from '@/i18n/config';
import { useI18n } from '@/i18n/client';

export default function LeaderboardPage() {
    const { locale, dict } = useI18n();
    const params = useParams<{ slug: string }>();
    const slug = params.slug;
    const [data, setData] = useState<any>(null);
    const [competition, setCompetition] = useState<any>(null);
    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [denied, setDenied] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            const query = selectedGroupId ? `?groupId=${encodeURIComponent(selectedGroupId)}` : '';
            const res = await fetch(`/api/public/competitions/${slug}/leaderboard${query}`, {
                credentials: 'same-origin',
            });
            const payload = await res.json();
            if (res.status === 401 || res.status === 403) {
                setDenied(true);
                setError(payload.error || dict.leaderboardPage.privateError);
                return;
            }
            if (res.status === 400 && selectedGroupId) {
                setSelectedGroupId(null);
                return;
            }
            if (!res.ok) throw new Error(payload.error || dict.leaderboardPage.unable);
            setDenied(false);
            setData(payload);
            if (selectedGroupId === null && payload.selectedGroupId) {
                setSelectedGroupId(payload.selectedGroupId);
            }
            setError('');
        } catch (err) {
            setError(err instanceof Error ? err.message : dict.leaderboardPage.unable);
        } finally {
            setLoading(false);
        }
    }, [slug, selectedGroupId, dict]);

    useEffect(() => {
        void load();
    }, [load]);

    usePolling(load, 5000, { immediate: false });

    useEffect(() => {
        fetch(`/api/public/competitions/${slug}`)
            .then((res) => (res.ok ? res.json() : null))
            .then(setCompetition)
            .catch(() => undefined);
    }, [slug]);

    const hidden = data?.competition?.leaderboardVisibility === 'HIDDEN_POINTS';
    const selectedGroup = (data?.groups ?? []).find((group: any) => group.id === data?.selectedGroupId) ?? null;

    return (
        <main className="min-h-screen p-6 md:p-10">
            <div className="mx-auto max-w-4xl space-y-6">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <Link href="/results" className="flex items-center gap-2 text-sm text-turquoise-400 hover:text-gold-300">
                        <ArrowLeft size={16} /> {dict.leaderboardPage.allCompetitions}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                        <LanguageSwitcher />
                        {competition?.publicLiveStage && (
                            <Link
                                href={`/live/${slug}`}
                                className="flex items-center gap-2 rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/10"
                            >
                                <Radio size={13} /> {dict.leaderboardPage.liveStage}
                            </Link>
                        )}
                        {competition?.publicRegistration && competition?.registrationOpen && (
                            <Link
                                href={`/register/${slug}`}
                                className="flex items-center gap-2 rounded-lg border border-gold-500/30 px-3 py-1.5 text-xs text-gold-300 hover:bg-gold-500/10"
                            >
                                <UserPlus size={13} /> {dict.leaderboardPage.register}
                            </Link>
                        )}
                    </div>
                </header>

                {loading ? (
                    <div className="flex justify-center py-24">
                        <Loader2 className="animate-spin text-gold-500" size={32} />
                    </div>
                ) : denied ? (
                    <div className="glass-card mx-auto max-w-md p-10 text-center">
                        <Lock size={36} className="mx-auto text-gold-500" />
                        <h1 className="mt-4 text-2xl font-bold text-white">{dict.leaderboardPage.privateTitle}</h1>
                        <p className="mt-2 text-sm text-turquoise-400">{dict.leaderboardPage.privateDescription}</p>
                        <Link href="/login" className="btn-gold mt-6 inline-block px-6 py-2 text-sm">
                            {dict.leaderboardPage.signIn}
                        </Link>
                    </div>
                ) : error && !data ? (
                    <div className="glass-card p-10 text-center text-red-300">{error}</div>
                ) : data ? (
                    <>
                        <div className="text-center">
                            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-turquoise-500">
                                {data.competition.organizationName}
                            </p>
                            <h1 className="mt-1 text-4xl font-black text-white">{data.competition.name}</h1>
                            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-turquoise-400">
                                <span>{formatMessage(dict.leaderboardPage.activeJudges, { count: data.judgeCount })}</span>
                                {hidden && (
                                    <span className="flex items-center gap-1 rounded-full border border-gold-500/30 bg-gold-500/10 px-2 py-0.5 text-gold-300">
                                        <EyeOff size={11} /> {dict.leaderboardPage.pointsHidden}
                                    </span>
                                )}
                            </div>
                        </div>

                        <GroupTabs
                            groups={data.groups ?? []}
                            selectedId={selectedGroupId ?? data.selectedGroupId}
                            onChange={setSelectedGroupId}
                        />

                        {data.rows.length === 0 ? (
                            <div className="glass-card p-12 text-center text-sm text-turquoise-500">
                                {dict.leaderboardPage.noParticipants}
                            </div>
                        ) : (
                            <div className="glass-card overflow-hidden">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b border-white/10 bg-white/5 text-[10px] uppercase tracking-widest text-turquoise-500">
                                        <tr>
                                            {!hidden && <th className="px-4 py-3">{dict.leaderboardPage.rank}</th>}
                                            <th className="px-4 py-3">{dict.leaderboardPage.participant}</th>
                                            <th className="px-4 py-3">{dict.leaderboardPage.participation}</th>
                                            {!hidden && <th className="px-4 py-3 text-right">{dict.leaderboardPage.average}</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.rows.map((row: any) => (
                                            <tr key={row.id} className="border-b border-white/5 last:border-0 hover:bg-white/5">
                                                {!hidden && (
                                                    <td className="px-4 py-3">
                                                        {row.rank ? (
                                                            <span
                                                                className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                                                                    row.rank === 1
                                                                        ? 'bg-gold-500 text-gray-900'
                                                                        : row.rank === 2
                                                                          ? 'bg-slate-300 text-slate-900'
                                                                          : row.rank === 3
                                                                            ? 'bg-amber-700 text-white'
                                                                            : 'border border-white/10 text-turquoise-400'
                                                                }`}
                                                            >
                                                                {row.rank}
                                                            </span>
                                                        ) : (
                                                            <span className="text-turquoise-700">—</span>
                                                        )}
                                                    </td>
                                                )}
                                                <td className="px-4 py-3">
                                                    <p className="font-semibold text-white">{row.name}</p>
                                                    <p className="font-mono text-[10px] text-turquoise-600">{row.registrationCode}</p>
                                                </td>
                                                <td className="px-4 py-3">
                                                    {row.judged ? (
                                                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-300">
                                                            {dict.leaderboardPage.judged}
                                                        </span>
                                                    ) : row.submittedCount > 0 ? (
                                                        <span className="rounded-full border border-gold-500/30 bg-gold-500/10 px-2 py-1 text-[10px] font-bold text-gold-300">
                                                            {dict.leaderboardPage.inProgress} {row.submittedCount}/{row.judgeCount}
                                                        </span>
                                                    ) : (
                                                        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-turquoise-500">
                                                            {dict.leaderboardPage.notYet}
                                                        </span>
                                                    )}
                                                </td>
                                                {!hidden && (
                                                    <td className="px-4 py-3 text-right">
                                                        {row.average !== null ? (
                                                            <span className="inline-flex items-center gap-1 font-mono text-base font-bold text-gold-300">
                                                                <Medal size={13} /> {row.average}
                                                            </span>
                                                        ) : (
                                                            <span className="text-turquoise-700">—</span>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <p className="text-center text-[10px] uppercase tracking-widest text-turquoise-700">
                            {selectedGroup
                                ? formatMessage(dict.leaderboardPage.groupSummary, {
                                      name: selectedGroup.name,
                                      count: selectedGroup.count,
                                  })
                                : ''}
                            {selectedGroup ? ' · ' : ''}
                            {dict.leaderboardPage.updates} · {dict.leaderboardPage.lastRefresh}{' '}
                            {new Date(data.updatedAt).toLocaleTimeString(LOCALE_TAGS[locale])}
                        </p>
                    </>
                ) : null}
            </div>
        </main>
    );
}
