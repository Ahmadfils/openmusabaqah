/**
 * Short-lived JWTs for Supabase Realtime private channels.
 *
 * The app authenticates with its own signed cookie (ADR-002), so it mints a
 * Supabase-compatible token for Realtime. Policies on `realtime.messages` read
 * the custom claims directly; they never call `auth.uid()`.
 *
 * Signing methods (choose one per Supabase project):
 * - ES256 with an app-owned P-256 key imported into Supabase JWT signing keys.
 * - HS256 with the project's legacy JWT secret.
 */

import { createHmac, createPrivateKey, sign as signPayload, type JsonWebKey } from 'node:crypto';

export type RealtimeAppRole = 'admin' | 'judge' | 'superadmin' | 'stage';
export type RealtimeSurface = 'staff' | 'stage';

export type RealtimeClaims = {
    sub: string;
    role: 'authenticated';
    aud: 'authenticated';
    app_role: RealtimeAppRole;
    competition_id: string;
    iat: number;
    exp: number;
};

export type RealtimeSigningConfig =
    | { alg: 'HS256'; secret: string }
    | { alg: 'ES256'; kid: string; privateJwk: JsonWebKey };

export const REALTIME_TOKEN_TTL_SECONDS = 600;

export function buildRealtimeClaims(input: {
    subject: string;
    appRole: RealtimeAppRole;
    competitionId: string;
    nowSeconds?: number;
    ttlSeconds?: number;
}): RealtimeClaims {
    const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
    return {
        sub: input.subject,
        role: 'authenticated',
        aud: 'authenticated',
        app_role: input.appRole,
        competition_id: input.competitionId,
        iat: now,
        exp: now + (input.ttlSeconds ?? REALTIME_TOKEN_TTL_SECONDS),
    };
}

function base64urlJson(value: unknown): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
}

export function signRealtimeToken(claims: RealtimeClaims, config: RealtimeSigningConfig): string {
    const header =
        config.alg === 'ES256'
            ? { alg: 'ES256', typ: 'JWT', kid: config.kid }
            : { alg: 'HS256', typ: 'JWT' };

    const encodedHeader = base64urlJson(header);
    const encodedClaims = base64urlJson(claims);
    const signingInput = `${encodedHeader}.${encodedClaims}`;

    const signature =
        config.alg === 'ES256'
            ? signPayload('sha256', Buffer.from(signingInput), {
                  key: createPrivateKey({ key: config.privateJwk, format: 'jwk' }),
                  dsaEncoding: 'ieee-p1363',
              }).toString('base64url')
            : createHmac('sha256', config.secret).update(signingInput).digest('base64url');

    return `${signingInput}.${signature}`;
}

/**
 * ES256 wins when a private JWK and kid are configured; otherwise the legacy
 * HS256 secret is used. Invalid ES256 configuration falls back to HS256 with a
 * warning rather than minting tokens nothing can verify.
 */
export function realtimeSigningConfig(env: NodeJS.ProcessEnv = process.env): RealtimeSigningConfig | null {
    const jwkRaw = env.SUPABASE_JWT_PRIVATE_JWK?.trim();
    const kid = env.SUPABASE_JWT_KID?.trim();
    if (jwkRaw && kid) {
        try {
            const parsed = JSON.parse(jwkRaw) as JsonWebKey;
            if (parsed && typeof parsed === 'object') {
                return { alg: 'ES256', kid, privateJwk: parsed };
            }
        } catch {
            console.warn('[realtime] SUPABASE_JWT_PRIVATE_JWK is not valid JSON; falling back to HS256');
        }
    }

    const secret = env.SUPABASE_JWT_SECRET?.trim();
    if (secret) return { alg: 'HS256', secret };
    return null;
}