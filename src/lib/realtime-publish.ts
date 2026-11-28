import 'server-only';

import { filterStagePayload, type LiveStatePayload } from '@/lib/live';
import type { LivePatch, RealtimeParticipantChange } from '@/lib/realtime-patch';

const BROADCAST_TIMEOUT_MS = 1_500;
const REALTIME_EVENT = 'live.patch';

type PublishOptions = {
    participantChange?: RealtimeParticipantChange;
};

function topic(competitionId: string, surface: 'staff' | 'stage'): string {
    return `competition:${competitionId}:${surface}`;
}

async function broadcast(topicName: string, body: unknown): Promise<void> {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!base || !key) return;

    const encodedTopic = encodeURIComponent(topicName).replace(/%3A/gi, ':');
    const url = `${base.replace(/\/+$/, '')}/realtime/v1/api/broadcast/${encodedTopic}/events/${REALTIME_EVENT}?private=true`;

    const response = await fetch(url, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(BROADCAST_TIMEOUT_MS),
    });

    if (!response.ok) {
        throw new Error(`broadcast ${topicName} failed: ${response.status}`);
    }
}

/**
 * Best-effort fan-out of an already-computed payload after a mutation commits.
 * Never throws into the request path: polling remains authoritative.
 */
export async function publishLive(
    competitionId: string,
    payload: LiveStatePayload,
    options: PublishOptions = {},
): Promise<void> {
    if (process.env.NEXT_PUBLIC_REALTIME_ENABLED !== 'true') return;

    const change = options.participantChange;
    const revision =
        change?.updatedAt && change.updatedAt > payload.revision ? change.updatedAt : payload.revision;

    const staffPatch: LivePatch<LiveStatePayload> = {
        v: 1,
        competitionId,
        revision,
        updatedAt: payload.updatedAt,
        payload,
        ...(change ? { participantChange: change } : {}),
    };
    const stagePatch: LivePatch<ReturnType<typeof filterStagePayload>> = {
        v: 1,
        competitionId,
        revision,
        updatedAt: payload.updatedAt,
        payload: filterStagePayload(payload),
    };

    const results = await Promise.allSettled([
        broadcast(topic(competitionId, 'staff'), staffPatch),
        broadcast(topic(competitionId, 'stage'), stagePatch),
    ]);

    for (const result of results) {
        if (result.status === 'rejected') {
            console.warn('[realtime] publish failed', result.reason);
        }
    }
}