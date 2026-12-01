import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    handleRoute,
    HttpError,
    optionalInt,
    optionalString,
    readJson,
    requiredInt,
    requiredString,
} from '@/lib/http';
import { requireContentManager } from '@/lib/access';

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

function difficulty(value: unknown): string {
    if (value === undefined) return 'medium';
    if (typeof value !== 'string' || !DIFFICULTIES.includes(value as (typeof DIFFICULTIES)[number])) {
        throw new HttpError(400, 'difficulty must be easy, medium or hard');
    }
    return value;
}

type ContentScope = { userId: string; scopedToCreator: boolean };

async function assertGroup(groupId: string, competitionId: string, scope: ContentScope) {
    const group = await prisma.group.findUnique({
        where: { id: groupId },
        select: { competitionId: true, createdById: true },
    });
    if (!group || group.competitionId !== competitionId) {
        throw new HttpError(400, 'The selected group does not belong to this competition');
    }
    if (scope.scopedToCreator && group.createdById !== scope.userId) {
        throw new HttpError(404, 'Group not found');
    }
}

async function assertBatchUnused(competitionId: string, groupId: string, number: number) {
    const used = await prisma.question.findFirst({
        where: { competitionId, groupId, number, isUsed: true },
        select: { id: true },
    });
    if (used) throw new HttpError(409, 'This batch has already been used and can no longer be changed');
}

export async function GET(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const competitionId = searchParams.get('competitionId');
        const groupId = searchParams.get('groupId');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');
        const { user, scopedToCreator } = await requireContentManager(competitionId);

        const questions = await prisma.question.findMany({
            where: {
                competitionId,
                ...(scopedToCreator ? { createdById: user.id } : {}),
                ...(groupId ? { groupId } : {}),
            },
            include: { group: { select: { id: true, name: true } } },
            orderBy: [{ groupId: 'asc' }, { number: 'asc' }, { createdAt: 'asc' }],
        });
        return NextResponse.json(questions);
    });
}

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const competitionId = requiredString(body.competitionId, 'competitionId');
        const { user, scopedToCreator } = await requireContentManager(competitionId);

        const groupId = requiredString(body.groupId, 'groupId');
        await assertGroup(groupId, competitionId, { userId: user.id, scopedToCreator });

        const number = requiredInt(body.number, 'number', { min: 1, max: 999 });
        await assertBatchUnused(competitionId, groupId, number);

        const surah = requiredString(body.surah, 'surah', { max: 120 });
        const surahArabic = optionalString(body.surahArabic, 'surahArabic', { max: 120 });
        const surahNumber = requiredInt(body.surahNumber, 'surahNumber', { min: 1, max: 114 });
        const startAyah = optionalInt(body.startAyah, 'startAyah', { min: 1, max: 286 });
        const endAyah = optionalInt(body.endAyah, 'endAyah', { min: 1, max: 286 });
        if (startAyah !== null && endAyah !== null && endAyah < startAyah) {
            throw new HttpError(400, 'endAyah must be greater than or equal to startAyah');
        }

        const question = await prisma.question.create({
            data: {
                competitionId,
                groupId,
                number,
                surah,
                surahArabic,
                surahNumber,
                startAyah,
                endAyah,
                difficulty: difficulty(body.difficulty),
                createdById: user.id,
            },
            include: { group: { select: { id: true, name: true } } },
        });
        return NextResponse.json(question, { status: 201 });
    });
}

export async function PUT(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const id = requiredString(body.id, 'id');
        const existing = await prisma.question.findUnique({
            where: { id },
            select: { competitionId: true, groupId: true, number: true, createdById: true },
        });
        if (!existing) throw new HttpError(404, 'Question not found');
        const { user, scopedToCreator } = await requireContentManager(existing.competitionId);
        if (scopedToCreator && existing.createdById !== user.id) throw new HttpError(404, 'Question not found');

        const groupId = requiredString(body.groupId, 'groupId');
        await assertGroup(groupId, existing.competitionId, { userId: user.id, scopedToCreator });
        const number = requiredInt(body.number, 'number', { min: 1, max: 999 });

        await assertBatchUnused(existing.competitionId, existing.groupId, existing.number);
        if (groupId !== existing.groupId || number !== existing.number) {
            await assertBatchUnused(existing.competitionId, groupId, number);
        }

        const startAyah = optionalInt(body.startAyah, 'startAyah', { min: 1, max: 286 });
        const endAyah = optionalInt(body.endAyah, 'endAyah', { min: 1, max: 286 });
        if (startAyah !== null && endAyah !== null && endAyah < startAyah) {
            throw new HttpError(400, 'endAyah must be greater than or equal to startAyah');
        }

        const question = await prisma.question.update({
            where: { id },
            data: {
                groupId,
                number,
                surah: requiredString(body.surah, 'surah', { max: 120 }),
                surahArabic: optionalString(body.surahArabic, 'surahArabic', { max: 120 }),
                surahNumber: requiredInt(body.surahNumber, 'surahNumber', { min: 1, max: 114 }),
                startAyah,
                endAyah,
                difficulty: difficulty(body.difficulty),
                ...(typeof body.isUsed === 'boolean' ? { isUsed: body.isUsed } : {}),
            },
            include: { group: { select: { id: true, name: true } } },
        });
        return NextResponse.json(question);
    });
}

export async function DELETE(request: Request) {
    return handleRoute(async () => {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        if (!id) throw new HttpError(400, 'id is required');

        const question = await prisma.question.findUnique({
            where: { id },
            select: { competitionId: true, groupId: true, number: true, createdById: true },
        });
        if (!question) throw new HttpError(404, 'Question not found');
        const { user, scopedToCreator } = await requireContentManager(question.competitionId);
        if (scopedToCreator && question.createdById !== user.id) throw new HttpError(404, 'Question not found');

        await assertBatchUnused(question.competitionId, question.groupId, question.number);

        await prisma.question.delete({ where: { id } });
        return NextResponse.json({ ok: true });
    });
}
