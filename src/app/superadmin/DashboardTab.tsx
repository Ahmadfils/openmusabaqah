'use client';

import { useCallback, useEffect, useState } from 'react';
import {
    Activity,
    Award,
    BarChart3,
    Building2,
    ClipboardList,
    Gavel,
    Mail,
    Radio,
    RefreshCw,
    Users,
} from 'lucide-react';
import ActivityChart from './ActivityChart';
import {
    DEFAULT_STATS_RANGE,
    STATS_RANGE_OPTIONS,
    type ActivityField,
    type ActivityPoint,
    type StatsRangeDays,
} from '@/lib/superadmin-stats';

type StatsResponse = {
    days: number;
    generatedAt: string;
    overview: {
        users: { total: number; active: number; admins: number; judges: number; superadmins: number };
        organizations: { total: number; active: number; verified: number; pendingVerification: number };
        judges: { total: number; active: number; assignments: number };
        competitions: { total: number; active: number; draft: number; completed: number; archived: number };
        live: { activeCompetitions: number; runningStages: number; publicStages: number };
        leaderboards: { public: number; private: number; hiddenPoints: number };
        participants: { total: number; approved: number; pending: number; rejected: number };
        scores: { total: number };
        newsletter: { total: number; active: number };
    };
    periodTotals: Record<ActivityField, number>;
    activity: ActivityPoint[];
};

const PALETTE = {
    teal: '#22A28D',
    gold: '#AD6F24',
    indigo: '#6265F4',
    neutral: '#64748b',
};

const RANGE_LABELS: Record<StatsRangeDays, string> = { 7: '7 days', 30: '30 days', 90: '90 days' };

function StatCard({
    icon: Icon,
    label,
    value,
    detail,
    tone,
}: {
    icon: typeof Users;
    label: string;
    value: number;
    detail: string;
    tone: 'gold' | 'turquoise';
}) {
    const accent =
        tone === 'gold'
            ? 'border-gold-500/25 bg-gold-500/10 text-gold-300'
            : 'border-turquoise-500/25 bg-turquoise-500/10 text-turquoise-300';
    return (
        <div className="glass-card p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-turquoise-500">{label}</p>
                    <p className="mt-2 text-3xl font-black tabular-nums text-white">{value.toLocaleString()}</p>
                </div>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${accent}`}>
                    <Icon size={18} />
                </span>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-turquoise-400/80">{detail}</p>
        </div>
    );
}

function BreakdownCard({
    title,
    subtitle,
    rows,
}: {
    title: string;
    subtitle: string;
    rows: { label: string; value: number; color: string }[];
}) {
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    return (
        <div className="rounded-2xl border border-turquoise-700/30 p-5" style={{ backgroundColor: '#072f2e' }}>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gold-400">Breakdown</p>
            <h3 className="mt-1 text-sm font-black text-white">{title}</h3>
            <p className="mt-0.5 text-[11px] text-turquoise-500">{subtitle}</p>
            <div className="mt-4 space-y-4">
                {rows.map((row) => {
                    const percent = total > 0 ? Math.round((row.value / total) * 100) : 0;
                    return (
                        <div key={row.label}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="flex items-center gap-2 text-turquoise-200">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} />
                                    {row.label}
                                </span>
                                <span className="font-semibold tabular-nums text-white">
                                    {row.value.toLocaleString()}{' '}
                                    <span className="font-normal text-turquoise-500">({percent}%)</span>
                                </span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                                <div
                                    className="h-full rounded-full transition-all duration-500"
                                    style={{ width: `${percent}%`, backgroundColor: row.color }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default function DashboardTab() {
    const [days, setDays] = useState<StatsRangeDays>(DEFAULT_STATS_RANGE);
    const [data, setData] = useState<StatsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch(`/api/superadmin/stats?days=${days}`, { credentials: 'same-origin' });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to load platform stats');
            setData(payload as StatsResponse);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load platform stats');
        } finally {
            setLoading(false);
        }
    }, [days]);

    useEffect(() => {
        void load();
    }, [load]);

    if (loading && !data) {
        return (
            <div className="flex justify-center py-24">
                <RefreshCw className="animate-spin text-gold-500" size={30} />
            </div>
        );
    }

    if (error && !data) {
        return (
            <div className="glass-card p-8 text-center">
                <p className="text-sm text-red-300">{error}</p>
                <button onClick={load} className="btn-gold mt-4 px-4 py-2 text-sm">
                    Try again
                </button>
            </div>
        );
    }

    if (!data) return null;

    const stats = data.overview;
    const leaderboardTotal = stats.leaderboards.public + stats.leaderboards.private + stats.leaderboards.hiddenPoints;

    const cards: {
        icon: typeof Users;
        label: string;
        value: number;
        detail: string;
        tone: 'gold' | 'turquoise';
    }[] = [
        {
            icon: Users,
            label: 'Users',
            value: stats.users.total,
            detail: `${stats.users.active} active · ${stats.users.admins} admins · ${stats.users.judges} judges · ${stats.users.superadmins} superadmin`,
            tone: 'gold',
        },
        {
            icon: Building2,
            label: 'Organizations',
            value: stats.organizations.total,
            detail: `${stats.organizations.active} active · ${stats.organizations.verified} verified · ${stats.organizations.pendingVerification} pending`,
            tone: 'turquoise',
        },
        {
            icon: Gavel,
            label: 'Judges',
            value: stats.judges.total,
            detail: `${stats.judges.active} active · ${stats.judges.assignments} active assignments`,
            tone: 'gold',
        },
        {
            icon: Radio,
            label: 'Live competitions',
            value: stats.live.activeCompetitions,
            detail: `${stats.live.runningStages} stage${stats.live.runningStages === 1 ? '' : 's'} running · ${stats.live.publicStages} public stage${stats.live.publicStages === 1 ? '' : 's'}`,
            tone: 'turquoise',
        },
        {
            icon: ClipboardList,
            label: 'Participants',
            value: stats.participants.total,
            detail: `${stats.participants.approved} approved · ${stats.participants.pending} pending · ${stats.participants.rejected} rejected`,
            tone: 'gold',
        },
        {
            icon: BarChart3,
            label: 'Leaderboards',
            value: stats.competitions.total,
            detail: `${stats.leaderboards.public} public · ${stats.leaderboards.private} private · ${stats.leaderboards.hiddenPoints} hidden points`,
            tone: 'turquoise',
        },
        {
            icon: Award,
            label: 'Scores submitted',
            value: stats.scores.total,
            detail: 'Judge scorecards recorded across all competitions',
            tone: 'gold',
        },
        {
            icon: Mail,
            label: 'Newsletter',
            value: stats.newsletter.active,
            detail: `${stats.newsletter.total} total subscriber${stats.newsletter.total === 1 ? '' : 's'}`,
            tone: 'turquoise',
        },
    ];

    return (
        <div className="space-y-6 animate-slide-up">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.25em] text-gold-400">
                        <Activity size={14} /> Platform overview
                    </p>
                    <h2 className="mt-1 text-2xl font-black text-white">Dashboard</h2>
                    <p className="mt-1 text-sm text-turquoise-400">
                        All-time totals across organizations, competitions, live stages and leaderboards.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-xl border border-white/10 bg-white/5 p-1" role="group" aria-label="Activity period">
                        {STATS_RANGE_OPTIONS.map((option) => (
                            <button
                                key={option}
                                type="button"
                                onClick={() => setDays(option)}
                                aria-pressed={days === option}
                                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                    days === option
                                        ? 'border-gold-500/40 bg-gold-500/15 text-gold-200'
                                        : 'border-transparent text-turquoise-400 hover:text-white'
                                }`}
                            >
                                {RANGE_LABELS[option]}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => void load()}
                        disabled={loading}
                        className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-turquoise-300 hover:border-gold-500/40 hover:text-gold-300 disabled:opacity-50"
                        title="Refresh statistics"
                    >
                        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                </div>
            </div>

            {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                    {error}
                </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map((card) => (
                    <StatCard key={card.label} {...card} />
                ))}
            </div>

            <ActivityChart points={data.activity} days={data.days} />

            <div className="grid gap-4 lg:grid-cols-3">
                <BreakdownCard
                    title="Competition status"
                    subtitle={`${stats.competitions.total} competition${stats.competitions.total === 1 ? '' : 's'} total`}
                    rows={[
                        { label: 'Active', value: stats.competitions.active, color: PALETTE.teal },
                        { label: 'Draft', value: stats.competitions.draft, color: PALETTE.indigo },
                        { label: 'Completed', value: stats.competitions.completed, color: PALETTE.gold },
                        { label: 'Archived', value: stats.competitions.archived, color: PALETTE.neutral },
                    ]}
                />
                <BreakdownCard
                    title="Leaderboard visibility"
                    subtitle={`${leaderboardTotal} leaderboard${leaderboardTotal === 1 ? '' : 's'} configured`}
                    rows={[
                        { label: 'Public', value: stats.leaderboards.public, color: PALETTE.teal },
                        { label: 'Private', value: stats.leaderboards.private, color: PALETTE.gold },
                        { label: 'Hidden points', value: stats.leaderboards.hiddenPoints, color: PALETTE.indigo },
                    ]}
                />
                <BreakdownCard
                    title="User roles"
                    subtitle={`${stats.users.total} account${stats.users.total === 1 ? '' : 's'} on the platform`}
                    rows={[
                        { label: 'Admins', value: stats.users.admins, color: PALETTE.teal },
                        { label: 'Judges', value: stats.users.judges, color: PALETTE.gold },
                        { label: 'Superadmins', value: stats.users.superadmins, color: PALETTE.indigo },
                    ]}
                />
            </div>
        </div>
    );
}
