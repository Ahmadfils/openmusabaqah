import 'server-only';

import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { HttpError } from '@/lib/http';
import type { SessionUser, UserRole } from '@/lib/types';

export async function requireUser(): Promise<SessionUser> {
    const user = await getSession();
    if (!user) throw new HttpError(401, 'Authentication required');
    return user;
}

export async function requireRole(...roles: UserRole[]): Promise<SessionUser> {
    const user = await requireUser();
    if (!roles.includes(user.role)) throw new HttpError(403, 'You do not have access to this resource');
    return user;
}

export async function requireOrganizationAdmin(): Promise<SessionUser & { organizationId: string }> {
    const user = await requireRole('ADMIN');
    if (!user.organizationId) throw new HttpError(403, 'Your account is not attached to an organization');
    return user as SessionUser & { organizationId: string };
}

export async function hasCompetitionAccess(
    user: SessionUser,
    competition: { id: string; organizationId: string },
): Promise<boolean> {
    if (user.role === 'SUPERADMIN') return true;
    if (user.role === 'ADMIN') return competition.organizationId === user.organizationId;
    const assignment = await prisma.judgeAssignment.findUnique({
        where: { userId_competitionId: { userId: user.id, competitionId: competition.id } },
        select: { isActive: true },
    });
    return Boolean(assignment?.isActive);
}

export async function requireCompetitionAccess(competitionId: string) {
    const user = await requireUser();
    const competition = await prisma.competition.findUnique({
        where: { id: competitionId },
        select: { id: true, organizationId: true, name: true, slug: true },
    });
    if (!competition) throw new HttpError(404, 'Competition not found');

    if (await hasCompetitionAccess(user, competition)) return { user, competition };
    throw new HttpError(403, 'You do not have access to this competition');
}

export async function requireCompetitionManager(competitionId: string) {
    const user = await requireRole('ADMIN', 'SUPERADMIN');
    const competition = await prisma.competition.findUnique({
        where: { id: competitionId },
        select: { id: true, organizationId: true, name: true, slug: true },
    });
    if (!competition) throw new HttpError(404, 'Competition not found');
    if (user.role !== 'SUPERADMIN' && competition.organizationId !== user.organizationId) {
        throw new HttpError(403, 'You do not have access to this competition');
    }
    return { user, competition };
}

/**
 * Group/question management is shared by organization managers and by judges
 * who were granted content access for the competition. Granted judges are
 * scoped to the rows they created; admins see the whole competition.
 */
export async function requireContentManager(competitionId: string) {
    const user = await requireUser();
    const competition = await prisma.competition.findUnique({
        where: { id: competitionId },
        select: { id: true, organizationId: true, name: true, slug: true },
    });
    if (!competition) throw new HttpError(404, 'Competition not found');

    if (user.role === 'SUPERADMIN') return { user, competition, scopedToCreator: false };
    if (user.role === 'ADMIN') {
        if (competition.organizationId !== user.organizationId) {
            throw new HttpError(403, 'You do not have access to this competition');
        }
        return { user, competition, scopedToCreator: false };
    }

    if (user.role !== 'JUDGE') throw new HttpError(403, 'You do not have access to this resource');

    const assignment = await prisma.judgeAssignment.findUnique({
        where: { userId_competitionId: { userId: user.id, competitionId } },
        select: { isActive: true, canManageContent: true },
    });
    if (!assignment?.isActive) throw new HttpError(403, 'You are not assigned to this competition');
    if (!assignment.canManageContent) {
        throw new HttpError(403, 'Content management is not enabled for you in this competition');
    }
    return { user, competition, scopedToCreator: true };
}

/**
 * Scoring surfaces are shared by assigned judges and organization admins.
 * Admins submit official scores, but only assigned judges count toward
 * automatic turn completion.
 */
export async function requireScoringAccess(competitionId: string): Promise<SessionUser> {
    const user = await requireUser();
    if (user.role === 'SUPERADMIN') return user;

    const competition = await prisma.competition.findUnique({
        where: { id: competitionId },
        select: { organizationId: true },
    });
    if (!competition) throw new HttpError(404, 'Competition not found');

    if (user.role === 'ADMIN') {
        if (competition.organizationId !== user.organizationId) {
            throw new HttpError(403, 'You do not have access to this competition');
        }
        return user;
    }

    const assignment = await prisma.judgeAssignment.findUnique({
        where: { userId_competitionId: { userId: user.id, competitionId } },
        select: { isActive: true },
    });
    if (!assignment?.isActive) throw new HttpError(403, 'You are not assigned to this competition');
    return user;
}

export async function requireOrganizationJudge(judgeId: string) {
    const user = await requireOrganizationAdmin();
    const judge = await prisma.user.findUnique({
        where: { id: judgeId },
        select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
            role: true,
            organizationId: true,
            isActive: true,
            organization: { select: { name: true } },
        },
    });
    if (!judge || judge.role !== 'JUDGE' || judge.organizationId !== user.organizationId) {
        throw new HttpError(404, 'Judge not found');
    }
    return { user, judge };
}

export async function canViewLeaderboard(
    user: SessionUser | null,
    competition: { organizationId: string; id: string },
): Promise<boolean> {
    if (!user) return false;
    if (user.role === 'SUPERADMIN') return true;
    if (user.role === 'ADMIN') return user.organizationId === competition.organizationId;
    const assignment = await prisma.judgeAssignment.findUnique({
        where: { userId_competitionId: { userId: user.id, competitionId: competition.id } },
        select: { isActive: true },
    });
    return Boolean(assignment?.isActive);
}
