import { HttpError } from '@/lib/http';
import { clearAttempts, getRateLimitStore, limitedMinutes, recordAttempt } from '@/lib/rate-limit';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_CLIENT_ATTEMPTS = 5;
const MAX_IP_ATTEMPTS = 15;

const attempts = getRateLimitStore('live-code');

function assertAllowed(key: string, maxAttempts: number): void {
    const minutes = limitedMinutes(attempts, key, maxAttempts);
    if (minutes !== null) {
        throw new HttpError(429, `Too many attempts. Try again in ${minutes} minute(s).`);
    }
}

export function assertLiveCodeAllowed(key: string, ipKey?: string): void {
    assertAllowed(key, MAX_CLIENT_ATTEMPTS);
    if (ipKey) assertAllowed(ipKey, MAX_IP_ATTEMPTS);
}

export function recordLiveCodeFailure(key: string, ipKey?: string): void {
    const now = Date.now();
    recordAttempt(attempts, key, WINDOW_MS, now);
    if (ipKey) recordAttempt(attempts, ipKey, WINDOW_MS, now);
}

export function clearLiveCodeFailures(key: string): void {
    clearAttempts(attempts, key);
}
