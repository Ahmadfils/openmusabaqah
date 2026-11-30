'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Loader2, Mail, RefreshCw, XCircle } from 'lucide-react';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useI18n } from '@/i18n/client';

type Status = 'verifying' | 'success' | 'error' | 'missing';

export default function VerifyEmailClient() {
    const { dict } = useI18n();
    const router = useRouter();
    const params = useSearchParams();
    const token = params.get('token');
    const [status, setStatus] = useState<Status>(token ? 'verifying' : 'missing');
    const [message, setMessage] = useState('');
    const [email, setEmail] = useState('');
    const [resending, setResending] = useState(false);
    const [resent, setResent] = useState('');
    const [resentUrl, setResentUrl] = useState('');
    const attempted = useRef<string | null>(null);

    const verify = useCallback(async (value: string) => {
        setStatus('verifying');
        try {
            const res = await fetch('/api/auth/verify-email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: value }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || dict.verify.unable);
            setStatus('success');
        } catch (error) {
            setStatus('error');
            setMessage(error instanceof Error ? error.message : dict.verify.unable);
        }
    }, [dict]);

    useEffect(() => {
        if (!token || attempted.current === token) return;
        attempted.current = token;
        verify(token);
    }, [token, verify]);

    const resend = async (event: React.FormEvent) => {
        event.preventDefault();
        setResending(true);
        setResent('');
        setResentUrl('');
        try {
            const res = await fetch('/api/auth/resend-verification', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || dict.verify.unableResend);
            setResent(
                data.verificationUrl
                    ? dict.verify.resentWithLink
                    : dict.verify.resentGeneric,
            );
            setResentUrl(data.verificationUrl || '');
        } catch (error) {
            setResent(error instanceof Error ? error.message : dict.verify.unableResend);
        } finally {
            setResending(false);
        }
    };

    return (
        <main className="min-h-screen flex items-center justify-center p-6">
            <LanguageSwitcher className="fixed right-4 top-4 z-50" />
            <div className="w-full max-w-lg">
                <Link href="/" className="mb-8 flex items-center justify-center gap-2 text-sm text-turquoise-400 hover:text-gold-300">
                    <ArrowLeft size={15} /> {dict.verify.backHome}
                </Link>

                <div className="glass-card p-8 text-center">
                    {status === 'verifying' && (
                        <>
                            <Loader2 className="mx-auto animate-spin text-gold-500" size={40} />
                            <h1 className="mt-5 text-2xl font-black text-white">{dict.verify.verifyingTitle}</h1>
                            <p className="mt-2 text-sm text-turquoise-400">{dict.verify.verifyingBody}</p>
                        </>
                    )}

                    {status === 'success' && (
                        <>
                            <CheckCircle2 className="mx-auto text-emerald-400" size={48} />
                            <h1 className="mt-5 text-2xl font-black text-white">{dict.verify.successTitle}</h1>
                            <p className="mt-2 text-sm text-turquoise-400">
                                {dict.verify.successBody}
                            </p>
                            <button onClick={() => router.push('/login?verified=1')} className="btn-gold mt-6 px-6 py-3 text-sm">
                                {dict.verify.continue}
                            </button>
                        </>
                    )}

                    {status === 'error' && (
                        <>
                            <XCircle className="mx-auto text-red-400" size={48} />
                            <h1 className="mt-5 text-2xl font-black text-white">{dict.verify.invalidTitle}</h1>
                            <p className="mt-2 text-sm text-red-300">{message}</p>
                            <p className="mt-4 text-sm text-turquoise-400">{dict.verify.invalidBody}</p>
                        </>
                    )}

                    {status === 'missing' && (
                        <>
                            <Mail className="mx-auto text-gold-400" size={44} />
                            <h1 className="mt-5 text-2xl font-black text-white">{dict.verify.missingTitle}</h1>
                            <p className="mt-2 text-sm text-turquoise-400">
                                {dict.verify.missingBody}
                            </p>
                        </>
                    )}

                    {(status === 'error' || status === 'missing') && (
                        <form onSubmit={resend} className="mt-6 space-y-3 text-left">
                            <label className="admin-label">{dict.verify.email}</label>
                            <input
                                required
                                type="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                className="admin-input"
                                placeholder={dict.verify.emailPlaceholder}
                            />
                            <button type="submit" disabled={resending} className="btn-turquoise flex w-full items-center justify-center gap-2 py-3 text-sm">
                                {resending ? <Loader2 className="animate-spin" size={16} /> : <RefreshCw size={16} />} {dict.verify.resend}
                            </button>
                            {resent && <p className="break-all rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-turquoise-300">{resent}</p>}
                            {resentUrl && (
                                <a href={resentUrl} className="block break-all rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-xs text-gold-200 hover:bg-gold-500/15">
                                    {dict.verify.openLink}
                                </a>
                            )}
                        </form>
                    )}
                </div>

                <p className="mt-6 text-center text-xs text-turquoise-600">
                    {dict.verify.help}
                </p>
            </div>
        </main>
    );
}
