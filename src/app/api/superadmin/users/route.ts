import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute } from '@/lib/http';
import { requireRole } from '@/lib/access';
import { paged, parsePagination } from '@/lib/list-query';
import { parseUserFilters } from '@/lib/superadmin-filters';

export async function GET(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');
        const { searchParams } = new URL(request.url);
        const { page, pageSize, skip, take } = parsePagination(searchParams);
        const { where } = parseUserFilters(searchParams);

        const [users, total] = await Promise.all([
            prisma.user.findMany({
                where,
                select: {
                    id: true,
                    username: true,
                    displayName: true,
                    email: true,
                    phone: true,
                    role: true,
                    isActive: true,
                    organizationId: true,
                    createdAt: true,
                    organization: { select: { id: true, name: true, slug: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take,
            }),
            prisma.user.count({ where }),
        ]);

        return NextResponse.json(paged(users, total, page, pageSize));
    });
}
