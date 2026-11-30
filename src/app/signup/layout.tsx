import type { Metadata } from 'next';
import { SITE_OG_IMAGE } from '@/lib/site';
import { getI18n } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
    const { dict } = await getI18n();
    const title = dict.meta.signupTitle;
    const description = dict.meta.signupDescription;

    return {
        title,
        description,
        alternates: { canonical: '/signup' },
        openGraph: {
            type: 'website',
            url: '/signup',
            title,
            description,
            images: [{ url: SITE_OG_IMAGE, width: 1200, height: 630, alt: title }],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [SITE_OG_IMAGE],
        },
    };
}

export default function SignupLayout({ children }: { children: React.ReactNode }) {
    return children;
}
