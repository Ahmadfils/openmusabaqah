import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError } from '@/lib/http';
import { getSession } from '@/lib/auth';
import { hasCompetitionAccess } from '@/lib/access';
import { getPhotoObject } from '@/lib/photo-storage';
import { photoContentType } from '@/lib/participant-photo';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    return handleRoute(async () => {
        const { id } = await context.params;
        const participant = await prisma.participant.findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                status: true,
                photoKey: true,
                competition: {
                    select: {
                        id: true,
                        organizationId: true,
                        showParticipantPhotos: true,
                        leaderboardVisibility: true,
                        organization: { select: { isActive: true } },
                    },
                },
            },
        });
        if (!participant || !participant.photoKey) throw new HttpError(404, 'Photo not found');

        const competition = participant.competition;
        const user = await getSession();
        const staff = user ? await hasCompetitionAccess(user, competition) : false;
        const publicVisible =
            competition.organization.isActive &&
            competition.showParticipantPhotos &&
            competition.leaderboardVisibility !== 'PRIVATE' &&
            participant.status === 'APPROVED';

        if (!staff && !publicVisible) {
            throw new HttpError(!user && competition.leaderboardVisibility === 'PRIVATE' ? 401 : 403, 'Photo is not available');
        }

        const bytes = await getPhotoObject(participant.photoKey);
        if (!bytes) throw new HttpError(404, 'Photo not found');

        const ext = participant.photoKey.split('.').pop()?.toLowerCase() || 'jpg';
        const safeName = participant.name.replace(/[^\w.-]+/g, '_') || 'participant';
        const download = new URL(request.url).searchParams.get('download') === '1';
        const headers: Record<string, string> = {
            'Content-Type': photoContentType(participant.photoKey),
            'Cache-Control': staff ? 'private, max-age=3600' : 'public, max-age=3600',
            'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeName}.${ext}"`,
        };

        return new NextResponse(Buffer.from(bytes), { status: 200, headers });
    });
}
