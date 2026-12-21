import { spawn } from 'node:child_process';

export type PgInvocation = {
    command: string;
    args: string[];
    env: NodeJS.ProcessEnv;
};

function buildConnectionOptions(connectionString: string, env: NodeJS.ProcessEnv) {
    try {
        const url = new URL(connectionString);
        if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') return null;
        const host = url.hostname;
        const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
        if (!host || !database) return null;

        const connectionArgs = [
            '--host',
            host,
            '--port',
            url.port || '5432',
            '--username',
            decodeURIComponent(url.username),
            '--dbname',
            database,
        ];

        const childEnv: NodeJS.ProcessEnv = { ...env };
        if (url.password) childEnv.PGPASSWORD = decodeURIComponent(url.password);
        const sslmode = url.searchParams.get('sslmode');
        if (sslmode) childEnv.PGSSLMODE = sslmode;
        const sslrootcert = url.searchParams.get('sslrootcert');
        if (sslrootcert) childEnv.PGSSLROOTCERT = sslrootcert;
        const channelBinding = url.searchParams.get('channel_binding');
        if (channelBinding) childEnv.PGCHANNELBINDING = channelBinding;

        return { connectionArgs, env: childEnv };
    } catch {
        return null;
    }
}

export function buildPgDumpInvocation(
    connectionString: string,
    env: NodeJS.ProcessEnv = process.env,
): PgInvocation | null {
    const connection = buildConnectionOptions(connectionString, env);
    if (!connection) return null;

    return {
        command: env.PG_DUMP_PATH?.trim() || 'pg_dump',
        args: [
            '--format=plain',
            '--schema=public',
            '--no-owner',
            '--no-privileges',
            '--clean',
            '--if-exists',
            '--encoding=UTF8',
            '--no-password',
            ...connection.connectionArgs,
        ],
        env: connection.env,
    };
}

export function buildPsqlInvocation(
    connectionString: string,
    env: NodeJS.ProcessEnv = process.env,
): PgInvocation | null {
    const connection = buildConnectionOptions(connectionString, env);
    if (!connection) return null;

    return {
        command: env.PSQL_PATH?.trim() || 'psql',
        args: [
            '--no-psqlrc',
            '--quiet',
            '--no-password',
            '--single-transaction',
            '--set',
            'ON_ERROR_STOP=on',
            ...connection.connectionArgs,
        ],
        env: connection.env,
    };
}

export async function dumpDatabaseWithPgDump(
    connectionString: string,
    options: { env?: NodeJS.ProcessEnv; timeoutMs?: number } = {},
): Promise<string | null> {
    const invocation = buildPgDumpInvocation(connectionString, options.env ?? process.env);
    if (!invocation) return null;

    return new Promise((resolve) => {
        let child: ReturnType<typeof spawn>;
        try {
            child = spawn(invocation.command, invocation.args, {
                env: invocation.env,
                windowsHide: true,
                stdio: ['ignore', 'pipe', 'pipe'],
            });
        } catch {
            resolve(null);
            return;
        }

        const stdout: Buffer[] = [];
        let stderr = '';
        let settled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const finish = (result: string | null) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(result);
        };

        timer = setTimeout(() => {
            child.kill();
            finish(null);
        }, options.timeoutMs ?? 60_000);

        child.stdout?.on('data', (chunk: Buffer) => stdout.push(chunk));
        child.stderr?.on('data', (chunk: Buffer) => {
            if (stderr.length < 2000) stderr += chunk.toString('utf8');
        });
        child.on('error', (error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') {
                console.warn('pg_dump failed to start:', error.message);
            }
            finish(null);
        });
        child.on('close', (code) => {
            if (code === 0) {
                const dump = Buffer.concat(stdout).toString('utf8');
                finish(dump.trim().length > 0 ? dump : null);
                return;
            }
            if (stderr.trim()) {
                console.warn(`pg_dump exited with code ${code}:`, stderr.trim().slice(0, 500));
            }
            finish(null);
        });
    });
}

export async function restoreDatabaseWithPsql(
    connectionString: string,
    sql: string,
    options: { env?: NodeJS.ProcessEnv; timeoutMs?: number } = {},
): Promise<boolean> {
    const invocation = buildPsqlInvocation(connectionString, options.env ?? process.env);
    if (!invocation) return false;

    return new Promise((resolve) => {
        let child: ReturnType<typeof spawn>;
        try {
            child = spawn(invocation.command, invocation.args, {
                env: invocation.env,
                windowsHide: true,
                stdio: ['pipe', 'ignore', 'pipe'],
            });
        } catch {
            resolve(false);
            return;
        }

        let stderr = '';
        let settled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const finish = (result: boolean) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(result);
        };

        timer = setTimeout(() => {
            child.kill();
            finish(false);
        }, options.timeoutMs ?? 120_000);

        child.stderr?.on('data', (chunk: Buffer) => {
            if (stderr.length < 4000) stderr += chunk.toString('utf8');
        });
        child.on('error', (error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') {
                console.warn('psql failed to start:', error.message);
            }
            finish(false);
        });
        child.on('close', (code) => {
            if (code === 0) {
                finish(true);
                return;
            }
            if (stderr.trim()) {
                console.warn(`psql exited with code ${code}:`, stderr.trim().slice(0, 1000));
            }
            finish(false);
        });

        if (!child.stdin) {
            child.kill();
            finish(false);
            return;
        }
        child.stdin.on('error', () => finish(false));
        child.stdin.end(sql);
    });
}
