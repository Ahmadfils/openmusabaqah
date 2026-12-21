import { NextResponse } from 'next/server';
import { handleRoute, HttpError } from '@/lib/http';
import { requireRole } from '@/lib/access';
import { BACKUP_MODEL_KEYS, validateBackupSnapshot } from '@/lib/backup-format';
import { restoreBackupSnapshot } from '@/lib/backup-restore';
import { restoreDatabaseWithPsql } from '@/lib/pg-tools';

export const runtime = 'nodejs';

const MAX_BACKUP_UPLOAD_BYTES = 25 * 1024 * 1024;
const RESTORE_CONFIRMATION = 'RESTORE';

export async function POST(request: Request) {
    return handleRoute(async () => {
        await requireRole('SUPERADMIN');

        const contentLength = Number(request.headers.get('content-length') || '0');
        if (Number.isFinite(contentLength) && contentLength > MAX_BACKUP_UPLOAD_BYTES) {
            throw new HttpError(413, 'Backup file is too large (maximum 25 MB)');
        }

        let form: FormData;
        try {
            form = await request.formData();
        } catch {
            throw new HttpError(400, 'Upload a backup file');
        }

        if (form.get('confirm') !== RESTORE_CONFIRMATION) {
            throw new HttpError(400, 'Type RESTORE to confirm the database replacement');
        }

        const fileEntry = form.get('file');
        if (!fileEntry || typeof fileEntry === 'string' || typeof fileEntry.text !== 'function') {
            throw new HttpError(400, 'Choose a backup file to restore');
        }
        const file = fileEntry as File;
        if (file.size === 0) throw new HttpError(400, 'The backup file is empty');
        if (file.size > MAX_BACKUP_UPLOAD_BYTES) {
            throw new HttpError(413, 'Backup file is too large (maximum 25 MB)');
        }

        const fileName = file.name || 'backup';
        const lowerName = fileName.toLowerCase();
        const text = await file.text();
        const trimmed = text.trimStart();
        const isSql = lowerName.endsWith('.sql') || (!lowerName.endsWith('.json') && !trimmed.startsWith('{'));

        if (isSql) {
            if (!text.includes('PostgreSQL database dump')) {
                throw new HttpError(400, 'SQL backup must be a pg_dump plain SQL file');
            }
            const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
            if (!connectionString) throw new HttpError(500, 'Database connection is not configured');
            const restored = await restoreDatabaseWithPsql(connectionString, text);
            if (!restored) {
                throw new HttpError(
                    503,
                    'SQL restore requires psql on the server and a valid pg_dump file. Upload the JSON backup or run psql manually.',
                );
            }
            return NextResponse.json({
                ok: true,
                format: 'pg_dump',
                fileName,
                restoredAt: new Date().toISOString(),
            });
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(text);
        } catch {
            throw new HttpError(400, 'Backup file is not valid JSON');
        }
        const validation = validateBackupSnapshot(parsed);
        if (!validation.ok) throw new HttpError(400, validation.error);

        await restoreBackupSnapshot(validation.snapshot);
        const counts = Object.fromEntries(
            BACKUP_MODEL_KEYS.map((key) => [key, validation.snapshot.data[key].length]),
        );

        return NextResponse.json({
            ok: true,
            format: 'json',
            fileName,
            restoredAt: new Date().toISOString(),
            counts,
        });
    });
}
