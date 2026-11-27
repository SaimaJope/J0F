import { sourceName, trackedPages, type Device } from "./classify";
import { query } from "./db";
import { forgetOldSalts } from "./record";
import {
  addDays,
  dayBuckets,
  headlinePeriods,
  helsinkiNow,
  monthBuckets,
  percentChange,
  weekBuckets,
  type Bucket,
  type Change,
  type LocalNow,
  type Period
} from "./time";

// Every query turns Helsinki wall-clock times into instants with
// `::timestamp AT TIME ZONE`, and groups by the Helsinki calendar day.
const local = (n: number) => `($${n}::timestamp AT TIME ZONE 'Europe/Helsinki')`;

export type Headline = {
  id: Period["id"];
  label: string;
  visitors: number;
  pageviews: number;
  previousVisitors: number;
  change: Change;
  previousName: string;
};

export type SeriesPoint = Bucket & { visitors: number; pageviews: number };

export type Share = { name: string; visitors: number; share: number };

export type Report = {
  now: LocalNow;
  headlines: Headline[];
  series: { days: SeriesPoint[]; weeks: SeriesPoint[]; months: SeriesPoint[] };
  sources: Share[];
  pages: Array<Share & { pageviews: number }>;
  devices: Share[];
  total30: number;
};

const deviceNames: Record<Device, string> = {
  mobile: "Puhelin",
  desktop: "Tietokone",
  tablet: "Tabletti"
};

const otherSources = "Muut";
/** Distinct visitors in 30 days before an unknown referrer is named. */
const MIN_UNKNOWN_SOURCE = 3;

function n(value: unknown): number {
  return Number(value ?? 0) || 0;
}

function shares<T extends { name: string; visitors: number }>(rows: T[], total: number) {
  return rows.map((row) => ({ ...row, share: total ? row.visitors / total : 0 }));
}

export async function getReport(instant: Date = new Date()): Promise<Report> {
  const now = helsinkiNow(instant);
  // A quiet day records nothing, so old salts are dropped here as well.
  await forgetOldSalts(helsinkiNow().date);
  const periods = headlinePeriods(now);

  // Headline figures: one pass, two filtered counts per window. A visitor
  // hash changes every day, so distinct hashes over a window are the sum of
  // each day's visitors.
  const windows = periods.flatMap((period) => [period.current, period.previous]);
  const values: string[] = [];
  const columns = windows.map((window, index) => {
    values.push(window.from, window.to);
    const a = values.length - 1;
    const b = values.length;
    const where = `ts >= ${local(a)} AND ts < ${local(b)}`;
    return `count(*) FILTER (WHERE ${where}) AS pv${index},
            count(DISTINCT visitor) FILTER (WHERE ${where}) AS v${index}`;
  });
  const earliest = windows.reduce((min, window) => (window.from < min ? window.from : min), now.stamp);
  values.push(earliest);
  const [totals] = await query<Record<string, string>>(
    `SELECT ${columns.join(",\n")} FROM stats_pageviews WHERE ts >= ${local(values.length)}`,
    values
  );

  const headlines: Headline[] = periods.map((period, index) => {
    const visitors = n(totals[`v${index * 2}`]);
    const previousVisitors = n(totals[`v${index * 2 + 1}`]);
    return {
      id: period.id,
      label: period.label,
      visitors,
      pageviews: n(totals[`pv${index * 2}`]),
      previousVisitors,
      change: percentChange(visitors, previousVisitors),
      previousName: period.previousName
    };
  });

  // Chart: one row per Helsinki day, summed into weeks and months here.
  const days = dayBuckets(now.date);
  const weeks = weekBuckets(now.date);
  const months = monthBuckets(now.date);
  const from = [days[0].first, weeks[0].first, months[0].first].sort()[0];
  const daily = await query<{ day: string; pageviews: string; visitors: string }>(
    `SELECT to_char((ts AT TIME ZONE 'Europe/Helsinki')::date, 'YYYY-MM-DD') AS day,
            count(*) AS pageviews,
            count(DISTINCT visitor) AS visitors
       FROM stats_pageviews
      WHERE ts >= ${local(1)} AND ts < ${local(2)}
      GROUP BY 1`,
    [`${from} 00:00:00`, `${addDays(now.date, 1)} 00:00:00`]
  );
  const byDay = new Map(daily.map((row) => [row.day, row]));

  const fill = (buckets: Bucket[]): SeriesPoint[] =>
    buckets.map((bucket) => {
      let visitors = 0;
      let pageviews = 0;
      for (let day = bucket.first; day <= bucket.last; day = addDays(day, 1)) {
        const row = byDay.get(day);
        if (row) {
          visitors += n(row.visitors);
          pageviews += n(row.pageviews);
        }
      }
      return { ...bucket, visitors, pageviews };
    });

  // Breakdowns over the last 30 days. Source and device are those of each
  // visitor's first page view of the day; later views inside the site carry
  // no referrer of their own.
  const last30 = periods.find((period) => period.id === "days30")!.current;
  const range = [last30.from, last30.to];
  const within = `ts >= ${local(1)} AND ts < ${local(2)}`;

  const [entries, pageRows] = await Promise.all([
    query<{ referrer_host: string; device: string; visitors: string }>(
      `SELECT referrer_host, device, count(*) AS visitors
         FROM (SELECT DISTINCT ON (visitor) visitor, referrer_host, device
                 FROM stats_pageviews
                WHERE ${within}
                ORDER BY visitor, ts, id) AS first_views
        GROUP BY referrer_host, device`,
      range
    ),
    query<{ path: string; visitors: string; pageviews: string }>(
      `SELECT path, count(DISTINCT visitor) AS visitors, count(*) AS pageviews
         FROM stats_pageviews
        WHERE ${within}
        GROUP BY path`,
      range
    )
  ]);

  const total30 = entries.reduce((sum, row) => sum + n(row.visitors), 0);

  // A host the site does not know by name is shown only once several
  // visitors have come from it; one script cannot put its own text there.
  const hostVisitors = new Map<string, number>();
  for (const row of entries) {
    hostVisitors.set(row.referrer_host, (hostVisitors.get(row.referrer_host) ?? 0) + n(row.visitors));
  }

  const sourceTotals = new Map<string, number>();
  const deviceTotals = new Map<string, number>();
  for (const row of entries) {
    let source = sourceName(row.referrer_host);
    if (source === row.referrer_host && (hostVisitors.get(row.referrer_host) ?? 0) < MIN_UNKNOWN_SOURCE) {
      source = otherSources;
    }
    sourceTotals.set(source, (sourceTotals.get(source) ?? 0) + n(row.visitors));
    const device = deviceNames[row.device as Device] ?? deviceNames.desktop;
    deviceTotals.set(device, (deviceTotals.get(device) ?? 0) + n(row.visitors));
  }

  // Largest first; past six, the rest are folded into "Muut", which comes last.
  const other = sourceTotals.get(otherSources) ?? 0;
  sourceTotals.delete(otherSources);
  const ranked = [...sourceTotals]
    .map(([name, visitors]) => ({ name, visitors }))
    .sort((a, b) => b.visitors - a.visitors || a.name.localeCompare(b.name, "fi"));
  const named = ranked.length + (other ? 1 : 0) > 6 ? ranked.slice(0, 5) : ranked;
  const rest = other + ranked.slice(named.length).reduce((sum, row) => sum + row.visitors, 0);
  const sources = rest ? [...named, { name: otherSources, visitors: rest }] : named;

  const pages = trackedPages.map((page) => {
    const row = pageRows.find((candidate) => candidate.path === page.path);
    return { name: page.name, visitors: n(row?.visitors), pageviews: n(row?.pageviews) };
  });
  pages.sort((a, b) => b.visitors - a.visitors);

  // Fixed order, so the three rows never swap places.
  const devices = (["Puhelin", "Tietokone", "Tabletti"] as const).map((name) => ({
    name,
    visitors: deviceTotals.get(name) ?? 0
  }));

  return {
    now,
    headlines,
    series: { days: fill(days), weeks: fill(weeks), months: fill(months) },
    sources: shares(sources, total30),
    pages: shares(pages, total30),
    devices: shares(devices, total30),
    total30
  };
}
