// Calendar arithmetic in Europe/Helsinki time.
//
// A calendar date is carried as "YYYY-MM-DD" and a local wall-clock time as
// "YYYY-MM-DD HH:MM:SS". Dates are added and compared through Date.UTC, where
// every day is 24 hours long, so a DST change never shifts a bucket. Turning a
// local time into an instant is left to PostgreSQL
// (`$1::timestamp AT TIME ZONE 'Europe/Helsinki'`), which knows the tz rules.

export const TIME_ZONE = "Europe/Helsinki";

const partsFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

export type LocalNow = { date: string; time: string; stamp: string };

/** Helsinki calendar date and wall-clock time of an instant. */
export function helsinkiNow(instant: Date = new Date()): LocalNow {
  const parts: Record<string, string> = {};
  for (const part of partsFormat.formatToParts(instant)) parts[part.type] = part.value;
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const time = `${parts.hour}:${parts.minute}:${parts.second}`;
  return { date, time, stamp: `${date} ${time}` };
}

export function helsinkiDate(instant: Date = new Date()): string {
  return helsinkiNow(instant).date;
}

function toUtc(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const value = toUtc(date);
  value.setUTCDate(value.getUTCDate() + days);
  return fromUtc(value);
}

/** First day of the month `months` months away from the month of `date`. */
export function addMonths(date: string, months: number): string {
  const value = toUtc(date);
  return fromUtc(new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + months, 1)));
}

export function monthStart(date: string): string {
  return `${date.slice(0, 8)}01`;
}

export function daysInMonth(date: string): number {
  const value = toUtc(date);
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0)).getUTCDate();
}

/** 1 = Monday … 7 = Sunday */
export function isoWeekday(date: string): number {
  return toUtc(date).getUTCDay() || 7;
}

export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** ISO 8601 week number and week-numbering year. */
export function isoWeek(date: string): { year: number; week: number } {
  // The week belongs to the year its Thursday falls in.
  const thursday = toUtc(addDays(date, 4 - isoWeekday(date)));
  const year = thursday.getUTCFullYear();
  const firstDay = Date.UTC(year, 0, 1);
  const week = Math.floor((thursday.getTime() - firstDay) / 86_400_000 / 7) + 1;
  return { year, week };
}

export const monthNames = [
  "tammikuu",
  "helmikuu",
  "maaliskuu",
  "huhtikuu",
  "toukokuu",
  "kesäkuu",
  "heinäkuu",
  "elokuu",
  "syyskuu",
  "lokakuu",
  "marraskuu",
  "joulukuu"
];

// Genitive: "lokakuun samaan aikaan"
const monthGenitives = monthNames.map((name) => `${name}n`);

// Short forms as Finnish calendars print them.
const monthShort = [
  "tammi",
  "helmi",
  "maalis",
  "huhti",
  "touko",
  "kesä",
  "heinä",
  "elo",
  "syys",
  "loka",
  "marras",
  "joulu"
];

const weekdayShort = ["ma", "ti", "ke", "to", "pe", "la", "su"];

function ymd(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}

export function monthName(date: string) {
  return monthNames[ymd(date).m - 1];
}

export function monthGenitive(date: string) {
  return monthGenitives[ymd(date).m - 1];
}

export function monthShortName(date: string) {
  return monthShort[ymd(date).m - 1];
}

/** "27.11." */
export function dayMonth(date: string) {
  const { m, d } = ymd(date);
  return `${d}.${m}.`;
}

/** "pe 27.11.2026" */
export function fullDay(date: string) {
  const { y } = ymd(date);
  return `${weekdayShort[isoWeekday(date) - 1]} ${dayMonth(date)}${y}`;
}

/** "23.–29.11.2026", "30.11.–6.12.2026", "29.12.2025–4.1.2026" */
export function dayRange(first: string, last: string) {
  const a = ymd(first);
  const b = ymd(last);
  if (a.y !== b.y) return `${a.d}.${a.m}.${a.y}–${b.d}.${b.m}.${b.y}`;
  if (a.m !== b.m) return `${a.d}.${a.m}.–${b.d}.${b.m}.${b.y}`;
  return `${a.d}.–${b.d}.${b.m}.${b.y}`;
}

export function weekLabel(date: string) {
  return `vko ${isoWeek(date).week}`;
}

export type Bucket = {
  key: string;
  /** First and last local calendar day in the bucket. */
  first: string;
  last: string;
  /** Axis label */
  label: string;
  /** Long description for the readout and the data table */
  title: string;
  /** The bucket contains today, so it is not over yet. */
  current: boolean;
  /** Whether the axis label is shown on narrow screens too */
  tickNarrow: boolean;
  /** Whether the axis label is shown at all */
  tick: boolean;
};

export function dayBuckets(today: string, count = 30): Bucket[] {
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(today, index - count + 1);
    const monday = isoWeekday(date) === 1;
    return {
      key: date,
      first: date,
      last: date,
      label: dayMonth(date),
      title: fullDay(date),
      current: date === today,
      tick: monday,
      tickNarrow: monday
    };
  });
}

export function weekBuckets(today: string, count = 12): Bucket[] {
  const thisWeek = weekStart(today);
  return Array.from({ length: count }, (_, index) => {
    const first = addDays(thisWeek, (index - count + 1) * 7);
    const last = addDays(first, 6);
    const { week } = isoWeek(first);
    return {
      key: first,
      first,
      last,
      label: weekLabel(first),
      title: `Viikko ${week}, ${dayRange(first, last)}`,
      current: first === thisWeek,
      tick: true,
      // Every other label on phones, counted back from the current week.
      tickNarrow: (count - 1 - index) % 2 === 0
    };
  });
}

export function monthBuckets(today: string, count = 12): Bucket[] {
  return Array.from({ length: count }, (_, index) => {
    const first = addMonths(today, index - count + 1);
    const last = addDays(addMonths(first, 1), -1);
    const name = monthName(first);
    return {
      key: first,
      first,
      last,
      label: monthShortName(first),
      title: `${name[0].toUpperCase()}${name.slice(1)} ${first.slice(0, 4)}`,
      current: first === monthStart(today),
      tick: true,
      tickNarrow: (count - 1 - index) % 2 === 0
    };
  });
}

// Headline periods -----------------------------------------------------------

export type Window = { from: string; to: string };

export type Period = {
  id: "today" | "week" | "days30" | "month";
  label: string;
  current: Window;
  previous: Window;
  /** "edelliseen 7 päivään" */
  versus: string;
  /** "edellisinä 7 päivänä", used when the previous period had no visitors */
  previousName: string;
};

/**
 * The four headline periods and the equal periods before them, as local
 * wall-clock windows [from, to). Every current period runs up to now, so its
 * previous period stops at the same time of day: comparing a day that is
 * still going on with a whole day would make every morning look like a drop.
 */
export function headlinePeriods(now: LocalNow): Period[] {
  const { date: today, time, stamp } = now;
  const at = (date: string) => `${date} ${time}`;
  const start = (date: string) => `${date} 00:00:00`;

  const rolling = (days: number): Pick<Period, "current" | "previous"> => ({
    current: { from: start(addDays(today, 1 - days)), to: stamp },
    previous: { from: start(addDays(today, 1 - 2 * days)), to: at(addDays(today, -days)) }
  });

  // Month to date against the same stretch of the previous month. On the 31st,
  // a 30-day previous month is counted whole.
  const thisMonth = monthStart(today);
  const lastMonth = addMonths(today, -1);
  const day = Number(today.slice(8, 10));
  const lastMonthDays = daysInMonth(lastMonth);
  const previousMonthEnd =
    day > lastMonthDays ? start(thisMonth) : at(addDays(lastMonth, day - 1));

  return [
    {
      id: "today",
      label: "Tänään",
      ...rolling(1),
      versus: "eiliseen samaan aikaan",
      previousName: "eilen samaan aikaan"
    },
    {
      id: "week",
      label: "Viimeiset 7 päivää",
      ...rolling(7),
      versus: "edelliseen 7 päivään",
      previousName: "edellisinä 7 päivänä"
    },
    {
      id: "days30",
      label: "Viimeiset 30 päivää",
      ...rolling(30),
      versus: "edelliseen 30 päivään",
      previousName: "edellisinä 30 päivänä"
    },
    {
      id: "month",
      label: "Tämä kuukausi",
      current: { from: start(thisMonth), to: stamp },
      previous: { from: start(lastMonth), to: previousMonthEnd },
      versus: `${monthGenitive(lastMonth)} samaan aikaan`,
      previousName: `${monthName(lastMonth).replace(/u$/, "ussa")} samaan aikaan`
    }
  ];
}

// Change against the previous period -----------------------------------------

export type Change =
  | { kind: "up" | "down"; percent: number }
  | { kind: "flat" }
  | { kind: "none" } // both periods empty
  | { kind: "new" }; // nothing before, something now

export function percentChange(current: number, previous: number): Change {
  if (previous === 0) return current === 0 ? { kind: "none" } : { kind: "new" };
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { kind: "flat" };
  return { kind: percent > 0 ? "up" : "down", percent: Math.abs(percent) };
}
