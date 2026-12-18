'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from 'react';
import { ShieldCheck, Trophy } from 'lucide-react';

const slides = [
    { src: '/gallery/app-judge-mushaf.jpg', alt: 'Mushaf reader and scoring console' },
    { src: '/gallery/app-live-stage-batches.jpg', alt: 'Live stage batch selection screen' },
    { src: '/gallery/app-leaderboard.jpg', alt: 'Public competition leaderboard' },
    { src: '/gallery/app-admin-live.jpg', alt: 'Organizer live stage control' },
    { src: '/gallery/app-admin-groups.jpg', alt: 'Organizer groups management' },
    { src: '/gallery/app-live-gate.jpg', alt: 'Public live stage access code' },
];

export default function HeroShowcase() {
    const [active, setActive] = useState(0);
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const timer = window.setInterval(() => {
            setActive((current) => (current + 1) % slides.length);
        }, 4200);
        return () => window.clearInterval(timer);
    }, [paused]);

    return (
        <div
            className="relative animate-slide-up"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
        >
            <div className="pointer-events-none absolute -left-10 -top-8 h-40 w-40 rounded-full bg-turquoise-500/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 rounded-full bg-gold-500/20 blur-3xl" />

            <div className="relative overflow-hidden rounded-2xl border border-turquoise-500/25 bg-white/5 shadow-2xl shadow-black/40 backdrop-blur-md">
                <div className="flex items-center gap-1.5 border-b border-white/10 bg-[#032624]/90 px-4 py-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-gold-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                    <span className="ml-3 text-[10px] font-bold uppercase tracking-[0.24em] text-turquoise-500">Platform preview</span>
                </div>

                <div className="relative aspect-[1366/604] bg-[#021a18]">
                    <div className="pointer-events-none absolute right-3 top-3 z-20 flex h-11 w-11 animate-float items-center justify-center rounded-2xl border border-gold-500/40 bg-[#042f2e]/85 text-gold-300 shadow-lg shadow-black/30 backdrop-blur">
                        <Trophy size={18} />
                    </div>
                    <div className="pointer-events-none absolute bottom-3 left-3 z-10">
                        <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-[#021a18]/75 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-emerald-200 backdrop-blur">
                            <ShieldCheck size={11} /> Verified
                        </span>
                    </div>
                    {slides.map((slide, index) => (
                        <img
                            key={slide.src}
                            src={slide.src}
                            alt={slide.alt}
                            loading={index === 0 ? 'eager' : 'lazy'}
                            className={`absolute inset-0 h-full w-full object-cover object-top transition-all duration-700 ease-out ${
                                index === active ? 'scale-100 opacity-100' : 'scale-[1.04] opacity-0'
                            }`}
                        />
                    ))}
                </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2">
                {slides.map((slide, index) => (
                    <button
                        key={slide.src}
                        type="button"
                        aria-label={`Show preview ${index + 1}`}
                        aria-pressed={index === active}
                        onClick={() => setActive(index)}
                        className={`h-2 rounded-full transition-all duration-300 ${
                            index === active ? 'w-8 bg-gold-400' : 'w-2 bg-turquoise-600 hover:bg-turquoise-400'
                        }`}
                    />
                ))}
            </div>
        </div>
    );
}
