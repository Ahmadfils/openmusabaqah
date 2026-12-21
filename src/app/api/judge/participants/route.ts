import { NextResponse } from 'next/server';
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
import { requireScoringAccess } from '@/lib/access';
import { createParticipant, deleteParticipant, updateParticipant, type ParticipantInput } from '@/lib/participants';
import {
    applyParticipantPhotoChange,
    parseOptionalBirthday,
    parseOptionalPhoto,
} from '@/lib/participant-route-helpers';

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const competitionId = requiredString(body.competitionId, 'competitionId');
        await requireScoringAccess(competitionId);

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
            status: 'APPROVED',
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
        await requireScoringAccess(existing.competitionId);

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

        const participant = await updateParticipant(id, input);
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
        await requireScoringAccess(participant.competitionId);

        await deleteParticipant(id);
        return NextResponse.json({ ok: true });
    });
}
