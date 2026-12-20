'use client';

import SearchableSelect from '@/components/SearchableSelect';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import ParticipantPhotoInput from '@/components/ParticipantPhotoInput';
import { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, Download, Edit3, FileSpreadsheet, FileText, Loader2, Plus, RotateCcw, Save, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { del, errorMessage, post, put } from '@/lib/client-api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePolling } from '@/hooks/usePolling';
import { useSurahs } from '@/hooks/useSurahs';
import { loadIconDataUrl, slugify } from '@/lib/export-client';
import { formatBirthdayInput, isValidBirthday, normalizeBirthday } from '@/lib/birthday';
import { DEFAULT_COUNTRY, getCountries } from '@/lib/countries';
import { participantPhotoDownloadUrl, participantPhotoUrl } from '@/lib/photo-url';
import ListToolbar from '@/components/admin/ListToolbar';
import Pagination from '@/components/admin/Pagination';
import {
    MAX_CITY_LENGTH,
    MAX_IDENTIFIER_LENGTH,
    MAX_NAME_LENGTH,
    MAX_PHONE_LENGTH,
    PHONE_ERROR_MESSAGE,
    PHONE_PATTERN,
    PHONE_PLACEHOLDER,
    formatPhoneInput,
    isValidPhone,
} from '@/lib/validation';

type ParticipantForm = {
    name: string;
    identifier: string;
    birthday: string;
    country: string;
    city: string;
    phone: string;
    groupId: string;
    surahNumber: string;
    surahName: string;
    status: string;
};

type ParticipantPage = {
    items: any[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    summary: { pending: number; approved: number; rejected: number; judged: number };
};

const PAGE_SIZE = 20;

const emptyForm: ParticipantForm = {
    name: '',
    identifier: '',
    birthday: '',
    country: DEFAULT_COUNTRY,
    city: '',
    phone: '',
    groupId: '',
    surahNumber: '',
    surahName: '',
    status: 'APPROVED',
};

function toPayload(form: ParticipantForm) {
    return {
        name: form.name,
        identifier: form.identifier || null,
        birthday: form.birthday ? normalizeBirthday(form.birthday) : null,
        country: form.country || null,
        city: form.city || null,
        phone: form.phone || null,
        groupId: form.groupId || null,
        surahNumber: form.surahNumber === '' ? null : Number(form.surahNumber),
        surahName: form.surahNumber === '' ? null : form.surahName || null,
        status: form.status,
    };
}

type ExportPayload = {
    organizationName: string;
    groupName: string;
    items: { id: string; name: string; phone: string; city: string; birthday: string; group: string }[];
};

export default function ParticipantsTab({
    competition,
    onChanged,
}: {
    competition: any;
    onChanged: () => Promise<void> | void;
}) {
    const groups = competition.groups || [];
    const countries = getCountries();
    const [participants, setParticipants] = useState<any[]>([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [page, setPage] = useState(1);
    const [summary, setSummary] = useState({ pending: 0, approved: 0, rejected: 0, judged: 0 });
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search, 300);
    const [groupId, setGroupId] = useState('');
    const [status, setStatus] = useState('');
    const [judged, setJudged] = useState('');
    const [form, setForm] = useState<ParticipantForm>({ ...emptyForm, groupId: groups[0]?.id || '' });
    const [formPhoto, setFormPhoto] = useState('');
    const [editing, setEditing] = useState<any>(null);
    const [editForm, setEditForm] = useState<ParticipantForm>(emptyForm);
    const [editPhoto, setEditPhoto] = useState('');
    const [removeEditPhoto, setRemoveEditPhoto] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [exporting, setExporting] = useState<'' | 'excel' | 'pdf'>('');
    const { surahs, loading: surahLoading } = useSurahs();

    const surahNameFor = (value: string) => {
        const index = Number(value);
        return Number.isInteger(index) && index >= 1 ? surahs[index - 1]?.surahName || '' : '';
    };

    useEffect(() => {
        setPage(1);
    }, [debouncedSearch, groupId, status, judged]);

    const fetchParticipants = useCallback(async (quiet = false) => {
        if (!quiet) setLoading(true);
        try {
            const params = new URLSearchParams({
                competitionId: competition.id,
                page: String(page),
                pageSize: String(PAGE_SIZE),
            });
            if (debouncedSearch) params.set('q', debouncedSearch);
            if (groupId) params.set('groupId', groupId);
            if (status) params.set('status', status);
            if (judged) params.set('judged', judged);

            const data = await fetch(`/api/admin/participants?${params.toString()}`, {
                credentials: 'same-origin',
            }).then(async (res) => {
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || 'Unable to load participants');
                return payload as ParticipantPage;
            });

            if (data.totalPages && page > data.totalPages) {
                setPage(data.totalPages);
                return;
            }
            setParticipants(data.items ?? []);
            setTotal(data.total ?? 0);
            setTotalPages(data.totalPages ?? 1);
            if (data.summary) setSummary(data.summary);
            setError('');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            if (!quiet) setLoading(false);
        }
    }, [competition.id, debouncedSearch, groupId, status, judged, page]);

    useEffect(() => {
        void fetchParticipants();
    }, [fetchParticipants]);

    usePolling(() => fetchParticipants(true), 5000, { immediate: false });

    const refreshAll = async () => {
        await fetchParticipants();
        await onChanged();
    };

    const fetchExportRows = useCallback(async (): Promise<ExportPayload> => {
        const params = new URLSearchParams({ competitionId: competition.id });
        if (debouncedSearch) params.set('q', debouncedSearch);
        if (groupId) params.set('groupId', groupId);
        if (status) params.set('status', status);
        if (judged) params.set('judged', judged);
        const res = await fetch(`/api/admin/participants/export?${params.toString()}`, {
            credentials: 'same-origin',
        });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || 'Unable to export participants');
        return payload as ExportPayload;
    }, [competition.id, debouncedSearch, groupId, status, judged]);

    const exportExcel = async () => {
        setExporting('excel');
        setError('');
        try {
            const data = await fetchExportRows();
            if (data.items.length === 0) {
                setError('No participants match this export.');
                return;
            }
            const XLSX = await import('xlsx');
            const rows = data.items.map((participant) => ({
                ID: participant.id,
                Name: participant.name,
                Phone: participant.phone,
                City: participant.city,
                Birthday: participant.birthday,
                'Chosen group': participant.group,
            }));
            const sheet = XLSX.utils.json_to_sheet(rows);
            sheet['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 18 }, { wch: 18 }, { wch: 14 }, { wch: 24 }];
            const book = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(book, sheet, 'Participants');
            XLSX.writeFile(book, `participants-${slugify(data.groupName)}.xlsx`);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setExporting('');
        }
    };

    const exportPdf = async () => {
        setExporting('pdf');
        setError('');
        try {
            const data = await fetchExportRows();
            if (data.items.length === 0) {
                setError('No participants match this export.');
                return;
            }
            const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
            const icon = await loadIconDataUrl().catch(() => null);
            const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
            const pageWidth = doc.internal.pageSize.getWidth();
            const margin = 40;

            const drawHeader = () => {
                if (icon) doc.addImage(icon, 'PNG', margin, 26, 32, 32);
                const textX = margin + (icon ? 42 : 0);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(13);
                doc.setTextColor(15, 70, 65);
                doc.text(data.organizationName, textX, 46);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(19);
                doc.setTextColor(20, 30, 30);
                doc.text(data.groupName, margin, 92);
            };

            autoTable(doc, {
                startY: 104,
                head: [['ID', 'Name', 'Phone', 'City', 'Birthday', 'Chosen group']],
                body: data.items.map((participant) => [
                    participant.id,
                    participant.name,
                    participant.phone,
                    participant.city,
                    participant.birthday,
                    participant.group,
                ]),
                margin: { top: 104, left: margin, right: margin, bottom: 56 },
                styles: {
                    font: 'helvetica',
                    fontSize: 10,
                    cellPadding: 5,
                    textColor: [45, 55, 55],
                    lineColor: [230, 240, 238],
                    lineWidth: 0.5,
                },
                headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: 'bold', fontSize: 10 },
                alternateRowStyles: { fillColor: [244, 251, 249] },
                columnStyles: {
                    0: { cellWidth: 72 },
                    1: { cellWidth: 116 },
                    2: { cellWidth: 78 },
                    3: { cellWidth: 74 },
                    4: { cellWidth: 68 },
                    5: { cellWidth: 'auto' },
                },
                willDrawPage: drawHeader,
            });

            const pageCount = doc.getNumberOfPages();
            for (let page = 1; page <= pageCount; page += 1) {
                doc.setPage(page);
                const height = doc.internal.pageSize.getHeight();
                doc.setDrawColor(210, 230, 226);
                doc.line(margin, height - 38, pageWidth - margin, height - 38);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(9);
                doc.setTextColor(110, 120, 120);
                doc.text('OpenMusabaqa', margin, height - 24);
                doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, height - 24, { align: 'right' });
            }

            doc.save(`participants-${slugify(data.groupName)}.pdf`);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setExporting('');
        }
    };

    const create = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        if (form.birthday && !isValidBirthday(form.birthday)) {
            setError('Birthday must use DD/MM/YYYY format.');
            return;
        }
        if (form.phone && !isValidPhone(form.phone)) {
            setError(PHONE_ERROR_MESSAGE);
            return;
        }
        setBusy('create');
        try {
            await post('/api/admin/participants', {
                competitionId: competition.id,
                ...toPayload(form),
                photo: formPhoto || undefined,
            });
            setForm({ ...emptyForm, groupId: form.groupId });
            setFormPhoto('');
            setPage(1);
            await refreshAll();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const startEdit = (participant: any) => {
        setEditing(participant);
        setEditPhoto('');
        setRemoveEditPhoto(false);
        setEditForm({
            name: participant.name || '',
            identifier: participant.identifier || '',
            birthday: participant.birthday || '',
            country: participant.country || DEFAULT_COUNTRY,
            city: participant.city || '',
            phone: participant.phone ? formatPhoneInput(participant.phone) : '',
            groupId: participant.groupId || '',
            surahNumber: participant.surahNumber?.toString() || '',
            surahName: participant.surahName || '',
            status: participant.status,
        });
    };

    const saveEdit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!editing) return;
        setError('');
        if (editForm.birthday && !isValidBirthday(editForm.birthday)) {
            setError('Birthday must use DD/MM/YYYY format.');
            return;
        }
        if (editForm.phone && !isValidPhone(editForm.phone)) {
            setError(PHONE_ERROR_MESSAGE);
            return;
        }
        setBusy('edit');
        try {
            await put('/api/admin/participants', {
                id: editing.id,
                ...toPayload(editForm),
                photo: editPhoto || undefined,
                removePhoto: !editPhoto && removeEditPhoto ? true : undefined,
            });
            setEditing(null);
            await refreshAll();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const quickStatus = async (participant: any, nextStatus: string) => {
        setBusy(`status-${participant.id}`);
        setError('');
        try {
            await put('/api/admin/participants', { id: participant.id, status: nextStatus });
            await refreshAll();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const toggleJudged = async (participant: any) => {
        if (participant.judged) {
            if (
                !window.confirm(
                    `Reopen ${participant.name}? Their previous scores are kept but excluded from the new attempt, and the batch assignment is cleared.`,
                )
            ) {
                return;
            }
        } else if (
            !window.confirm(
                `Mark ${participant.name} as judged? Their current batch will be closed and they will leave the selection list.`,
            )
        ) {
            return;
        }

        setBusy(`judged-${participant.id}`);
        setError('');
        try {
            await put('/api/admin/participants', { id: participant.id, isJudged: !participant.judged });
            await refreshAll();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    const remove = async (participant: any) => {
        if (!window.confirm(`Delete ${participant.name} and all judge scores?`)) return;
        setBusy(`delete-${participant.id}`);
        setError('');
        try {
            await del(`/api/admin/participants?id=${participant.id}`);
            await refreshAll();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy('');
        }
    };

    return (
        <div className="space-y-6 animate-slide-up">
            <form onSubmit={create} className="glass-card p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                    <div>
                        <h2 className="text-xl font-black text-white uppercase tracking-tight">Add participant</h2>
                        <p className="text-turquoise-500 text-xs mt-1">Admin-added participants are approved immediately.</p>
                    </div>
                    {summary.pending > 0 && (
                        <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full bg-gold-500/15 text-gold-300 border border-gold-500/25">
                            {summary.pending} pending registration{summary.pending > 1 ? 's' : ''}
                        </span>
                    )}
                </div>
                <div className="mb-4 max-w-md">
                    <ParticipantPhotoInput
                        photo={formPhoto}
                        onPhotoChange={setFormPhoto}
                        onRemove={() => setFormPhoto('')}
                        disabled={busy !== ''}
                    />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
                    <div className="xl:col-span-2">
                        <label className="admin-label">Full name *</label>
                        <input maxLength={MAX_NAME_LENGTH} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="admin-input" required />
                    </div>
                    <div>
                        <label className="admin-label">Identifier</label>
                        <input maxLength={MAX_IDENTIFIER_LENGTH} value={form.identifier} onChange={(event) => setForm({ ...form, identifier: event.target.value })} className="admin-input" placeholder="Seat / ID" />
                    </div>
                    <div>
                        <label className="admin-label">Birthday</label>
                        <input
                            value={form.birthday}
                            onChange={(event) => setForm({ ...form, birthday: formatBirthdayInput(event.target.value) })}
                            className="admin-input"
                            placeholder="DD/MM/YYYY"
                            inputMode="numeric"
                            pattern="\d{2}/\d{2}/\d{4}"
                            title="Format: DD/MM/YYYY"
                            maxLength={10}
                        />
                    </div>
                    <div>
                        <label className="admin-label">Group</label>
                        <SearchableSelect value={form.groupId} onChange={(event) => setForm({ ...form, groupId: event.target.value })} className="admin-input">
                            <option value="">Unassigned</option>
                            {groups.map((group: any) => <option key={group.id} value={group.id}>{group.name}</option>)}
                        </SearchableSelect>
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
                                <option key={country.code} value={country.name}>{country.name}</option>
                            ))}
                        </SearchableSelect>
                    </div>
                    <div>
                        <label className="admin-label">City</label>
                        <input maxLength={MAX_CITY_LENGTH} value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} className="admin-input" placeholder="Bujumbura" />
                    </div>
                    <div>
                        <label className="admin-label">Phone</label>
                        <input
                            value={form.phone}
                            onChange={(event) => setForm({ ...form, phone: formatPhoneInput(event.target.value) })}
                            className="admin-input"
                            placeholder={PHONE_PLACEHOLDER}
                            inputMode="tel"
                            autoComplete="tel"
                            maxLength={MAX_PHONE_LENGTH}
                            pattern={PHONE_PATTERN}
                            title={`Format: ${PHONE_PLACEHOLDER}`}
                        />
                    </div>
                    <div>
                        <label className="admin-label">Level</label>
                        <SearchableSelect
                            value={form.surahNumber}
                            aria-label="Level"
                            onChange={(event) => {
                                const value = event.target.value;
                                setForm({ ...form, surahNumber: value, surahName: surahNameFor(value) });
                            }}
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
                    <div>
                        <label className="admin-label">Status</label>
                        <SearchableSelect value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="admin-input">
                            <option value="APPROVED">Approved</option>
                            <option value="PENDING">Pending</option>
                            <option value="REJECTED">Rejected</option>
                        </SearchableSelect>
                    </div>
                </div>
                <button type="submit" disabled={busy !== ''} className="btn-gold mt-5 px-5 py-2.5 text-sm flex items-center gap-2">
                    {busy === 'create' ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />} Add participant
                </button>
            </form>

            {error && <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">{error}</p>}

            <ListToolbar
                search={search}
                onSearchChange={setSearch}
                placeholder="Search by name, identifier or code…"
                count={total}
                countLabel="participant"
            >
                <SearchableSelect value={groupId} onChange={(event) => setGroupId(event.target.value)} className="admin-input w-48">
                    <option value="">All groups</option>
                    {groups.map((group: any) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </SearchableSelect>
                <SearchableSelect value={status} onChange={(event) => setStatus(event.target.value)} className="admin-input w-40">
                    <option value="">All statuses</option>
                    <option value="PENDING">Pending</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                </SearchableSelect>
                <SearchableSelect value={judged} onChange={(event) => setJudged(event.target.value)} className="admin-input w-40">
                    <option value="">Judged or not</option>
                    <option value="true">Judged</option>
                    <option value="false">Not judged</option>
                </SearchableSelect>
                <span className="text-[10px] font-bold uppercase tracking-widest text-turquoise-600">
                    {summary.judged} judged · {summary.approved} approved
                </span>
                <button
                    type="button"
                    onClick={exportExcel}
                    disabled={exporting !== ''}
                    title="Export the filtered participants to Excel"
                    className="flex items-center gap-1.5 rounded-lg border border-gold-500/30 px-3 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40"
                >
                    {exporting === 'excel' ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />} Excel
                </button>
                <button
                    type="button"
                    onClick={exportPdf}
                    disabled={exporting !== ''}
                    title="Export the filtered participants to PDF"
                    className="flex items-center gap-1.5 rounded-lg border border-gold-500/30 px-3 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40"
                >
                    {exporting === 'pdf' ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} PDF
                </button>
            </ListToolbar>

            {loading ? (
                <div className="glass-card p-12 flex justify-center"><Loader2 className="animate-spin text-gold-500" size={28} /></div>
            ) : participants.length === 0 ? (
                <div className="glass-card p-12 text-center text-turquoise-600">No participants match these filters.</div>
            ) : (
                <div className="space-y-3">
                    {participants.map((participant) => {
                        const photoUrl = participantPhotoUrl(participant.id, participant.photoKey, participant.photoUpdatedAt);
                        return (
                        <div key={participant.id} className="glass-card p-4 md:p-5">
                            <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                                <ParticipantAvatar src={photoUrl} name={participant.name} size="md" />
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <h3 className="text-white font-black text-lg">{participant.name}</h3>
                                        {participant.identifier && <span className="text-xs text-turquoise-500">#{participant.identifier}</span>}
                                        <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-full ${
                                            participant.status === 'APPROVED'
                                                ? 'bg-emerald-500/10 text-emerald-300'
                                                : participant.status === 'PENDING'
                                                  ? 'bg-gold-500/10 text-gold-300'
                                                  : 'bg-red-500/10 text-red-300'
                                        }`}>{participant.status}</span>
                                        {participant.judged && (
                                            <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-300">
                                                Judged
                                            </span>
                                        )}
                                        {participant.source === 'PUBLIC_FORM' && <span className="text-[9px] text-turquoise-500 uppercase tracking-widest">Public form</span>}
                                    </div>
                                    <p className="text-xs text-turquoise-400/70 mt-1">
                                        {participant.group?.name || 'Unassigned'} · Code {participant.registrationCode}
                                        {participant.surahName || participant.surahNumber
                                            ? ` · Level ${participant.surahName || `#${participant.surahNumber}`}`
                                            : ''}
                                        {participant.birthday ? ` · Born ${participant.birthday}` : ''}
                                        {participant.city || participant.country ? ` · ${[participant.city, participant.country].filter(Boolean).join(', ')}` : ''}
                                        {participant.phone ? ` · ${participant.phone}` : ''}
                                    </p>
                                    {participant.judgeScores?.length > 0 && (
                                        <div className="flex flex-wrap gap-2 mt-2">
                                            {participant.judgeScores.map((score: any) => (
                                                <span key={score.id} className="text-[10px] px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-turquoise-300">
                                                    {score.judge?.displayName || score.judge?.username}: <strong className="text-white">{score.points}</strong>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center gap-4">
                                    <div className="text-right">
                                        <p className="text-2xl font-black text-white">{participant.average !== null ? participant.average : '—'}</p>
                                        <p className="text-[9px] uppercase tracking-widest text-turquoise-500 font-bold">
                                            {participant.submittedCount}/{participant.judgeCount} judges
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        {participant.status === 'PENDING' && (
                                            <>
                                                <button onClick={() => quickStatus(participant, 'APPROVED')} disabled={busy !== ''} title="Approve" className="p-2 text-emerald-300 hover:text-emerald-200 disabled:opacity-40"><UserCheck size={17} /></button>
                                                <button onClick={() => quickStatus(participant, 'REJECTED')} disabled={busy !== ''} title="Reject" className="p-2 text-red-300 hover:text-red-200 disabled:opacity-40"><UserX size={17} /></button>
                                            </>
                                        )}
                                        {participant.status === 'REJECTED' && (
                                            <button onClick={() => quickStatus(participant, 'APPROVED')} disabled={busy !== ''} title="Approve" className="p-2 text-emerald-300 hover:text-emerald-200 disabled:opacity-40"><Check size={17} /></button>
                                        )}
                                        <button
                                            onClick={() => toggleJudged(participant)}
                                            disabled={busy !== ''}
                                            title={participant.judged ? 'Reopen (mark not judged)' : 'Mark as judged'}
                                            className={`p-2 disabled:opacity-40 ${participant.judged ? 'text-gold-300 hover:text-gold-200' : 'text-emerald-300 hover:text-emerald-200'}`}
                                        >
                                            {busy === `judged-${participant.id}` ? (
                                                <Loader2 size={17} className="animate-spin" />
                                            ) : participant.judged ? (
                                                <RotateCcw size={17} />
                                            ) : (
                                                <CheckCircle2 size={17} />
                                            )}
                                        </button>
                                        <button onClick={() => startEdit(participant)} title="Edit" className="p-2 text-turquoise-400 hover:text-white"><Edit3 size={17} /></button>
                                        {photoUrl && (
                                            <a
                                                href={participantPhotoDownloadUrl(photoUrl)}
                                                title="Download passport photo"
                                                className="p-2 text-turquoise-400 hover:text-white"
                                            >
                                                <Download size={17} />
                                            </a>
                                        )}
                                        <button onClick={() => remove(participant)} disabled={busy !== ''} title="Delete" className="p-2 text-red-400/70 hover:text-red-300 disabled:opacity-40"><Trash2 size={17} /></button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        );
                    })}
                    <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
                </div>
            )}

            {editing && (
                <div className="fixed inset-0 z-50 bg-turquoise-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <form onSubmit={saveEdit} className="glass-card p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between mb-5">
                            <h2 className="text-xl font-black text-white">Edit {editing.name}</h2>
                            <button type="button" onClick={() => setEditing(null)} className="text-turquoise-400 hover:text-white"><X size={20} /></button>
                        </div>
                        <div className="mb-5 max-w-md">
                            <ParticipantPhotoInput
                                photo={editPhoto}
                                existingUrl={removeEditPhoto ? null : participantPhotoUrl(editing.id, editing.photoKey, editing.photoUpdatedAt)}
                                onPhotoChange={(dataUrl) => {
                                    setEditPhoto(dataUrl);
                                    setRemoveEditPhoto(false);
                                }}
                                onRemove={() => {
                                    setEditPhoto('');
                                    setRemoveEditPhoto(true);
                                }}
                                disabled={busy !== ''}
                            />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="md:col-span-2">
                                <label className="admin-label">Full name</label>
                                <input maxLength={MAX_NAME_LENGTH} value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} className="admin-input" required />
                            </div>
                            <div>
                                <label className="admin-label">Identifier</label>
                                <input maxLength={MAX_IDENTIFIER_LENGTH} value={editForm.identifier} onChange={(event) => setEditForm({ ...editForm, identifier: event.target.value })} className="admin-input" />
                            </div>
                            <div>
                                <label className="admin-label">Birthday</label>
                                <input
                                    value={editForm.birthday}
                                    onChange={(event) =>
                                        setEditForm({ ...editForm, birthday: formatBirthdayInput(event.target.value) })
                                    }
                                    className="admin-input"
                                    placeholder="DD/MM/YYYY"
                                    inputMode="numeric"
                                    pattern="\d{2}/\d{2}/\d{4}"
                                    title="Format: DD/MM/YYYY"
                                    maxLength={10}
                                />
                            </div>
                            <div>
                                <label className="admin-label">Country</label>
                                <SearchableSelect
                                    value={editForm.country}
                                    onChange={(event) => setEditForm({ ...editForm, country: event.target.value })}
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
                                <label className="admin-label">City</label>
                                <input maxLength={MAX_CITY_LENGTH} value={editForm.city} onChange={(event) => setEditForm({ ...editForm, city: event.target.value })} className="admin-input" placeholder="Bujumbura" />
                            </div>
                            <div>
                                <label className="admin-label">Phone</label>
                                <input
                                    value={editForm.phone}
                                    onChange={(event) => setEditForm({ ...editForm, phone: formatPhoneInput(event.target.value) })}
                                    className="admin-input"
                                    placeholder={PHONE_PLACEHOLDER}
                                    inputMode="tel"
                                    autoComplete="tel"
                                    maxLength={MAX_PHONE_LENGTH}
                                    pattern={PHONE_PATTERN}
                                    title={`Format: ${PHONE_PLACEHOLDER}`}
                                />
                            </div>
                            <div>
                                <label className="admin-label">Group</label>
                                <SearchableSelect value={editForm.groupId} onChange={(event) => setEditForm({ ...editForm, groupId: event.target.value })} className="admin-input">
                                    <option value="">Unassigned</option>
                                    {groups.map((group: any) => <option key={group.id} value={group.id}>{group.name}</option>)}
                                </SearchableSelect>
                            </div>
                            <div>
                                <label className="admin-label">Level</label>
                                <SearchableSelect
                                    value={editForm.surahNumber}
                                    aria-label="Level"
                                    onChange={(event) => {
                                        const value = event.target.value;
                                        setEditForm({ ...editForm, surahNumber: value, surahName: surahNameFor(value) });
                                    }}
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
                            <div>
                                <label className="admin-label">Status</label>
                                <SearchableSelect value={editForm.status} onChange={(event) => setEditForm({ ...editForm, status: event.target.value })} className="admin-input">
                                    <option value="APPROVED">Approved</option>
                                    <option value="PENDING">Pending</option>
                                    <option value="REJECTED">Rejected</option>
                                </SearchableSelect>
                            </div>
                        </div>
                        <div className="flex gap-3 mt-6">
                            <button type="submit" disabled={busy !== ''} className="btn-gold flex-1 py-2.5 text-sm flex items-center justify-center gap-2">
                                {busy === 'edit' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save participant
                            </button>
                            <button type="button" onClick={() => setEditing(null)} className="btn-turquoise flex-1 py-2.5 text-sm">Cancel</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
