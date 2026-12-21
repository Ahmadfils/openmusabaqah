import { spawn } from 'node:child_process';

export type PgDumpInvocation = {
    command: string;
    args: string[];
    env: NodeJS.ProcessEnv;
};

export function buildPgDumpInvocation(
    connectionString: string,
    env: NodeJS.ProcessEnv = process.env,
): PgDumpInvocation | null {
    try {
        const url = new URL(connectionString);
        if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') return null;
        const host = url.hostname;
        const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
        if (!host || !database) return null;

        const args = [
            '--format=plain',
            '--schema=public',
            '--no-owner',
            '--no-privileges',
            '--clean',
            '--if-exists',
            '--encoding=UTF8',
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

        return {
            command: env.PG_DUMP_PATH?.trim() || 'pg_dump',
            args,
            env: childEnv,
        };
    } catch {
        return null;
    }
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
