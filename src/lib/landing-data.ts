import 'server-only';

import { prisma } from '@/lib/prisma';
import { buildLeaderboard } from '@/lib/leaderboard';
import type { CmsStatItem } from '@/lib/cms-types';

export type PublicCompetitionCard = {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    status: string;
    leaderboardVisibility: string;
    publicRegistration: boolean;
    registrationOpen: boolean;
    publicLiveStage: boolean;
    organizationName: string;
    groups: number;
    participants: number;
};

export type PlatformStats = {
    organizations: number;
    competitions: number;
    participants: number;
    questions: number;
};

const STAT_ICON_METRICS: Record<string, keyof PlatformStats> = {
    building: 'organizations',
    trophy: 'competitions',
    users: 'participants',
    book: 'questions',
};

const STAT_LABEL_METRICS: { pattern: RegExp; metric: keyof PlatformStats }[] = [
    { pattern: /organi[sz]ation/i, metric: 'organizations' },
    { pattern: /competition/i, metric: 'competitions' },
    { pattern: /participant|reciter/i, metric: 'participants' },
    { pattern: /question/i, metric: 'questions' },
];

function resolveStatMetric(stat: CmsStatItem): keyof PlatformStats | undefined {
    const byLabel = STAT_LABEL_METRICS.find(({ pattern }) => pattern.test(stat.label));
    if (byLabel) return byLabel.metric;
    return stat.icon ? STAT_ICON_METRICS[stat.icon] : undefined;
}

export async function getPlatformStats(): Promise<PlatformStats | null> {
    try {
        // Verification is the public gate; every verified organization is counted.
        const verifiedOrganization = { isVerified: true };
        const [organizations, competitions, participants, questions] = await Promise.all([
            prisma.organization.count({ where: verifiedOrganization }),
            // One organization can host several competitions; count every competition row.
            prisma.competition.count({ where: { organization: verifiedOrganization } }),
            prisma.participant.count({ where: { competition: { organization: verifiedOrganization } } }),
            prisma.question.count({ where: { competition: { organization: verifiedOrganization } } }),
        ]);
        return { organizations, competitions, participants, questions };
    } catch (error) {
        console.error('Unable to load platform statistics:', error);
        return null;
    }
}

export function mergeLiveStats(stats: CmsStatItem[], live: PlatformStats | null): CmsStatItem[] {
    if (!live) return stats;
    return stats.map((stat) => {
        const metric = resolveStatMetric(stat);
        return metric ? { ...stat, value: String(live[metric]) } : stat;
    });
}

export type LeaderboardPreview = {
    id: string;
    name: string;
    slug: string;
    organizationName: string;
    status: string;
    groupName: string | null;
    rows: { id: string; name: string; groupName: string | null; average: number | null; rank: number | null }[];
};

export async function getPublicCompetitions(limit = 6): Promise<PublicCompetitionCard[]> {
    try {
        const competitions = await prisma.competition.findMany({
            where: {
                status: { in: ['ACTIVE', 'COMPLETED'] },
                leaderboardVisibility: { in: ['PUBLIC', 'HIDDEN_POINTS'] },
                organization: { isActive: true, isVerified: true },
            },
            select: {
                id: true,
                name: true,
                slug: true,
                description: true,
                status: true,
                leaderboardVisibility: true,
                publicRegistration: true,
                registrationOpen: true,
                publicLiveStage: true,
                organization: { select: { name: true } },
                _count: { select: { groups: true, participants: true } },
            },
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
            take: limit,
        });

        return competitions.map((competition) => ({
            id: competition.id,
            name: competition.name,
            slug: competition.slug,
            description: competition.description,
            status: competition.status,
            leaderboardVisibility: competition.leaderboardVisibility,
            publicRegistration: competition.publicRegistration,
            registrationOpen: competition.registrationOpen,
            publicLiveStage: competition.publicLiveStage,
            organizationName: competition.organization.name,
            groups: competition._count.groups,
            participants: competition._count.participants,
        }));
    } catch (error) {
        console.error('Unable to load public competitions:', error);
        return [];
    }
}

export async function getFeaturedLeaderboards(limit = 3): Promise<LeaderboardPreview[]> {
    try {
        const competitions = await prisma.competition.findMany({
            where: {
                status: { in: ['ACTIVE', 'COMPLETED'] },
                leaderboardVisibility: 'PUBLIC',
                organization: { isActive: true, isVerified: true },
            },
            select: { id: true, name: true, slug: true, status: true, organization: { select: { name: true } } },
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
            take: limit,
        });

        const previews = await Promise.all(
            competitions.map(async (competition) => {
                const leaderboard = await buildLeaderboard(competition.id, { pointsVisible: true });
                const group = leaderboard.groups.find((item) => item.id === leaderboard.selectedGroupId) ?? null;
                return {
                    id: competition.id,
                    name: competition.name,
                    slug: competition.slug,
                    organizationName: competition.organization.name,
                    status: competition.status,
                    groupName: group?.name ?? null,
                    rows: leaderboard.rows
                        .filter((row) => row.judged && row.rank !== null)
                        .slice(0, 3)
                        .map((row) => ({
                            id: row.id,
                            name: row.name,
                            groupName: row.groupName,
                            average: row.average,
                            rank: row.rank,
                        })),
                };
            }),
        );

        return previews;
    } catch (error) {
        console.error('Unable to load leaderboard previews:', error);
        return [];
    }
}
