import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPgDumpInvocation, buildPsqlInvocation, dumpDatabaseWithPgDump } from '../src/lib/pg-tools.ts';

test('pg_dump arguments keep credentials and target the public schema', () => {
    const invocation = buildPgDumpInvocation(
        'postgresql://postgres.abc:p%40ss@db.example.com:6543/postgres?sslmode=require',
        { PATH: 'test-path' },
    );
    assert.ok(invocation);
    assert.equal(invocation.command, 'pg_dump');
    assert.equal(invocation.env.PGPASSWORD, 'p@ss');
    assert.equal(invocation.env.PGSSLMODE, 'require');
    assert.equal(invocation.env.PATH, 'test-path');
    assert.ok(invocation.args.includes('--format=plain'));
    assert.ok(invocation.args.includes('--schema=public'));
    assert.ok(invocation.args.includes('--no-owner'));
    assert.ok(invocation.args.includes('--no-privileges'));
    assert.ok(invocation.args.includes('--clean'));
    assert.ok(invocation.args.includes('--if-exists'));
    assert.equal(invocation.args[invocation.args.indexOf('--host') + 1], 'db.example.com');
    assert.equal(invocation.args[invocation.args.indexOf('--port') + 1], '6543');
    assert.equal(invocation.args[invocation.args.indexOf('--username') + 1], 'postgres.abc');
    assert.equal(invocation.args[invocation.args.indexOf('--dbname') + 1], 'postgres');
    assert.ok(!invocation.args.some((arg) => arg.includes('p@ss')));
});

test('pg_dump honors PG_DUMP_PATH and rejects invalid URLs', () => {
    const invocation = buildPgDumpInvocation('postgres://user:pass@localhost:5432/app', {
        PG_DUMP_PATH: '/opt/postgres/bin/pg_dump',
    });
    assert.ok(invocation);
    assert.equal(invocation.command, '/opt/postgres/bin/pg_dump');
    assert.equal(invocation.args[invocation.args.indexOf('--port') + 1], '5432');
    assert.equal(buildPgDumpInvocation('mysql://user:pass@localhost/app'), null);
    assert.equal(buildPgDumpInvocation('not a url'), null);
});

test('psql restore invocation is single-transaction and stops on errors', () => {
    const invocation = buildPsqlInvocation('postgresql://postgres.abc:secret@db.example.com:5432/postgres?sslmode=require', {
        PSQL_PATH: '/opt/postgres/bin/psql',
    });
    assert.ok(invocation);
    assert.equal(invocation.command, '/opt/postgres/bin/psql');
    assert.equal(invocation.env.PGPASSWORD, 'secret');
    assert.ok(invocation.args.includes('--single-transaction'));
    assert.ok(invocation.args.includes('ON_ERROR_STOP=on'));
    assert.ok(invocation.args.includes('--no-password'));
    assert.equal(invocation.args[invocation.args.indexOf('--dbname') + 1], 'postgres');
});

test('missing pg_dump returns null so the route can fall back', async () => {
    const result = await dumpDatabaseWithPgDump('postgresql://user:pass@localhost:5432/app', {
        env: { ...process.env, PG_DUMP_PATH: 'openmusabaqa-missing-pg-dump-binary' },
        timeoutMs: 5000,
    });
    assert.equal(result, null);
});
