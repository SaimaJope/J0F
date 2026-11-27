import { BlockList, isIP } from "node:net";

// Fixed-window counters kept in memory. Good enough for one small server
// process: they reset on restart, which only ever errs towards letting
// someone in.

export class WindowLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000
  ) {}

  /** Counts one hit; false when the key is over its limit for this window. */
  take(key: string, now = Date.now()): boolean {
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.sweep(now);
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.limit;
  }

  /** Hits counted for the key in its current window. */
  count(key: string, now = Date.now()): number {
    const entry = this.hits.get(key);
    return entry && entry.resetAt > now ? entry.count : 0;
  }

  private sweep(now: number) {
    if (this.hits.size < this.maxKeys) return;
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
    // Still full of live keys: start over rather than grow without bound.
    if (this.hits.size >= this.maxKeys) this.hits.clear();
  }
}

// Client address -------------------------------------------------------------
//
// Render's proxy appends to the X-Forwarded-For list a client sends, so the
// first entries are whatever the client wrote. Only entries added after the
// client's own are trustworthy: walking from the right, the first address
// that is neither a private hop inside the platform nor a Cloudflare edge (the
// CDN in front of Render) is the address the request really came from.
// TRUSTED_PROXY_HOPS=n overrides this with "the n-th entry from the right".

// Loopback, private, link-local, carrier-grade NAT and other non-routable
// ranges: hops inside a hosting platform, never a visitor's public address.
const internal = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16]
] as const) {
  internal.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 127],
  ["fc00::", 7],
  ["fe80::", 10]
] as const) {
  internal.addSubnet(net, prefix, "ipv6");
}

// https://www.cloudflare.com/ips/
const cloudflare = new BlockList();
for (const range of [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22"
]) {
  const [net, prefix] = range.split("/");
  cloudflare.addSubnet(net, Number(prefix), "ipv4");
}
for (const range of [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32"
]) {
  const [net, prefix] = range.split("/");
  cloudflare.addSubnet(net, Number(prefix), "ipv6");
}

/** A bare address from one list entry: no port, no brackets, IPv4 unmapped. */
function cleanAddress(entry: string): string | null {
  let value = entry.trim().toLowerCase();
  if (value.startsWith("[")) value = value.slice(1, value.indexOf("]") > 0 ? value.indexOf("]") : undefined);
  else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(value)) value = value.slice(0, value.lastIndexOf(":"));
  if (value.startsWith("::ffff:") && isIP(value.slice(7)) === 4) value = value.slice(7);
  return isIP(value) ? value : null;
}

function family(address: string): "ipv4" | "ipv6" {
  return isIP(address) === 4 ? "ipv4" : "ipv6";
}

function isPlatformHop(address: string): boolean {
  const type = family(address);
  return internal.check(address, type) || cloudflare.check(address, type);
}

function trustedHops(): number | null {
  const value = Number(process.env.TRUSTED_PROXY_HOPS?.trim() || "");
  return Number.isInteger(value) && value >= 1 && value <= 10 ? value : null;
}

let shapeLogged = false;

// Once per process in production: what the platform sends, without any
// address, so the choice above can be confirmed from the logs.
function logShape(headers: Headers, entries: string[]) {
  if (shapeLogged || process.env.NODE_ENV !== "production") return;
  shapeLogged = true;
  const kinds = entries.map((entry) => {
    const address = cleanAddress(entry);
    if (!address) return "invalid";
    const type = family(address);
    if (internal.check(address, type)) return "private";
    if (cloudflare.check(address, type)) return "cloudflare";
    return "public";
  });
  const present = ["true-client-ip", "cf-connecting-ip", "x-real-ip"].filter((name) => headers.has(name));
  console.log(
    `[stats] X-Forwarded-For has ${entries.length} entries (${kinds.join(", ") || "none"}); ` +
      `other address headers: ${present.join(", ") || "none"}`
  );
}

/**
 * The address the request came from, as far as the proxies in front of the
 * app vouch for it. A missing header gives one shared "unknown" bucket.
 */
export function clientIp(headers: Headers): string {
  const entries = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(-20);
  logShape(headers, entries);

  const hops = trustedHops();
  if (hops !== null) {
    const entry = entries.length >= hops ? entries[entries.length - hops] : undefined;
    return (entry && cleanAddress(entry)) || "unknown";
  }

  const addresses = entries.map(cleanAddress);
  for (let i = addresses.length - 1; i >= 0; i--) {
    const address = addresses[i];
    if (address && !isPlatformHop(address)) return address;
  }
  // Only platform hops (a local server, a request from inside the network):
  // the nearest one is the best we have.
  for (let i = addresses.length - 1; i >= 0; i--) {
    if (addresses[i]) return addresses[i]!;
  }
  return "unknown";
}

/**
 * The key a limit is counted under. One IPv6 connection owns a whole /64 and
 * can pick any address in it, so IPv6 addresses are limited by their /64.
 */
export function limitKey(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::")
    ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    : left;
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
