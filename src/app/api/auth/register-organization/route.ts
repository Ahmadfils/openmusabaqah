import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import {
    handleRoute,
    HttpError,
    normalizeEmail,
    normalizeUsername,
    optionalPhone,
    optionalString,
    readJson,
    requiredString,
    validatePassword,
} from '@/lib/http';
import { uniqueOrganizationSlug, uniqueUsername } from '@/lib/identifiers';
import { issueVerificationToken } from '@/lib/verification';
import { sendVerificationEmail, shouldExposeDevLinks, verificationUrl } from '@/lib/email';
import {
    MAX_ADDRESS_LENGTH,
    MAX_CITY_LENGTH,
    MAX_COUNTRY_LENGTH,
    MAX_DISPLAY_NAME_LENGTH,
    MAX_ORGANIZATION_NAME_LENGTH,
    MAX_USERNAME_LENGTH,
} from '@/lib/validation';

export async function POST(request: Request) {
    return handleRoute(async () => {
        const body = await readJson(request);

        const organizationName = requiredString(body.organizationName, 'organizationName', { min: 2, max: MAX_ORGANIZATION_NAME_LENGTH });
        const organizationEmail = normalizeEmail(body.organizationEmail);
        const organizationPhone = optionalPhone(body.organizationPhone, 'organizationPhone');
        const country = optionalString(body.country, 'country', { max: MAX_COUNTRY_LENGTH });
        const city = optionalString(body.city, 'city', { max: MAX_CITY_LENGTH });
        const address = optionalString(body.address, 'address', { max: MAX_ADDRESS_LENGTH });

        const password = validatePassword(body.password);
        const displayName = optionalString(body.displayName, 'displayName', { max: MAX_DISPLAY_NAME_LENGTH }) ?? `${organizationName} Admin`;
        const requestedUsername = optionalString(body.username, 'username', { max: MAX_USERNAME_LENGTH });
        const username = requestedUsername
            ? normalizeUsername(requestedUsername)
            : await uniqueUsername(organizationEmail.split('@')[0] || organizationName);

        const slug = await uniqueOrganizationSlug(organizationName);

        const existingEmail = await prisma.organization.findUnique({
            where: { email: organizationEmail },
            select: { id: true },
        });
        if (existingEmail) throw new HttpError(409, 'An organization with this email already exists');

        const existingUsername = await prisma.user.findUnique({ where: { username }, select: { id: true } });
        if (existingUsername) throw new HttpError(409, 'This username is already taken');

        try {
            const result = await prisma.$transaction(async (tx) => {
                const organization = await tx.organization.create({
                    data: {
                        name: organizationName,
                        slug,
                        email: organizationEmail,
                        phone: organizationPhone,
                        country,
                        city,
                        address,
                        isVerified: false,
                    },
                });
                const admin = await tx.user.create({
                    data: {
                        username,
                        passwordHash: hashPassword(password),
                        role: 'ADMIN',
                        displayName,
                        email: organizationEmail,
                        phone: organizationPhone,
                        organizationId: organization.id,
                    },
                });
                return { organization, admin };
            });

            let verificationSent = false;
            let devVerificationLink: string | undefined;
            try {
                const token = await issueVerificationToken(result.organization);
                const emailResult = await sendVerificationEmail({
                    to: result.organization.email,
                    organizationName: result.organization.name,
                    token,
                });
                verificationSent = emailResult.ok && !emailResult.skipped;
                if (shouldExposeDevLinks()) devVerificationLink = verificationUrl(token);
            } catch (error) {
                console.error('Unable to send organization verification email:', error);
            }

            return NextResponse.json(
                {
                    organization: {
                        id: result.organization.id,
                        name: result.organization.name,
                        slug: result.organization.slug,
                    },
                    user: {
                        id: result.admin.id,
                        username: result.admin.username,
                        role: result.admin.role,
                        displayName: result.admin.displayName,
                    },
                    requiresVerification: true,
                    verificationSent,
                    verificationUrl: devVerificationLink,
                },
                { status: 201 },
            );
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new HttpError(409, 'Organization email or username already exists');
            }
            throw error;
        }
    });
}
