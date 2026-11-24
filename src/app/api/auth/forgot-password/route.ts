import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError, normalizeEmail, readJson, requestIp } from '@/lib/http';
import { assertLoginAllowed, recordLoginFailure } from '@/lib/login-rate-limit';
import { issuePasswordResetToken } from '@/lib/password-reset';
import { passwordResetUrl, sendPasswordResetEmail, shouldExposeDevLinks } from '@/lib/email';

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);
        const email = normalizeEmail(body.email);

        const rateKey = `password-reset:${requestIp(request)}`;
        try {
            assertLoginAllowed(rateKey);
        } catch {
            throw new HttpError(429, 'Too many reset requests. Try again later.');
        }
        recordLoginFailure(rateKey);

        const admin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                isActive: true,
                organizationId: { not: null },
                OR: [{ email }, { organization: { email } }],
            },
            select: {
                id: true,
                username: true,
                email: true,
                displayName: true,
                organization: { select: { name: true, email: true } },
            },
        });

        let sent = false;
        let devResetUrl: string | undefined;

        // Always return the same shape so the endpoint cannot be used to enumerate accounts.
        if (admin) {
            try {
                const token = await issuePasswordResetToken(admin.id);
                const result = await sendPasswordResetEmail({
                    to: admin.email || admin.organization?.email || email,
                    adminName: admin.displayName || admin.username,
                    organizationName: admin.organization?.name ?? 'OpenMusabaqa',
                    token,
                });
                sent = result.ok && !result.skipped;
                if (shouldExposeDevLinks()) devResetUrl = passwordResetUrl(token);
            } catch (error) {
                console.error('Unable to send password reset email:', error);
            }
        }

        return NextResponse.json({ ok: true, sent, resetUrl: devResetUrl });
    });
}
