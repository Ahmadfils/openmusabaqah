import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { siteUrl } from '@/lib/site';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const now = new Date();

    const entries: MetadataRoute.Sitemap = [
        {
            url: `${siteUrl}/`,
            lastModified: now,
            changeFrequency: 'weekly',
            priority: 1,
        },
        {
            url: `${siteUrl}/results`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.9,
        },
        {
            url: `${siteUrl}/signup`,
            lastModified: now,
            changeFrequency: 'monthly',
            priority: 0.5,
        },
    ];

    try {
        const competitions = await prisma.competition.findMany({
            where: {
                status: { in: ['ACTIVE', 'COMPLETED'] },
                leaderboardVisibility: { in: ['PUBLIC', 'HIDDEN_POINTS'] },
                organization: { isActive: true, isVerified: true },
            },
            select: {
                slug: true,
                updatedAt: true,
                publicRegistration: true,
                registrationOpen: true,
            },
            orderBy: { updatedAt: 'desc' },
        });

        for (const competition of competitions) {
            entries.push({
                url: `${siteUrl}/leaderboard/${competition.slug}`,
                lastModified: competition.updatedAt,
                changeFrequency: 'hourly',
                priority: 0.8,
            });

            if (competition.publicRegistration && competition.registrationOpen) {
                entries.push({
                    url: `${siteUrl}/register/${competition.slug}`,
                    lastModified: competition.updatedAt,
                    changeFrequency: 'daily',
                    priority: 0.6,
                });
            }
        }
    } catch (error) {
        // A DB hiccup must not break the sitemap; static entries are still valid.
        console.error('Unable to load competitions for the sitemap:', error);
    }

    return entries;
}
