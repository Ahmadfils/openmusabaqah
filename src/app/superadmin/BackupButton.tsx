'use client';

import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { errorMessage } from '@/lib/client-api';

function fileNameFromDisposition(disposition: string | null): string | null {
    if (!disposition) return null;
    const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8?.[1]) {
        try {
            return decodeURIComponent(utf8[1]);
        } catch {
            return utf8[1];
        }
    }
    const simple = disposition.match(/filename="?([^";]+)"?/i);
    return simple?.[1] ?? null;
}

export default function BackupButton({
    onError,
    onDone,
}: {
    onError?: (message: string) => void;
    onDone?: (message: string) => void;
}) {
    const [busy, setBusy] = useState(false);

    const download = async () => {
        setBusy(true);
        onError?.('');
        onDone?.('');
        try {
            const res = await fetch('/api/superadmin/backup', { credentials: 'same-origin' });
            if (!res.ok) {
                const payload = await res.json().catch(() => null);
                throw new Error(payload?.error || 'Unable to download backup');
            }
            const blob = await res.blob();
            const format = res.headers.get('x-backup-format');
            const fileName =
                fileNameFromDisposition(res.headers.get('content-disposition')) ||
                `openmusabaqa-backup-${new Date().toISOString().slice(0, 10)}.${format === 'pg_dump' ? 'sql' : 'json'}`;
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            onDone?.(
                format === 'pg_dump'
                    ? 'SQL backup downloaded via pg_dump. Store it securely.'
                    : 'JSON backup downloaded. pg_dump was unavailable or failed on this server; store it securely.',
            );
        } catch (err) {
            onError?.(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <button
            type="button"
            onClick={() => void download()}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-lg border border-gold-500/30 px-3 py-1.5 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-50"
            title="Download a full JSON backup of platform data, including account password hashes. Store it securely."
        >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            {busy ? 'Preparing…' : 'Download backup'}
        </button>
    );
}
