'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, Mail } from 'lucide-react';
import SectionHeading from './SectionHeading';
import { useI18n } from '@/i18n/client';

export default function NewsletterSection() {
    const { dict } = useI18n();
    const [email, setEmail] = useState('');
    const [consent, setConsent] = useState(false);
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setStatus('loading');
        setMessage('');
        try {
            const res = await fetch('/api/newsletter', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, consent, source: 'landing_page' }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || dict.newsletter.error);
            setStatus('success');
            setMessage(dict.newsletter.success);
            setEmail('');
            setConsent(false);
        } catch (error) {
            setStatus('error');
            setMessage(error instanceof Error ? error.message : dict.newsletter.error);
        }
    };

    return (
        <section id="newsletter" className="border-y border-white/5 bg-white/[0.02]">
            <div className="mx-auto grid w-full max-w-7xl gap-8 px-5 py-14 md:px-8 lg:grid-cols-[1fr_0.9fr] lg:items-center">
                <SectionHeading
                    eyebrow={dict.newsletter.eyebrow}
                    title={dict.newsletter.title}
                    description={dict.newsletter.description}
                />

                <form onSubmit={submit} className="glass-card p-5">
                    <label htmlFor="newsletter-email" className="admin-label">{dict.newsletter.email}</label>
                    <div className="flex flex-col gap-3 sm:flex-row">
                        <div className="relative flex-1">
                            <Mail size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-turquoise-500" />
                            <input
                                id="newsletter-email"
                                required
                                type="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                className="admin-input pl-11"
                                placeholder="you@example.org"
                            />
                        </div>
                        <button type="submit" disabled={status === 'loading'} className="btn-gold flex items-center justify-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60">
                            {status === 'loading' ? <Loader2 className="animate-spin" size={15} /> : dict.newsletter.subscribe}
                        </button>
                    </div>
                    <label className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-turquoise-300/80">
                        <input
                            type="checkbox"
                            required
                            checked={consent}
                            onChange={(event) => setConsent(event.target.checked)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-white/5 accent-gold-500"
                        />
                        <span>{dict.newsletter.consent}</span>
                    </label>
                    {message && (
                        <p
                            className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                                status === 'success'
                                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                                    : 'border-red-500/25 bg-red-500/10 text-red-200'
                            }`}
                        >
                            {status === 'success' && <CheckCircle2 size={14} className="mt-0.5 shrink-0" />}
                            {message}
                        </p>
                    )}
                    <p className="mt-3 text-[11px] text-turquoise-500">
                        {dict.newsletter.already} <Link href="/unsubscribe" className="underline hover:text-gold-300">{dict.newsletter.unsubscribe}</Link>
                    </p>
                </form>
            </div>
        </section>
    );
}
