import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute } from '@/lib/http';
import { requireRole } from '@/lib/access';
import { dumpDatabaseWithPgDump } from '@/lib/pg-tools';

export const runtime = 'nodejs';

export async function GET() {
    return handleRoute(async () => {
        const user = await requireRole('SUPERADMIN');
        const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
        const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
        const sqlDump = connectionString ? await dumpDatabaseWithPgDump(connectionString) : null;

        if (sqlDump) {
            return new NextResponse(sqlDump, {
                status: 200,
                headers: {
                    'Content-Type': 'application/sql; charset=utf-8',
                    'Content-Disposition': `attachment; filename="openmusabaqa-backup-${stamp()}.sql"`,
                    'Cache-Control': 'no-store',
                    'X-Backup-Format': 'pg_dump',
                },
            });
        }

        const [
            organization,
            users,
            competition,
            judgeAssignment,
            group,
            question,
            participant,
            judgeScore,
            newsletterSubscriber,
            emailLog,
            cmsSection,
            cmsHero,
            cmsCta,
            cmsMilestone,
            cmsStat,
            cmsTestimonial,
            cmsTeamMember,
            cmsGalleryItem,
            cmsPartner,
            cmsContact,
            liveState,
        ] = await prisma.$transaction([
            prisma.organization.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.user.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.competition.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.judgeAssignment.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.group.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.question.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.participant.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.judgeScore.findMany({ orderBy: { submittedAt: 'asc' } }),
            prisma.newsletterSubscriber.findMany({ orderBy: { subscribedAt: 'asc' } }),
            prisma.emailLog.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.cmsSection.findMany({ orderBy: { order: 'asc' } }),
            prisma.cmsHero.findMany(),
            prisma.cmsCta.findMany(),
            prisma.cmsMilestone.findMany({ orderBy: { order: 'asc' } }),
            prisma.cmsStat.findMany({ orderBy: { order: 'asc' } }),
            prisma.cmsTestimonial.findMany({ orderBy: { order: 'asc' } }),
            prisma.cmsTeamMember.findMany({ orderBy: { order: 'asc' } }),
            prisma.cmsGalleryItem.findMany({ orderBy: { order: 'asc' } }),
            prisma.cmsPartner.findMany({ orderBy: { order: 'asc' } }),
            prisma.cmsContact.findMany(),
            prisma.liveState.findMany(),
        ]);

        const data = {
            organization,
            user: users,
            competition,
            judgeAssignment,
            group,
            question,
            participant,
            judgeScore,
            newsletterSubscriber,
            emailLog,
            cmsSection,
            cmsHero,
            cmsCta,
            cmsMilestone,
            cmsStat,
            cmsTestimonial,
            cmsTeamMember,
            cmsGalleryItem,
            cmsPartner,
            cmsContact,
            liveState,
        };

        const counts = Object.fromEntries(
            Object.entries(data).map(([model, rows]) => [model, rows.length]),
        );
        const generatedAt = new Date();
        const snapshot = {
            format: 'openmusabaqa-backup',
            version: 1,
            generatedAt: generatedAt.toISOString(),
            generatedBy: {
                username: user.username,
                displayName: user.displayName,
            },
            omitted: ['emailVerificationToken', 'passwordResetToken'],
            counts,
            data,
        };

        const fileName = `openmusabaqa-backup-${generatedAt.toISOString().replace(/[:.]/g, '-')}.json`;

        return new NextResponse(JSON.stringify(snapshot, null, 2), {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Disposition': `attachment; filename="${fileName}"`,
                'Cache-Control': 'no-store',
                'X-Backup-Format': 'json',
            },
        });
    });
}
