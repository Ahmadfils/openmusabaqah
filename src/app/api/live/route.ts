import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError, optionalInt, readJson, requiredString } from '@/lib/http';
import { requireCompetitionAccess, requireCompetitionManager, hasCompetitionAccess } from '@/lib/access';
import { getSession } from '@/lib/auth';
import { hasLiveStageAccessCookie } from '@/lib/live-access';
import {
    activateParticipant,
    closeTurn,
    filterStagePayload,
    resetStage,
    selectBatch,
    statePayload,
} from '@/lib/live';
import { publishLive } from '@/lib/realtime-publish';

const ACTIONS = ['activate', 'select_batch', 'assign_batch', 'close', 'reset'] as const;
type Action = (typeof ACTIONS)[number];

function parseAction(value: unknown): Action {
    if (typeof value !== 'string' || !ACTIONS.includes(value as Action)) {
        throw new HttpError(400, `action must be one of: ${ACTIONS.join(', ')}`);
    }
    return value as Action;
}

export async function GET(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const competitionId = searchParams.get('competitionId');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');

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
        const codeAccess =
            !staffAccess &&
            competition.publicLiveStage &&
            (await hasLiveStageAccessCookie(competition.id, competition.liveStageCode));

        if (!staffAccess && !codeAccess) throw new HttpError(403, 'Stage access required');

        const payload = await statePayload(competitionId);
        const stageView = searchParams.get('stage') === '1';

        // Access decides filtering. A code-only viewer cannot widen the payload by
        // dropping `stage=1`; staff may still request the lean stage shape.
        return NextResponse.json(!staffAccess || stageView ? filterStagePayload(payload) : payload);
    });
}

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const competitionId = requiredString(body.competitionId, 'competitionId');
        const action = parseAction(body.action);

        const respond = async () => {
            const payload = await statePayload(competitionId);
            after(() => publishLive(competitionId, payload));
            return NextResponse.json(payload);
        };

        if (action === 'close') {
            await requireCompetitionManager(competitionId);
            const state = await prisma.liveState.findUnique({ where: { competitionId } });
            if (!state?.currentParticipantId) {
                throw new HttpError(409, 'No participant is active on the live stage');
            }
            await closeTurn(competitionId, state.currentParticipantId, state.currentBatchNumber);
            return respond();
        }

        await requireCompetitionAccess(competitionId);

        if (action === 'activate') {
            const participantId = requiredString(body.currentParticipantId, 'currentParticipantId');
            await activateParticipant(competitionId, participantId);
            return respond();
        }

        if (action === 'select_batch') {
            const batchNumber = optionalInt(body.batchNumber, 'batchNumber', { min: 1, max: 999 });
            if (!batchNumber) throw new HttpError(400, 'batchNumber is required');
            await selectBatch(competitionId, batchNumber);
            return respond();
        }

        if (action === 'assign_batch') {
            const batchNumber = optionalInt(body.batchNumber, 'batchNumber', { min: 1, max: 999 });
            if (!batchNumber) throw new HttpError(400, 'batchNumber is required');
            await selectBatch(competitionId, batchNumber, { allowJudgingStatus: true });
            return respond();
        }

        await resetStage(competitionId);
        return respond();
    });
}