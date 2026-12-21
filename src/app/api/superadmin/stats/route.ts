import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute } from '@/lib/http';
import { requireRole } from '@/lib/access';
import {
    activityRangeEnd,
    activityRangeStart,
    buildActivitySeries,
    incrementActivity,
    parseStatsRange,
} from '@/lib/superadmin-stats';

export async function GET(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');

        const { searchParams } = new URL(request.url);
        const days = parseStatsRange(searchParams.get('days'));
        const now = new Date();
        const rangeStart = activityRangeStart(now, days);
        const rangeEnd = activityRangeEnd(now);

        const [
            usersTotal,
            usersActive,
            usersByRole,
            judgesActive,
            organizationsTotal,
            organizationsActive,
            organizationsVerified,
            competitionsTotal,
            competitionsByStatus,
            competitionsByVisibility,
            publicLiveStages,
            liveStagesRunning,
            participantsTotal,
            participantsByStatus,
            judgeAssignmentsActive,
            scoresTotal,
            newsletterSubscribersTotal,
            newsletterSubscribersActive,
            newUsers,
            newOrganizations,
            newCompetitions,
            newParticipants,
            newScores,
        ] = await Promise.all([
            prisma.user.count(),
            prisma.user.count({ where: { isActive: true } }),
            prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
            prisma.user.count({ where: { role: 'JUDGE', isActive: true } }),
            prisma.organization.count(),
            prisma.organization.count({ where: { isActive: true } }),
            prisma.organization.count({ where: { isVerified: true } }),
            prisma.competition.count(),
            prisma.competition.groupBy({ by: ['status'], _count: { _all: true } }),
            prisma.competition.groupBy({ by: ['leaderboardVisibility'], _count: { _all: true } }),
            prisma.competition.count({ where: { publicLiveStage: true } }),
            prisma.liveState.count({
                where: { status: { in: ['waiting_batch', 'batch_selected', 'judging'] } },
            }),
            prisma.participant.count(),
            prisma.participant.groupBy({ by: ['status'], _count: { _all: true } }),
            prisma.judgeAssignment.count({ where: { isActive: true } }),
            prisma.judgeScore.count(),
            prisma.newsletterSubscriber.count(),
            prisma.newsletterSubscriber.count({ where: { status: 'ACTIVE' } }),
            prisma.user.findMany({
                where: { createdAt: { gte: rangeStart, lt: rangeEnd } },
                select: { createdAt: true },
            }),
            prisma.organization.findMany({
                where: { createdAt: { gte: rangeStart, lt: rangeEnd } },
                select: { createdAt: true },
            }),
            prisma.competition.findMany({
                where: { createdAt: { gte: rangeStart, lt: rangeEnd } },
                select: { createdAt: true },
            }),
            prisma.participant.findMany({
                where: { createdAt: { gte: rangeStart, lt: rangeEnd } },
                select: { createdAt: true },
            }),
            prisma.judgeScore.findMany({
                where: { submittedAt: { gte: rangeStart, lt: rangeEnd } },
                select: { submittedAt: true },
            }),
        ]);

        const roleCounts = new Map(usersByRole.map((row) => [row.role, row._count._all]));
        const statusCounts = new Map(competitionsByStatus.map((row) => [row.status, row._count._all]));
        const visibilityCounts = new Map(
            competitionsByVisibility.map((row) => [row.leaderboardVisibility, row._count._all]),
        );
        const participantStatusCounts = new Map(
            participantsByStatus.map((row) => [row.status, row._count._all]),
        );

        const judgesTotal = roleCounts.get('JUDGE') ?? 0;
        const adminsTotal = roleCounts.get('ADMIN') ?? 0;
        const superadminsTotal = roleCounts.get('SUPERADMIN') ?? 0;
        const activeCompetitions = statusCounts.get('ACTIVE') ?? 0;

        const activity = buildActivitySeries(now, days);
        incrementActivity(activity, 'users', newUsers.map((row) => row.createdAt));
        incrementActivity(activity, 'organizations', newOrganizations.map((row) => row.createdAt));
        incrementActivity(activity, 'competitions', newCompetitions.map((row) => row.createdAt));
        incrementActivity(activity, 'participants', newParticipants.map((row) => row.createdAt));
        incrementActivity(activity, 'scores', newScores.map((row) => row.submittedAt));

        const periodTotals = {
            users: newUsers.length,
            organizations: newOrganizations.length,
            competitions: newCompetitions.length,
            participants: newParticipants.length,
            scores: newScores.length,
        };

        return NextResponse.json({
            days,
            generatedAt: now.toISOString(),
            overview: {
                users: {
                    total: usersTotal,
                    active: usersActive,
                    admins: adminsTotal,
                    judges: judgesTotal,
                    superadmins: superadminsTotal,
                },
                organizations: {
                    total: organizationsTotal,
                    active: organizationsActive,
                    verified: organizationsVerified,
                    pendingVerification: organizationsTotal - organizationsVerified,
                },
                judges: {
                    total: judgesTotal,
                    active: judgesActive,
                    assignments: judgeAssignmentsActive,
                },
                competitions: {
                    total: competitionsTotal,
                    active: activeCompetitions,
                    draft: statusCounts.get('DRAFT') ?? 0,
                    completed: statusCounts.get('COMPLETED') ?? 0,
                    archived: statusCounts.get('ARCHIVED') ?? 0,
                },
                live: {
                    activeCompetitions,
                    runningStages: liveStagesRunning,
                    publicStages: publicLiveStages,
                },
                leaderboards: {
                    public: visibilityCounts.get('PUBLIC') ?? 0,
                    private: visibilityCounts.get('PRIVATE') ?? 0,
                    hiddenPoints: visibilityCounts.get('HIDDEN_POINTS') ?? 0,
                },
                participants: {
                    total: participantsTotal,
                    approved: participantStatusCounts.get('APPROVED') ?? 0,
                    pending: participantStatusCounts.get('PENDING') ?? 0,
                    rejected: participantStatusCounts.get('REJECTED') ?? 0,
                },
                scores: {
                    total: scoresTotal,
                },
                newsletter: {
                    total: newsletterSubscribersTotal,
                    active: newsletterSubscribersActive,
                },
            },
            periodTotals,
            activity,
        });
    });
}
