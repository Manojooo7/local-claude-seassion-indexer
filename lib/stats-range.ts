// The stats page's time ranges and buckets. Pure, so it can be tested without a database.
// Days are the computer's local days, the same as SQLite's 'localtime'.

export const RANGES = [
  { value: "7d", label: "Last 7 days", days: 7 },
  { value: "30d", label: "Last 30 days", days: 30 },
  { value: "90d", label: "Last 90 days", days: 90 },
  { value: "1y", label: "Last year", days: 365 },
  { value: "all", label: "All time", days: 0 },
] as const;
export type RangeValue = (typeof RANGES)[number]["value"];
export const DEFAULT_RANGE: RangeValue = "30d";

/** Ranges longer than this are counted per month instead of per day. */
export const MAX_DAILY_DAYS = 92;

export type Bucket = "day" | "month";
export type Period = { key: string; label: string; start: number };

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-26" or "2026-12": the same keys SQLite's strftime gives with 'localtime'. */
export function bucketKey(ts: number, bucket: Bucket): string {
  const d = new Date(ts);
  const month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  return bucket === "month" ? month : `${month}-${pad(d.getDate())}`;
}

/** The strftime format for a bucket. */
export const bucketFormat = (bucket: Bucket) => (bucket === "month" ? "%Y-%m" : "%Y-%m-%d");

/** Local midnight `days - 1` days before `now`, so the range includes today. */
export function rangeStart(days: number, now = Date.now()): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (days - 1)).getTime();
}

export function parseRange(v: string | undefined): (typeof RANGES)[number] {
  return RANGES.find((r) => r.value === v) ?? RANGES.find((r) => r.value === DEFAULT_RANGE)!;
}

export function bucketFor(start: number, now = Date.now()): Bucket {
  return now - start > MAX_DAILY_DAYS * 86_400_000 ? "month" : "day";
}

const dayLabel = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const monthLabel = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric" });

/** Every day or month from `start` to `now`, oldest first, so empty ones show as gaps. */
export function periods(start: number, bucket: Bucket, now = Date.now()): Period[] {
  const out: Period[] = [];
  const s = new Date(start);
  let d = bucket === "month" ? new Date(s.getFullYear(), s.getMonth(), 1) : new Date(s.getFullYear(), s.getMonth(), s.getDate());
  // A cap, in case the oldest timestamp is nonsense (a year 1970 entry).
  while (d.getTime() <= now && out.length < 1200) {
    out.push({ key: bucketKey(d.getTime(), bucket), label: (bucket === "month" ? monthLabel : dayLabel).format(d), start: d.getTime() });
    d = bucket === "month" ? new Date(d.getFullYear(), d.getMonth() + 1, 1) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  return out;
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** 950, 12.3K, 4.5M: for token counts, which run into the billions. */
export function compactNumber(n: number): string {
  return n < 10_000 ? n.toLocaleString("en") : compact.format(n);
}
