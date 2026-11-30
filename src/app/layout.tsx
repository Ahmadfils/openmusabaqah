import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SITE_NAME, SITE_OG_IMAGE, siteUrl } from '@/lib/site';
import { OG_LOCALES, LOCALE_TAGS } from '@/i18n/config';
import { getI18n } from '@/i18n/server';
import { I18nProvider } from '@/i18n/client';

export async function generateMetadata(): Promise<Metadata> {
    const { locale, dict } = await getI18n();

    return {
        metadataBase: new URL(siteUrl),
        title: {
            default: dict.meta.title,
            template: `%s · ${SITE_NAME}`,
        },
        description: dict.meta.description,
        applicationName: SITE_NAME,
        keywords: [
            'Quran competition',
            'musabaqa',
            'Quran recitation',
            'tajweed competition',
            'Quran memorization',
            'Islamic competition platform',
            'competition judging software',
        ],
        authors: [{ name: SITE_NAME }],
        creator: SITE_NAME,
        publisher: SITE_NAME,
        category: 'education',
        manifest: '/manifest.json',
        icons: {
            icon: [
                { url: '/icons/openMusabaqa-icon-192x192.png', sizes: '192x192', type: 'image/png' },
                { url: '/icons/openMusabaqa-icon-512x512.png', sizes: '512x512', type: 'image/png' },
            ],
            apple: '/icons/openMusabaqa-icon-180x180.png',
        },
        appleWebApp: {
            capable: true,
            statusBarStyle: 'black-translucent',
            title: SITE_NAME,
        },
        formatDetection: {
            email: false,
            address: false,
            telephone: false,
        },
        ...(process.env.GOOGLE_SITE_VERIFICATION
            ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
            : {}),
        openGraph: {
            type: 'website',
            url: '/',
            siteName: SITE_NAME,
            locale: OG_LOCALES[locale],
            title: dict.meta.title,
            description: dict.meta.description,
            images: [
                {
                    url: SITE_OG_IMAGE,
                    width: 1200,
                    height: 630,
                    alt: `${SITE_NAME} – ${dict.header.tagline}`,
                },
            ],
        },
        twitter: {
            card: 'summary_large_image',
            title: dict.meta.title,
            description: dict.meta.description,
            images: [SITE_OG_IMAGE],
        },
        robots: {
            index: true,
            follow: true,
            googleBot: {
                index: true,
                follow: true,
                'max-image-preview': 'large',
                'max-snippet': -1,
                'max-video-preview': -1,
            },
        },
    };
}

export const viewport: Viewport = {
    themeColor: '#14b8a6',
    width: 'device-width',
    initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    const { locale, dict } = await getI18n();

    const structuredData = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'WebSite',
                '@id': `${siteUrl}/#website`,
                url: siteUrl,
                name: 'OpenMusabaqa',
                description: dict.meta.description,
                inLanguage: LOCALE_TAGS[locale],
                publisher: { '@id': `${siteUrl}/#organization` },
            },
            {
                '@type': 'Organization',
                '@id': `${siteUrl}/#organization`,
                name: 'OpenMusabaqa',
                url: siteUrl,
                logo: `${siteUrl}/gallery/openMusabaqa-logo-white.png`,
                email: 'partners@openmusabaqa.org',
            },
        ],
    };

    return (
        <html lang={LOCALE_TAGS[locale]} dir="ltr">
            <head>
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
                />
            </head>
            <body className="min-h-screen antialiased">
                {/* Animated background */}
                <div className="fixed inset-0 -z-10 overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br from-turquoise-950 via-[#052e2b] to-[#0a1a2e]" />
                    <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-turquoise-500/5 blur-[100px] animate-pulse" />
                    <div className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] rounded-full bg-gold-500/5 blur-[120px] animate-pulse" style={{ animationDelay: '1s' }} />
                    <div className="absolute top-[40%] left-[40%] w-[300px] h-[300px] rounded-full bg-turquoise-700/5 blur-[80px]" />
                </div>
                <I18nProvider locale={locale} dict={dict}>{children}</I18nProvider>
            </body>
        </html>
    );
}
