import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { handleRoute, HttpError, readJson, validatePassword } from '@/lib/http';
import { requireRole } from '@/lib/access';
import { sendAdminPasswordUpdatedEmail } from '@/lib/email';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    return handleRoute(async () => {
        const superadmin = await requireRole('SUPERADMIN');
        const { id } = await context.params;
        const body = await readJson(request);
        const password = validatePassword(body.password);

        const admin = await prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                role: true,
                organizationId: true,
                organization: { select: { name: true, email: true } },
            },
        });
        if (!admin || admin.role !== 'ADMIN' || !admin.organizationId) {
            throw new HttpError(404, 'Organization administrator not found');
        }

        await prisma.user.update({
            where: { id },
            data: { passwordHash: hashPassword(password), sessionVersion: { increment: 1 } },
        });

        const recipient = admin.email || admin.organization?.email;
        let emailSent = false;
        if (recipient) {
            try {
                const result = await sendAdminPasswordUpdatedEmail({
                    to: recipient,
                    adminName: admin.displayName || admin.username,
                    username: admin.username,
                    password,
                    organizationName: admin.organization?.name ?? 'OpenMusabaqa',
                    createdById: superadmin.id,
                });
                emailSent = result.ok && !result.skipped;
            } catch (error) {
                console.error('Unable to send admin password update email:', error);
            }
        }

        return NextResponse.json({ ok: true, username: admin.username, emailSent, emailTo: recipient ?? null });
    });
}
