'use client';

import SearchableSelect from '@/components/SearchableSelect';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, FileSpreadsheet, FileText, Layers, Loader2, Lock, Plus, Save, Trash2, X } from 'lucide-react';
import { del, errorMessage, post, put } from '@/lib/client-api';
import { loadIconDataUrl, slugify } from '@/lib/export-client';
import ListToolbar from '@/components/admin/ListToolbar';

type Surah = { surahName: string; surahNameArabic: string; totalAyah: number };

const emptyForm = {
    number: 1,
    surah: '',
    surahArabic: '',
    surahNumber: 1,
    startAyah: 1,
    endAyah: 7,
    difficulty: 'medium',
};

export default function QuestionsTab({
    competition,
    onChanged,
}: {
    competition: any;
    onChanged?: () => Promise<void> | void;
}) {
    const groups = useMemo(() => competition.groups || [], [competition.groups]);
    const [groupId, setGroupId] = useState(groups[0]?.id || '');
    const [questions, setQuestions] = useState<any[]>([]);
    const [surahs, setSurahs] = useState<Surah[]>([]);
    const [surahLoading, setSurahLoading] = useState(true);
    const [form, setForm] = useState({ ...emptyForm });
    const [editing, setEditing] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [batchFilter, setBatchFilter] = useState('');
    const [exporting, setExporting] = useState<'' | 'excel' | 'pdf'>('');

    useEffect(() => {
        if (!groupId && groups[0]?.id) setGroupId(groups[0].id);
    }, [groupId, groups]);

    useEffect(() => {
        setSearch('');
        setBatchFilter('');
    }, [groupId]);

    useEffect(() => {
        fetch('https://quranapi.pages.dev/api/surah.json')
            .then((res) => (res.ok ? res.json() : []))
            .then((data: Surah[]) => {
                if (Array.isArray(data) && data.length > 0) {
                    setSurahs(data);
                    const first = data[0];
                    setForm((prev) => ({
                        ...prev,
                        surahNumber: 1,
                        surah: first.surahName,
                        surahArabic: first.surahNameArabic,
                        startAyah: 1,
                        endAyah: first.totalAyah,
                    }));
                }
            })
            .catch(() => undefined)
            .finally(() => setSurahLoading(false));
    }, []);

    const fetchQuestions = useCallback(async () => {
        if (!groupId) {
            setQuestions([]);
            return;
        }
        setLoading(true);
        try {
            const data = await fetch(`/api/admin/questions?competitionId=${competition.id}&groupId=${groupId}`, {
                credentials: 'same-origin',
            }).then(async (res) => {
                const payload = await res.json();
                if (!res.ok) throw new Error(payload.error || 'Unable to load questions');
                return payload as any[];
            });
            setQuestions(data);
            setError('');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [competition.id, groupId]);

    useEffect(() => {
        fetchQuestions();
    }, [fetchQuestions]);

    const maxAyah = useMemo(() => {
        if (surahs.length === 0) return 286;
        return surahs[form.surahNumber - 1]?.totalAyah || 286;
    }, [surahs, form.surahNumber]);

    const selectSurah = (surahNumber: number) => {
        if (surahs.length === 0) {
            setForm((prev) => ({ ...prev, surahNumber }));
            return;
        }
        const surah = surahs[surahNumber - 1];
        setForm((prev) => ({
            ...prev,
            surahNumber,
            surah: surah.surahName,
            surahArabic: surah.surahNameArabic,
            startAyah: 1,
            endAyah: surah.totalAyah,
        }));
    };

    const create = async (keepBatch: boolean) => {
        if (!groupId) {
            setError('Create a group first');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await post('/api/admin/questions', {
                competitionId: competition.id,
                groupId,
                ...form,
            });
            if (!keepBatch) {
                setForm((prev) => ({
                    ...emptyForm,
                    number: prev.number + 1,
                    surah: prev.surah,
                    surahArabic: prev.surahArabic,
                    surahNumber: prev.surahNumber,
                    startAyah: prev.startAyah,
                    endAyah: prev.endAyah,
                }));
            }
            await fetchQuestions();
            await onChanged?.();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const saveEdit = async () => {
        if (!editing) return;
        setBusy(true);
        setError('');
        try {
            await put('/api/admin/questions', { ...editing, groupId: editing.groupId || groupId });
            setEditing(null);
            await fetchQuestions();
            await onChanged?.();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const remove = async (id: string) => {
        if (!window.confirm('Delete this question?')) return;
        setError('');
        try {
            await del(`/api/admin/questions?id=${id}`);
            await fetchQuestions();
            await onChanged?.();
        } catch (err) {
            setError(errorMessage(err));
        }
    };

    const batchNumbers = useMemo(
        () => Array.from(new Set(questions.map((question) => question.number))).sort((a, b) => a - b),
        [questions],
    );
    const usedBatchNumbers = useMemo(
        () => new Set<number>(questions.filter((question) => question.isUsed).map((question) => question.number)),
        [questions],
    );
    const isQuestionLocked = (question: any) => question.isUsed || usedBatchNumbers.has(question.number);
    const addToBatchDisabled = usedBatchNumbers.has(form.number);

    const filteredQuestions = useMemo(() => {
        const query = search.trim().toLowerCase();
        return questions.filter((question) => {
            if (batchFilter && question.number !== Number(batchFilter)) return false;
            if (!query) return true;
            return (
                question.surah.toLowerCase().includes(query) ||
                (question.surahArabic ?? '').toLowerCase().includes(query)
            );
        });
    }, [questions, search, batchFilter]);

    const batches = useMemo(() => {
        const map = new Map<number, any[]>();
        for (const question of filteredQuestions) {
            if (!map.has(question.number)) map.set(question.number, []);
            map.get(question.number)!.push(question);
        }
        return Array.from(map.entries()).sort(([a], [b]) => a - b);
    }, [filteredQuestions]);

    const exportBatches = useMemo(() => {
        const map = new Map<number, any[]>();
        for (const question of questions) {
            if (!map.has(question.number)) map.set(question.number, []);
            map.get(question.number)!.push(question);
        }
        return Array.from(map.entries())
            .sort(([left], [right]) => left - right)
            .map(([batchNumber, items]) => ({
                batchNumber,
                items: [...items].sort(
                    (left, right) =>
                        left.surahNumber - right.surahNumber ||
                        (left.startAyah ?? 0) - (right.startAyah ?? 0),
                ),
            }));
    }, [questions]);

    const selectedGroupName = groups.find((group: any) => group.id === groupId)?.name || 'Group';
    const organizationName = competition.organization?.name || 'Organization';

    const exportExcel = async () => {
        if (exportBatches.length === 0) {
            setError('No questions to export in this group.');
            return;
        }
        setExporting('excel');
        setError('');
        try {
            const XLSX = await import('xlsx-js-style');
            const rows: (string | number)[][] = [
                [organizationName],
                [`Questions backup — ${selectedGroupName}`],
                [`Generated ${new Date().toLocaleString()}`],
                [],
            ];
            const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [
                { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
                { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
                { s: { r: 2, c: 0 }, e: { r: 2, c: 6 } },
            ];
            const headerRow = rows.length;
            rows.push(['Batch', 'Surah', 'Surah #', 'Start ayah', 'End ayah', 'Difficulty', 'Status']);

            const blocks: { headerRow: number; firstRow: number; lastRow: number }[] = [];
            for (const batch of exportBatches) {
                const blockHeaderRow = rows.length;
                rows.push([`Batch #${batch.batchNumber} — ${batch.items.length} question${batch.items.length === 1 ? '' : 's'}`, '', '', '', '', '', '']);
                merges.push({ s: { r: blockHeaderRow, c: 0 }, e: { r: blockHeaderRow, c: 6 } });
                const firstRow = rows.length;
                for (const question of batch.items) {
                    rows.push([
                        batch.batchNumber,
                        question.surah,
                        question.surahNumber,
                        question.startAyah ?? '',
                        question.endAyah ?? '',
                        question.difficulty,
                        question.isUsed ? 'Used' : 'Available',
                    ]);
                }
                blocks.push({ headerRow: blockHeaderRow, firstRow, lastRow: rows.length - 1 });
                rows.push([]);
            }

            const sheet = XLSX.utils.aoa_to_sheet(rows);
            sheet['!cols'] = [
                { wch: 10 },
                { wch: 28 },
                { wch: 9 },
                { wch: 10 },
                { wch: 10 },
                { wch: 11 },
                { wch: 12 },
            ];
            sheet['!merges'] = merges as never;

            const border = {
                top: { style: 'thin', color: { rgb: '94A3B8' } },
                bottom: { style: 'thin', color: { rgb: '94A3B8' } },
                left: { style: 'thin', color: { rgb: '94A3B8' } },
                right: { style: 'thin', color: { rgb: '94A3B8' } },
            };
            const ensureCell = (row: number, column: number) => {
                const address = XLSX.utils.encode_cell({ r: row, c: column });
                if (!sheet[address]) sheet[address] = { t: 's', v: '' };
                return sheet[address];
            };

            for (let column = 0; column <= 6; column += 1) {
                ensureCell(headerRow, column).s = {
                    font: { bold: true, color: { rgb: 'FFFFFF' } },
                    fill: { fgColor: { rgb: '0D9488' } },
                    border,
                    alignment: { vertical: 'center' },
                };
            }

            for (const block of blocks) {
                for (let row = block.headerRow; row <= block.lastRow; row += 1) {
                    for (let column = 0; column <= 6; column += 1) {
                        const cell = ensureCell(row, column);
                        cell.s = {
                            border,
                            ...(row === block.headerRow
                                ? {
                                      font: { bold: true, color: { rgb: '92400E' } },
                                      fill: { fgColor: { rgb: 'FEF3C7' } },
                                  }
                                : {}),
                        };
                    }
                }
            }

            const book = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(book, sheet, 'Questions');
            XLSX.writeFile(book, `questions-${slugify(selectedGroupName)}.xlsx`);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setExporting('');
        }
    };

    const exportPdf = async () => {
        if (exportBatches.length === 0) {
            setError('No questions to export in this group.');
            return;
        }
        setExporting('pdf');
        setError('');
        try {
            const { jsPDF } = await import('jspdf');
            const icon = await loadIconDataUrl().catch(() => null);
            const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            const margin = 36;
            const gapX = 14;
            const gapY = 8;
            const columnWidth = (pageWidth - margin * 2 - gapX) / 2;
            const rowsPerPage = 5;
            const batchesPerPage = rowsPerPage * 2;
            const contentTop = 108;
            const footerLineY = pageHeight - 36;
            const blockHeight = (footerLineY - 10 - contentTop - (rowsPerPage - 1) * gapY) / rowsPerPage;
            const generated = new Date().toLocaleString();

            const drawHeader = () => {
                if (icon) doc.addImage(icon, 'PNG', margin, 24, 30, 30);
                const textX = margin + (icon ? 38 : 0);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(12);
                doc.setTextColor(15, 70, 65);
                doc.text(organizationName, textX, 42);
                doc.setFontSize(16);
                doc.setTextColor(20, 30, 30);
                doc.text('Questions backup', margin, 76);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                doc.setTextColor(110, 120, 120);
                doc.text(
                    `${selectedGroupName} · ${exportBatches.length} batch${exportBatches.length === 1 ? '' : 'es'} · generated ${generated}`,
                    margin,
                    92,
                );
                doc.setDrawColor(210, 230, 226);
                doc.setLineWidth(0.6);
                doc.line(margin, 100, pageWidth - margin, 100);
            };

            const drawBatch = (batch: (typeof exportBatches)[number], slot: number) => {
                const x = margin + (slot % 2) * (columnWidth + gapX);
                const y = contentTop + Math.floor(slot / 2) * (blockHeight + gapY);

                doc.setLineWidth(0.7);
                doc.setDrawColor(190, 210, 206);
                doc.setFillColor(255, 247, 230);
                doc.roundedRect(x, y, columnWidth, 26, 5, 5, 'F');
                doc.roundedRect(x, y, columnWidth, blockHeight, 5, 5, 'S');

                doc.setFont('helvetica', 'bold');
                doc.setFontSize(12);
                doc.setTextColor(120, 80, 10);
                doc.text(`Batch #${batch.batchNumber}`, x + 8, y + 17);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(9);
                doc.setTextColor(120, 130, 130);
                doc.text(
                    `${batch.items.length} question${batch.items.length === 1 ? '' : 's'}`,
                    x + columnWidth - 8,
                    y + 17,
                    { align: 'right' },
                );
                doc.setDrawColor(235, 240, 238);
                doc.setLineWidth(0.6);
                doc.line(x, y + 26, x + columnWidth, y + 26);

                let lineY = y + 41;
                const lineHeight = 14;
                const bottom = y + blockHeight - 8;
                let printed = 0;
                for (const question of batch.items) {
                    const range =
                        question.startAyah && question.endAyah
                            ? `${question.startAyah}–${question.endAyah}`
                            : question.startAyah
                              ? `from ${question.startAyah}`
                              : 'full surah';
                    const reference = `${question.surah} · ${range} · ${question.difficulty}`;
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(10.5);
                    doc.setTextColor(40, 55, 52);
                    const lines = doc.splitTextToSize(reference, columnWidth - 16) as string[];
                    if (lineY + lines.length * lineHeight > bottom) {
                        doc.setFontSize(9);
                        doc.setTextColor(180, 120, 20);
                        doc.text(`+${batch.items.length - printed} more (see Excel export)`, x + 8, lineY + 3);
                        break;
                    }
                    doc.text(lines, x + 8, lineY);
                    lineY += lines.length * lineHeight + 4;
                    printed += 1;
                }
            };

            exportBatches.forEach((batch, index) => {
                const slot = index % batchesPerPage;
                if (slot === 0) {
                    if (index > 0) doc.addPage();
                    drawHeader();
                }
                drawBatch(batch, slot);
            });

            const pageCount = doc.getNumberOfPages();
            for (let page = 1; page <= pageCount; page += 1) {
                doc.setPage(page);
                doc.setDrawColor(210, 230, 226);
                doc.setLineWidth(0.6);
                doc.line(margin, pageHeight - 34, pageWidth - margin, pageHeight - 34);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                doc.setTextColor(110, 120, 120);
                doc.text('OpenMusabaqa', margin, pageHeight - 20);
                doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 20, { align: 'right' });
            }

            doc.save(`questions-${slugify(selectedGroupName)}.pdf`);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setExporting('');
        }
    };

    const manualSurah = surahs.length === 0 && !surahLoading;

    return (
        <div className="space-y-6 animate-slide-up">
            <div className="glass-card p-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
                    <div>
                        <h2 className="text-xl font-black text-white uppercase tracking-tight">Questions & batches</h2>
                        <p className="text-turquoise-500 text-xs mt-1">Questions sharing a batch number are shown together to judges.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={exportExcel}
                            disabled={exporting !== '' || questions.length === 0}
                            title="Export all batches in this group to Excel"
                            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-40"
                        >
                            {exporting === 'excel' ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />} Excel
                        </button>
                        <button
                            onClick={exportPdf}
                            disabled={exporting !== '' || questions.length === 0}
                            title="Export all batches in this group to PDF"
                            className="flex items-center gap-1.5 rounded-lg border border-gold-500/30 px-3 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40"
                        >
                            {exporting === 'pdf' ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} PDF
                        </button>
                        <span className="text-[10px] text-turquoise-500 font-bold uppercase tracking-widest">Group</span>
                        <SearchableSelect value={groupId} onChange={(event) => setGroupId(event.target.value)} className="admin-input w-56">
                            {groups.length === 0 && <option value="">No groups</option>}
                            {groups.map((group: any) => <option key={group.id} value={group.id}>{group.name}</option>)}
                        </SearchableSelect>
                    </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                    <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="admin-label">Batch number</label>
                            <input type="number" min={1} value={form.number} onChange={(event) => setForm({ ...form, number: Number(event.target.value) })} className="admin-input" />
                        </div>
                        <div>
                            <label className="admin-label">Difficulty</label>
                            <SearchableSelect value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: event.target.value })} className="admin-input">
                                <option value="easy">Easy</option>
                                <option value="medium">Medium</option>
                                <option value="hard">Hard</option>
                            </SearchableSelect>
                        </div>
                        <div className="md:col-span-2">
                            <label className="admin-label">Surah</label>
                            {surahLoading ? (
                                <div className="flex items-center gap-2 text-turquoise-500 text-sm py-3"><Loader2 size={15} className="animate-spin" /> Loading surah list…</div>
                            ) : manualSurah ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <input value={form.surah} onChange={(event) => setForm({ ...form, surah: event.target.value })} className="admin-input" placeholder="Surah name (English)" />
                                    <input value={form.surahArabic} onChange={(event) => setForm({ ...form, surahArabic: event.target.value })} className="admin-input font-arabic" placeholder="اسم السورة" />
                                    <input type="number" min={1} max={114} value={form.surahNumber} onChange={(event) => setForm({ ...form, surahNumber: Number(event.target.value) })} className="admin-input" placeholder="Surah number" />
                                </div>
                            ) : (
                                <SearchableSelect value={form.surahNumber} onChange={(event) => selectSurah(Number(event.target.value))} className="admin-input">
                                    {surahs.map((surah, index) => (
                                        <option key={index} value={index + 1}>{index + 1}. {surah.surahName} — {surah.surahNameArabic}</option>
                                    ))}
                                </SearchableSelect>
                            )}
                        </div>
                        <div>
                            <label className="admin-label">Start ayah</label>
                            <input type="number" min={1} max={maxAyah} value={form.startAyah} onChange={(event) => setForm({ ...form, startAyah: Number(event.target.value) })} className="admin-input" />
                        </div>
                        <div>
                            <label className="admin-label">End ayah</label>
                            <input type="number" min={form.startAyah} max={maxAyah} value={form.endAyah} onChange={(event) => setForm({ ...form, endAyah: Number(event.target.value) })} className="admin-input" />
                        </div>
                    </div>

                    <div className="rounded-2xl bg-gold-500/5 border border-gold-500/20 p-5 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center gap-2 text-gold-400 font-bold text-sm mb-3"><Layers size={17} /> Batch #{form.number}</div>
                            {addToBatchDisabled ? (
                                <p className="text-amber-300 text-xs leading-relaxed flex items-start gap-2">
                                    <Lock size={13} className="mt-0.5 shrink-0" /> Batch #{form.number} has already been used and can no longer be changed. Use “Add &amp; next” to start a new batch.
                                </p>
                            ) : (
                                <p className="text-turquoise-400 text-xs leading-relaxed">Use “Add to batch” to append another question to batch #{form.number}, or “Add & next” to save and advance.</p>
                            )}
                        </div>
                        <div className="space-y-2 mt-5">
                            <button onClick={() => create(true)} disabled={busy || addToBatchDisabled} className="w-full py-2.5 rounded-xl bg-turquoise-500/20 border border-turquoise-500/30 text-turquoise-200 font-bold text-sm hover:bg-turquoise-500/30 transition-all flex items-center justify-center gap-2 disabled:opacity-40">
                                <Plus size={15} /> Add to batch #{form.number}
                            </button>
                            <button onClick={() => create(false)} disabled={busy} className="btn-gold w-full py-2.5 text-sm flex items-center justify-center gap-2">
                                {busy ? <Loader2 className="animate-spin" size={15} /> : <Plus size={15} />} Add &amp; next batch
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {error && <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">{error}</p>}

            <ListToolbar
                search={search}
                onSearchChange={setSearch}
                placeholder="Search by surah name…"
                count={batches.length}
                countLabel="batch"
            >
                <SearchableSelect value={batchFilter} onChange={(event) => setBatchFilter(event.target.value)} className="admin-input w-44">
                    <option value="">All batches</option>
                    {batchNumbers.map((number) => (
                        <option key={number} value={number}>Batch #{number}</option>
                    ))}
                </SearchableSelect>
            </ListToolbar>

            {loading ? (
                <div className="glass-card p-12 flex justify-center"><Loader2 className="animate-spin text-gold-500" size={28} /></div>
            ) : batches.length === 0 ? (
                <div className="glass-card p-12 text-center text-turquoise-600">
                    {questions.length === 0 ? 'No questions in this group yet.' : 'No questions match this search.'}
                </div>
            ) : (
                <div className="space-y-4">
                    {batches.map(([batchNumber, items]) => (
                        <div key={batchNumber} className="glass-card overflow-hidden">
                            <div className="px-5 py-4 bg-gold-500/5 border-b border-white/10 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <span className="w-11 h-11 rounded-xl bg-gold-500/20 border border-gold-500/30 flex items-center justify-center text-lg font-black text-gold-400">#{batchNumber}</span>
                                    <div>
                                        <p className="text-white font-bold text-sm">Batch {batchNumber}</p>
                                        <p className="text-turquoise-500 text-[10px] uppercase tracking-widest">{items.length} question{items.length > 1 ? 's' : ''}</p>
                                    </div>
                                </div>
                                <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full ${items.some((item) => item.isUsed) ? 'bg-red-500/10 text-red-300' : 'bg-emerald-500/10 text-emerald-300'}`}>
                                    {items.some((item) => item.isUsed) ? 'Used' : 'Available'}
                                </span>
                            </div>
                            <div className="divide-y divide-white/5">
                                {items.map((question) => {
                                    const locked = isQuestionLocked(question);
                                    return (
                                    <div key={question.id} className="px-5 py-4">
                                        {editing?.id === question.id && !locked ? (
                                            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                                <div className="md:col-span-1">
                                                    <label className="admin-label">Batch</label>
                                                    <input type="number" value={editing.number} onChange={(event) => setEditing({ ...editing, number: Number(event.target.value) })} className="admin-input py-2" />
                                                </div>
                                                <div className="md:col-span-4">
                                                    <label className="admin-label">Surah</label>
                                                    <input value={editing.surah} onChange={(event) => setEditing({ ...editing, surah: event.target.value })} className="admin-input py-2" />
                                                </div>
                                                <div className="md:col-span-2">
                                                    <label className="admin-label">Surah #</label>
                                                    <input type="number" value={editing.surahNumber} onChange={(event) => setEditing({ ...editing, surahNumber: Number(event.target.value) })} className="admin-input py-2" />
                                                </div>
                                                <div className="md:col-span-2">
                                                    <label className="admin-label">Ayahs</label>
                                                    <div className="flex gap-2">
                                                        <input type="number" value={editing.startAyah ?? ''} onChange={(event) => setEditing({ ...editing, startAyah: Number(event.target.value) })} className="admin-input py-2" />
                                                        <input type="number" value={editing.endAyah ?? ''} onChange={(event) => setEditing({ ...editing, endAyah: Number(event.target.value) })} className="admin-input py-2" />
                                                    </div>
                                                </div>
                                                <div className="md:col-span-1">
                                                    <label className="admin-label">Level</label>
                                                    <SearchableSelect value={editing.difficulty} onChange={(event) => setEditing({ ...editing, difficulty: event.target.value })} className="admin-input py-2">
                                                        <option value="easy">Easy</option>
                                                        <option value="medium">Medium</option>
                                                        <option value="hard">Hard</option>
                                                    </SearchableSelect>
                                                </div>
                                                <div className="md:col-span-2 flex gap-2 justify-end">
                                                    <button onClick={saveEdit} disabled={busy} className="text-gold-400 hover:text-gold-300 p-2"><Save size={17} /></button>
                                                    <button onClick={() => setEditing(null)} className="text-turquoise-400 hover:text-white p-2"><X size={17} /></button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between gap-4">
                                                <div>
                                                    <div className="flex items-center gap-3 flex-wrap">
                                                        <h3 className="text-white font-bold">{question.surah}</h3>
                                                        <span className="font-arabic text-gold-400">{question.surahArabic}</span>
                                                        <span className="text-[10px] uppercase tracking-widest text-turquoise-500 font-bold">{question.difficulty}</span>
                                                    </div>
                                                    <p className="text-xs text-turquoise-500 mt-1">Ayah {question.startAyah ?? '?'}–{question.endAyah ?? '?'}</p>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    {locked ? (
                                                        <span className="flex items-center gap-1.5 rounded-full border border-red-500/20 bg-red-500/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest text-red-300" title="Used batches can no longer be edited or deleted">
                                                            <Lock size={11} /> Locked
                                                        </span>
                                                    ) : (
                                                        <>
                                                            <button onClick={() => setEditing({ ...question })} className="text-turquoise-500 hover:text-white p-2"><Edit3 size={16} /></button>
                                                            <button onClick={() => remove(question.id)} className="text-red-400/70 hover:text-red-300 p-2"><Trash2 size={16} /></button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
