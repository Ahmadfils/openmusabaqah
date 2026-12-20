'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Copy, Loader2, UserPlus } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import ParticipantPhotoInput from '@/components/ParticipantPhotoInput';
import { useSurahs } from '@/hooks/useSurahs';
import { formatBirthdayInput, isValidBirthday } from '@/lib/birthday';
import { DEFAULT_COUNTRY, getCountries } from '@/lib/countries';
import {
    MAX_CITY_LENGTH,
    MAX_NAME_LENGTH,
    MAX_PHONE_LENGTH,
    PHONE_PATTERN,
    PHONE_PLACEHOLDER,
    formatPhoneInput,
    validatePhone,
} from '@/lib/validation';

export default function RegisterPage() {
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
        birthday: '',
        country: DEFAULT_COUNTRY,
        city: '',
        phone: '',
        groupId: '',
        surahNumber: '',
        surahName: '',
        photo: '',
    });
    const { surahs, loading: surahLoading } = useSurahs();
    const countries = getCountries();

    useEffect(() => {
        fetch(`/api/public/competitions/${slug}`, { credentials: 'same-origin' })
            .then(async (res) => {
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || 'Competition not found');
                return payload;
            })
            .then(setCompetition)
            .catch((err) => setError(err instanceof Error ? err.message : 'Competition not found'))
            .finally(() => setLoading(false));
    }, [slug]);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        if (!form.groupId) {
            setError('Choose your group.');
            return;
        }
        if (!isValidBirthday(form.birthday)) {
            setError('Birthday must use DD/MM/YYYY format.');
            return;
        }
        if (!form.country) {
            setError('Choose your country.');
            return;
        }
        if (form.phone) {
            const phoneError = validatePhone(form.phone);
            if (phoneError) {
                setError(phoneError);
                return;
            }
        }
        setSubmitting(true);
        try {
            const res = await fetch(`/api/public/competitions/${slug}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    name: form.name,
                    birthday: form.birthday,
                    country: form.country,
                    city: form.city,
                    phone: form.phone || undefined,
                    photo: form.photo || undefined,
                    desiredGroupIds: [form.groupId],
                    surahNumber: form.surahNumber ? Number(form.surahNumber) : undefined,
                    surahName: form.surahNumber ? form.surahName || undefined : undefined,
                }),
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to register');
            setResult(payload);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to register');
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
                <Link href="/results" className="inline-flex items-center gap-2 text-sm text-turquoise-400 hover:text-gold-300">
                    <ArrowLeft size={16} /> All competitions
                </Link>

                {loading ? (
                    <div className="flex justify-center py-24">
                        <Loader2 className="animate-spin text-gold-500" size={32} />
                    </div>
                ) : !competition ? (
                    <div className="glass-card p-10 text-center text-red-300">{error || 'Competition not found'}</div>
                ) : result ? (
                    <div className="glass-card p-10 text-center">
                        <CheckCircle2 size={48} className="mx-auto text-emerald-400" />
                        <h1 className="mt-4 text-3xl font-black text-white">Registration received</h1>
                        <p className="mt-2 text-sm text-turquoise-400">
                            {result.participant.name}, your request for <span className="text-gold-300">{result.competition.name}</span> is pending
                            approval by the organizer.
                        </p>
                        <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-gold-500/30 bg-gold-500/10 p-5">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-gold-400">Your reference code</p>
                            <p className="mt-2 font-mono text-3xl font-black tracking-widest text-white">
                                {result.participant.registrationCode}
                            </p>
                            <button
                                onClick={copyCode}
                                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-gold-500/30 px-3 py-1.5 text-xs font-semibold text-gold-300 hover:bg-gold-500/10"
                            >
                                <Copy size={13} /> {copied ? 'Copied' : 'Copy code'}
                            </button>
                        </div>
                        <p className="mt-4 text-xs text-turquoise-500">Keep this code. The organizer will use it to confirm your participation.</p>
                        <div className="mt-6 flex flex-wrap justify-center gap-2">
                            <Link href={`/leaderboard/${slug}`} className="btn-gold px-5 py-2 text-sm">
                                View leaderboard
                            </Link>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="text-center">
                            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-turquoise-500">
                                {competition.organization?.name}
                            </p>
                            <h1 className="mt-1 text-4xl font-black text-white">Register</h1>
                            <p className="mt-2 text-lg text-gold-300">{competition.name}</p>
                            {competition.description && <p className="mt-2 text-sm text-turquoise-400">{competition.description}</p>}
                        </div>

                        {!open ? (
                            <div className="glass-card p-10 text-center">
                                <UserPlus size={36} className="mx-auto text-turquoise-700" />
                                <p className="mt-4 font-semibold text-white">Registration is closed</p>
                                <p className="mt-2 text-sm text-turquoise-500">
                                    Public registration is not currently available for this competition.
                                </p>
                            </div>
                        ) : (
                            <form onSubmit={submit} className="glass-card space-y-5 p-8">
                                <div>
                                    <label className="admin-label">Full name</label>
                                    <input
                                        required
                                        maxLength={MAX_NAME_LENGTH}
                                        value={form.name}
                                        onChange={(event) => setForm({ ...form, name: event.target.value })}
                                        className="admin-input w-full"
                                        placeholder="Participant name"
                                    />
                                </div>
                                <ParticipantPhotoInput
                                    photo={form.photo}
                                    onPhotoChange={(dataUrl) => setForm({ ...form, photo: dataUrl })}
                                    onRemove={() => setForm({ ...form, photo: '' })}
                                    disabled={submitting}
                                />
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="admin-label">Birthday</label>
                                        <input
                                            required
                                            value={form.birthday}
                                            onChange={(event) =>
                                                setForm({ ...form, birthday: formatBirthdayInput(event.target.value) })
                                            }
                                            className="admin-input w-full"
                                            placeholder="DD/MM/YYYY"
                                            inputMode="numeric"
                                            pattern="\d{2}/\d{2}/\d{4}"
                                            title="Format: DD/MM/YYYY"
                                            maxLength={10}
                                        />
                                    </div>
                                    <div>
                                        <label className="admin-label">Phone (optional)</label>
                                        <input
                                            value={form.phone}
                                            onChange={(event) => setForm({ ...form, phone: formatPhoneInput(event.target.value) })}
                                            className="admin-input w-full"
                                            placeholder={PHONE_PLACEHOLDER}
                                            inputMode="tel"
                                            autoComplete="tel"
                                            maxLength={MAX_PHONE_LENGTH}
                                            pattern={PHONE_PATTERN}
                                            title={`Format: ${PHONE_PLACEHOLDER}`}
                                        />
                                    </div>
                                    <div>
                                        <label className="admin-label">Country</label>
                                        <SearchableSelect
                                            value={form.country}
                                            onChange={(event) => setForm({ ...form, country: event.target.value })}
                                            placeholder="Choose a country"
                                            className="admin-input w-full"
                                        >
                                            <option value="">Choose a country</option>
                                            {countries.map((country) => (
                                                <option key={country.code} value={country.name}>
                                                    {country.name}
                                                </option>
                                            ))}
                                        </SearchableSelect>
                                    </div>
                                    <div>
                                        <label className="admin-label">City</label>
                                        <input
                                            required
                                            maxLength={MAX_CITY_LENGTH}
                                            value={form.city}
                                            onChange={(event) => setForm({ ...form, city: event.target.value })}
                                            className="admin-input w-full"
                                            placeholder="Bujumbura"
                                        />
                                    </div>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="admin-label">Desired group</label>
                                        <SearchableSelect
                                            value={form.groupId}
                                            onChange={(event) => setForm({ ...form, groupId: event.target.value })}
                                            placeholder="Choose a group"
                                            className="admin-input"
                                        >
                                            <option value="">{competition.groups?.length === 0 ? 'No groups configured' : 'Choose a group'}</option>
                                            {competition.groups?.map((group: any) => (
                                                <option key={group.id} value={group.id}>
                                                    {group.name}
                                                </option>
                                            ))}
                                        </SearchableSelect>
                                    </div>
                                    <div>
                                        <label className="admin-label">Level</label>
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
                                            placeholder="No level"
                                            className="admin-input"
                                        >
                                            <option value="">{surahLoading ? 'Loading surahs…' : 'No level'}</option>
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
                                    Submit registration
                                </button>
                            </form>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
