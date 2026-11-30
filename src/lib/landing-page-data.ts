import 'server-only';

import { unstable_cache } from 'next/cache';
import { getLandingContent } from './cms';
import { getFeaturedLeaderboards, getPlatformStats, getPublicCompetitions } from './landing-data';

/**
 * The landing page is dynamic because the locale comes from a cookie. Cache the
 * public data separately so visitors do not trigger the full CMS query set.
 */
export const getLandingPageData = unstable_cache(
    async () => {
        const [content, competitions, leaderboards, platformStats] = await Promise.all([
            getLandingContent(),
            getPublicCompetitions(6),
            getFeaturedLeaderboards(3),
            getPlatformStats(),
        ]);
        return { content, competitions, leaderboards, platformStats };
    },
    ['landing-page-data'],
    { revalidate: 30 },
);
