'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Loader2, Mail, MailCheck } from 'lucide-react';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { formatMessage } from '@/i18n/format';
import { useI18n } from '@/i18n/client';

export default function ForgotPasswordPage() {
    const { dict } = useI18n();
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState<{ sent: boolean; resetUrl?: string } | null>(null);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await fetch('/api/auth/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || dict.forgot.unable);
            setResult({ sent: Boolean(data.sent), resetUrl: data.resetUrl });
        } catch (err) {
            setError(err instanceof Error ? err.message : dict.forgot.unable);
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="min-h-screen flex items-center justify-center p-6">
            <LanguageSwitcher className="fixed right-4 top-4 z-50" />
            <div className="w-full max-w-md">
                <Link href="/login" className="mb-8 flex items-center justify-center gap-2 text-sm text-turquoise-400 hover:text-gold-300">
                    <ArrowLeft size={15} /> {dict.forgot.backToSignIn}
                </Link>

                <div className="glass-card p-8">
                    {result ? (
                        <div className="text-center">
                            <CheckCircle2 className="mx-auto text-emerald-400" size={48} />
                            <h1 className="mt-5 text-2xl font-black text-white">{dict.forgot.successTitle}</h1>
                            <p className="mt-2 text-sm text-turquoise-400">
                                {formatMessage(dict.forgot.successBody, { email })}
                            </p>
                            {result.resetUrl && (
                                <div className="mt-5 text-left">
                                    <p className="mb-2 text-xs text-turquoise-400">
                                        {dict.forgot.fallback}
                                    </p>
                                    <Link
                                        href={result.resetUrl}
                                        className="block break-all rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-xs text-gold-200 hover:bg-gold-500/15"
                                    >
                                        {dict.forgot.openLink}
                                    </Link>
                                </div>
                            )}
                            <Link href="/login" className="btn-gold mt-6 inline-block px-6 py-3 text-sm">
                                {dict.forgot.backToSignIn}
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="mb-8 text-center">
                                <Mail className="mx-auto text-gold-400" size={40} />
                                <h1 className="mt-4 text-2xl font-black text-white">{dict.forgot.title}</h1>
                                <p className="mt-2 text-sm text-turquoise-400">
                                    {dict.forgot.subtitle}
                                </p>
                            </div>

                            <form onSubmit={submit} className="space-y-5">
                                <div>
                                    <label className="admin-label">{dict.forgot.email}</label>
                                    <div className="relative">
                                        <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-turquoise-500" />
                                        <input
                                            required
                                            type="email"
                                            value={email}
                                            onChange={(event) => setEmail(event.target.value)}
                                            className="admin-input w-full pl-11"
                                            placeholder="contact@example.org"
                                        />
                                    </div>
                                </div>

                                {error && <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">{error}</p>}

                                <button type="submit" disabled={loading} className="btn-gold w-full py-3 flex items-center justify-center gap-2">
                                    {loading ? <Loader2 className="animate-spin" size={18} /> : <MailCheck size={18} />} {dict.forgot.send}
                                </button>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </main>
    );
}
