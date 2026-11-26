const FALLBACK_SITE_URL = 'https://openmusabaqah.vercel.app';

export const SITE_NAME = 'OpenMusabaqa';
export const SITE_TITLE = 'OpenMusabaqa – Quran Competition Platform';
export const SITE_DESCRIPTION =
    'Real-time Quran competition management for organizers, judges and reciters: independent judging, public registration, live stages and transparent leaderboards.';
export const SITE_OG_IMAGE = '/gallery/og-image.png';

function resolveSiteUrl(): string {
    const candidates = [
        process.env.NEXT_PUBLIC_SITE_URL,
        process.env.NEXT_PUBLIC_APP_URL,
        process.env.VERCEL_PROJECT_PRODUCTION_URL,
        process.env.VERCEL_URL,
    ];

    for (const candidate of candidates) {
        if (!candidate) continue;
        const url = candidate.startsWith('http') ? candidate : `https://${candidate}`;
        // A localhost build-time value must never leak into production metadata.
        if (process.env.NODE_ENV === 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(url)) continue;
        return url.replace(/\/+$/, '');
    }

    return FALLBACK_SITE_URL;
}

export const siteUrl = resolveSiteUrl();
