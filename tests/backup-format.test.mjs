import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BACKUP_FORMAT, BACKUP_MODEL_KEYS, BACKUP_VERSION, validateBackupSnapshot } from '../src/lib/backup-format.ts';

function validSnapshot() {
    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        generatedAt: '2026-12-21T00:00:00.000Z',
        counts: Object.fromEntries(BACKUP_MODEL_KEYS.map((key) => [key, 0])),
        data: {
            ...Object.fromEntries(BACKUP_MODEL_KEYS.map((key) => [key, []])),
            user: [{ id: 'u1', username: 'superadmin', role: 'SUPERADMIN' }],
        },
    };
}

test('backup validation accepts a version 1 snapshot with a superadmin', () => {
    const snapshot = validSnapshot();
    snapshot.counts.user = 1;
    const result = validateBackupSnapshot(snapshot);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.snapshot.data.user.length, 1);
});

test('backup validation rejects wrong format, version, and counts', () => {
    assert.equal(validateBackupSnapshot(null).ok, false);
    assert.equal(validateBackupSnapshot({ ...validSnapshot(), format: 'other' }).ok, false);
    assert.equal(validateBackupSnapshot({ ...validSnapshot(), version: 2 }).ok, false);
    const mismatch = validSnapshot();
    mismatch.counts.organization = 2;
    assert.equal(validateBackupSnapshot(mismatch).ok, false);
});

test('backup validation requires every table and a superadmin account', () => {
    const missingTable = validSnapshot();
    delete missingTable.data.liveState;
    assert.equal(validateBackupSnapshot(missingTable).ok, false);

    const noSuperadmin = validSnapshot();
    noSuperadmin.counts.user = 1;
    noSuperadmin.data.user = [{ id: 'u1', username: 'admin', role: 'ADMIN' }];
    const result = validateBackupSnapshot(noSuperadmin);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /SUPERADMIN/);
});
