import 'server-only';

import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { SITE_NAME, SITE_OG_IMAGE } from '@/lib/site';
import { formatMessage } from '@/i18n/format';
import { getI18n } from '@/i18n/server';

type PageKind = 'leaderboard' | 'register';

export async function competitionPageMetadata(slug: string, kind: PageKind): Promise<Metadata> {
    const { dict } = await getI18n();
    const fallbackTitle =
        kind === 'leaderboard' ? dict.meta.leaderboardFallback : dict.meta.registrationFallback;

    try {
        const competition = await prisma.competition.findUnique({
            where: { slug },
            select: {
                name: true,
                slug: true,
                description: true,
                logoUrl: true,
                leaderboardVisibility: true,
                organization: { select: { name: true, isActive: true } },
            },
        });

        if (!competition || !competition.organization.isActive) {
            return { title: fallbackTitle, robots: { index: false, follow: false } };
        }

        const route = kind === 'leaderboard' ? `/leaderboard/${competition.slug}` : `/register/${competition.slug}`;
        const title = formatMessage(
            kind === 'leaderboard' ? dict.meta.leaderboardTitle : dict.meta.registerTitle,
            { name: competition.name },
        );
        const description =
            competition.description ||
            formatMessage(
                kind === 'leaderboard'
                    ? dict.meta.leaderboardDescription
                    : dict.meta.registerDescription,
                { name: competition.name, organization: competition.organization.name },
            );
        const image = competition.logoUrl || SITE_OG_IMAGE;
        const indexable = kind === 'leaderboard' ? competition.leaderboardVisibility !== 'PRIVATE' : true;

        return {
            title,
            description,
            alternates: { canonical: route },
            robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
            openGraph: {
                type: 'website',
                url: route,
                siteName: SITE_NAME,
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
    } catch (error) {
        console.error('Unable to build competition metadata:', error);
        return { title: fallbackTitle };
    }
}
