import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError } from '@/lib/http';
import { requireRole } from '@/lib/access';

const competitionSelect = {
    id: true,
    name: true,
    slug: true,
    description: true,
    status: true,
    pointsMode: true,
    leaderboardVisibility: true,
    organization: { select: { name: true } },
    _count: { select: { groups: true, participants: true, questions: true } },
} as const;

export async function GET() {
    return handleRoute(async () => {
        const user = await requireRole('JUDGE', 'ADMIN', 'SUPERADMIN');

        if (user.role === 'JUDGE') {
            const assignments = await prisma.judgeAssignment.findMany({
                where: {
                    userId: user.id,
                    isActive: true,
                    competition: { status: { not: 'ARCHIVED' } },
                },
                select: { canManageContent: true, competition: { select: competitionSelect } },
                orderBy: { createdAt: 'desc' },
            });
            return NextResponse.json(
                assignments.map((assignment) => ({
                    ...assignment.competition,
                    canManageContent: assignment.canManageContent,
                })),
            );
        }

        const where =
            user.role === 'SUPERADMIN'
                ? { status: { not: 'ARCHIVED' as const } }
                : user.organizationId
                  ? { organizationId: user.organizationId, status: { not: 'ARCHIVED' as const } }
                  : null;
        if (!where) throw new HttpError(403, 'Your account is not attached to an organization');

        const competitions = await prisma.competition.findMany({
            where,
            select: competitionSelect,
            orderBy: { createdAt: 'desc' },
        });
        return NextResponse.json(competitions.map((competition) => ({ ...competition, canManageContent: true })));
    });
}
