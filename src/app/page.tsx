import { Fragment } from 'react';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import type { CmsSectionKey } from '@/lib/cms-types';
import { mergeLiveStats } from '@/lib/landing-data';
import { getLandingPageData } from '@/lib/landing-page-data';
import LandingHeader from '@/components/landing/LandingHeader';
import Hero from '@/components/landing/Hero';
import { StatsSection, TeamSection, TestimonialsSection, VisionSection } from '@/components/landing/AboutSections';
import { CtaSection, GallerySection, PartnersSection } from '@/components/landing/ShowcaseSections';
import { CompetitionsSection, LeaderboardsSection } from '@/components/landing/DirectorySections';
import NewsletterSection from '@/components/landing/NewsletterSection';
import LandingFooter from '@/components/landing/LandingFooter';
import BackToTop from '@/components/landing/BackToTop';
import { getI18n } from '@/i18n/server';

export const metadata: Metadata = {
    alternates: { canonical: '/' },
};

export default async function HomePage() {
    // The page is dynamic for the locale cookie; the public data is cached inside
    // getLandingPageData for 30 seconds.
    const [{ dict }, { content, competitions, leaderboards, platformStats }] = await Promise.all([
        getI18n(),
        getLandingPageData(),
    ]);
    const { sections } = content;

    const sectionContent: Record<CmsSectionKey, ReactNode> = {
        hero: <Hero hero={content.hero} dict={dict} />,
        competitions: <CompetitionsSection competitions={competitions} dict={dict} />,
        leaderboards: <LeaderboardsSection previews={leaderboards} dict={dict} />,
        vision: <VisionSection milestones={content.milestones} dict={dict} />,
        stats: <StatsSection stats={mergeLiveStats(content.stats, platformStats)} />,
        testimonials: <TestimonialsSection testimonials={content.testimonials} dict={dict} />,
        team: <TeamSection team={content.team} dict={dict} />,
        gallery: <GallerySection items={content.gallery} dict={dict} />,
        partners: <PartnersSection partners={content.partners} dict={dict} />,
        cta: <CtaSection cta={content.cta} dict={dict} />,
        newsletter: <NewsletterSection />,
    };

    return (
        <main className="min-h-screen">
            <LandingHeader />
            {content.sectionOrder.map((key) => (sections[key] ? <Fragment key={key}>{sectionContent[key]}</Fragment> : null))}
            <LandingFooter contact={content.contact} dict={dict} />
            <BackToTop />
        </main>
    );
}
