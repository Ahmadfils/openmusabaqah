'use client';

import { useId } from 'react';
import { Calculator, Loader2, RotateCcw, Save } from 'lucide-react';
import { criterionCap, scoreStep } from '@/lib/scoring';

export type ScoreCriterion = { key: string; label: string; max: number; weight: number };

const round2 = (value: number) => Math.round(value * 100) / 100;

export default function ScoreControl({
    criteria,
    pointsMode,
    values,
    notes,
    busy,
    disabled = false,
    disabledHint = 'Select a participant and a batch to enter a score.',
    submitLabel = 'Submit score',
    onValueChange,
    onNotesChange,
    onSubmit,
    onClear,
}: {
    criteria: ScoreCriterion[];
    pointsMode: 'FIXED' | 'PERCENT';
    values: Record<string, string>;
    notes: string;
    busy: boolean;
    disabled?: boolean;
    disabledHint?: string;
    submitLabel?: string;
    onValueChange: (key: string, value: string) => void;
    onNotesChange: (value: string) => void;
    onSubmit: () => void;
    onClear: () => void;
}) {
    const weightSum = criteria.reduce((sum, criterion) => sum + criterion.weight, 0);
    const notesId = useId();
    const rows = criteria.map((criterion) => {
        const cap = criterionCap(criterion, pointsMode);
        const raw = values[criterion.key];
        const parsed = raw === '' || raw === undefined ? NaN : Number(raw);
        const value = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), cap) : cap;
        const share = pointsMode === 'PERCENT' ? (weightSum > 0 ? criterion.weight / weightSum : 1 / (criteria.length || 1)) : 1;
        return { ...criterion, cap, value: round2(value), awarded: value * share };
    });
    const total = round2(rows.reduce((sum, row) => sum + row.awarded, 0));
    const maxPoints = pointsMode === 'PERCENT' ? 100 : criteria.reduce((sum, criterion) => sum + criterion.max, 0);
    const previewPercent = maxPoints > 0 ? Math.round((total / maxPoints) * 100) : 0;

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                if (!disabled) onSubmit();
            }}
            className="space-y-2"
        >
            <div className="overflow-hidden rounded-xl border border-white/10">
                <table className="w-full table-fixed border-collapse">
                    <thead>
                        <tr className="border-b border-white/10 bg-white/5">
                            <th className="px-1.5 py-1.5 text-left text-[9px] font-bold uppercase tracking-widest text-turquoise-500">
                                Criterion
                            </th>
                            <th className="w-[160px] px-1.5 py-1.5 text-center text-[9px] font-bold uppercase tracking-widest text-turquoise-500">
                                Score
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {rows.map((row) => (
                            <tr key={row.key} className="transition-colors hover:bg-white/5">
                                <td className="px-1.5 py-1.5 align-middle">
                                    <p className="text-[11px] font-semibold leading-tight text-white">{row.label}</p>
                                    {pointsMode === 'PERCENT' && (
                                        <p className="text-[8px] uppercase tracking-widest text-turquoise-500">weight {row.weight}</p>
                                    )}
                                </td>
                                <td className="px-1.5 py-1.5 align-middle">
                                    <div className="flex items-center justify-end gap-1">
                                        <div className="min-w-[44px] rounded-md border border-turquoise-700/30 bg-turquoise-900/40 px-1 py-1 text-center">
                                            <span className="text-xs font-bold text-white" aria-label={`${row.label} score`}>
                                                {row.value}
                                            </span>
                                            <span className="text-[9px] text-turquoise-500">
                                                {' '}
                                                /{pointsMode === 'PERCENT' ? `${row.cap}%` : row.cap}
                                            </span>
                                        </div>
                                        <div className="flex shrink-0 gap-1">
                                            <button
                                                type="button"
                                                onClick={() => onValueChange(row.key, scoreStep(values[row.key], -0.5, row.cap))}
                                                disabled={disabled || row.value <= 0}
                                                className="rounded-md border border-red-400/60 bg-red-500 px-1.5 py-1 text-[10px] font-bold text-white shadow-sm shadow-red-950/40 transition hover:bg-red-400 disabled:opacity-30"
                                                title={`Deduct 0.5 from ${row.label}`}
                                            >
                                                −0.5
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onValueChange(row.key, scoreStep(values[row.key], -1, row.cap))}
                                                disabled={disabled || row.value <= 0}
                                                className="rounded-md border border-red-400/60 bg-red-500 px-1.5 py-1 text-[10px] font-bold text-white shadow-sm shadow-red-950/40 transition hover:bg-red-400 disabled:opacity-30"
                                                title={`Deduct 1 from ${row.label}`}
                                            >
                                                −1
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onValueChange(row.key, scoreStep(values[row.key], 0.5, row.cap))}
                                                disabled={disabled || row.value >= row.cap}
                                                className="rounded-md border border-emerald-400/60 bg-emerald-500 px-1.5 py-1 text-[10px] font-bold text-white shadow-sm shadow-emerald-950/40 transition hover:bg-emerald-400 disabled:opacity-30"
                                                title={`Restore 0.5 to ${row.label}`}
                                            >
                                                +0.5
                                            </button>
                                        </div>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="rounded-xl border border-gold-500/30 bg-gold-500/10 p-2.5 text-center">
                <p className="text-[8px] font-bold uppercase tracking-widest text-gold-500">Calculated total</p>
                <p className="text-xl font-black text-gold-400">
                    {total}
                    <span className="text-xs font-bold text-gold-500/80"> / {maxPoints}</span>
                </p>
                <p className="text-[9px] uppercase tracking-widest text-gold-500/80">Average preview {previewPercent}%</p>
            </div>

            <div>
                <label htmlFor={notesId} className="mb-1 block text-[9px] font-bold uppercase tracking-widest text-turquoise-500">
                    Notes
                </label>
                <textarea
                    id={notesId}
                    rows={2}
                    disabled={disabled}
                    value={notes}
                    onChange={(event) => onNotesChange(event.target.value)}
                    placeholder="Observations (optional)"
                    className="w-full rounded-lg border border-turquoise-700/40 bg-turquoise-900/30 px-2.5 py-1.5 text-sm text-white focus:outline-none disabled:opacity-40"
                />
            </div>

            {disabled ? (
                <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-turquoise-500">
                    {disabledHint}
                </p>
            ) : (
                <div className="flex flex-wrap gap-2">
                    <button
                        type="submit"
                        disabled={busy}
                        className="btn-gold flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs disabled:opacity-50 sm:text-sm"
                    >
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        {submitLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onClear}
                        disabled={busy}
                        className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 px-2.5 py-2 text-[11px] text-white hover:bg-white/10 disabled:opacity-40"
                        title="Restore full marks on every criterion"
                    >
                        <RotateCcw size={12} /> Reset to full
                    </button>
                </div>
            )}

            <p className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-widest text-turquoise-600">
                <Calculator size={11} /> Start at full marks; deduct −0.5 / −1 and restore +0.5
            </p>
        </form>
    );
}
