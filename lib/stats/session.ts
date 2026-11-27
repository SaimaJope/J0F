import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { WindowLimiter } from "./limiter";

export const SESSION_COOKIE = "jf_stats_session";
export const NO_TRACK_COOKIE = "jf_no_track";
export const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 86_400_000;

export function statsPassword(): string | null {
  const value = process.env.STATS_PASSWORD;
  return value && value.trim() ? value : null;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time comparison: both sides are hashed to the same length first. */
export function passwordMatches(input: string, password: string): boolean {
  return timingSafeEqual(sha256(input), sha256(password));
}

// The signing key comes from the password, so changing STATS_PASSWORD signs
// everyone out.
function signature(expires: number, password: string): string {
  const key = sha256(`jobfuture-stats-session\n${password}`);
  return createHmac("sha256", key).update(`v1.${expires}`).digest("base64url");
}

export function createSession(password: string, now = Date.now()) {
  const expires = now + SESSION_MS;
  return { value: `v1.${expires}.${signature(expires, password)}`, expires: new Date(expires) };
}

export function verifySession(value: string | undefined, password: string, now = Date.now()) {
  if (!value || value.length > 200) return false;
  const match = /^v1\.(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match) return false;
  const expires = Number(match[1]);
  // Expired, or claiming a lifetime no session of ours ever has.
  if (expires <= now || expires > now + SESSION_MS + 60_000) return false;
  const expected = Buffer.from(signature(expires, password));
  const given = Buffer.from(match[2]);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// Failed sign-ins --------------------------------------------------------------

const MAX_FAILURES = 5;
const LOCK_MS = 60_000;

const FORGET_MS = 15 * 60_000;

const failures = new Map<string, { count: number; lockedUntil: number; last: number }>();
// Forged addresses could dodge the per-address lock, so all failures together
// are capped too.
const allFailures = new WindowLimiter(30, 60_000);
let globalLockUntil = 0;

/** Milliseconds until this address may try again, 0 when it may now. */
export function lockedFor(ip: string, now = Date.now()): number {
  const entry = failures.get(ip);
  const own = entry && entry.lockedUntil > now ? entry.lockedUntil - now : 0;
  return Math.max(own, globalLockUntil > now ? globalLockUntil - now : 0);
}

export function recordFailure(ip: string, now = Date.now()) {
  if (failures.size > 10_000) failures.clear();
  const entry = failures.get(ip) ?? { count: 0, lockedUntil: 0, last: 0 };
  // A served lock, or a quarter of an hour without mistakes, starts afresh.
  if ((entry.lockedUntil && entry.lockedUntil <= now) || now - entry.last > FORGET_MS) {
    entry.count = 0;
  }
  entry.count += 1;
  entry.last = now;
  entry.lockedUntil = entry.count >= MAX_FAILURES ? now + LOCK_MS : 0;
  failures.set(ip, entry);
  if (!allFailures.take("all", now)) globalLockUntil = now + LOCK_MS;
}

export function clearFailures(ip: string) {
  failures.delete(ip);
}
