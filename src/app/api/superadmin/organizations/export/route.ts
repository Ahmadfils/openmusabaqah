import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute } from '@/lib/http';
import { requireRole } from '@/lib/access';
import { describeOrganizationFilters, parseOrganizationFilters } from '@/lib/superadmin-filters';

export async function GET(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');
        const { searchParams } = new URL(request.url);
        const filters = parseOrganizationFilters(searchParams);

        const organizations = await prisma.organization.findMany({
            where: filters.where,
            select: {
                id: true,
                name: true,
                slug: true,
                email: true,
                phone: true,
                country: true,
                city: true,
                isActive: true,
                isVerified: true,
                createdAt: true,
                users: {
                    where: { role: 'ADMIN' },
                    select: { username: true, displayName: true },
                    orderBy: { createdAt: 'asc' },
                },
                _count: { select: { competitions: true, users: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 5000,
        });

        return NextResponse.json({
            generatedAt: new Date().toISOString(),
            filterLabel: describeOrganizationFilters(filters),
            items: organizations.map((organization) => ({
                id: organization.id,
                name: organization.name,
                slug: organization.slug,
                email: organization.email,
                phone: organization.phone ?? '',
                country: organization.country ?? '',
                city: organization.city ?? '',
                active: organization.isActive,
                verified: organization.isVerified,
                admins: organization.users
                    .map((admin) =>
                        admin.displayName ? `${admin.displayName} (${admin.username})` : admin.username,
                    )
                    .join(', '),
                userCount: organization._count.users,
                competitionCount: organization._count.competitions,
                createdAt: organization.createdAt.toISOString(),
            })),
        });
    });
}
