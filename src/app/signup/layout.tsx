import type { Metadata } from 'next';
import { SITE_OG_IMAGE } from '@/lib/site';

const title = 'Start a Quran competition';
const description =
    'Create an organization on OpenMusabaqa and run Quran competitions with independent judging, live stages, registration and public leaderboards.';

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: '/signup' },
    openGraph: {
        type: 'website',
        url: '/signup',
        title,
        description,
        images: [{ url: SITE_OG_IMAGE, width: 1200, height: 630, alt: 'Start a competition on OpenMusabaqa' }],
    },
    twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [SITE_OG_IMAGE],
    },
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
    return children;
}
