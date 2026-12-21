'use client';

import SearchableSelect from '@/components/SearchableSelect';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    Building2,
    KeyRound,
    LayoutDashboard,
    LayoutTemplate,
    Loader2,
    LogOut,
    Plus,
    Power,
    ShieldCheck,
    Users,
    X,
} from 'lucide-react';
import { errorMessage, post, put } from '@/lib/client-api';
import PasswordInput from '@/components/PasswordInput';
import PhoneInput from '@/components/PhoneInput';
import CmsEditor from './CmsEditor';
import DashboardTab from './DashboardTab';
import ExportButtons from './ExportButtons';
import BackupButton from './BackupButton';
import RestoreBackupButton from './RestoreBackupButton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import ListToolbar from '@/components/admin/ListToolbar';
import Pagination from '@/components/admin/Pagination';
import { DEFAULT_COUNTRY, countryCodeFor, getCountries } from '@/lib/countries';
import {
    MAX_ADDRESS_LENGTH,
    MAX_CITY_LENGTH,
    MAX_DISPLAY_NAME_LENGTH,
    MAX_EMAIL_LENGTH,
    MAX_ORGANIZATION_NAME_LENGTH,
    MAX_PASSWORD_LENGTH,
    MAX_USERNAME_LENGTH,
    MIN_PASSWORD_LENGTH,
    MIN_USERNAME_LENGTH,
    validateEmailAddress,
    validatePhone,
} from '@/lib/validation';

const PAGE_SIZE = 20;

const emptyForm = {
    organizationName: '',
    organizationEmail: '',
    organizationPhone: '',
    country: DEFAULT_COUNTRY,
    city: '',
    address: '',
    displayName: '',
    username: '',
    password: '',
};

const roleStyles: Record<string, string> = {
    SUPERADMIN: 'border-gold-500/30 bg-gold-500/10 text-gold-300',
    ADMIN: 'border-turquoise-500/30 bg-turquoise-500/10 text-turquoise-200',
    JUDGE: 'border-white/10 bg-white/5 text-turquoise-300',
};

type Page<T> = { items: T[]; total: number; totalPages: number };

export default function SuperAdminConsole({ user }: { user: { username: string; displayName: string | null } }) {
    const router = useRouter();
    const [view, setView] = useState<'overview' | 'organizations' | 'users' | 'cms'>('overview');

    const [organizations, setOrganizations] = useState<any[]>([]);
    const [orgTotal, setOrgTotal] = useState(0);
    const [orgTotalPages, setOrgTotalPages] = useState(1);
    const [orgPage, setOrgPage] = useState(1);
    const [orgSearch, setOrgSearch] = useState('');
    const debouncedOrgSearch = useDebouncedValue(orgSearch, 300);
    const [orgActive, setOrgActive] = useState('');
    const [loading, setLoading] = useState(true);

    const [users, setUsers] = useState<any[]>([]);
    const [userTotal, setUserTotal] = useState(0);
    const [userTotalPages, setUserTotalPages] = useState(1);
    const [userPage, setUserPage] = useState(1);
    const [userSearch, setUserSearch] = useState('');
    const debouncedUserSearch = useDebouncedValue(userSearch, 300);
    const [userRole, setUserRole] = useState('');
    const [userActive, setUserActive] = useState('');
    const [usersLoading, setUsersLoading] = useState(false);

    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [resetTarget, setResetTarget] = useState<{ id: string; label: string; organization: string } | null>(null);
    const [resetPassword, setResetPassword] = useState('');
    const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
    const [resetError, setResetError] = useState('');
    const [resetBusy, setResetBusy] = useState(false);

    const loadOrganizations = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ page: String(orgPage), pageSize: String(PAGE_SIZE) });
            if (debouncedOrgSearch) params.set('q', debouncedOrgSearch);
            if (orgActive) params.set('active', orgActive);

            const data = await fetch(`/api/superadmin/organizations?${params.toString()}`, {
                credentials: 'same-origin',
            }).then(async (res) => {
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || 'Unable to load organizations');
                return payload as Page<any>;
            });
            if (data.totalPages && orgPage > data.totalPages) {
                setOrgPage(data.totalPages);
                return;
            }
            setOrganizations(data.items ?? []);
            setOrgTotal(data.total ?? 0);
            setOrgTotalPages(data.totalPages ?? 1);
            setError('');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [orgPage, debouncedOrgSearch, orgActive]);

    const loadUsers = useCallback(async () => {
        setUsersLoading(true);
        try {
            const params = new URLSearchParams({ page: String(userPage), pageSize: String(PAGE_SIZE) });
            if (debouncedUserSearch) params.set('q', debouncedUserSearch);
            if (userRole) params.set('role', userRole);
            if (userActive) params.set('active', userActive);

            const data = await fetch(`/api/superadmin/users?${params.toString()}`, {
                credentials: 'same-origin',
            }).then(async (res) => {
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || 'Unable to load users');
                return payload as Page<any>;
            });
            if (data.totalPages && userPage > data.totalPages) {
                setUserPage(data.totalPages);
                return;
            }
            setUsers(data.items ?? []);
            setUserTotal(data.total ?? 0);
            setUserTotalPages(data.totalPages ?? 1);
            setError('');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setUsersLoading(false);
        }
    }, [userPage, debouncedUserSearch, userRole, userActive]);

    useEffect(() => {
        setOrgPage(1);
    }, [debouncedOrgSearch, orgActive]);

    useEffect(() => {
        if (view === 'organizations') void loadOrganizations();
    }, [view, loadOrganizations]);

    useEffect(() => {
        setUserPage(1);
    }, [debouncedUserSearch, userRole, userActive]);

    useEffect(() => {
        if (view === 'users') void loadUsers();
    }, [view, loadUsers]);

    const createOrganization = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        setNotice('');
        if (!form.country) {
            setError('Choose a country.');
            return;
        }
        const emailError = validateEmailAddress(form.organizationEmail);
        if (emailError) {
            setError(emailError);
            return;
        }
        if (form.organizationPhone) {
            const phoneError = validatePhone(form.organizationPhone, countryCodeFor(form.country));
            if (phoneError) {
                setError(phoneError);
                return;
            }
        }
        setBusy('create');
        try {
            const result = await post('/api/superadmin/organizations', {
                organizationName: form.organizationName,
                organizationEmail: form.organizationEmail,
                organizationPhone: form.organizationPhone || undefined,
                country: form.country || undefined,
                city: form.city || undefined,
                address: form.address || undefined,
                displayName: form.displayName,
                username: form.username || undefined,
                password: form.password,
            });
            setNotice(`Organization "${result.organization.name}" created. Admin username: ${result.admin.username}`);
            setForm(emptyForm);
            setShowCreate(false);
            setOrgPage(1);
            await loadOrganizations();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const toggleOrganization = async (organization: any) => {
        const next = !organization.isActive;
        if (!next && !window.confirm(`Disable ${organization.name}? All of its users will be signed out.`)) return;
        setBusy(`toggle-${organization.id}`);
        setError('');
        try {
            await put(`/api/superadmin/organizations/${organization.id}`, { isActive: next });
            await loadOrganizations();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const openReset = (admin: any, organizationName: string) => {
        setResetTarget({
            id: admin.id,
            label: admin.displayName || admin.username,
            organization: organizationName,
        });
        setResetPassword('');
        setResetPasswordConfirm('');
        setResetError('');
    };

    const submitReset = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!resetTarget) return;
        if (resetPassword !== resetPasswordConfirm) {
            setResetError('Passwords do not match');
            return;
        }
        setResetBusy(true);
        setResetError('');
        try {
            const result = await post<{ emailSent?: boolean; emailTo?: string | null }>(
                `/api/superadmin/users/${resetTarget.id}/password`,
                { password: resetPassword },
            );
            const delivery = result.emailSent
                ? ` The new password was emailed to ${result.emailTo}.`
                : ' The new password could not be emailed; share it with the admin directly.';
            setNotice(
                `Password updated for ${resetTarget.label} (${resetTarget.organization}). Existing sessions were signed out.${delivery}`,
            );
            setResetTarget(null);
        } catch (err) {
            setResetError(errorMessage(err));
        } finally {
            setResetBusy(false);
        }
    };

    const logout = async () => {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
        router.push('/login');
        router.refresh();
    };

    const title = view === 'cms' ? 'Landing page CMS' : view === 'users' ? 'Users' : view === 'organizations' ? 'Organizations' : 'Dashboard';

    const orgExportParams = new URLSearchParams();
    if (debouncedOrgSearch) orgExportParams.set('q', debouncedOrgSearch);
    if (orgActive) orgExportParams.set('active', orgActive);

    const userExportParams = new URLSearchParams();
    if (debouncedUserSearch) userExportParams.set('q', debouncedUserSearch);
    if (userRole) userExportParams.set('role', userRole);
    if (userActive) userExportParams.set('active', userActive);

    return (
        <main className="min-h-screen p-4 md:p-8">
            <div className="mx-auto max-w-6xl space-y-6">
                <header className="glass-card flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                    <div>
                        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-gold-500">
                            <ShieldCheck size={14} /> Superadmin
                        </p>
                        <h1 className="mt-1 text-2xl font-black text-white">{title}</h1>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="text-right">
                            <p className="text-xs font-bold text-white">{user.displayName || user.username}</p>
                            <p className="text-[10px] uppercase tracking-widest text-turquoise-500">Platform owner</p>
                        </div>
                        <Link href="/" className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-turquoise-400 hover:bg-white/10">
                            Home
                        </Link>
                        <BackupButton onError={setError} onDone={setNotice} />
                        <RestoreBackupButton onError={setError} onDone={setNotice} />
                        <button onClick={logout} className="rounded-lg border border-white/10 p-2 text-turquoise-400 hover:bg-white/10 hover:text-white" title="Sign out">
                            <LogOut size={16} />
                        </button>
                    </div>
                </header>

                <nav className="flex gap-2 overflow-x-auto pb-1">
                    <button
                        onClick={() => setView('overview')}
                        className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                            view === 'overview'
                                ? 'border-gold-500/50 bg-gold-500/15 text-gold-200'
                                : 'border-white/10 text-turquoise-400 hover:border-white/20 hover:text-white'
                        }`}
                    >
                        <LayoutDashboard size={15} /> Dashboard
                    </button>
                    <button
                        onClick={() => setView('organizations')}
                        className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                            view === 'organizations'
                                ? 'border-gold-500/50 bg-gold-500/15 text-gold-200'
                                : 'border-white/10 text-turquoise-400 hover:border-white/20 hover:text-white'
                        }`}
                    >
                        <Building2 size={15} /> Organizations
                    </button>
                    <button
                        onClick={() => setView('users')}
                        className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                            view === 'users'
                                ? 'border-gold-500/50 bg-gold-500/15 text-gold-200'
                                : 'border-white/10 text-turquoise-400 hover:border-white/20 hover:text-white'
                        }`}
                    >
                        <Users size={15} /> Users
                    </button>
                    <button
                        onClick={() => setView('cms')}
                        className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                            view === 'cms'
                                ? 'border-gold-500/50 bg-gold-500/15 text-gold-200'
                                : 'border-white/10 text-turquoise-400 hover:border-white/20 hover:text-white'
                        }`}
                    >
                        <LayoutTemplate size={15} /> Landing page CMS
                    </button>
                </nav>

                {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
                {notice && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{notice}</div>}

                {view === 'overview' && <DashboardTab />}

                {view === 'organizations' && (
                    <>
                        <ListToolbar
                            search={orgSearch}
                            onSearchChange={setOrgSearch}
                            placeholder="Search by organization, email or admin…"
                            count={orgTotal}
                            countLabel="organization"
                        >
                            <SearchableSelect value={orgActive} onChange={(event) => setOrgActive(event.target.value)} className="admin-input w-40">
                                <option value="">All statuses</option>
                                <option value="true">Active</option>
                                <option value="false">Disabled</option>
                            </SearchableSelect>
                            <ExportButtons kind="organizations" query={orgExportParams.toString()} onError={setError} />
                            <button
                                onClick={() => setShowCreate((value) => !value)}
                                className="flex items-center gap-2 rounded-xl border border-gold-500/30 px-3 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10"
                            >
                                {showCreate ? <X size={14} /> : <Plus size={14} />} {showCreate ? 'Cancel' : 'New organization'}
                            </button>
                        </ListToolbar>

                        {showCreate && (
                            <form onSubmit={createOrganization} className="glass-card grid gap-4 p-6 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <h2 className="font-bold text-white">Organization &amp; first admin</h2>
                                    <p className="text-xs text-turquoise-500">The admin account manages competitions, judges, and participants.</p>
                                </div>
                                {[
                                    ['organizationName', 'Organization name *', true],
                                    ['organizationEmail', 'Organization email *', true],
                                    ['country', 'Country *', true],
                                    ['organizationPhone', 'Phone (optional)', false],
                                    ['city', 'City', false],
                                    ['address', 'Address (optional)', false],
                                    ['displayName', 'Admin display name *', true],
                                    ['username', 'Admin username (optional)', false],
                                    ['password', 'Admin password *', true],
                                ].map(([field, label, required]) => {
                                    const key = field as string;
                                    const maxLength =
                                        key === 'organizationEmail' ? MAX_EMAIL_LENGTH :
                                        key === 'organizationName' ? MAX_ORGANIZATION_NAME_LENGTH :
                                        key === 'displayName' ? MAX_DISPLAY_NAME_LENGTH :
                                        key === 'username' ? MAX_USERNAME_LENGTH :
                                        key === 'address' ? MAX_ADDRESS_LENGTH :
                                        key === 'city' ? MAX_CITY_LENGTH :
                                        undefined;
                                    return (
                                    <div key={key}>
                                        <label className="admin-label">{label as string}</label>
                                        {key === 'password' ? (
                                            <PasswordInput
                                                required
                                                minLength={MIN_PASSWORD_LENGTH}
                                                maxLength={MAX_PASSWORD_LENGTH}
                                                value={(form as any)[key]}
                                                onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                                                className="admin-input w-full"
                                                placeholder={`Minimum ${MIN_PASSWORD_LENGTH} characters`}
                                                autoComplete="new-password"
                                            />
                                        ) : key === 'country' ? (
                                            <SearchableSelect
                                                value={form.country}
                                                onChange={(event) => setForm((prev) => ({ ...prev, country: event.target.value, organizationPhone: '' }))}
                                                placeholder="Choose a country"
                                                className="admin-input w-full"
                                            >
                                                <option value="">Choose a country</option>
                                                {getCountries().map((country) => (
                                                    <option key={country.code} value={country.name}>{country.name}</option>
                                                ))}
                                            </SearchableSelect>
                                        ) : key === 'organizationPhone' ? (
                                            <PhoneInput
                                                value={form.organizationPhone}
                                                country={form.country}
                                                onChange={(value) => setForm((prev) => ({ ...prev, organizationPhone: value }))}
                                                className="admin-input w-full"
                                            />
                                        ) : (
                                            <input
                                                required={required as boolean}
                                                type={key === 'organizationEmail' ? 'email' : 'text'}
                                                autoComplete={
                                                    key === 'organizationEmail'
                                                        ? 'email'
                                                        : key === 'username'
                                                            ? 'off'
                                                            : undefined
                                                }
                                                autoCapitalize={key === 'username' ? 'none' : undefined}
                                                spellCheck={key === 'organizationEmail' || key === 'username' ? false : undefined}
                                                minLength={key === 'username' ? MIN_USERNAME_LENGTH : key === 'organizationName' ? 2 : undefined}
                                                maxLength={maxLength}
                                                value={(form as any)[key]}
                                                placeholder={label as string}
                                                onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                                                className="admin-input w-full"
                                            />
                                        )}
                                    </div>
                                    );
                                })}
                                <div className="sm:col-span-2">
                                    <button type="submit" disabled={busy !== ''} className="btn-gold flex items-center justify-center gap-2 px-5 py-2 text-sm disabled:opacity-50">
                                        {busy === 'create' ? <Loader2 size={14} className="animate-spin" /> : <Building2 size={14} />} Create organization
                                    </button>
                                </div>
                            </form>
                        )}

                        {loading ? (
                            <div className="flex justify-center py-20">
                                <Loader2 className="animate-spin text-gold-500" size={32} />
                            </div>
                        ) : organizations.length === 0 ? (
                            <div className="glass-card p-10 text-center text-sm text-turquoise-500">No organizations match these filters.</div>
                        ) : (
                            <div className="space-y-3">
                                {organizations.map((organization) => (
                                    <div key={organization.id} className="glass-card flex flex-wrap items-start justify-between gap-4 p-5">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h2 className="text-lg font-bold text-white">{organization.name}</h2>
                                                <span
                                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                                        organization.isActive
                                                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                                            : 'border-red-500/30 bg-red-500/10 text-red-300'
                                                    }`}
                                                >
                                                    {organization.isActive ? 'Active' : 'Disabled'}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-xs text-turquoise-400">
                                                {organization.email}
                                                {organization.city || organization.country
                                                    ? ` · ${[organization.city, organization.country].filter(Boolean).join(', ')}`
                                                    : ''}
                                            </p>
                                            <p className="mt-1 text-xs text-turquoise-500">
                                                {organization._count?.competitions ?? 0} competitions · {organization._count?.users ?? 0} users
                                            </p>
                                            <div className="mt-2 space-y-1">
                                                <p className="text-[10px] font-bold uppercase tracking-widest text-turquoise-500">Admins</p>
                                                {organization.users?.length ? (
                                                    organization.users.map((admin: any) => (
                                                        <div key={admin.id} className="flex flex-wrap items-center gap-2 text-[11px] text-turquoise-400">
                                                            <span>
                                                                {admin.displayName || admin.username} ({admin.username})
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => openReset(admin, organization.name)}
                                                                disabled={busy !== ''}
                                                                className="flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] font-semibold text-turquoise-300 hover:border-gold-500/40 hover:text-gold-300 disabled:opacity-50"
                                                            >
                                                                <KeyRound size={11} /> Reset password
                                                            </button>
                                                        </div>
                                                    ))
                                                ) : (
                                                    <p className="text-[11px] text-turquoise-500">—</p>
                                                )}
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => toggleOrganization(organization)}
                                            disabled={busy !== ''}
                                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                                                organization.isActive
                                                    ? 'border-red-500/30 text-red-300 hover:bg-red-500/10'
                                                    : 'border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10'
                                            }`}
                                        >
                                            {busy === `toggle-${organization.id}` ? <Loader2 size={13} className="animate-spin" /> : <Power size={13} />}
                                            {organization.isActive ? 'Disable' : 'Enable'}
                                        </button>
                                    </div>
                                ))}
                                <Pagination page={orgPage} totalPages={orgTotalPages} onPageChange={setOrgPage} />
                            </div>
                        )}
                    </>
                )}

                {view === 'users' && (
                    <>
                        <ListToolbar
                            search={userSearch}
                            onSearchChange={setUserSearch}
                            placeholder="Search by name, username or email…"
                            count={userTotal}
                            countLabel="user"
                        >
                            <SearchableSelect value={userRole} onChange={(event) => setUserRole(event.target.value)} className="admin-input w-40">
                                <option value="">All roles</option>
                                <option value="SUPERADMIN">Superadmin</option>
                                <option value="ADMIN">Admin</option>
                                <option value="JUDGE">Judge</option>
                            </SearchableSelect>
                            <SearchableSelect value={userActive} onChange={(event) => setUserActive(event.target.value)} className="admin-input w-40">
                                <option value="">All access</option>
                                <option value="true">Active</option>
                                <option value="false">Disabled</option>
                            </SearchableSelect>
                            <ExportButtons kind="users" query={userExportParams.toString()} onError={setError} />
                        </ListToolbar>

                        {usersLoading ? (
                            <div className="flex justify-center py-20">
                                <Loader2 className="animate-spin text-gold-500" size={32} />
                            </div>
                        ) : users.length === 0 ? (
                            <div className="glass-card p-10 text-center text-sm text-turquoise-500">No users match these filters.</div>
                        ) : (
                            <div className="space-y-3">
                                {users.map((entry) => (
                                    <div key={entry.id} className="glass-card flex flex-wrap items-center justify-between gap-4 p-5">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h2 className="text-lg font-bold text-white">{entry.displayName || entry.username}</h2>
                                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${roleStyles[entry.role] ?? roleStyles.JUDGE}`}>
                                                    {entry.role}
                                                </span>
                                                <span
                                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                                        entry.isActive
                                                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                                            : 'border-red-500/30 bg-red-500/10 text-red-300'
                                                    }`}
                                                >
                                                    {entry.isActive ? 'Active' : 'Disabled'}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-xs text-turquoise-400">
                                                @{entry.username} · {entry.email || 'No email'}
                                                {entry.organization ? ` · ${entry.organization.name}` : ' · Platform'}
                                            </p>
                                        </div>
                                        {entry.role === 'ADMIN' && entry.organization && (
                                            <button
                                                onClick={() => openReset(entry, entry.organization.name)}
                                                disabled={busy !== ''}
                                                className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-[10px] font-semibold text-turquoise-300 hover:border-gold-500/40 hover:text-gold-300 disabled:opacity-50"
                                            >
                                                <KeyRound size={12} /> Reset password
                                            </button>
                                        )}
                                    </div>
                                ))}
                                <Pagination page={userPage} totalPages={userTotalPages} onPageChange={setUserPage} />
                            </div>
                        )}
                    </>
                )}

                {view === 'cms' && <CmsEditor />}
            </div>

            {resetTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true">
                    <form onSubmit={submitReset} className="glass-card w-full max-w-md space-y-4 p-6">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-black text-white">Reset admin password</h2>
                                <p className="mt-1 text-xs text-turquoise-400">
                                    {resetTarget.label} · {resetTarget.organization}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setResetTarget(null)}
                                className="rounded-lg border border-white/10 p-1.5 text-turquoise-400 hover:bg-white/10 hover:text-white"
                                title="Cancel"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <p className="text-xs text-turquoise-500">
                            Choose a new password of at least 6 characters. The admin will be signed out of every device.
                        </p>
                        <div>
                            <label className="admin-label">New password</label>
                            <PasswordInput
                                required
                                minLength={MIN_PASSWORD_LENGTH}
                                maxLength={MAX_PASSWORD_LENGTH}
                                value={resetPassword}
                                onChange={(event) => setResetPassword(event.target.value)}
                                className="admin-input w-full"
                                placeholder={`Minimum ${MIN_PASSWORD_LENGTH} characters`}
                                autoComplete="new-password"
                            />
                        </div>
                        <div>
                            <label className="admin-label">Confirm password</label>
                            <PasswordInput
                                required
                                minLength={MIN_PASSWORD_LENGTH}
                                maxLength={MAX_PASSWORD_LENGTH}
                                value={resetPasswordConfirm}
                                onChange={(event) => setResetPasswordConfirm(event.target.value)}
                                className="admin-input w-full"
                                placeholder="Repeat password"
                                autoComplete="new-password"
                            />
                        </div>
                        {resetError && (
                            <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{resetError}</p>
                        )}
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setResetTarget(null)}
                                className="rounded-xl border border-white/10 px-4 py-2 text-sm text-turquoise-300 hover:text-white"
                            >
                                Cancel
                            </button>
                            <button type="submit" disabled={resetBusy} className="btn-gold flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-50">
                                {resetBusy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Update password
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </main>
    );
}
