import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { homeForRole, startSession, verifyPassword } from '@/lib/auth';
import { handleRoute, HttpError, normalizeUsername, readJson, requestIp } from '@/lib/http';
import { MAX_PASSWORD_LENGTH } from '@/lib/validation';
import {
    assertLoginAllowed,
    assertLoginIpAllowed,
    clearLoginFailures,
    recordLoginFailure,
} from '@/lib/login-rate-limit';

export async function POST(request: Request) {
    return handleRoute(async () => {
        const ip = requestIp(request);
        const ipKey = `login:ip:${ip}`;
        assertLoginIpAllowed(ipKey);

        const body = await readJson(request);
        const username = normalizeUsername(body.username);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!password) throw new HttpError(400, 'Password is required');
        if (password.length > MAX_PASSWORD_LENGTH) {
            throw new HttpError(400, `Password must be at most ${MAX_PASSWORD_LENGTH} characters`);
        }

        const accountKey = `login:account:${ip}:${username}`;
        assertLoginAllowed(accountKey, ipKey);

        const user = await prisma.user.findUnique({
            where: { username },
            select: {
                id: true,
                username: true,
                passwordHash: true,
                role: true,
                displayName: true,
                organizationId: true,
                isActive: true,
                sessionVersion: true,
                organization: { select: { isActive: true, isVerified: true, name: true } },
            },
        });

        if (!user || !verifyPassword(password, user.passwordHash)) {
            recordLoginFailure(accountKey, ipKey);
            throw new HttpError(401, 'Invalid username or password');
        }
        if (!user.isActive) throw new HttpError(403, 'This account is disabled');
        if (user.role !== 'SUPERADMIN' && (!user.organizationId || !user.organization?.isActive)) {
            throw new HttpError(403, 'This organization is disabled');
        }
        if (user.role !== 'SUPERADMIN' && !user.organization?.isVerified) {
            throw new HttpError(403, 'This organization has not verified its email address yet. Check your inbox or contact support.');
        }

        clearLoginFailures(accountKey);
        await startSession(user);

        return NextResponse.json({
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                displayName: user.displayName,
                organizationId: user.organizationId,
                organizationName: user.organization?.name ?? null,
            },
            redirectTo: homeForRole(user.role),
        });
    });
}
