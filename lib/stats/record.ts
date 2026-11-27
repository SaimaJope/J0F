import { createHash, randomBytes } from "node:crypto";
import type { Device, TrackedPath } from "./classify";
import { query } from "./db";
import { helsinkiDate } from "./time";

export type PageView = {
  path: TrackedPath;
  referrerHost: string;
  device: Device;
  ip: string;
  userAgent: string;
};

/** Deletes the salts of the days before `day`; only today's is ever used. */
export async function forgetOldSalts(day: string = helsinkiDate()): Promise<void> {
  await query("DELETE FROM stats_salts WHERE day < $1::date", [day]);
}

// The salt of the current Helsinki day, cached for the process.
let cachedSalt: { day: string; salt: string } | null = null;

async function dailySalt(day: string): Promise<string> {
  if (cachedSalt?.day === day) return cachedSalt.salt;

  // A new day: forget every earlier salt, so that yesterday's visitor hashes
  // can never be recomputed from an address again.
  await forgetOldSalts(day);
  await query("INSERT INTO stats_salts (day, salt) VALUES ($1::date, $2) ON CONFLICT (day) DO NOTHING", [
    day,
    randomBytes(32).toString("hex")
  ]);
  const rows = await query<{ salt: string }>("SELECT salt FROM stats_salts WHERE day = $1::date", [day]);
  const salt = rows[0].salt;
  cachedSalt = { day, salt };
  return salt;
}

/**
 * Stores one page view. The visitor is a hash of the day's random salt, the
 * address and the browser; neither of the latter two is stored, and once the
 * salt is deleted the hash cannot be traced back.
 */
export async function recordPageView(view: PageView, now = new Date()): Promise<void> {
  const day = helsinkiDate(now);
  const salt = await dailySalt(day);
  const visitor = createHash("sha256")
    .update(`${salt}\n${view.ip}\n${view.userAgent}`)
    .digest("hex")
    .slice(0, 20);

  await query(
    "INSERT INTO stats_pageviews (ts, path, referrer_host, device, visitor) VALUES ($1, $2, $3, $4, $5)",
    [now, view.path, view.referrerHost, view.device, visitor]
  );
}
