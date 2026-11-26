import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute } from '@/lib/http';
import { requireRole } from '@/lib/access';
import { paged, parseBooleanFilter, parsePagination, parseSearch } from '@/lib/list-query';

const ROLES = ['SUPERADMIN', 'ADMIN', 'JUDGE'] as const;

export async function GET(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');
        const { searchParams } = new URL(request.url);
        const { page, pageSize, skip, take } = parsePagination(searchParams);
        const search = parseSearch(searchParams);
        const active = parseBooleanFilter(searchParams, 'active');
        const roleParam = searchParams.get('role');
        const role = roleParam && ROLES.includes(roleParam as (typeof ROLES)[number])
            ? (roleParam as (typeof ROLES)[number])
            : null;
        const organizationId = searchParams.get('organizationId');

        const where = {
            ...(role ? { role } : {}),
            ...(organizationId ? { organizationId } : {}),
            ...(active !== null ? { isActive: active } : {}),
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
