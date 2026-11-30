#!/usr/bin/env node
/**
 * Generate a P-256 (ES256) private JWK for Supabase JWT signing-key import.
 *
 * Supabase rejects imported keys whose `kid` is not a UUID. This script always
 * sets `kid` to a fresh UUID v4 and writes the exact field set Supabase expects.
 *
 * Usage:
 *   node scripts/generate-supabase-jwt-key.mjs
 *
 * Output:
 *   .secrets/supabase-jwt-private.jwk.json  (import this into Supabase)
 *   .secrets/supabase-jwt-public.jwk.json   (for local verification / JWKS checks)
 *
 * The private file is gitignored. Back it up securely: Supabase cannot export
 * an imported private key after import.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID, webcrypto } from 'node:crypto';
import { join } from 'node:path';

const outDir = join(process.cwd(), '.secrets');
mkdirSync(outDir, { recursive: true });

const { privateKey, publicKey } = await webcrypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
);

const exportedPrivate = await webcrypto.subtle.exportKey('jwk', privateKey);
const exportedPublic = await webcrypto.subtle.exportKey('jwk', publicKey);
const kid = randomUUID();

// Match Supabase's documented import shape exactly:
// kty, kid, d, crv, x, y. Extra fields such as alg/use/key_ops are unnecessary.
const privateJwk = {
    kty: 'EC',
    kid,
    d: exportedPrivate.d,
    crv: 'P-256',
    x: exportedPrivate.x,
    y: exportedPrivate.y,
};

const publicJwk = {
    kty: 'EC',
    kid,
    crv: 'P-256',
    x: exportedPublic.x,
    y: exportedPublic.y,
    alg: 'ES256',
    use: 'sig',
    key_ops: ['verify'],
};

const privatePath = join(outDir, 'supabase-jwt-private.jwk.json');
const publicPath = join(outDir, 'supabase-jwt-public.jwk.json');

writeFileSync(privatePath, `${JSON.stringify(privateJwk, null, 2)}\n`, { mode: 0o600 });
writeFileSync(publicPath, `${JSON.stringify(publicJwk, null, 2)}\n`, { mode: 0o644 });

console.log(
    JSON.stringify(
        {
            kid,
            privateKey: privatePath,
            publicKey: publicPath,
            next: [
                'Supabase Dashboard -> Settings -> JWT Keys -> Create standby key',
                'Choose "Import an existing private key" and paste the private JWK',
                'Wait about 5 minutes, then rotate keys',
                'Keep the previous key until its tokens expire before revoking',
            ],
        },
        null,
        2,
    ),
);
