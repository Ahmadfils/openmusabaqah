import { NextResponse } from 'next/server';

import { requireUser } from '@/lib/access';
import { handleRoute, HttpError } from '@/lib/http';
import { mushafHealth, isMushafEnabled } from '@/lib/mushaf/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    return handleRoute(async () => {
        if (!isMushafEnabled()) throw new HttpError(404, 'Mushaf reader is disabled');
        await requireUser();
        return NextResponse.json(mushafHealth(), {
            headers: { 'cache-control': 'private, no-store' },
        });
    });
}
