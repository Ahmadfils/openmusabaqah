export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export type Pagination = { page: number; pageSize: number; skip: number; take: number };

export type Paged<T> = {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
};

export function parsePagination(
    params: URLSearchParams,
    options: { defaultPageSize?: number; maxPageSize?: number } = {},
): Pagination {
    const defaultPageSize = options.defaultPageSize ?? DEFAULT_PAGE_SIZE;
    const maxPageSize = options.maxPageSize ?? MAX_PAGE_SIZE;

    const rawPage = Number(params.get('page'));
    const rawPageSize = Number(params.get('pageSize'));

    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const pageSize =
        Number.isFinite(rawPageSize) && rawPageSize >= 1
            ? Math.min(maxPageSize, Math.floor(rawPageSize))
            : defaultPageSize;

    return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function parseSearch(params: URLSearchParams, field = 'q', maxLength = 100): string | null {
    const value = params.get(field);
    if (!value) return null;
    const trimmed = value.trim().slice(0, maxLength);
    return trimmed || null;
}

export function parseBooleanFilter(params: URLSearchParams, field: string): boolean | null {
    const value = params.get(field);
    if (value === 'true') return true;
    if (value === 'false') return false;
    return null;
}

export function paged<T>(items: T[], total: number, page: number, pageSize: number): Paged<T> {
    return {
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
}
