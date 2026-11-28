import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { hasCompetitionAccess } from '@/lib/access';
import { HttpError, handleRoute } from '@/lib/http';
import { hasLiveStageAccessCookie } from '@/lib/live-access';
import {
    REALTIME_TOKEN_TTL_SECONDS,
    buildRealtimeClaims,
    realtimeSigningConfig,
    signRealtimeToken,
    type RealtimeAppRole,
    type RealtimeSurface,
} from '@/lib/realtime-token';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    return handleRoute(async () => {
        const url = new URL(request.url);
        const competitionId = url.searchParams.get('competitionId');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');

        const surface: RealtimeSurface =
            url.searchParams.get('surface') === 'stage' ? 'stage' : 'staff';

        const config = realtimeSigningConfig();
        if (!config) throw new HttpError(500, 'Realtime is not configured');

        const competition = await prisma.competition.findUnique({
            where: { id: competitionId },
            select: {
                id: true,
                organizationId: true,
                publicLiveStage: true,
                liveStageCode: true,
                organization: { select: { isActive: true } },
            },
        });
        if (!competition || !competition.organization.isActive) {
            throw new HttpError(404, 'Competition not found');
        }

        const user = await getSession();
        const staffAccess = user ? await hasCompetitionAccess(user, competition) : false;
        const stageAccess =
            surface === 'stage' &&
            competition.publicLiveStage &&
            Boolean(competition.liveStageCode) &&
            (await hasLiveStageAccessCookie(competition.id, competition.liveStageCode));

        if (!staffAccess && !stageAccess) {
            throw new HttpError(403, 'Stage access required');
        }

        const appRole: RealtimeAppRole | null =
            surface === 'stage'
                ? 'stage'
                : user
                  ? (user.role.toLowerCase() as RealtimeAppRole)
                  : null;
        if (!appRole) throw new HttpError(403, 'Stage access required');

        const token = signRealtimeToken(
            buildRealtimeClaims({
                subject: user?.id ?? `stage:${competition.id}`,
                appRole,
                competitionId: competition.id,
            }),
            config,
        );

        return NextResponse.json(
            { token, expiresIn: REALTIME_TOKEN_TTL_SECONDS },
            { headers: { 'Cache-Control': 'no-store, private' } },
        );
    });
}