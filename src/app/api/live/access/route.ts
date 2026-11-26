import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError, readJson, requiredString } from '@/lib/http';
import {
    codesMatch,
    isLiveStageCode,
    liveStageCookieName,
    liveStageToken,
    normalizeLiveStageCode,
} from '@/lib/live-access';
import { assertLiveCodeAllowed, clearLiveCodeFailures, recordLiveCodeFailure } from '@/lib/live-code-rate-limit';

function clientIp(request: Request): string {
    const forwarded = request.headers.get('x-forwarded-for');
    return forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const slug = requiredString(body.slug, 'slug', { max: 120 });
        const code = normalizeLiveStageCode(body.code);
        if (!isLiveStageCode(code)) {
            throw new HttpError(400, 'Enter the 6-character stage code');
        }

        const rateKey = `${clientIp(request)}:${slug}`;
        assertLiveCodeAllowed(rateKey);

        const competition = await prisma.competition.findUnique({
            where: { slug },
            select: {
                id: true,
                publicLiveStage: true,
                liveStageCode: true,
                organization: { select: { isActive: true } },
            },
        });

        if (
            !competition ||
            !competition.organization.isActive ||
            !competition.publicLiveStage ||
            !competition.liveStageCode
        ) {
            throw new HttpError(403, 'The public live stage is not available for this competition');
        }

        if (!codesMatch(competition.liveStageCode, code)) {
            recordLiveCodeFailure(rateKey);
            throw new HttpError(403, 'That stage code is not valid');
        }

        clearLiveCodeFailures(rateKey);

        const response = NextResponse.json({ ok: true, competitionId: competition.id });
        response.cookies.set(liveStageCookieName(competition.id), liveStageToken(competition.id, competition.liveStageCode), {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: 60 * 60 * 12,
        });
        return response;
    });
}
