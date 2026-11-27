import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { databaseConfigured, query } from "./db";
import { WindowLimiter } from "./limiter";

export const SESSION_COOKIE = "jf_stats_session";
export const NO_TRACK_COOKIE = "jf_no_track";
export const SESSION_DAYS = 14;
const SESSION_MS = SESSION_DAYS * 86_400_000;

/** Shorter passwords turn the page off: they could be guessed. */
export const MIN_PASSWORD_LENGTH = 16;

let shortLogged = false;

export function statsPassword(): string | null {
  const value = process.env.STATS_PASSWORD;
  if (!value || !value.trim()) return null;
  if (value.trim().length < MIN_PASSWORD_LENGTH) {
    if (!shortLogged) {
      shortLogged = true;
      console.error(`[stats] STATS_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    return null;
  }
  return value;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time comparison: both sides are hashed to the same length first. */
export function passwordMatches(input: string, password: string): boolean {
  return timingSafeEqual(sha256(input), sha256(password));
}

// Sessions ---------------------------------------------------------------------
//
// The cookie is signed with a key derived from the password, so changing
// STATS_PASSWORD signs everyone out. With a database, each session also has a
// row, so signing out ends that session for good, even for a copied cookie:
//   v2.<expires>.<id>.<hmac>  (database)
//   v1.<expires>.<hmac>       (no database: signed only)

function signature(payload: string, password: string): string {
  const key = sha256(`jobfuture-stats-session\n${password}`);
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function signatureMatches(payload: string, given: string, password: string): boolean {
  const expected = Buffer.from(signature(payload, password));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function createSession(password: string, now = Date.now()) {
  const expires = now + SESSION_MS;
  if (!databaseConfigured()) {
    const payload = `v1.${expires}`;
    return { value: `${payload}.${signature(payload, password)}`, expires: new Date(expires) };
  }
  const id = randomBytes(18).toString("base64url");
  await query("DELETE FROM stats_sessions WHERE expires <= now()");
  await query("INSERT INTO stats_sessions (id, expires) VALUES ($1, $2)", [id, new Date(expires)]);
  const payload = `v2.${expires}.${id}`;
  return { value: `${payload}.${signature(payload, password)}`, expires: new Date(expires) };
}

type Parsed = { expires: number; id: string | null };

/** The cookie's contents when its signature and lifetime check out. */
function parseSession(value: string | undefined, password: string, now: number): Parsed | null {
  if (!value || value.length > 200) return null;
  const match = databaseConfigured()
    ? /^(v2\.(\d{13})\.([A-Za-z0-9_-]{24}))\.([A-Za-z0-9_-]{43})$/.exec(value)
    : /^(v1\.(\d{13}))()\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match) return null;
  const expires = Number(match[2]);
  // Expired, or claiming a lifetime no session of ours ever has.
  if (expires <= now || expires > now + SESSION_MS + 60_000) return null;
  if (!signatureMatches(match[1], match[4], password)) return null;
  return { expires, id: match[3] || null };
}

/**
 * Whether the cookie belongs to a live session. Throws when the database
 * cannot be asked, so that the page can say so instead of asking to sign in.
 */
export async function verifySession(
  value: string | undefined,
  password: string,
  now = Date.now()
): Promise<boolean> {
  const session = parseSession(value, password, now);
  if (!session) return false;
  if (!session.id) return true;
  const rows = await query("SELECT 1 FROM stats_sessions WHERE id = $1 AND expires > now()", [
    session.id
  ]);
  return rows.length > 0;
}

/** Ends the cookie's session on the server. */
export async function endSession(value: string | undefined, password: string, now = Date.now()) {
  const session = parseSession(value, password, now);
  if (!session?.id) return;
  await query("DELETE FROM stats_sessions WHERE id = $1 OR expires <= now()", [session.id]);
}

// Failed sign-ins --------------------------------------------------------------
//
// Each address gets five tries; then it is locked for a minute, and every
// further miss doubles the lock, up to about an hour. A quarter of an hour
// without mistakes after a lock ends starts afresh. There is deliberately no
// lock for everyone at once: anybody could then keep the owner out with the
// right password. The long password does that job instead.

const MAX_FAILURES = 5;
const LOCK_MS = 60_000;
const FORGET_MS = 15 * 60_000;

const failures = new Map<string, { count: number; lockedUntil: number; last: number }>();
// Many misses from everywhere at once: answer each a little slower.
const allFailures = new WindowLimiter(30, 60_000);

/** Milliseconds until this address may try again, 0 when it may now. */
export function lockedFor(ip: string, now = Date.now()): number {
  const entry = failures.get(ip);
  return entry && entry.lockedUntil > now ? entry.lockedUntil - now : 0;
}

/** A pause before checking a password while many guesses are coming in. */
export function failureBrakeMs(now = Date.now()): number {
  return allFailures.count("all", now) > 30 ? 1000 : 0;
}

export function recordFailure(ip: string, now = Date.now()) {
  if (failures.size > 10_000) failures.clear();
  const entry = failures.get(ip) ?? { count: 0, lockedUntil: 0, last: 0 };
  if (now - Math.max(entry.last, entry.lockedUntil) > FORGET_MS) entry.count = 0;
  entry.count += 1;
  entry.last = now;
  entry.lockedUntil =
    entry.count >= MAX_FAILURES ? now + LOCK_MS * 2 ** Math.min(entry.count - MAX_FAILURES, 6) : 0;
  failures.set(ip, entry);
  allFailures.take("all", now);
}

export function clearFailures(ip: string) {
  failures.delete(ip);
}
