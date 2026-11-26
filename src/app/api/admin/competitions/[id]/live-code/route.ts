import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute } from '@/lib/http';
import { requireCompetitionManager } from '@/lib/access';
import { generateUniqueLiveStageCode } from '@/lib/live';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
    return handleRoute(async () => {
        const { id } = await context.params;
        await requireCompetitionManager(id);

        const liveStageCode = await generateUniqueLiveStageCode();
        const competition = await prisma.competition.update({
            where: { id },
            data: { liveStageCode },
            select: { id: true, liveStageCode: true, publicLiveStage: true },
        });

        return NextResponse.json(competition);
    });
}
