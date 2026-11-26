import type { Metadata } from 'next';
import { SITE_OG_IMAGE } from '@/lib/site';

const title = 'Public Quran competitions';
const description =
    'Browse public Quran competitions on OpenMusabaqa: live stages, registration windows, group standings and verified leaderboards.';

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: '/results' },
    openGraph: {
        type: 'website',
        url: '/results',
        title,
        description,
        images: [{ url: SITE_OG_IMAGE, width: 1200, height: 630, alt: 'OpenMusabaqa competitions' }],
    },
    twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [SITE_OG_IMAGE],
    },
};

export default function ResultsLayout({ children }: { children: React.ReactNode }) {
    return children;
}
