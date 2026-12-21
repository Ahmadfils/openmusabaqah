import { NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    handleRoute,
    HttpError,
    optionalCountry,
    optionalInt,
    optionalPhone,
    optionalString,
    readJson,
    requiredString,
} from '@/lib/http';
import { requireCompetitionManager } from '@/lib/access';
import {
    activeJudgeCount,
    createParticipant,
    deleteParticipant,
    summarizeParticipant,
    updateParticipant,
    type ParticipantInput,
} from '@/lib/participants';
import { markParticipantJudged, reopenParticipant, statePayload } from '@/lib/live';
import { publishLive } from '@/lib/realtime-publish';
import { paged, parseBooleanFilter, parsePagination, parseSearch } from '@/lib/list-query';
import {
    applyParticipantPhotoChange,
    parseOptionalBirthday,
    parseOptionalPhoto,
} from '@/lib/participant-route-helpers';

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

function parseStatus(value: unknown): ParticipantInput['status'] | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== 'string' || !STATUSES.includes(value as (typeof STATUSES)[number])) {
        throw new HttpError(400, 'status must be PENDING, APPROVED or REJECTED');
    }
    return value as ParticipantInput['status'];
}

function parseDesiredGroups(value: unknown): string[] | undefined {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
        throw new HttpError(400, 'desiredGroupIds must be an array of group ids');
    }
    return value as string[];
}

export async function GET(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const competitionId = searchParams.get('competitionId');
        const groupId = searchParams.get('groupId');
        const status = searchParams.get('status');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');
        await requireCompetitionManager(competitionId);

        const { page, pageSize, skip, take } = parsePagination(searchParams);
        const search = parseSearch(searchParams);
        const judged = parseBooleanFilter(searchParams, 'judged');
        const parsedStatus =
            status && STATUSES.includes(status as (typeof STATUSES)[number])
                ? (status as (typeof STATUSES)[number])
                : null;

        const where = {
            competitionId,
            ...(groupId ? { groupId } : {}),
            ...(parsedStatus ? { status: parsedStatus } : {}),
            ...(judged !== null ? { isJudged: judged } : {}),
            ...(search
                ? {
                      OR: [
                          { name: { contains: search, mode: 'insensitive' as const } },
                          { identifier: { contains: search, mode: 'insensitive' as const } },
                          { registrationCode: { contains: search, mode: 'insensitive' as const } },
                      ],
                  }
                : {}),
        };

        const [participants, total, byStatus, judgedCount, judgeCount] = await Promise.all([
            prisma.participant.findMany({
                where,
                include: {
                    group: { select: { id: true, name: true } },
                    judgeScores: {
                        select: {
                            id: true,
                            judgeId: true,
                            points: true,
                            batchNumber: true,
                            submittedAt: true,
                            updatedAt: true,
                            judge: { select: { role: true, displayName: true, username: true } },
                        },
                        orderBy: { submittedAt: 'asc' },
                    },
                },
                orderBy: { name: 'asc' },
                skip,
                take,
            }),
            prisma.participant.count({ where }),
            prisma.participant.groupBy({
                by: ['status'],
                where: { competitionId },
                _count: { _all: true },
            }),
            prisma.participant.count({ where: { competitionId, isJudged: true } }),
            activeJudgeCount(competitionId),
        ]);

        const summary = { pending: 0, approved: 0, rejected: 0, judged: judgedCount };
        for (const row of byStatus) {
            if (row.status === 'PENDING') summary.pending = row._count._all;
            if (row.status === 'APPROVED') summary.approved = row._count._all;
            if (row.status === 'REJECTED') summary.rejected = row._count._all;
        }

        return NextResponse.json({
            ...paged(
                participants.map((participant) => summarizeParticipant(participant, judgeCount)),
                total,
                page,
                pageSize,
            ),
            summary,
        });
    });
}

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const competitionId = requiredString(body.competitionId, 'competitionId');
        await requireCompetitionManager(competitionId);

        const photo = parseOptionalPhoto(body.photo);
        const country = optionalCountry(body.country, 'country');
        const phone = optionalPhone(body.phone, 'phone', country);
        let participant = await createParticipant(competitionId, {
            name: requiredString(body.name, 'name', { min: 1, max: 120 }),
            identifier: optionalString(body.identifier, 'identifier', { max: 80 }),
            birthday: parseOptionalBirthday(body.birthday),
            country,
            city: optionalString(body.city, 'city', { max: 80 }),
            phone,
            groupId: optionalString(body.groupId, 'groupId'),
            batchNumber: optionalInt(body.batchNumber, 'batchNumber', { min: 1, max: 999 }),
            surahNumber: optionalInt(body.surahNumber, 'surahNumber', { min: 1, max: 114 }),
            surahName: optionalString(body.surahName, 'surahName', { max: 80 }),
            desiredGroupIds: parseDesiredGroups(body.desiredGroupIds),
            status: parseStatus(body.status) ?? 'APPROVED',
        });

        if (photo) {
            const stored = await applyParticipantPhotoChange({
                competitionId,
                participantId: participant.id,
                photo,
            });
            if (stored) participant = await updateParticipant(participant.id, stored);
        }

        return NextResponse.json(participant, { status: 201 });
    });
}

export async function PUT(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const id = requiredString(body.id, 'id');
        const existing = await prisma.participant.findUnique({
            where: { id },
            select: { competitionId: true, photoKey: true, country: true },
        });
        if (!existing) throw new HttpError(404, 'Participant not found');
        await requireCompetitionManager(existing.competitionId);

        const input: Partial<ParticipantInput> = {};
        if (body.name !== undefined) input.name = requiredString(body.name, 'name', { min: 1, max: 120 });
        if (body.identifier !== undefined) input.identifier = optionalString(body.identifier, 'identifier', { max: 80 });
        if (body.birthday !== undefined) input.birthday = parseOptionalBirthday(body.birthday);
        if (body.country !== undefined) input.country = optionalCountry(body.country, 'country');
        if (body.city !== undefined) input.city = optionalString(body.city, 'city', { max: 80 });
        if (body.phone !== undefined) {
            const phoneCountry = body.country !== undefined ? input.country ?? null : existing.country;
            input.phone = optionalPhone(body.phone, 'phone', phoneCountry);
        }
        if (body.groupId !== undefined) input.groupId = optionalString(body.groupId, 'groupId');
        if (body.batchNumber !== undefined) {
            input.batchNumber = optionalInt(body.batchNumber, 'batchNumber', { min: 1, max: 999 });
        }
        if (body.surahNumber !== undefined) {
            input.surahNumber = optionalInt(body.surahNumber, 'surahNumber', { min: 1, max: 114 });
        }
        if (body.surahName !== undefined) input.surahName = optionalString(body.surahName, 'surahName', { max: 80 });
        if (body.desiredGroupIds !== undefined) input.desiredGroupIds = parseDesiredGroups(body.desiredGroupIds);
        if (body.status !== undefined) input.status = parseStatus(body.status);

        if (body.isJudged !== undefined && typeof body.isJudged !== 'boolean') {
            throw new HttpError(400, 'isJudged must be a boolean');
        }
        if (body.removePhoto !== undefined && typeof body.removePhoto !== 'boolean') {
            throw new HttpError(400, 'removePhoto must be a boolean');
        }

        const photo = parseOptionalPhoto(body.photo);
        const photoPatch = await applyParticipantPhotoChange({
            competitionId: existing.competitionId,
            participantId: id,
            existingKey: existing.photoKey,
            photo,
            removePhoto: body.removePhoto === true,
        });
        if (photoPatch) Object.assign(input, photoPatch);

        let participant = Object.keys(input).length ? await updateParticipant(id, input) : null;

        if (body.isJudged === true) {
            await markParticipantJudged(id);
        } else if (body.isJudged === false) {
            participant = await reopenParticipant(id);
        }

        if (!participant) {
            participant = await prisma.participant.findUnique({
                where: { id },
                include: { group: { select: { id: true, name: true } } },
            });
        }

        if (body.isJudged !== undefined && participant) {
            const changed = participant;
            const competitionId = existing.competitionId;
            after(async () => {
                try {
                    const payload = await statePayload(competitionId);
                    await publishLive(competitionId, payload, {
                        participantChange: {
                            id: changed.id,
                            isJudged: changed.isJudged,
                            judgedAt: changed.judgedAt?.toISOString() ?? null,
                            reopenedAt: changed.reopenedAt?.toISOString() ?? null,
                            batchNumber: changed.batchNumber,
                            updatedAt: changed.updatedAt.toISOString(),
                        },
                    });
                } catch (error) {
                    console.warn('[realtime] participant publish failed', error);
                }
            });
        }

        return NextResponse.json(participant);
    });
}

export async function DELETE(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        if (!id) throw new HttpError(400, 'id is required');

        const participant = await prisma.participant.findUnique({
            where: { id },
            select: { competitionId: true },
        });
        if (!participant) throw new HttpError(404, 'Participant not found');
        await requireCompetitionManager(participant.competitionId);

        await deleteParticipant(id);
        return NextResponse.json({ ok: true });
    });
}
