import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    handleRoute,
    HttpError,
    normalizeUsername,
    optionalCountry,
    optionalEmail,
    optionalPhone,
    optionalString,
    readJson,
    validatePassword,
} from '@/lib/http';
import { MAX_DISPLAY_NAME_LENGTH } from '@/lib/validation';
import { requireOrganizationJudge } from '@/lib/access';
import { generatePassword, hashPassword } from '@/lib/auth';
import { sendJudgePasswordResetEmail } from '@/lib/email';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
    return handleRoute(async () => {
        const { id } = await context.params;
        const { user: admin, judge: existingJudge } = await requireOrganizationJudge(id);
        const body = await readJson(request);

        const data: Record<string, unknown> = {};
        if (body.displayName !== undefined) {
            data.displayName = optionalString(body.displayName, 'displayName', { max: MAX_DISPLAY_NAME_LENGTH });
        }
        if (body.email !== undefined) data.email = optionalEmail(body.email, 'email');
        if (body.phone !== undefined) {
            const country = optionalCountry(body.country, 'country');
            data.phone = optionalPhone(body.phone, 'phone', country);
        }
        if (body.username !== undefined) {
            const username = normalizeUsername(body.username);
            const existing = await prisma.user.findFirst({
                where: { username, id: { not: id } },
                select: { id: true },
            });
            if (existing) throw new HttpError(409, 'This username is already taken');
            data.username = username;
        }

        let generatedPassword: string | null = null;
        let plaintextPassword: string | null = null;
        if (body.resetPassword === true) {
            generatedPassword = generatePassword();
            plaintextPassword = generatedPassword;
            data.passwordHash = hashPassword(generatedPassword);
        } else if (body.password !== undefined && body.password !== null && body.password !== '') {
            const password = validatePassword(body.password);
            plaintextPassword = password;
            data.passwordHash = hashPassword(password);
        }

        let revoked = false;
        if (body.isActive !== undefined) {
            if (typeof body.isActive !== 'boolean') throw new HttpError(400, 'isActive must be a boolean');
            data.isActive = body.isActive;
            revoked = !body.isActive;
        }

        if (generatedPassword || data.passwordHash !== undefined || revoked) {
            data.sessionVersion = { increment: 1 };
        }

        const judge = await prisma.user.update({
            where: { id },
            data,
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                phone: true,
                isActive: true,
                judgeAssignments: {
                    select: {
                        id: true,
                        isActive: true,
                        canManageContent: true,
                        competition: { select: { id: true, name: true, slug: true, status: true } },
                    },
                },
            },
        });

        let emailSent = false;
        if (plaintextPassword && existingJudge.email) {
            try {
                const emailResult = await sendJudgePasswordResetEmail({
                    to: existingJudge.email,
                    judgeName: existingJudge.displayName || existingJudge.username,
                    username: existingJudge.username,
                    password: plaintextPassword,
                    organizationName: existingJudge.organization?.name ?? 'OpenMusabaqa',
                    createdById: admin.id,
                });
                emailSent = emailResult.ok && !emailResult.skipped;
            } catch (error) {
                console.error('Unable to send judge password reset email:', error);
            }
        }

        return NextResponse.json({ judge, generatedPassword, emailSent });
    });
}
