import type { Metadata } from 'next';
import { competitionPageMetadata } from '@/lib/competition-metadata';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    return competitionPageMetadata(slug, 'register');
}

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
    return children;
}
