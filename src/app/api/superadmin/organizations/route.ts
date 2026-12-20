import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import {
    handleRoute,
    HttpError,
    normalizeEmail,
    normalizeUsername,
    optionalPhone,
    optionalString,
    readJson,
    requiredString,
    validatePassword,
} from '@/lib/http';
import {
    MAX_ADDRESS_LENGTH,
    MAX_CITY_LENGTH,
    MAX_COUNTRY_LENGTH,
    MAX_DISPLAY_NAME_LENGTH,
    MAX_ORGANIZATION_NAME_LENGTH,
    MAX_USERNAME_LENGTH,
} from '@/lib/validation';
import { requireRole } from '@/lib/access';
import { uniqueOrganizationSlug, uniqueUsername } from '@/lib/identifiers';
import { paged, parseBooleanFilter, parsePagination, parseSearch } from '@/lib/list-query';

export async function GET(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');
        const { searchParams } = new URL(request.url);
        const { page, pageSize, skip, take } = parsePagination(searchParams);
        const search = parseSearch(searchParams);
        const active = parseBooleanFilter(searchParams, 'active');

        const where = {
            ...(active !== null ? { isActive: active } : {}),
            ...(search
                ? {
                      OR: [
                          { name: { contains: search, mode: 'insensitive' as const } },
                          { email: { contains: search, mode: 'insensitive' as const } },
                          {
                              users: {
                                  some: {
                                      role: 'ADMIN' as const,
                                      OR: [
                                          { displayName: { contains: search, mode: 'insensitive' as const } },
                                          { username: { contains: search, mode: 'insensitive' as const } },
                                          { email: { contains: search, mode: 'insensitive' as const } },
                                      ],
                                  },
                              },
                          },
                      ],
                  }
                : {}),
        };

        const [organizations, total] = await Promise.all([
            prisma.organization.findMany({
                where,
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    email: true,
                    phone: true,
                    country: true,
                    city: true,
                    isActive: true,
                    createdAt: true,
                    users: {
                        where: { role: 'ADMIN' },
                        select: { id: true, username: true, displayName: true, isActive: true },
                        orderBy: { createdAt: 'asc' },
                    },
                    _count: { select: { competitions: true, users: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take,
            }),
            prisma.organization.count({ where }),
        ]);

        return NextResponse.json(paged(organizations, total, page, pageSize));
    });
}

export async function POST(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');
        const body = await readJson(request);

        const organizationName = requiredString(body.organizationName, 'organizationName', { min: 2, max: MAX_ORGANIZATION_NAME_LENGTH });
        const organizationEmail = normalizeEmail(body.organizationEmail);
        const organizationPhone = optionalPhone(body.organizationPhone, 'organizationPhone');
        const country = optionalString(body.country, 'country', { max: MAX_COUNTRY_LENGTH });
        const city = optionalString(body.city, 'city', { max: MAX_CITY_LENGTH });
        const address = optionalString(body.address, 'address', { max: MAX_ADDRESS_LENGTH });

        const displayName = requiredString(body.displayName, 'displayName', { min: 2, max: MAX_DISPLAY_NAME_LENGTH });
        const requestedUsername = optionalString(body.username, 'username', { max: MAX_USERNAME_LENGTH });
        const username = requestedUsername
            ? normalizeUsername(requestedUsername)
            : await uniqueUsername(organizationEmail.split('@')[0] || organizationName);
        const password = validatePassword(body.password);

        const slug = await uniqueOrganizationSlug(organizationName);
        const existingEmail = await prisma.organization.findUnique({ where: { email: organizationEmail }, select: { id: true } });
        if (existingEmail) throw new HttpError(409, 'An organization with this email already exists');
        const existingUsername = await prisma.user.findUnique({ where: { username }, select: { id: true } });
        if (existingUsername) throw new HttpError(409, 'This username is already taken');

        try {
            const result = await prisma.$transaction(async (tx) => {
                const organization = await tx.organization.create({
                    data: {
                        name: organizationName,
                        slug,
                        email: organizationEmail,
                        phone: organizationPhone,
                        country,
                        city,
                        address,
                    },
                });
                const admin = await tx.user.create({
                    data: {
                        username,
                        passwordHash: hashPassword(password),
                        role: 'ADMIN',
                        displayName,
                        email: organizationEmail,
                        phone: organizationPhone,
                        organizationId: organization.id,
                    },
                });
                return { organization, admin };
            });
            return NextResponse.json(
                {
                    organization: result.organization,
                    admin: {
                        id: result.admin.id,
                        username: result.admin.username,
                        displayName: result.admin.displayName,
                    },
                },
                { status: 201 },
            );
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new HttpError(409, 'Organization email or username already exists');
            }
            throw error;
        }
    });
}
