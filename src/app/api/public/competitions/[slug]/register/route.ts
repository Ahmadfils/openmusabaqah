import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    handleRoute,
    HttpError,
    optionalInt,
    optionalPhone,
    optionalString,
    readJson,
    requiredCountry,
    requiredString,
} from '@/lib/http';
import { createParticipant, updateParticipant } from '@/lib/participants';
import { applyParticipantPhotoChange, parseOptionalPhoto, parseRequiredBirthday } from '@/lib/participant-route-helpers';

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
    return handleRoute(async () => {
        const { slug } = await context.params;
        const body = await readJson(request);

        const competition = await prisma.competition.findUnique({
            where: { slug },
            select: {
                id: true,
                name: true,
                slug: true,
                status: true,
                publicRegistration: true,
                registrationOpen: true,
                organization: { select: { isActive: true } },
                groups: { select: { id: true } },
            },
        });
        if (!competition || !competition.organization.isActive) {
            throw new HttpError(404, 'Competition not found');
        }
        if (!competition.publicRegistration) {
            throw new HttpError(403, 'Public registration is not enabled for this competition');
        }
        if (!competition.registrationOpen || competition.status === 'COMPLETED' || competition.status === 'ARCHIVED') {
            throw new HttpError(409, 'Registration is closed');
        }

        const desiredGroupIds = Array.isArray(body.desiredGroupIds)
            ? (body.desiredGroupIds as unknown[]).filter((id): id is string => typeof id === 'string')
            : [];
        if (desiredGroupIds.length === 0) {
            throw new HttpError(400, 'Choose at least one desired group');
        }
        const allowedGroups = new Set(competition.groups.map((group) => group.id));
        if (desiredGroupIds.some((id) => !allowedGroups.has(id))) {
            throw new HttpError(400, 'One or more selected groups are invalid');
        }

        const surahNumber = optionalInt(body.surahNumber, 'surahNumber', { min: 1, max: 114 });
        const surahName = surahNumber ? optionalString(body.surahName, 'surahName', { max: 80 }) : null;
        const birthday = parseRequiredBirthday(body.birthday);
        const photo = parseOptionalPhoto(body.photo);
        const country = requiredCountry(body.country, 'country');
        const phone = optionalPhone(body.phone, 'phone', country);

        let participant = await createParticipant(competition.id, {
            name: requiredString(body.name, 'name', { min: 1, max: 120 }),
            birthday,
            country,
            city: requiredString(body.city, 'city', { min: 1, max: 80 }),
            phone,
            surahNumber,
            surahName,
            desiredGroupIds,
            groupId: desiredGroupIds[0],
            status: 'PENDING',
            source: 'PUBLIC_FORM',
        });

        if (photo) {
            const stored = await applyParticipantPhotoChange({
                competitionId: competition.id,
                participantId: participant.id,
                photo,
            });
            if (stored) participant = await updateParticipant(participant.id, stored);
        }

        return NextResponse.json(
            {
                participant: {
                    id: participant.id,
                    name: participant.name,
                    registrationCode: participant.registrationCode,
                    status: participant.status,
                },
                competition: { name: competition.name, slug: competition.slug },
                message: 'Registration received. Keep your reference code.',
            },
            { status: 201 },
        );
    });
}
