'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, Upload, X } from 'lucide-react';
import { errorMessage } from '@/lib/client-api';

const CONFIRMATION = 'RESTORE';

export default function RestoreBackupButton({
    onError,
    onDone,
}: {
    onError?: (message: string) => void;
    onDone?: (message: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [confirmText, setConfirmText] = useState('');
    const [busy, setBusy] = useState(false);
    const [localError, setLocalError] = useState('');
    const [success, setSuccess] = useState('');

    const openModal = () => {
        setFile(null);
        setConfirmText('');
        setLocalError('');
        setSuccess('');
        setOpen(true);
    };

    const closeModal = () => {
        if (busy) return;
        setOpen(false);
    };

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setLocalError('');
        if (!file) {
            setLocalError('Choose a backup file first.');
            return;
        }
        if (confirmText !== CONFIRMATION) {
            setLocalError(`Type ${CONFIRMATION} exactly to confirm.`);
            return;
        }
        setBusy(true);
        onError?.('');
        onDone?.('');
        try {
            const form = new FormData();
            form.append('file', file);
            form.append('confirm', confirmText);
            const res = await fetch('/api/superadmin/backup/restore', {
                method: 'POST',
                credentials: 'same-origin',
                body: form,
            });
            const payload = await res.json().catch(() => null);
            if (!res.ok) throw new Error(payload?.error || 'Unable to restore the database');
            const message =
                payload?.format === 'pg_dump'
                    ? 'Database restored from SQL backup. Reloading…'
                    : 'Database restored from JSON backup. Reloading…';
            setSuccess(message);
            onDone?.(message);
            window.setTimeout(() => window.location.reload(), 1200);
        } catch (err) {
            const message = errorMessage(err);
            setLocalError(message);
            onError?.(message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={openModal}
                className="flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                title="Restore the database from a backup file"
            >
                <Upload size={14} /> Restore
            </button>

            {open &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-4" role="dialog" aria-modal="true">
                        <form
                            onSubmit={submit}
                            className="my-auto w-full max-w-lg space-y-4 rounded-2xl border border-turquoise-600/50 bg-turquoise-950 p-6 shadow-2xl"
                        >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-black text-white">Restore database from backup</h2>
                                <p className="mt-1 text-xs text-turquoise-400">
                                    Upload a JSON backup or a pg_dump plain SQL backup.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeModal}
                                disabled={busy}
                                className="rounded-lg border border-white/10 p-1.5 text-turquoise-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
                                title="Cancel"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-200">
                            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                            <p>
                                This replaces all current organizations, users, competitions, participants, scores,
                                CMS content, and newsletter data. This cannot be undone. Download a current backup first.
                                You may need to sign in again after restoring.
                            </p>
                        </div>

                        <div>
                            <label className="admin-label" htmlFor="restore-backup-file">
                                Backup file
                            </label>
                            <input
                                id="restore-backup-file"
                                type="file"
                                accept=".json,.sql,application/json,application/sql,text/plain"
                                disabled={busy}
                                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                                className="admin-input w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-gold-500/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-gold-300"
                            />
                            <p className="mt-1.5 text-[11px] text-turquoise-500">
                                JSON backups work on every server. SQL restore requires <code>psql</code> on the server.
                            </p>
                        </div>

                        <div>
                            <label className="admin-label" htmlFor="restore-confirm">
                                Type {CONFIRMATION} to confirm
                            </label>
                            <input
                                id="restore-confirm"
                                type="text"
                                value={confirmText}
                                onChange={(event) => setConfirmText(event.target.value)}
                                disabled={busy}
                                autoComplete="off"
                                spellCheck={false}
                                placeholder={CONFIRMATION}
                                className="admin-input w-full"
                            />
                        </div>

                        {localError && (
                            <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                                {localError}
                            </p>
                        )}
                        {success && (
                            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
                                {success}
                            </p>
                        )}

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={closeModal}
                                disabled={busy}
                                className="rounded-xl border border-white/10 px-4 py-2 text-sm text-turquoise-300 hover:text-white disabled:opacity-40"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={busy || confirmText !== CONFIRMATION || !file}
                                className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2 text-sm font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-40"
                            >
                                {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                                {busy ? 'Restoring…' : 'Restore database'}
                            </button>
                        </div>
                        </form>
                    </div>,
                    document.body,
                )}
        </>
    );
}
