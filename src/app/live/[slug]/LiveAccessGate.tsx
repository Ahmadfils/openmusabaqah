'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useI18n } from '@/i18n/client';

export default function LiveAccessGate({
    competition,
}: {
    competition: { slug: string; name: string; organizationName: string };
}) {
    const { dict } = useI18n();
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        setBusy(true);
        try {
            const res = await fetch('/api/live/access', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ slug: competition.slug, code }),
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || dict.live.unable);
            window.location.reload();
        } catch (err) {
            setError(err instanceof Error ? err.message : dict.live.unable);
        } finally {
            setBusy(false);
        }
    };

    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden p-6">
            <LanguageSwitcher className="absolute right-4 top-4 z-20" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-turquoise-900/40 via-turquoise-950 to-black/80" />
            <div className="relative z-10 w-full max-w-md text-center">
                <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-turquoise-500">
                    {competition.organizationName}
                </p>
                <h1 className="mt-2 text-2xl font-black text-white">{competition.name}</h1>

                <form onSubmit={submit} className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold-500/30 bg-gold-500/10">
                        <KeyRound size={28} className="text-gold-400" />
                    </div>
                    <h2 className="mt-4 text-xl font-bold text-white">{dict.live.accessTitle}</h2>
                    <p className="mt-1 text-xs text-turquoise-400">{dict.live.accessHint}</p>

                    <input
                        value={code}
                        onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                        required
                        autoFocus
                        maxLength={6}
                        autoComplete="off"
                        spellCheck={false}
                        aria-label={dict.live.accessLabel}
                        placeholder="ABC123"
                        className="admin-input mt-6 text-center font-mono text-2xl font-black uppercase tracking-[0.5em]"
                    />

                    {error && (
                        <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>
                    )}

                    <button
                        type="submit"
                        disabled={busy || code.length !== 6}
                        className="btn-gold mt-5 flex w-full items-center justify-center gap-2 py-3 text-sm disabled:opacity-50"
                    >
                        {busy ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
                        {dict.live.open}
                    </button>
                </form>

                <Link href="/results" className="mt-6 inline-flex items-center gap-2 text-xs text-turquoise-500 hover:text-gold-300">
                    <ArrowLeft size={14} /> {dict.live.allCompetitions}
                </Link>
            </div>
        </main>
    );
}
