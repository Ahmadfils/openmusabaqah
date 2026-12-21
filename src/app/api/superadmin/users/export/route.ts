import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute } from '@/lib/http';
import { requireRole } from '@/lib/access';
import { describeUserFilters, parseUserFilters } from '@/lib/superadmin-filters';

export async function GET(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');
        const { searchParams } = new URL(request.url);
        const filters = parseUserFilters(searchParams);

        const users = await prisma.user.findMany({
            where: filters.where,
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                phone: true,
                role: true,
                isActive: true,
                createdAt: true,
                organization: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 5000,
        });

        return NextResponse.json({
            generatedAt: new Date().toISOString(),
            filterLabel: describeUserFilters(filters),
            items: users.map((user) => ({
                id: user.id,
                username: user.username,
                displayName: user.displayName ?? '',
                email: user.email ?? '',
                phone: user.phone ?? '',
                role: user.role,
                active: user.isActive,
                organization: user.organization?.name ?? 'Platform',
                createdAt: user.createdAt.toISOString(),
            })),
        });
    });
}
