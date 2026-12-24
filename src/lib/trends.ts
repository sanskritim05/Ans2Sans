import type { Place } from "./types";

type Trend = NonNullable<Place["trend"]>;
const DAY = 86_400_000;

/** Compare the latest two complete weeks of daily article views. Missing days are
 * unknown, not zero. Use consecutive dates and exclude partially reported days. */
export function trendFromPageviews(
  pageviews: Record<string, number | null> | undefined,
): Trend | undefined {
  const entries = Object.entries(pageviews ?? {})
    .filter(
      ([date, views]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        typeof views === "number" &&
        Number.isFinite(views) &&
        views >= 0,
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14);
  if (entries.length !== 14) return undefined;
  for (let i = 1; i < entries.length; i++) {
    if (Date.parse(entries[i]![0]) - Date.parse(entries[i - 1]![0]) !== DAY) return undefined;
  }
  const sum = (range: typeof entries) => range.reduce((n, [, views]) => n + (views ?? 0), 0);
  return {
    through: entries[13]![0],
    previousViews: sum(entries.slice(0, 7)),
    recentViews: sum(entries.slice(7)),
  };
}

/** Do not mark a place trendy on an old, low-volume, or negligible change. */
export function isTrending(trend: Place["trend"], now = Date.now()): boolean {
  if (!trend) return false;
  const age = now - Date.parse(trend.through);
  return (
    age >= -DAY &&
    age <= 14 * DAY &&
    trend.recentViews >= 350 &&
    trend.recentViews - trend.previousViews >= 100 &&
    trend.recentViews >= trend.previousViews * 1.4
  );
}

export function needsTrendRefresh(trend: Place["trend"], now = Date.now()): boolean {
  return !trend || now - Date.parse(trend.through) > 3 * DAY;
}
