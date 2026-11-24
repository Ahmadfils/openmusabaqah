import 'server-only';

import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export async function issuePasswordResetToken(userId: string): Promise<string> {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    await prisma.$transaction([
        prisma.passwordResetToken.deleteMany({ where: { userId, usedAt: null } }),
        prisma.passwordResetToken.create({ data: { token, userId, expiresAt } }),
    ]);

    return token;
}

export async function findPasswordResetToken(token: string) {
    const record = await prisma.passwordResetToken.findUnique({
        where: { token },
        select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) return null;
    return record;
}

export async function applyPasswordReset(
    record: { id: string; userId: string },
    passwordHash: string,
): Promise<void> {
    const now = new Date();
    await prisma.$transaction([
        prisma.user.update({
            where: { id: record.userId },
            data: { passwordHash, sessionVersion: { increment: 1 } },
        }),
        prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: now } }),
        prisma.passwordResetToken.updateMany({
            where: { userId: record.userId, usedAt: null },
            data: { usedAt: now },
        }),
    ]);
}
