'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, LockKeyhole, XCircle } from 'lucide-react';

export default function ResetPasswordClient() {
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
            setError('This reset link is missing its token.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match');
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
            if (!res.ok) throw new Error(data.error || 'Unable to reset the password');
            setSuccess(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to reset the password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="min-h-screen flex items-center justify-center p-6">
            <div className="w-full max-w-md">
                <Link href="/login" className="mb-8 flex items-center justify-center gap-2 text-sm text-turquoise-400 hover:text-gold-300">
                    <ArrowLeft size={15} /> Back to sign in
                </Link>

                <div className="glass-card p-8">
                    {success ? (
                        <div className="text-center">
                            <CheckCircle2 className="mx-auto text-emerald-400" size={48} />
                            <h1 className="mt-5 text-2xl font-black text-white">Password updated</h1>
                            <p className="mt-2 text-sm text-turquoise-400">
                                Your administrator password has been reset. Sign in with your new password.
                            </p>
                            <button
                                onClick={() => {
                                    router.push('/login?reset=1');
                                    router.refresh();
                                }}
                                className="btn-gold mt-6 px-6 py-3 text-sm"
                            >
                                Continue to sign in
                            </button>
                        </div>
                    ) : !token ? (
                        <div className="text-center">
                            <XCircle className="mx-auto text-red-400" size={48} />
                            <h1 className="mt-5 text-2xl font-black text-white">Link not valid</h1>
                            <p className="mt-2 text-sm text-turquoise-400">
                                This password reset link is incomplete. Request a new one from the sign-in page.
                            </p>
                            <Link href="/forgot-password" className="btn-gold mt-6 inline-block px-6 py-3 text-sm">
                                Request a new link
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="mb-8 text-center">
                                <KeyRound className="mx-auto text-gold-400" size={40} />
                                <h1 className="mt-4 text-2xl font-black text-white">Choose a new password</h1>
                                <p className="mt-2 text-sm text-turquoise-400">Use at least 6 characters. Letters, numbers or both are fine.</p>
                            </div>

                            <form onSubmit={submit} className="space-y-5">
                                <div>
                                    <label className="admin-label">New password</label>
                                    <div className="relative">
                                        <LockKeyhole size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-turquoise-500" />
                                        <input
                                            required
                                            type="password"
                                            minLength={6}
                                            value={password}
                                            onChange={(event) => setPassword(event.target.value)}
                                            autoComplete="new-password"
                                            className="admin-input w-full pl-11"
                                            placeholder="At least 6 characters"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="admin-label">Confirm password</label>
                                    <div className="relative">
                                        <LockKeyhole size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-turquoise-500" />
                                        <input
                                            required
                                            type="password"
                                            minLength={6}
                                            value={confirmPassword}
                                            onChange={(event) => setConfirmPassword(event.target.value)}
                                            autoComplete="new-password"
                                            className="admin-input w-full pl-11"
                                            placeholder="Repeat password"
                                        />
                                    </div>
                                </div>

                                {error && <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">{error}</p>}

                                <button type="submit" disabled={loading} className="btn-gold w-full py-3 flex items-center justify-center gap-2">
                                    {loading ? <Loader2 className="animate-spin" size={18} /> : <KeyRound size={18} />} Reset password
                                </button>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </main>
    );
}
