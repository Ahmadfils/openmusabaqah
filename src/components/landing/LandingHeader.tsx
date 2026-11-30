/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LogIn, Menu, UserPlus, X } from 'lucide-react';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useI18n } from '@/i18n/client';

const links = [
    { href: '#competitions', key: 'competitions' },
    { href: '#leaderboards', key: 'leaderboards' },
    { href: '#about', key: 'vision' },
    { href: '#team', key: 'team' },
    { href: '#gallery', key: 'gallery' },
    { href: '#partners', key: 'partners' },
] as const;

export default function LandingHeader() {
    const { dict } = useI18n();
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open]);

    return (
        <header className="sticky top-0 z-40 border-b border-turquoise-800/30 bg-[#042f2e]/85 backdrop-blur-lg">
            <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-5 py-3 md:px-8">
                <Link href="/" className="flex min-w-0 items-center gap-3" onClick={() => setOpen(false)}>
                    <img src="/icons/openMusabaqa-logo.svg" alt="OpenMusabaqa logo" className="h-10 w-10 shrink-0 rounded-xl shadow-lg" />
                    <span className="min-w-0">
                        <span className="block truncate text-sm font-black uppercase tracking-[0.18em] text-white">OpenMusabaqa</span>
                        <span className="hidden truncate text-[11px] text-gold-400/80 sm:block">{dict.header.tagline}</span>
                    </span>
                </Link>

                <nav className="hidden items-center gap-6 lg:flex" aria-label={dict.common.navigation}>
                    {links.map((link) => (
                        <a key={link.href} href={link.href} className="text-sm text-turquoise-300 transition-colors hover:text-gold-300">
                            {dict.nav[link.key]}
                        </a>
                    ))}
                </nav>

                <div className="flex items-center gap-2">
                    <LanguageSwitcher className="hidden sm:inline-flex" />
                    <Link
                        href="/login"
                        className="hidden items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-turquoise-300 transition-colors hover:bg-white/10 hover:text-white sm:flex"
                    >
                        <LogIn size={13} /> <span className="hidden md:inline">{dict.common.signIn}</span>
                    </Link>
                    <Link href="/signup" className="btn-gold flex items-center gap-1.5 px-3 py-2 text-xs">
                        <UserPlus size={13} /> <span className="hidden md:inline">{dict.common.start}</span>
                        <span className="md:hidden">{dict.common.startShort}</span>
                    </Link>
                    <button
                        type="button"
                        onClick={() => setOpen((current) => !current)}
                        aria-expanded={open}
                        aria-controls="mobile-navigation"
                        aria-label={open ? dict.common.closeMenu : dict.common.openMenu}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-turquoise-200 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
                    >
                        {open ? <X size={18} /> : <Menu size={18} />}
                    </button>
                </div>
            </div>

            <div
                id="mobile-navigation"
                className={`${open ? 'block' : 'hidden'} border-t border-white/10 bg-[#042f2e] lg:hidden`}
            >
                <nav className="mx-auto w-full max-w-7xl px-5 py-3 md:px-8" aria-label={dict.common.navigation}>
                    <ul className="grid gap-1">
                        {links.map((link) => (
                            <li key={link.href}>
                                <a
                                    href={link.href}
                                    onClick={() => setOpen(false)}
                                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-turquoise-200 transition-colors hover:bg-white/10 hover:text-gold-300"
                                >
                                    {dict.nav[link.key]}
                                    <span aria-hidden="true" className="text-turquoise-600">→</span>
                                </a>
                            </li>
                        ))}
                    </ul>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                        <LanguageSwitcher />
                        <Link
                            href="/login"
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-turquoise-200 transition-colors hover:bg-white/10 hover:text-white"
                        >
                            <LogIn size={13} /> {dict.common.signIn}
                        </Link>
                    </div>
                </nav>
            </div>
        </header>
    );
}
