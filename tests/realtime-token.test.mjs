import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

import {
    REALTIME_TOKEN_TTL_SECONDS,
    buildRealtimeClaims,
    realtimeSigningConfig,
    signRealtimeToken,
} from '../src/lib/realtime-token.ts';

function decodePart(part) {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

function verifyHmac(token, secret) {
    const [header, claims, signature] = token.split('.');
    const expected = crypto
        .createHmac('sha256', secret)
        .update(`${header}.${claims}`)
        .digest('base64url');
    return signature === expected;
}

test('builds scoped realtime claims', () => {
    const claims = buildRealtimeClaims({
        subject: 'stage:comp-1',
        appRole: 'stage',
        competitionId: 'comp-1',
        nowSeconds: 1_000,
        ttlSeconds: 600,
    });

    assert.deepEqual(claims, {
        sub: 'stage:comp-1',
        role: 'authenticated',
        aud: 'authenticated',
        app_role: 'stage',
        competition_id: 'comp-1',
        iat: 1_000,
        exp: 1_600,
    });
});

test('defaults to a ten minute token', () => {
    const claims = buildRealtimeClaims({
        subject: 'user-1',
        appRole: 'judge',
        competitionId: 'comp-1',
        nowSeconds: 2_000,
    });
    assert.equal(claims.exp - claims.iat, REALTIME_TOKEN_TTL_SECONDS);
});

test('signs and verifies an HS256 token', () => {
    const claims = buildRealtimeClaims({
        subject: 'user-1',
        appRole: 'admin',
        competitionId: 'comp-1',
        nowSeconds: 1_000,
    });
    const token = signRealtimeToken(claims, { alg: 'HS256', secret: 'unit-test-secret' });
    const [header, body] = token.split('.');

    assert.deepEqual(decodePart(header), { alg: 'HS256', typ: 'JWT' });
    assert.deepEqual(decodePart(body), claims);
    assert.equal(verifyHmac(token, 'unit-test-secret'), true);
    assert.equal(verifyHmac(token, 'other-secret'), false);
});

test('signs and verifies an ES256 token with a kid', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const privateJwk = privateKey.export({ format: 'jwk' });
    const claims = buildRealtimeClaims({
        subject: 'user-2',
        appRole: 'superadmin',
        competitionId: 'comp-2',
        nowSeconds: 1_000,
    });

    const token = signRealtimeToken(claims, {
        alg: 'ES256',
        kid: 'test-kid',
        privateJwk,
    });
    const [header, body, signature] = token.split('.');
    const decodedHeader = decodePart(header);

    assert.equal(decodedHeader.alg, 'ES256');
    assert.equal(decodedHeader.kid, 'test-kid');
    assert.deepEqual(decodePart(body), claims);
    assert.equal(
        crypto.verify(
            'sha256',
            Buffer.from(`${header}.${body}`),
            { key: publicKey, dsaEncoding: 'ieee-p1363' },
            Buffer.from(signature, 'base64url'),
        ),
        true,
    );
});

test('selects ES256 when a JWK is configured, otherwise HS256', () => {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = JSON.stringify(privateKey.export({ format: 'jwk' }));

    const es256 = realtimeSigningConfig({
        SUPABASE_JWT_SECRET: 'legacy-secret',
        SUPABASE_JWT_PRIVATE_JWK: jwk,
        SUPABASE_JWT_KID: 'kid-1',
    });
    assert.equal(es256?.alg, 'ES256');
    assert.equal(es256?.kid, 'kid-1');

    const hs256 = realtimeSigningConfig({ SUPABASE_JWT_SECRET: 'legacy-secret' });
    assert.deepEqual(hs256, { alg: 'HS256', secret: 'legacy-secret' });

    assert.equal(realtimeSigningConfig({}), null);
});

test('falls back to HS256 when the configured JWK is invalid', () => {
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
        const config = realtimeSigningConfig({
            SUPABASE_JWT_PRIVATE_JWK: '{not-json',
            SUPABASE_JWT_KID: 'kid-1',
            SUPABASE_JWT_SECRET: 'legacy-secret',
        });
        assert.deepEqual(config, { alg: 'HS256', secret: 'legacy-secret' });
    } finally {
        console.warn = originalWarn;
    }
});