'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Copy, Loader2, UserPlus } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useSurahs } from '@/hooks/useSurahs';
import { formatMessage } from '@/i18n/format';
import { useI18n } from '@/i18n/client';

export default function RegisterPage() {
    const { dict } = useI18n();
    const params = useParams<{ slug: string }>();
    const slug = params.slug;
    const [competition, setCompetition] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState<any>(null);
    const [copied, setCopied] = useState(false);
    const [form, setForm] = useState({
        name: '',
        age: '',
        country: '',
        city: '',
        phone: '',
        groupId: '',
        surahNumber: '',
        surahName: '',
    });
    const { surahs, loading: surahLoading } = useSurahs();

    useEffect(() => {
        fetch(`/api/public/competitions/${slug}`, { credentials: 'same-origin' })
            .then(async (res) => {
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || dict.registerPage.notFound);
                return payload;
            })
            .then(setCompetition)
            .catch((err) => setError(err instanceof Error ? err.message : dict.registerPage.notFound))
            .finally(() => setLoading(false));
    }, [slug, dict]);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        if (!form.groupId) {
            setError(dict.registerPage.chooseGroupError);
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch(`/api/public/competitions/${slug}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    name: form.name,
                    age: form.age ? Number(form.age) : undefined,
                    country: form.country,
                    city: form.city,
                    phone: form.phone || undefined,
                    desiredGroupIds: [form.groupId],
                    surahNumber: form.surahNumber ? Number(form.surahNumber) : undefined,
                    surahName: form.surahNumber ? form.surahName || undefined : undefined,
                }),
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || dict.registerPage.unable);
            setResult(payload);
        } catch (err) {
            setError(err instanceof Error ? err.message : dict.registerPage.unable);
        } finally {
            setSubmitting(false);
        }
    };

    const copyCode = async () => {
        if (!result?.participant?.registrationCode) return;
        await navigator.clipboard.writeText(result.participant.registrationCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const open = competition?.publicRegistration && competition?.registrationOpen && competition?.status !== 'COMPLETED';

    return (
        <main className="min-h-screen p-6 md:p-10">
            <div className="mx-auto max-w-2xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link href="/results" className="inline-flex items-center gap-2 text-sm text-turquoise-400 hover:text-gold-300">
                        <ArrowLeft size={16} /> {dict.registerPage.allCompetitions}
                    </Link>
                    <LanguageSwitcher />
                </div>

                {loading ? (
                    <div className="flex justify-center py-24">
                        <Loader2 className="animate-spin text-gold-500" size={32} />
                    </div>
                ) : !competition ? (
                    <div className="glass-card p-10 text-center text-red-300">{error || dict.registerPage.notFound}</div>
                ) : result ? (
                    <div className="glass-card p-10 text-center">
                        <CheckCircle2 size={48} className="mx-auto text-emerald-400" />
                        <h1 className="mt-4 text-3xl font-black text-white">{dict.registerPage.receivedTitle}</h1>
                        <p className="mt-2 text-sm text-turquoise-400">
                            {formatMessage(dict.registerPage.receivedBody, {
                                name: result.participant.name,
                                competition: result.competition.name,
                            })}
                        </p>
                        <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-gold-500/30 bg-gold-500/10 p-5">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-gold-400">{dict.registerPage.reference}</p>
                            <p className="mt-2 font-mono text-3xl font-black tracking-widest text-white">
                                {result.participant.registrationCode}
                            </p>
                            <button
                                onClick={copyCode}
                                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-gold-500/30 px-3 py-1.5 text-xs font-semibold text-gold-300 hover:bg-gold-500/10"
                            >
                                <Copy size={13} /> {copied ? dict.registerPage.copied : dict.registerPage.copyCode}
                            </button>
                        </div>
                        <p className="mt-4 text-xs text-turquoise-500">{dict.registerPage.keepCode}</p>
                        <div className="mt-6 flex flex-wrap justify-center gap-2">
                            <Link href={`/leaderboard/${slug}`} className="btn-gold px-5 py-2 text-sm">
                                {dict.registerPage.viewLeaderboard}
                            </Link>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="text-center">
                            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-turquoise-500">
                                {competition.organization?.name}
                            </p>
                            <h1 className="mt-1 text-4xl font-black text-white">{dict.registerPage.title}</h1>
                            <p className="mt-2 text-lg text-gold-300">{competition.name}</p>
                            {competition.description && <p className="mt-2 text-sm text-turquoise-400">{competition.description}</p>}
                        </div>

                        {!open ? (
                            <div className="glass-card p-10 text-center">
                                <UserPlus size={36} className="mx-auto text-turquoise-700" />
                                <p className="mt-4 font-semibold text-white">{dict.registerPage.closedTitle}</p>
                                <p className="mt-2 text-sm text-turquoise-500">
                                    {dict.registerPage.closedDescription}
                                </p>
                            </div>
                        ) : (
                            <form onSubmit={submit} className="glass-card space-y-5 p-8">
                                <div>
                                    <label className="admin-label">{dict.registerPage.fullName}</label>
                                    <input
                                        required
                                        value={form.name}
                                        onChange={(event) => setForm({ ...form, name: event.target.value })}
                                        className="admin-input w-full"
                                        placeholder={dict.registerPage.fullNamePlaceholder}
                                    />
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="admin-label">{dict.registerPage.age}</label>
                                        <input
                                            required
                                            type="number"
                                            min={3}
                                            max={120}
                                            value={form.age}
                                            onChange={(event) => setForm({ ...form, age: event.target.value })}
                                            className="admin-input w-full"
                                            placeholder={dict.registerPage.agePlaceholder}
                                        />
                                    </div>
                                    <div>
                                        <label className="admin-label">{dict.registerPage.phone}</label>
                                        <input
                                            value={form.phone}
                                            onChange={(event) => setForm({ ...form, phone: event.target.value })}
                                            className="admin-input w-full"
                                            placeholder="+000 000 000"
                                        />
                                    </div>
                                    <div>
                                        <label className="admin-label">{dict.registerPage.country}</label>
                                        <input
                                            required
                                            value={form.country}
                                            onChange={(event) => setForm({ ...form, country: event.target.value })}
                                            className="admin-input w-full"
                                            placeholder={dict.registerPage.countryPlaceholder}
                                        />
                                    </div>
                                    <div>
                                        <label className="admin-label">{dict.registerPage.city}</label>
                                        <input
                                            required
                                            value={form.city}
                                            onChange={(event) => setForm({ ...form, city: event.target.value })}
                                            className="admin-input w-full"
                                            placeholder={dict.registerPage.cityPlaceholder}
                                        />
                                    </div>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="admin-label">{dict.registerPage.group}</label>
                                        <SearchableSelect
                                            value={form.groupId}
                                            onChange={(event) => setForm({ ...form, groupId: event.target.value })}
                                            placeholder={dict.registerPage.chooseGroup}
                                            className="admin-input"
                                        >
                                            <option value="">{competition.groups?.length === 0 ? dict.registerPage.noGroups : dict.registerPage.chooseGroup}</option>
                                            {competition.groups?.map((group: any) => (
                                                <option key={group.id} value={group.id}>
                                                    {group.name}
                                                </option>
                                            ))}
                                        </SearchableSelect>
                                    </div>
                                    <div>
                                        <label className="admin-label">{dict.registerPage.level}</label>
                                        <SearchableSelect
                                            value={form.surahNumber}
                                            onChange={(event) => {
                                                const value = event.target.value;
                                                const index = Number(value);
                                                setForm({
                                                    ...form,
                                                    surahNumber: value,
                                                    surahName: value ? surahs[index - 1]?.surahName || '' : '',
                                                });
                                            }}
                                            placeholder={dict.registerPage.noLevel}
                                            className="admin-input"
                                        >
                                            <option value="">{surahLoading ? dict.registerPage.loadingSurahs : dict.registerPage.noLevel}</option>
                                            {surahs.map((surah, index) => (
                                                <option key={index} value={index + 1}>
                                                    {index + 1}. {surah.surahName}
                                                    {surah.surahNameArabic ? ` — ${surah.surahNameArabic}` : ''}
                                                </option>
                                            ))}
                                        </SearchableSelect>
                                    </div>
                                </div>

                                {error && <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

                                <button type="submit" disabled={submitting || competition.groups?.length === 0 || !form.groupId} className="btn-gold flex w-full items-center justify-center gap-2 py-3 disabled:opacity-50">
                                    {submitting ? <Loader2 size={18} className="animate-spin" /> : <UserPlus size={18} />}
                                    {dict.registerPage.submit}
                                </button>
                            </form>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
