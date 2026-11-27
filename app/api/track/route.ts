import { createHash } from "node:crypto";
import { after } from "next/server";
import { deviceClass, isBot, normalizePath, referrerHost } from "../../../lib/stats/classify";
import { databaseConfigured } from "../../../lib/stats/db";
import { WindowLimiter, clientIp, limitKey } from "../../../lib/stats/limiter";
import { recordPageView } from "../../../lib/stats/record";
import { NO_TRACK_COOKIE } from "../../../lib/stats/session";
import { helsinkiDate } from "../../../lib/stats/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 2048;

// A person reads a page or two a minute. 20 views a minute from one address
// is far beyond that, and caps what a script can add from it.
const perIp = new WindowLimiter(20, 60_000);
// Protects the database, far above anything the site sees by itself. Taken
// only after the per-address limit, so one source cannot use it all up.
const overall = new WindowLimiter(1200, 60_000);

// One address rarely brings many different browsers in a day: a household or
// an office, a few phones behind one mobile operator address. Past this many,
// a new browser from the same address is not counted that day, so a script
// cannot invent hundreds of visitors by changing its user agent.
const MAX_BROWSERS_PER_ADDRESS = 10;
const browsersToday = { day: "", seen: new Set<string>(), perAddress: new Map<string, number>() };

function newBrowserAllowed(ip: string, userAgent: string): boolean {
  const day = helsinkiDate();
  if (browsersToday.day !== day || browsersToday.seen.size > 100_000) {
    browsersToday.day = day;
    browsersToday.seen.clear();
    browsersToday.perAddress.clear();
  }
  // Kept only in memory and only as a hash, and forgotten at midnight.
  const key = createHash("sha256").update(`${ip}\n${userAgent}`).digest("base64url").slice(0, 22);
  if (browsersToday.seen.has(key)) return true;
  const count = browsersToday.perAddress.get(ip) ?? 0;
  if (count >= MAX_BROWSERS_PER_ADDRESS) return false;
  browsersToday.perAddress.set(ip, count + 1);
  browsersToday.seen.add(key);
  return true;
}

let lastError = 0;
let lastFlood = 0;

// Always the same quick, empty answer: a beacon has nothing to read and a
// prober learns nothing from it.
function done() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    if (!databaseConfigured()) return done();

    const headers = request.headers;
    if (headers.get("dnt") === "1" || headers.get("sec-gpc") === "1") return done();
    if (hasCookie(headers, NO_TRACK_COOKIE)) return done();
    if (!sameOrigin(headers)) return done();

    const userAgent = headers.get("user-agent") ?? "";
    if (isBot(userAgent)) return done();

    const body = await readBody(request);
    if (!body) return done();

    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      return done();
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return done();
    const beacon = data as Record<string, unknown>;

    const path = normalizePath(beacon.p);
    if (!path) return done();

    const ip = clientIp(headers);
    const key = limitKey(ip);
    if (!perIp.take(key)) return done();
    if (!overall.take("all")) {
      if (Date.now() - lastFlood > 10 * 60_000) {
        lastFlood = Date.now();
        console.warn("[stats] Over 1200 page views a minute; the rest of this minute is not counted.");
      }
      return done();
    }
    if (!newBrowserAllowed(key, userAgent)) return done();

    const host = headers.get("host");
    const view = {
      path,
      referrerHost: referrerHost(beacon.r, host),
      device: deviceClass(userAgent, beacon.t === 1),
      ip,
      userAgent
    };

    after(async () => {
      try {
        await recordPageView(view);
      } catch (error) {
        // One line a minute at most if the database is down.
        if (Date.now() - lastError > 60_000) {
          lastError = Date.now();
          console.error("[stats] Could not record a page view:", (error as Error).message);
        }
      }
    });
  } catch {
    // Never let tracking fail a page.
  }
  return done();
}

function hasCookie(headers: Headers, name: string): boolean {
  return (headers.get("cookie") ?? "").split(";").some((part) => part.trim().startsWith(`${name}=`));
}

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Whether this browser always sends Sec-Fetch-Site: Chrome and Edge since 76,
 * Firefox since 90, Safari since 16.4. A request that claims to be one of them
 * but lacks the header was not sent by that browser.
 */
function sendsFetchMetadata(userAgent: string): boolean {
  const chrome = /(?:Chrome|Chromium)\/(\d+)\./.exec(userAgent);
  if (chrome) return Number(chrome[1]) >= 80;
  const firefox = /Firefox\/(\d+)\./.exec(userAgent);
  if (firefox) return Number(firefox[1]) >= 90;
  const safari = /Version\/(\d+)\.(\d+).*Safari\//.exec(userAgent);
  if (safari) {
    const [major, minor] = [Number(safari[1]), Number(safari[2])];
    return major > 16 || (major === 16 && minor >= 4);
  }
  return false;
}

/** The beacon must come from a page of this site, not from another site. */
function sameOrigin(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  if (!site && sendsFetchMetadata(headers.get("user-agent") ?? "")) return false;

  const hosts = [headers.get("host"), headers.get("x-forwarded-host")]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.split(",")[0].trim().toLowerCase());
  if (hosts.length === 0) return false;

  const origin = headers.get("origin");
  const source = origin && origin !== "null" ? hostOf(origin) : hostOf(headers.get("referer"));
  return source !== null && hosts.includes(source);
}

async function readBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY) return null;
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
