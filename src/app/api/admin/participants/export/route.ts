import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError, optionalString } from '@/lib/http';
import { requireCompetitionManager } from '@/lib/access';
import { parseBooleanFilter, parseSearch } from '@/lib/list-query';

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

export async function GET(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const competitionId = searchParams.get('competitionId');
        const groupId = optionalString(searchParams.get('groupId'), 'groupId');
        const status = searchParams.get('status');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');
        await requireCompetitionManager(competitionId);

        const search = parseSearch(searchParams);
        const judged = parseBooleanFilter(searchParams, 'judged');
        const parsedStatus =
            status && STATUSES.includes(status as (typeof STATUSES)[number])
                ? (status as (typeof STATUSES)[number])
                : null;

        const competition = await prisma.competition.findUnique({
            where: { id: competitionId },
            select: {
                name: true,
                organization: { select: { name: true } },
                groups: { select: { id: true, name: true } },
            },
        });
        if (!competition) throw new HttpError(404, 'Competition not found');

        const participants = await prisma.participant.findMany({
            where: {
                competitionId,
                ...(groupId ? { groupId } : {}),
                ...(parsedStatus ? { status: parsedStatus } : {}),
                ...(judged !== null ? { isJudged: judged } : {}),
                ...(search
                    ? {
                          OR: [
                              { name: { contains: search, mode: 'insensitive' as const } },
                              { identifier: { contains: search, mode: 'insensitive' as const } },
                              { registrationCode: { contains: search, mode: 'insensitive' as const } },
                          ],
                      }
                    : {}),
            },
            select: {
                registrationCode: true,
                name: true,
                phone: true,
                city: true,
                birthday: true,
                group: { select: { name: true } },
            },
            orderBy: { name: 'asc' },
            take: 5000,
        });

        return NextResponse.json({
            competitionName: competition.name,
            organizationName: competition.organization.name,
            groupName: groupId
                ? competition.groups.find((group) => group.id === groupId)?.name ?? 'All groups'
                : 'All groups',
            items: participants.map((participant) => ({
                id: participant.registrationCode,
                name: participant.name,
                phone: participant.phone ?? '',
                city: participant.city ?? '',
                birthday: participant.birthday ?? '',
                group: participant.group?.name ?? '',
            })),
        });
    });
}
