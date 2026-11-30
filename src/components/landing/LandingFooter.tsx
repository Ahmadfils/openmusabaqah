/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { Facebook, Instagram, Linkedin, Mail, Phone, Twitter, Youtube } from 'lucide-react';
import type { CmsContactContent } from '@/lib/cms-types';
import type { Dictionary } from '@/i18n/types';

function TikTokIcon({ size = 16 }: { size?: number }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.3 0 .58.05.85.13V9.4a6.33 6.33 0 0 0-.85-.05A6.34 6.34 0 0 0 5.1 20.1a6.34 6.34 0 0 0 10.86-4.43V8.01a8.16 8.16 0 0 0 4.77 1.52V6.1a4.85 4.85 0 0 1-1.14.59z" />
        </svg>
    );
}

export default function LandingFooter({ contact, dict }: { contact: CmsContactContent; dict: Dictionary }) {
    const socialLinks = [
        { label: 'LinkedIn', href: contact.linkedin, Icon: Linkedin },
        { label: 'Facebook', href: contact.facebook, Icon: Facebook },
        { label: 'TikTok', href: contact.tiktok, Icon: TikTokIcon },
        { label: 'Instagram', href: contact.instagram, Icon: Instagram },
        { label: 'X', href: contact.twitter, Icon: Twitter },
        { label: 'YouTube', href: contact.youtube, Icon: Youtube },
    ].filter((entry): entry is { label: string; href: string; Icon: (props: { size?: number }) => React.ReactElement } =>
        Boolean(entry.href),
    );

    const hasContact = Boolean(contact.supportEmail || contact.partnerEmail || contact.phone);

    return (
        <footer className="border-t border-white/10 bg-[#021f1e]">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-5 py-10 md:px-8">
                <div className="flex flex-col justify-between gap-8 md:flex-row">
                    <div className="max-w-sm">
                        <div className="flex items-center gap-3">
                            <img src="/icons/openMusabaqa-logo.svg" alt="OpenMusabaqa logo" className="h-9 w-9 rounded-xl" />
                            <span className="text-sm font-black uppercase tracking-[0.18em] text-white">OpenMusabaqa</span>
                        </div>
                        <p className="mt-3 text-xs leading-relaxed text-turquoise-400">
                            {dict.footer.description}
                        </p>
                        {socialLinks.length > 0 && (
                            <div className="mt-5">
                                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-500">{dict.footer.follow}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    {socialLinks.map(({ label, href, Icon }) => (
                                        <a
                                            key={label}
                                            href={href}
                                            target="_blank"
                                            rel="noreferrer"
                                            aria-label={`OpenMusabaqa on ${label}`}
                                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-turquoise-300 transition-colors hover:border-gold-500/40 hover:text-gold-300"
                                        >
                                            <Icon size={16} />
                                        </a>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-8 text-xs sm:grid-cols-3">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-500">{dict.footer.platform}</p>
                            <ul className="mt-3 space-y-2 text-turquoise-300">
                                <li><Link href="/results" className="hover:text-gold-300">{dict.nav.competitions}</Link></li>
                                <li><a href="#leaderboards" className="hover:text-gold-300">{dict.nav.leaderboards}</a></li>
                                <li><a href="#newsletter" className="hover:text-gold-300">{dict.nav.newsletter}</a></li>
                                <li><Link href="/unsubscribe" className="hover:text-gold-300">{dict.newsletter.unsubscribe}</Link></li>
                                <li><a href="#gallery" className="hover:text-gold-300">{dict.nav.gallery}</a></li>
                            </ul>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-500">{dict.footer.organizations}</p>
                            <ul className="mt-3 space-y-2 text-turquoise-300">
                                <li><Link href="/signup" className="hover:text-gold-300">{dict.common.start}</Link></li>
                                <li><Link href="/login" className="hover:text-gold-300">{dict.common.signIn}</Link></li>
                            </ul>
                        </div>
                        {hasContact && (
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-500">{dict.footer.contact}</p>
                                <ul className="mt-3 space-y-2 text-turquoise-300">
                                    {contact.partnerEmail && (
                                        <li>
                                            <a href={`mailto:${contact.partnerEmail}`} className="flex items-center gap-1.5 hover:text-gold-300">
                                                <Mail size={12} /> {contact.partnerEmail}
                                            </a>
                                        </li>
                                    )}
                                    {contact.supportEmail && (
                                        <li>
                                            <a href={`mailto:${contact.supportEmail}`} className="flex items-center gap-1.5 hover:text-gold-300">
                                                <Mail size={12} /> {contact.supportEmail}
                                            </a>
                                        </li>
                                    )}
                                    {contact.phone && (
                                        <li>
                                            <a href={`tel:${contact.phone}`} className="flex items-center gap-1.5 hover:text-gold-300">
                                                <Phone size={12} /> {contact.phone}
                                            </a>
                                        </li>
                                    )}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-5 text-[11px] text-turquoise-600 sm:flex-row">
                    <p>© {new Date().getFullYear()} OpenMusabaqa. {dict.footer.rights}</p>
                    <p>{dict.footer.builtFor}</p>
                </div>
            </div>
        </footer>
    );
}
