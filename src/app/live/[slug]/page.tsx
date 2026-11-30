import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasCompetitionAccess } from '@/lib/access';
import { hasLiveStageAccessCookie } from '@/lib/live-access';
import { SITE_OG_IMAGE } from '@/lib/site';
import LiveStage from './LiveStage';
import LiveAccessGate from './LiveAccessGate';
import { formatMessage } from '@/i18n/format';
import { getI18n } from '@/i18n/server';

export const dynamic = 'force-dynamic';

const getCompetition = cache(async (slug: string) => {
    return prisma.competition.findUnique({
        where: { slug },
        select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            logoUrl: true,
            organizationId: true,
            publicLiveStage: true,
            liveStageCode: true,
            organization: { select: { name: true, isActive: true } },
        },
    });
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { dict } = await getI18n();
    const { slug } = await params;
    const competition = await getCompetition(slug);
    if (!competition || !competition.organization.isActive) {
        return { title: dict.meta.liveFallback, robots: { index: false, follow: false } };
    }

    const title = formatMessage(dict.meta.liveTitle, { name: competition.name });
    const description = formatMessage(dict.meta.liveDescription, { name: competition.name });
    const image = competition.logoUrl || SITE_OG_IMAGE;
    return {
        title,
        description,
        robots: { index: false, follow: false },
        alternates: { canonical: `/live/${competition.slug}` },
        openGraph: {
            type: 'website',
            url: `/live/${competition.slug}`,
            title,
            description,
            images: [{ url: image, alt: competition.name }],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [image],
        },
    };
}

export default async function LiveStagePage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const competition = await getCompetition(slug);
    if (!competition || !competition.organization.isActive) notFound();

    const user = await getSession();
    const staffAccess = user ? await hasCompetitionAccess(user, competition) : false;

    const publicReady = competition.publicLiveStage && Boolean(competition.liveStageCode);
    const codeAccess = publicReady && (await hasLiveStageAccessCookie(competition.id, competition.liveStageCode));

    if (!staffAccess && !codeAccess) {
        if (publicReady) {
            return (
                <LiveAccessGate
                    competition={{
                        slug: competition.slug,
                        name: competition.name,
                        organizationName: competition.organization.name,
                    }}
                />
            );
        }
        if (!user) redirect('/login');
        notFound();
    }

    return (
        <LiveStage
            canControl={staffAccess}
            competition={{
                id: competition.id,
                name: competition.name,
                slug: competition.slug,
                status: competition.status,
                organizationName: competition.organization.name,
            }}
        />
    );
}
