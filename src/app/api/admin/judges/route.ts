import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    handleRoute,
    HttpError,
    normalizeUsername,
    optionalCountry,
    optionalEmail,
    optionalPhone,
    optionalString,
    readJson,
    requiredString,
    validatePassword,
} from '@/lib/http';
import {
    MAX_DISPLAY_NAME_LENGTH,
    MAX_USERNAME_LENGTH,
} from '@/lib/validation';
import { requireOrganizationAdmin } from '@/lib/access';
import { generatePassword, hashPassword } from '@/lib/auth';
import { uniqueUsername } from '@/lib/identifiers';
import { sendJudgeInviteEmail } from '@/lib/email';
import { paged, parseBooleanFilter, parsePagination, parseSearch } from '@/lib/list-query';

export async function GET(request: Request) {
    return handleRoute(async () => {
        const admin = await requireOrganizationAdmin();
        const { searchParams } = new URL(request.url);
        const { page, pageSize, skip, take } = parsePagination(searchParams);
        const search = parseSearch(searchParams);
        const active = parseBooleanFilter(searchParams, 'active');
        const assignedTo = searchParams.get('assignedTo');
        const assigned = parseBooleanFilter(searchParams, 'assigned');

        if (assignedTo) {
            const competition = await prisma.competition.count({
                where: { id: assignedTo, organizationId: admin.organizationId },
            });
            if (!competition) throw new HttpError(400, 'The selected competition does not belong to your organization');
        }

        const where = {
            organizationId: admin.organizationId,
            role: 'JUDGE' as const,
            ...(active !== null ? { isActive: active } : {}),
            ...(assignedTo && assigned !== null
                ? assigned
                    ? { judgeAssignments: { some: { competitionId: assignedTo, isActive: true } } }
                    : { judgeAssignments: { none: { competitionId: assignedTo, isActive: true } } }
                : {}),
            ...(search
                ? {
                      OR: [
                          { displayName: { contains: search, mode: 'insensitive' as const } },
                          { username: { contains: search, mode: 'insensitive' as const } },
                          { email: { contains: search, mode: 'insensitive' as const } },
                      ],
                  }
                : {}),
        };

        const [judges, total] = await Promise.all([
            prisma.user.findMany({
                where,
                select: {
                    id: true,
                    username: true,
                    displayName: true,
                    email: true,
                    phone: true,
                    isActive: true,
                    createdAt: true,
                    judgeAssignments: {
                        select: {
                            id: true,
                            isActive: true,
                            canManageContent: true,
                            competition: { select: { id: true, name: true, slug: true, status: true } },
                        },
                        orderBy: { createdAt: 'asc' },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take,
            }),
            prisma.user.count({ where }),
        ]);

        return NextResponse.json(paged(judges, total, page, pageSize));
    });
}

export async function POST(request: Request) {
    return handleRoute(async () => {
        const admin = await requireOrganizationAdmin();
        const body = await readJson(request);

        const displayName = requiredString(body.displayName, 'displayName', { min: 2, max: MAX_DISPLAY_NAME_LENGTH });
        const email = optionalEmail(body.email, 'email');
        const country = optionalCountry(body.country, 'country');
        const phone = optionalPhone(body.phone, 'phone', country);

        const requestedUsername = optionalString(body.username, 'username', { max: MAX_USERNAME_LENGTH });
        const username = requestedUsername
            ? normalizeUsername(requestedUsername)
            : await uniqueUsername(email?.split('@')[0] || displayName);

        const requestedPassword = optionalString(body.password, 'password', { max: 128 });
        const generatedPassword = requestedPassword ? null : generatePassword();
        const password = requestedPassword ? validatePassword(requestedPassword) : generatedPassword!;

        const competitionIds = Array.isArray(body.competitionIds)
            ? (body.competitionIds as unknown[]).filter((id): id is string => typeof id === 'string')
            : [];
        if (competitionIds.length > 0) {
            const count = await prisma.competition.count({
                where: { id: { in: competitionIds }, organizationId: admin.organizationId },
            });
            if (count !== new Set(competitionIds).size) {
                throw new HttpError(400, 'One or more competitions do not belong to your organization');
            }
        }

        const existingUsername = await prisma.user.findUnique({ where: { username }, select: { id: true } });
        if (existingUsername) throw new HttpError(409, 'This username is already taken');

        const judge = await prisma.user.create({
            data: {
                username,
                passwordHash: hashPassword(password),
                role: 'JUDGE',
                displayName,
                email,
                phone,
                organizationId: admin.organizationId,
                judgeAssignments: {
                    create: competitionIds.map((competitionId) => ({ competitionId })),
                },
            },
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                phone: true,
                isActive: true,
                createdAt: true,
                judgeAssignments: {
                    select: {
                        id: true,
                        isActive: true,
                        canManageContent: true,
                        competition: { select: { id: true, name: true, slug: true, status: true } },
                    },
                },
            },
        });

        let invite = { sent: false, skipped: true };
        if (email) {
            try {
                const [organization, assignedCompetitions] = await Promise.all([
                    prisma.organization.findUnique({
                        where: { id: admin.organizationId },
                        select: { name: true },
                    }),
                    competitionIds.length
                        ? prisma.competition.findMany({
                              where: { id: { in: competitionIds } },
                              select: { name: true },
                          })
                        : Promise.resolve([]),
                ]);
                const emailResult = await sendJudgeInviteEmail({
                    to: email,
                    judgeName: displayName,
                    username,
                    password,
                    organizationName: organization?.name ?? 'OpenMusabaqa',
                    competitionName: assignedCompetitions.map((competition) => competition.name).join(', ') || undefined,
                    createdById: admin.id,
                });
                invite = { sent: emailResult.ok && !emailResult.skipped, skipped: emailResult.skipped };
            } catch (error) {
                console.error('Unable to send judge invitation email:', error);
                invite = { sent: false, skipped: false };
            }
        }

        return NextResponse.json({ judge, generatedPassword, invite }, { status: 201 });
    });
}
