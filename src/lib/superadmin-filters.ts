import type { Prisma } from '@prisma/client';
import { parseBooleanFilter, parseSearch } from '@/lib/list-query';

export const SUPERADMIN_USER_ROLES = ['SUPERADMIN', 'ADMIN', 'JUDGE'] as const;
export type SuperadminUserRole = (typeof SUPERADMIN_USER_ROLES)[number];

export type OrganizationListFilters = {
    search: string | null;
    active: boolean | null;
    where: Prisma.OrganizationWhereInput;
};

export function parseOrganizationFilters(params: URLSearchParams): OrganizationListFilters {
    const search = parseSearch(params);
    const active = parseBooleanFilter(params, 'active');
    const where: Prisma.OrganizationWhereInput = {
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
    return { search, active, where };
}

export type UserListFilters = {
    search: string | null;
    active: boolean | null;
    role: SuperadminUserRole | null;
    organizationId: string | null;
    where: Prisma.UserWhereInput;
};

export function parseUserFilters(params: URLSearchParams): UserListFilters {
    const search = parseSearch(params);
    const active = parseBooleanFilter(params, 'active');
    const roleParam = params.get('role');
    const role =
        roleParam && (SUPERADMIN_USER_ROLES as readonly string[]).includes(roleParam)
            ? (roleParam as SuperadminUserRole)
            : null;
    const organizationId = params.get('organizationId')?.trim() || null;
    const where: Prisma.UserWhereInput = {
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
    return { search, active, role, organizationId, where };
}

export function describeOrganizationFilters(filters: OrganizationListFilters): string {
    const parts: string[] = [];
    if (filters.search) parts.push(`search: "${filters.search}"`);
    if (filters.active !== null) parts.push(filters.active ? 'active only' : 'disabled only');
    return parts.length ? parts.join(' · ') : 'All organizations';
}

export function describeUserFilters(filters: UserListFilters): string {
    const parts: string[] = [];
    if (filters.search) parts.push(`search: "${filters.search}"`);
    if (filters.role) parts.push(`role: ${filters.role}`);
    if (filters.active !== null) parts.push(filters.active ? 'active only' : 'disabled only');
    if (filters.organizationId) parts.push('specific organization');
    return parts.length ? parts.join(' · ') : 'All users';
}
