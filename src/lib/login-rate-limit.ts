import { HttpError } from '@/lib/http';
import { clearAttempts, getRateLimitStore, limitedMinutes, recordAttempt } from '@/lib/rate-limit';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ACCOUNT_ATTEMPTS = 5;
const MAX_IP_ATTEMPTS = 20;

const attempts = getRateLimitStore('login');

function assertAllowed(key: string, maxAttempts: number): void {
    const minutes = limitedMinutes(attempts, key, maxAttempts);
    if (minutes !== null) {
        throw new HttpError(429, `Too many login attempts. Try again in ${minutes} minute(s).`);
    }
}

export function assertLoginIpAllowed(ipKey: string): void {
    assertAllowed(ipKey, MAX_IP_ATTEMPTS);
}

export function assertLoginAllowed(key: string, ipKey?: string): void {
    assertAllowed(key, MAX_ACCOUNT_ATTEMPTS);
    if (ipKey) assertAllowed(ipKey, MAX_IP_ATTEMPTS);
}

export function recordLoginFailure(key: string, ipKey?: string): void {
    const now = Date.now();
    recordAttempt(attempts, key, WINDOW_MS, now);
    if (ipKey) recordAttempt(attempts, ipKey, WINDOW_MS, now);
}

export function clearLoginFailures(key: string): void {
    clearAttempts(attempts, key);
}
