import type { Metadata } from 'next';
import { competitionPageMetadata } from '@/lib/competition-metadata';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    return competitionPageMetadata(slug, 'leaderboard');
}

export default function LeaderboardLayout({ children }: { children: React.ReactNode }) {
    return children;
}
