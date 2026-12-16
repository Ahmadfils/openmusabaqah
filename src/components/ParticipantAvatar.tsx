'use client';

import { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';

const SIZES = {
    xs: 'h-7 w-7 text-[9px]',
    sm: 'h-9 w-9 text-[11px]',
    md: 'h-12 w-12 text-sm',
    lg: 'h-16 w-16 text-base',
} as const;

export default function ParticipantAvatar({
    src,
    name,
    size = 'md',
    className = '',
}: {
    src?: string | null;
    name?: string | null;
    size?: keyof typeof SIZES;
    className?: string;
}) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    const base = `${SIZES[size]} shrink-0 rounded-full ${className}`;

    if (src && !failed) {
        return (
            // Blob/API URLs are same-origin and not optimizable by next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={src}
                alt={name ? `${name} photo` : 'Participant photo'}
                onError={() => setFailed(true)}
                className={`${base} border border-gold-500/30 object-cover`}
            />
        );
    }

    const initials = (name || '')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('');

    return (
        <span
            className={`${base} inline-flex items-center justify-center border border-white/10 bg-turquoise-800/60 font-bold uppercase text-turquoise-300`}
            aria-hidden
        >
            {initials || <UserRound size={Math.max(12, Math.round(16 * (size === 'lg' ? 1.2 : 1)))} />}
        </span>
    );
}
