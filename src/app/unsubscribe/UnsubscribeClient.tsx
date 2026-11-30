/* eslint-disable @next/next/no-img-element */
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2 } from 'lucide-react';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useI18n } from '@/i18n/client';

export default function UnsubscribeClient({ initialEmail, token }: { initialEmail: string; token: string }) {
    const { dict } = useI18n();
    const [email, setEmail] = useState(initialEmail);
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setStatus('loading');
        setMessage('');
        try {
            const res = await fetch('/api/newsletter/unsubscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, token: token || undefined }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || dict.unsubscribePage.error);
            setStatus('success');
            setMessage(dict.unsubscribePage.success);
        } catch (error) {
            setStatus('error');
            setMessage(error instanceof Error ? error.message : dict.unsubscribePage.error);
        }
    };

    return (
        <main className="flex min-h-screen items-center justify-center px-5 py-16">
            <LanguageSwitcher className="fixed right-4 top-4 z-50" />
            <div className="glass-card w-full max-w-md p-8">
                <img src="/icons/openMusabaqa-logo.svg" alt="OpenMusabaqa logo" className="h-11 w-11 rounded-xl" />
                <h1 className="mt-5 text-2xl font-black text-white">{dict.unsubscribePage.title}</h1>
                <p className="mt-2 text-sm leading-relaxed text-turquoise-300/80">
                    {dict.unsubscribePage.description}
                </p>

                <form onSubmit={submit} className="mt-6">
                    <label htmlFor="unsubscribe-email" className="admin-label">{dict.unsubscribePage.email}</label>
                    <input
                        id="unsubscribe-email"
                        required
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className="admin-input"
                        placeholder="you@example.org"
                    />
                    <button
                        type="submit"
                        disabled={status === 'loading'}
                        className="btn-gold mt-4 flex w-full items-center justify-center gap-2 px-5 py-2.5 text-sm disabled:opacity-60"
                    >
                        {status === 'loading' ? <Loader2 className="animate-spin" size={15} /> : dict.unsubscribePage.submit}
                    </button>
                </form>

                {message && (
                    <p
                        className={`mt-4 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                            status === 'success'
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                                : 'border-red-500/25 bg-red-500/10 text-red-200'
                        }`}
                    >
                        {status === 'success' && <CheckCircle2 size={14} className="mt-0.5 shrink-0" />}
                        {message}
                    </p>
                )}

                <p className="mt-5 text-xs text-turquoise-500">
                    <Link href="/" className="underline hover:text-gold-300">{dict.unsubscribePage.back}</Link>
                </p>
            </div>
        </main>
    );
}
