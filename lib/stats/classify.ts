// Pure helpers that decide what a page view is: which page, which device,
// where it came from, and whether a person sent it at all.

/** Public pages that are counted, with their names on the dashboard. */
export const trackedPages = [
  { path: "/", name: "Etusivu" },
  { path: "/kuntotutkimukset", name: "Kuntotutkimukset" }
] as const;

export type TrackedPath = (typeof trackedPages)[number]["path"];

const known = new Set<string>(trackedPages.map((page) => page.path));

/**
 * The tracked path a beacon refers to, or null. Query strings and fragments
 * are dropped, one trailing slash is tolerated, anything else is rejected.
 */
export function normalizePath(value: unknown): TrackedPath | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) return null;
  let path = value.split(/[?#]/, 1)[0];
  if (path.includes("//")) return null;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return known.has(path) ? (path as TrackedPath) : null;
}

// Crawlers, link previewers, monitors, HTTP libraries and automated browsers.
// "cubot" is a phone brand, not a crawler.
const botPattern =
  /bot|crawl|spider|slurp|scrap|archiv|facebookexternalhit|facebookcatalog|meta-externalagent|embedly|quora link preview|whatsapp|telegram|skype|discord|slack|vkshare|pinterest|preview|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|statuscake|site24x7|headless|phantomjs|puppeteer|playwright|selenium|webdriver|cypress|electron|curl|wget|httpie|python|aiohttp|httpx|java\/|okhttp|apache-httpclient|go-http-client|libwww|perl|ruby|php|node-fetch|axios|undici|deno|bun\/|postman|insomnia|feed|rss|validator|checker|scan|nmap|masscan|zgrab|semrush|ahrefs|mj12|dotbot|petalbot|yandex|baidu|bytespider|gptbot|chatgpt|claude|anthropic|perplexity|ccbot|amazonbot|applebot|bingpreview|google-|googleother|adsbot|mediapartners|ia_archiver/i;

export function isBot(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").trim();
  if (ua.length < 20 || ua.length > 1000) return true;
  // Every browser a person uses still opens with this token.
  if (!ua.startsWith("Mozilla/")) return true;
  return botPattern.test(ua.replace(/cubot/gi, ""));
}

export type Device = "mobile" | "tablet" | "desktop";

/**
 * Device class from the user agent. iPads since iPadOS 13 claim to be a Mac;
 * the beacon tells those apart by touch support (`touchMac`).
 */
export function deviceClass(userAgent: string, touchMac = false): Device {
  if (/iPad|Tablet|PlayBook|Silk|Kindle|Nexus (7|9|10)\b/i.test(userAgent)) return "tablet";
  if (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) return "tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone|BlackBerry|Opera Mini/i.test(userAgent)) {
    return "mobile";
  }
  if (touchMac && /Macintosh/i.test(userAgent)) return "tablet";
  return "desktop";
}

/**
 * Host part of a referrer URL, lower case and without "www.". Empty for direct
 * visits, for anything that is not an http(s) URL and for the site itself.
 */
export function referrerHost(referrer: unknown, ownHost: string | null): string {
  if (typeof referrer !== "string" || referrer.length === 0 || referrer.length > 2000) return "";
  let host: string;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    host = url.hostname.toLowerCase();
  } catch {
    return "";
  }
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  if (!/^[a-z0-9.-]{1,253}$/.test(host) || !host.includes(".")) return "";
  const own = (ownHost ?? "").toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");
  if (own && host === own) return "";
  return host;
}

const sourceGroups: Array<[RegExp, string]> = [
  [/(^|\.)google\.(com?\.)?[a-z]{2,3}$/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "X (Twitter)"],
  [/(^|\.)(yahoo\.com)$/, "Yahoo"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"]
];

export const directVisit = "Suora käynti";

/** Friendly name for a stored referrer host. */
export function sourceName(host: string): string {
  if (!host) return directVisit;
  for (const [pattern, name] of sourceGroups) if (pattern.test(host)) return name;
  return host;
}
