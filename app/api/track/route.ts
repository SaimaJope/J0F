import { after } from "next/server";
import { deviceClass, isBot, normalizePath, referrerHost } from "../../../lib/stats/classify";
import { databaseConfigured } from "../../../lib/stats/db";
import { WindowLimiter, clientIp } from "../../../lib/stats/limiter";
import { recordPageView } from "../../../lib/stats/record";
import { NO_TRACK_COOKIE } from "../../../lib/stats/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 2048;

// A person reads a page or two a minute. 20 views a minute from one address
// is far beyond that, and caps what a script can add from it.
const perIp = new WindowLimiter(20, 60_000);
// X-Forwarded-For can be forged, so a script could pose as many addresses.
// This ceiling bounds the damage at a level the site never reaches by itself.
const overall = new WindowLimiter(300, 60_000);

let lastError = 0;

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
    if (!perIp.take(ip) || !overall.take("all")) return done();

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

/** The beacon must come from a page of this site, not from another site. */
function sameOrigin(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;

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
