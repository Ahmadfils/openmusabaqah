import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { handleRoute, HttpError, readJson, requiredString, validatePassword } from '@/lib/http';
import { applyPasswordReset, findPasswordResetToken } from '@/lib/password-reset';

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const token = requiredString(body.token, 'token', { max: 200 });
        const password = validatePassword(body.password);

        const record = await findPasswordResetToken(token);
        if (!record) {
            throw new HttpError(400, 'This reset link is invalid, already used, or has expired.');
        }

        const user = await prisma.user.findUnique({
            where: { id: record.userId },
            select: { id: true, role: true, organizationId: true },
        });
        if (!user || user.role !== 'ADMIN' || !user.organizationId) {
            throw new HttpError(400, 'This reset link is invalid, already used, or has expired.');
        }

        await applyPasswordReset(record, hashPassword(password));

        return NextResponse.json({ ok: true, redirectTo: '/login?reset=1' });
    });
}
