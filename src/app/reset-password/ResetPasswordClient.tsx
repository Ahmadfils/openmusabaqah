'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, LockKeyhole, XCircle } from 'lucide-react';
import PasswordInput from '@/components/PasswordInput';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useI18n } from '@/i18n/client';

export default function ResetPasswordClient() {
    const { dict } = useI18n();
    const router = useRouter();
    const params = useSearchParams();
    const token = params.get('token');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        if (!token) {
            setError(dict.reset.missingToken);
            return;
        }
        if (password !== confirmPassword) {
            setError(dict.reset.passwordsMismatch);
            return;
        }
        setLoading(true);
        try {
            const res = await fetch('/api/auth/reset-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || dict.reset.unable);
            setSuccess(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : dict.reset.unable);
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="min-h-screen flex items-center justify-center p-6">
            <LanguageSwitcher className="fixed right-4 top-4 z-50" />
            <div className="w-full max-w-md">
                <Link href="/login" className="mb-8 flex items-center justify-center gap-2 text-sm text-turquoise-400 hover:text-gold-300">
                    <ArrowLeft size={15} /> {dict.reset.backToSignIn}
                </Link>

                <div className="glass-card p-8">
                    {success ? (
                        <div className="text-center">
                            <CheckCircle2 className="mx-auto text-emerald-400" size={48} />
                            <h1 className="mt-5 text-2xl font-black text-white">{dict.reset.successTitle}</h1>
                            <p className="mt-2 text-sm text-turquoise-400">
                                {dict.reset.successBody}
                            </p>
                            <button
                                onClick={() => {
                                    router.push('/login?reset=1');
                                    router.refresh();
                                }}
                                className="btn-gold mt-6 px-6 py-3 text-sm"
                            >
                                {dict.reset.continue}
                            </button>
                        </div>
                    ) : !token ? (
                        <div className="text-center">
                            <XCircle className="mx-auto text-red-400" size={48} />
                            <h1 className="mt-5 text-2xl font-black text-white">{dict.reset.invalidTitle}</h1>
                            <p className="mt-2 text-sm text-turquoise-400">
                                {dict.reset.invalidBody}
                            </p>
                            <Link href="/forgot-password" className="btn-gold mt-6 inline-block px-6 py-3 text-sm">
                                {dict.reset.requestNew}
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="mb-8 text-center">
                                <KeyRound className="mx-auto text-gold-400" size={40} />
                                <h1 className="mt-4 text-2xl font-black text-white">{dict.reset.title}</h1>
                                <p className="mt-2 text-sm text-turquoise-400">{dict.reset.subtitle}</p>
                            </div>

                            <form onSubmit={submit} className="space-y-5">
                                <div>
                                    <label className="admin-label">{dict.reset.newPassword}</label>
                                    <PasswordInput
                                        required
                                        minLength={6}
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                        autoComplete="new-password"
                                        leftIcon={<LockKeyhole size={16} />}
                                        className="admin-input w-full"
                                        placeholder={dict.reset.passwordPlaceholder}
                                    />
                                </div>
                                <div>
                                    <label className="admin-label">{dict.reset.confirmPassword}</label>
                                    <PasswordInput
                                        required
                                        minLength={6}
                                        value={confirmPassword}
                                        onChange={(event) => setConfirmPassword(event.target.value)}
                                        autoComplete="new-password"
                                        leftIcon={<LockKeyhole size={16} />}
                                        className="admin-input w-full"
                                        placeholder={dict.reset.confirmPlaceholder}
                                    />
                                </div>

                                {error && <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">{error}</p>}

                                <button type="submit" disabled={loading} className="btn-gold w-full py-3 flex items-center justify-center gap-2">
                                    {loading ? <Loader2 className="animate-spin" size={18} /> : <KeyRound size={18} />} {dict.reset.submit}
                                </button>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </main>
    );
}
