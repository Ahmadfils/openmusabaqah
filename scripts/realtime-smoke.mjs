#!/usr/bin/env node
/**
 * Staging smoke test for Supabase Realtime.
 *
 * Prerequisites:
 *   1. supabase/realtime-policies.sql applied to the project.
 *   2. Realtime settings → "Allow public access" disabled.
 *   3. NEXT_PUBLIC_REALTIME_ENABLED=true in the app deployment under test.
 *   4. Env below. Use a dedicated test competition.
 *
 * Required:
 *   APP_URL, SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL),
 *   SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
 *   SUPABASE_SECRET_KEY, TEST_USERNAME, TEST_PASSWORD, TEST_COMPETITION_ID
 *
 * Optional:
 *   TEST_OTHER_COMPETITION_ID (wrong-competition case)
 *   TEST_SLUG, TEST_STAGE_CODE, SMOKE_ROTATE_CODE=true (code rotation case)
 *
 * This script intentionally does not test token expiry (wait 10 minutes) or
 * real reconnect behaviour; both are manual checks in docs/realtime-runbook.md.
 */

import { createClient } from '@supabase/supabase-js';

const env = process.env;
const APP_URL = (env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
const SUPABASE_URL = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE_KEY = env.SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET_KEY = env.SUPABASE_SECRET_KEY;
const COMPETITION_ID = env.TEST_COMPETITION_ID;
const OTHER_COMPETITION_ID = env.TEST_OTHER_COMPETITION_ID;
const TIMEOUT_MS = 8_000;

const failures = [];
const notes = [];

function requireEnv(name, value) {
    if (!value) {
        console.error(`Missing required environment variable: ${name}`);
        process.exit(2);
    }
    return value;
}

function check(name, condition, detail = '') {
    if (condition) {
        console.log(`  ok   ${name}${detail ? ` (${detail})` : ''}`);
    } else {
        console.log(`  FAIL ${name}${detail ? ` (${detail})` : ''}`);
        failures.push(name);
    }
}

async function login() {
    const response = await fetch(`${APP_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: env.TEST_USERNAME, password: env.TEST_PASSWORD }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`login failed: ${response.status} ${payload.error ?? ''}`);
    const cookie = (response.headers.getSetCookie?.() ?? [])
        .map((value) => value.split(';')[0])
        .join('; ');
    if (!cookie) throw new Error('login succeeded but no session cookie was returned');
    return cookie;
}

async function fetchToken(surface, cookie) {
    const url = `${APP_URL}/api/realtime/token?competitionId=${encodeURIComponent(COMPETITION_ID)}&surface=${surface}`;
    const response = await fetch(url, { headers: { cookie }, cache: 'no-store' });
    const payload = await response.json().catch(() => ({}));
    return { status: response.status, token: payload.token, error: payload.error };
}

function newClient() {
    return createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
}

async function open(client, topic, token, { ack = false } = {}) {
    if (token) await client.realtime.setAuth(token);
    const channel = client.channel(topic, {
        config: { private: true, ...(ack ? { broadcast: { ack: true } } : {}) },
    });
    const messages = [];
    channel.on('broadcast', { event: 'live.patch' }, (message) => {
        messages.push({ payload: message.payload, receivedAt: Date.now() });
    });

    const result = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), TIMEOUT_MS);
        channel.subscribe((state, error) => {
            if (state === 'SUBSCRIBED') {
                clearTimeout(timer);
                resolve({ ok: true });
            } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
                clearTimeout(timer);
                resolve({ ok: false, reason: state, error: error?.message });
            }
        });
    });

    return { channel, messages, ...result };
}

async function publish(topic, payload, key = SECRET_KEY) {
    const encodedTopic = encodeURIComponent(topic).replace(/%3A/gi, ':');
    return fetch(
        `${SUPABASE_URL}/realtime/v1/api/broadcast/${encodedTopic}/events/live.patch?private=true`,
        {
            method: 'POST',
            headers: { apikey: key, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        },
    );
}

async function waitForMessage(opened, marker, timeoutMs = TIMEOUT_MS) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        const match = opened.messages.find((message) => message.payload?.marker === marker);
        if (match) return match;
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return null;
}

function marker() {
    return `smoke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function patch(markerValue, payload = {}) {
    const now = new Date().toISOString();
    return {
        v: 1,
        competitionId: COMPETITION_ID,
        revision: now,
        updatedAt: now,
        marker: markerValue,
        payload: { smoke: true, ...payload },
    };
}

async function cleanup(client, channels) {
    for (const channel of channels) {
        try {
            await client.removeChannel(channel);
        } catch {
            // best effort
        }
    }
    try {
        client.realtime.disconnect();
    } catch {
        // best effort
    }
}

async function main() {
    requireEnv('SUPABASE_URL', SUPABASE_URL);
    requireEnv('SUPABASE_PUBLISHABLE_KEY', PUBLISHABLE_KEY);
    requireEnv('SUPABASE_SECRET_KEY', SECRET_KEY);
    requireEnv('TEST_COMPETITION_ID', COMPETITION_ID);
    requireEnv('TEST_USERNAME', env.TEST_USERNAME);
    requireEnv('TEST_PASSWORD', env.TEST_PASSWORD);

    const staffTopic = `competition:${COMPETITION_ID}:staff`;
    const stageTopic = `competition:${COMPETITION_ID}:stage`;

    console.log(`\nRealtime smoke test against ${APP_URL} / ${SUPABASE_URL}\n`);

    const cookie = await login();
    const staff = await fetchToken('staff', cookie);
    check('staff token route', staff.status === 200 && Boolean(staff.token), `HTTP ${staff.status}`);
    if (!staff.token) throw new Error('cannot continue without a staff token');

    const stage = await fetchToken('stage', cookie);
    check('stage token route (staff session)', stage.status === 200 && Boolean(stage.token), `HTTP ${stage.status}`);
    if (!stage.token) throw new Error('cannot continue without a stage token');

    // Anonymous private subscription.
    {
        const client = newClient();
        const opened = await open(client, staffTopic, null);
        check('anonymous rejected on staff', opened.ok === false, opened.reason ?? 'subscribed');
        await cleanup(client, [opened.channel]);
    }

    // Stage-scoped token cannot read the staff topic.
    {
        const client = newClient();
        const opened = await open(client, staffTopic, stage.token);
        check('stage token rejected on staff', opened.ok === false, opened.reason ?? 'subscribed');
        await cleanup(client, [opened.channel]);
    }

    // Staff token receives a server publish.
    {
        const client = newClient();
        const opened = await open(client, staffTopic, staff.token, { ack: true });
        check('staff subscribes to staff', opened.ok === true, opened.ok ? 'SUBSCRIBED' : opened.reason);
        if (opened.ok) {
            const value = marker();
            const started = Date.now();
            const response = await publish(staffTopic, patch(value));
            check('server publish staff returns 2xx', response.ok, `HTTP ${response.status}`);
            const message = await waitForMessage(opened, value);
            const latency = Date.now() - started;
            check('staff receives server patch', Boolean(message), `${latency}ms`);
            check('staff patch latency under 3s', latency < 3_000, `${latency}ms`);

            let sendStatus = 'error';
            try {
                const sendResult = await opened.channel.send({
                    type: 'broadcast',
                    event: 'live.patch',
                    payload: patch(marker()),
                });
                sendStatus = typeof sendResult === 'string' ? sendResult : (sendResult?.status ?? 'error');
            } catch (error) {
                sendStatus = error instanceof Error ? error.message : 'error';
            }
            check('client publish denied (no insert policy)', sendStatus !== 'ok', String(sendStatus));
        }
        await cleanup(client, [opened.channel]);
    }

    // Wrong competition.
    if (OTHER_COMPETITION_ID) {
        const client = newClient();
        const opened = await open(client, `competition:${OTHER_COMPETITION_ID}:staff`, staff.token);
        check('staff token rejected on another competition', opened.ok === false, opened.reason ?? 'subscribed');
        await cleanup(client, [opened.channel]);
    } else {
        notes.push('wrong-competition case skipped (set TEST_OTHER_COMPETITION_ID)');
    }

    // Stage token receives a filtered stage publish.
    {
        const client = newClient();
        const opened = await open(client, stageTopic, stage.token);
        check('stage token subscribes to stage', opened.ok === true, opened.ok ? 'SUBSCRIBED' : opened.reason);
        if (opened.ok) {
            const value = marker();
            const response = await publish(
                stageTopic,
                patch(value, { judges: undefined, questions: undefined }),
            );
            check('server publish stage returns 2xx', response.ok, `HTTP ${response.status}`);
            const message = await waitForMessage(opened, value);
            check('stage receives server patch', Boolean(message), message ? 'received' : 'timeout');
        }
        await cleanup(client, [opened.channel]);
    }

    // Bad secret must not publish.
    {
        const response = await publish(staffTopic, patch(marker()), 'sb_bogus_key');
        check('bad secret publish rejected', response.status >= 400, `HTTP ${response.status}`);
    }

    // Optional: rotating the stage code blocks new stage token requests.
    if (env.SMOKE_ROTATE_CODE === 'true' && env.TEST_SLUG && env.TEST_STAGE_CODE) {
        const access = await fetch(`${APP_URL}/api/live/access`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug: env.TEST_SLUG, code: env.TEST_STAGE_CODE }),
        });
        const stageCookie = (access.headers.getSetCookie?.() ?? [])
            .map((value) => value.split(';')[0])
            .filter((value) => value.startsWith('om_live_'))
            .join('; ');
        check('code holder can request a stage token', access.ok && Boolean(stageCookie), `HTTP ${access.status}`);

        const rotated = await fetch(`${APP_URL}/api/admin/competitions/${COMPETITION_ID}/live-code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', cookie },
            body: '{}',
        });
        check('stage code rotated', rotated.ok, `HTTP ${rotated.status}`);

        if (stageCookie) {
            const afterRotation = await fetch(
                `${APP_URL}/api/realtime/token?competitionId=${encodeURIComponent(COMPETITION_ID)}&surface=stage`,
                { headers: { cookie: stageCookie }, cache: 'no-store' },
            );
            check('old stage cookie cannot mint a new token', afterRotation.status === 403, `HTTP ${afterRotation.status}`);
        }
    } else {
        notes.push('code-rotation case skipped (set SMOKE_ROTATE_CODE=true, TEST_SLUG, TEST_STAGE_CODE)');
    }

    notes.push('expired-token case is manual (wait 10 minutes)');
    notes.push('real browser reconnect/resync is a manual two-browser check');

    console.log('\nSummary');
    if (notes.length) for (const note of notes) console.log(`  note ${note}`);
    if (failures.length) {
        console.error(`  ${failures.length} check(s) failed: ${failures.join(', ')}`);
        process.exitCode = 1;
    } else {
        console.log('  all automated checks passed');
    }
}

main()
    .catch((error) => {
        console.error('\nSmoke test aborted:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(() => {
        setTimeout(() => process.exit(process.exitCode ?? 0), 250);
    });