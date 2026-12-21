'use client';

import SearchableSelect from '@/components/SearchableSelect';
import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Copy, KeyRound, Loader2, Plus, Power, ShieldCheck, ShieldOff, UserPlus, X } from 'lucide-react';
import { del, errorMessage, patch, post, put } from '@/lib/client-api';
import PasswordInput from '@/components/PasswordInput';
import PhoneInput from '@/components/PhoneInput';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import ListToolbar from '@/components/admin/ListToolbar';
import Pagination from '@/components/admin/Pagination';
import { DEFAULT_COUNTRY, countryCodeFor, getCountries } from '@/lib/countries';
import {
    MAX_DISPLAY_NAME_LENGTH,
    MAX_EMAIL_LENGTH,
    MAX_PASSWORD_LENGTH,
    MAX_USERNAME_LENGTH,
    MIN_PASSWORD_LENGTH,
    MIN_USERNAME_LENGTH,
    validatePhone,
} from '@/lib/validation';

const PAGE_SIZE = 20;

export default function JudgesTab({
    competition,
    onChanged,
}: {
    competition: any;
    onChanged: () => Promise<void> | void;
}) {
    const [judges, setJudges] = useState<any[]>([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search, 300);
    const [activeFilter, setActiveFilter] = useState('');
    const [assignedFilter, setAssignedFilter] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [credentials, setCredentials] = useState<{ username: string; password: string; title: string; note?: string } | null>(null);
    const [resetTarget, setResetTarget] = useState<any>(null);
    const [resetValue, setResetValue] = useState('');
    const countries = getCountries();
    const [form, setForm] = useState({
        displayName: '',
        username: '',
        password: '',
        email: '',
        country: DEFAULT_COUNTRY,
        phone: '',
        assign: true,
    });

    const fetchJudges = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                page: String(page),
                pageSize: String(PAGE_SIZE),
            });
            if (debouncedSearch) params.set('q', debouncedSearch);
            if (activeFilter) params.set('active', activeFilter);
            if (assignedFilter) {
                params.set('assignedTo', competition.id);
                params.set('assigned', assignedFilter === 'assigned' ? 'true' : 'false');
            }

            const data = await fetch(`/api/admin/judges?${params.toString()}`, { credentials: 'same-origin' }).then(async (res) => {
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || 'Unable to load judges');
                return payload as { items: any[]; total: number; totalPages: number };
            });
            if (data.totalPages && page > data.totalPages) {
                setPage(data.totalPages);
                return;
            }
            setJudges(data.items ?? []);
            setTotal(data.total ?? 0);
            setTotalPages(data.totalPages ?? 1);
            setError('');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [page, debouncedSearch, activeFilter, assignedFilter, competition.id]);

    useEffect(() => {
        setPage(1);
    }, [debouncedSearch, activeFilter, assignedFilter]);

    useEffect(() => {
        void fetchJudges();
    }, [fetchJudges]);

    const assignmentFor = (judge: any) =>
        judge.judgeAssignments?.find(
            (assignment: any) => assignment.competition?.id === competition.id && assignment.isActive,
        ) ?? null;
    const isAssigned = (judge: any) => Boolean(assignmentFor(judge));

    const create = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        if (!form.country) {
            setBusy(false);
            setError('Choose a country.');
            return;
        }
        if (form.phone) {
            const phoneError = validatePhone(form.phone, countryCodeFor(form.country));
            if (phoneError) {
                setBusy(false);
                setError(phoneError);
                return;
            }
        }
        try {
            const result = await post('/api/admin/judges', {
                displayName: form.displayName,
                username: form.username || undefined,
                password: form.password || undefined,
                email: form.email || undefined,
                country: form.country,
                phone: form.phone || undefined,
                competitionIds: form.assign ? [competition.id] : [],
            });
            setCredentials({
                title: 'Judge account created',
                username: result.judge.username,
                password: result.generatedPassword || form.password,
                note: form.email
                    ? result.invite?.sent
                        ? `Invitation email sent to ${form.email}.`
                        : 'The judge was created, but the invitation email could not be sent. Share the credentials manually.'
                    : 'No email was provided. Share these credentials with the judge manually.',
            });
            setForm({ displayName: '', username: '', password: '', email: '', country: DEFAULT_COUNTRY, phone: '', assign: true });
            await fetchJudges();
            await onChanged();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const toggleAssignment = async (judge: any) => {
        setBusy(true);
        setError('');
        try {
            if (isAssigned(judge)) {
                await del(`/api/admin/assignments?competitionId=${competition.id}&judgeId=${judge.id}`);
            } else {
                await post('/api/admin/assignments', { competitionId: competition.id, judgeId: judge.id });
            }
            await fetchJudges();
            await onChanged();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const toggleContent = async (judge: any) => {
        const assignment = assignmentFor(judge);
        if (!assignment) return;
        setBusy(true);
        setError('');
        try {
            await patch('/api/admin/assignments', {
                competitionId: competition.id,
                judgeId: judge.id,
                canManageContent: !assignment.canManageContent,
            });
            await fetchJudges();
            await onChanged();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const toggleActive = async (judge: any) => {
        setBusy(true);
        setError('');
        try {
            await put(`/api/admin/judges/${judge.id}`, { isActive: !judge.isActive });
            await fetchJudges();
            await onChanged();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const resetPassword = async () => {
        if (!resetTarget) return;
        setBusy(true);
        setError('');
        try {
            const payload = resetValue ? { password: resetValue } : { resetPassword: true };
            const result = await put(`/api/admin/judges/${resetTarget.id}`, payload);
            const note = result.emailSent
                ? `Password email sent to ${resetTarget.email}.`
                : resetTarget.email
                  ? 'The password was reset, but the email could not be sent. Share it manually.'
                  : 'The judge has no email address. Share the new password manually.';
            setCredentials({
                title: result.generatedPassword ? 'Password reset' : 'Password updated',
                username: result.judge.username,
                password: result.generatedPassword || resetValue,
                note,
            });
            setResetTarget(null);
            setResetValue('');
            await fetchJudges();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const copyCredentials = async () => {
        if (!credentials) return;
        await navigator.clipboard.writeText(`Username: ${credentials.username}\nPassword: ${credentials.password}`).catch(() => undefined);
    };

    return (
        <div className="space-y-6 animate-slide-up">
            <form onSubmit={create} className="glass-card p-6">
                <div className="flex items-center gap-2 mb-4">
                    <UserPlus size={18} className="text-gold-400" />
                    <h2 className="text-xl font-black text-white uppercase tracking-tight">Create judge</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
                    <div>
                        <label className="admin-label">Display name *</label>
                        <input maxLength={MAX_DISPLAY_NAME_LENGTH} value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} className="admin-input" required />
                    </div>
                    <div>
                        <label className="admin-label">Username (optional)</label>
                        <input maxLength={MAX_USERNAME_LENGTH} minLength={MIN_USERNAME_LENGTH} autoCapitalize="none" spellCheck={false} value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} className="admin-input" placeholder="Auto-generated" />
                    </div>
                    <div>
                        <label className="admin-label">Password (optional)</label>
                        <PasswordInput
                            minLength={MIN_PASSWORD_LENGTH}
                            maxLength={MAX_PASSWORD_LENGTH}
                            value={form.password}
                            onChange={(event) => setForm({ ...form, password: event.target.value })}
                            className="admin-input"
                            placeholder="Auto-generated"
                            autoComplete="new-password"
                        />
                    </div>
                    <div>
                        <label className="admin-label">Email</label>
                        <input type="email" maxLength={MAX_EMAIL_LENGTH} autoComplete="email" spellCheck={false} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="admin-input" />
                    </div>
                    <div>
                        <label className="admin-label">Country *</label>
                        <SearchableSelect
                            value={form.country}
                            onChange={(event) => setForm({ ...form, country: event.target.value, phone: '' })}
                            placeholder="Choose a country"
                            className="admin-input w-full"
                        >
                            <option value="">Choose a country</option>
                            {countries.map((country) => (
                                <option key={country.code} value={country.name}>{country.name}</option>
                            ))}
                        </SearchableSelect>
                    </div>
                    <div>
                        <label className="admin-label">Phone</label>
                        <PhoneInput
                            value={form.phone}
                            country={form.country}
                            onChange={(value) => setForm({ ...form, phone: value })}
                            className="admin-input"
                        />
                    </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 mt-5">
                    <label className="flex items-center gap-2 text-sm text-white">
                        <input type="checkbox" checked={form.assign} onChange={(event) => setForm({ ...form, assign: event.target.checked })} className="accent-gold-500 w-4 h-4" />
                        Assign to this competition
                    </label>
                    <button type="submit" disabled={busy} className="btn-gold px-5 py-2.5 text-sm flex items-center gap-2">
                        {busy ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />} Create judge
                    </button>
                </div>
            </form>

            {credentials && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">{credentials.title} — save these now</p>
                            <p className="text-white font-mono mt-2">Username: <strong>{credentials.username}</strong></p>
                            <p className="text-white font-mono">Password: <strong>{credentials.password}</strong></p>
                            {credentials.note && <p className="mt-2 text-xs text-emerald-200/80">{credentials.note}</p>}
                        </div>
                        <div className="flex gap-2">
                            <button onClick={copyCredentials} className="text-emerald-300 hover:text-emerald-200 p-2"><Copy size={17} /></button>
                            <button onClick={() => setCredentials(null)} className="text-emerald-300 hover:text-emerald-200 p-2"><X size={17} /></button>
                        </div>
                    </div>
                </div>
            )}

            {error && <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">{error}</p>}

            <ListToolbar
                search={search}
                onSearchChange={setSearch}
                placeholder="Search by name, username or email…"
                count={total}
                countLabel="judge"
            >
                <SearchableSelect value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)} className="admin-input w-40">
                    <option value="">All access</option>
                    <option value="true">Active</option>
                    <option value="false">Disabled</option>
                </SearchableSelect>
                <SearchableSelect value={assignedFilter} onChange={(event) => setAssignedFilter(event.target.value)} className="admin-input w-56">
                    <option value="">Any assignment</option>
                    <option value="assigned">Assigned to this competition</option>
                    <option value="unassigned">Not assigned here</option>
                </SearchableSelect>
            </ListToolbar>

            {loading ? (
                <div className="glass-card p-12 flex justify-center"><Loader2 className="animate-spin text-gold-500" size={28} /></div>
            ) : judges.length === 0 ? (
                <div className="glass-card p-12 text-center text-turquoise-600">No judges match these filters.</div>
            ) : (
                <div className="space-y-3">
                    {judges.map((judge) => {
                        const assignment = assignmentFor(judge);
                        const assigned = Boolean(assignment);
                        return (
                            <div key={judge.id} className="glass-card p-4 md:p-5 flex flex-col lg:flex-row lg:items-center gap-4">
                                <div className="flex-1">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <h3 className="text-white font-black">{judge.displayName || judge.username}</h3>
                                        <span className="text-xs text-turquoise-500 font-mono">@{judge.username}</span>
                                        <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-full ${judge.isActive ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'}`}>
                                            {judge.isActive ? 'Active' : 'Disabled'}
                                        </span>
                                        {assigned && (
                                            <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-full bg-gold-500/10 text-gold-300 border border-gold-500/20">
                                                Assigned
                                            </span>
                                        )}
                                        {assignment?.canManageContent && (
                                            <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-full bg-turquoise-500/10 text-turquoise-300 border border-turquoise-500/20">
                                                Content manager
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-turquoise-400/70 mt-1">
                                        {judge.email || 'No email'}{judge.phone ? ` · ${judge.phone}` : ''}
                                    </p>
                                    <p className="text-[10px] text-turquoise-600 mt-1">
                                        {judge.judgeAssignments?.length
                                            ? judge.judgeAssignments.map((assignment: any) => assignment.competition?.name).filter(Boolean).join(', ')
                                            : 'No competition assignments'}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        onClick={() => toggleAssignment(judge)}
                                        disabled={busy || !judge.isActive}
                                        className={`text-[10px] font-bold uppercase tracking-widest px-3 py-2 rounded-lg border transition-colors ${
                                            assigned
                                                ? 'bg-gold-500/15 border-gold-500/30 text-gold-300 hover:bg-gold-500/25'
                                                : 'bg-white/5 border-white/10 text-turquoise-300 hover:text-white'
                                        } disabled:opacity-40`}
                                    >
                                        {assigned ? 'Unassign' : 'Assign'}
                                    </button>
                                    {assignment && (
                                        <button
                                            onClick={() => toggleContent(judge)}
                                            disabled={busy}
                                            className={`text-[10px] font-bold uppercase tracking-widest px-3 py-2 rounded-lg border transition-colors disabled:opacity-40 ${
                                                assignment.canManageContent
                                                    ? 'bg-turquoise-500/15 border-turquoise-500/30 text-turquoise-200 hover:bg-turquoise-500/25'
                                                    : 'bg-white/5 border-white/10 text-turquoise-300 hover:text-white'
                                            }`}
                                            title="Allow this judge to create and manage their own groups and questions"
                                        >
                                            <span className="inline-flex items-center gap-1.5">
                                                <BookOpen size={12} />
                                                {assignment.canManageContent ? 'Content: granted' : 'Grant content'}
                                            </span>
                                        </button>
                                    )}
                                    <button onClick={() => setResetTarget(judge)} className="text-turquoise-400 hover:text-white p-2" title="Reset password"><KeyRound size={17} /></button>
                                    <button onClick={() => toggleActive(judge)} className={`p-2 ${judge.isActive ? 'text-red-400/70 hover:text-red-300' : 'text-emerald-300 hover:text-emerald-200'}`} title={judge.isActive ? 'Disable access' : 'Enable access'}>
                                        {judge.isActive ? <ShieldOff size={17} /> : <ShieldCheck size={17} />}
                                    </button>
                                    <Power size={14} className="text-turquoise-700" />
                                </div>
                            </div>
                        );
                    })}
                    <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
                </div>
            )}

            {resetTarget && (
                <div className="fixed inset-0 z-50 bg-turquoise-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="glass-card p-6 w-full max-w-md">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-lg font-black text-white">Reset password</h2>
                            <button onClick={() => setResetTarget(null)} className="text-turquoise-400 hover:text-white"><X size={19} /></button>
                        </div>
                        <p className="text-sm text-turquoise-400 mb-4">For <strong className="text-white">{resetTarget.displayName || resetTarget.username}</strong>. Leave blank to generate a secure password.</p>
                        <PasswordInput
                            minLength={MIN_PASSWORD_LENGTH}
                            maxLength={MAX_PASSWORD_LENGTH}
                            value={resetValue}
                            onChange={(event) => setResetValue(event.target.value)}
                            className="admin-input"
                            placeholder="New password (optional)"
                            autoComplete="new-password"
                        />
                        <div className="flex gap-3 mt-5">
                            <button onClick={resetPassword} disabled={busy} className="btn-gold flex-1 py-2.5 text-sm flex items-center justify-center gap-2">
                                {busy ? <Loader2 className="animate-spin" size={16} /> : <KeyRound size={16} />} Reset & revoke sessions
                            </button>
                            <button onClick={() => setResetTarget(null)} className="btn-turquoise flex-1 py-2.5 text-sm">Cancel</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
