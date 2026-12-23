import type { Place, Trip } from "./types";

export type TrendSource = { title: string; url: string; publishedDate: string };
export type TrendSignal = "now" | "seasonal";
export type WebTrend = {
  checkedAt: string;
  curatedUntil?: string; // expiration for an explicitly dated, source-backed snapshot
  travelMonth?: string; // legacy saved data
  reason: string;
  newOrSeasonal: boolean;
  signal?: TrendSignal;
  activeFrom?: string;
  activeThrough?: string;
  sources: TrendSource[];
};
export type TripWindow = { startDate: string; endDate: string };
export const TREND_CACHE_MS = 24 * 60 * 60_000;
const DAY = 86_400_000;
const SOURCE_MAX_AGE = 90 * DAY;

export function dateOnly(s: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function overlapsWindow(from: string, through: string, window: TripWindow) {
  return (
    dateOnly(from) &&
    dateOnly(through) &&
    dateOnly(window.startDate) &&
    dateOnly(window.endDate) &&
    from <= through &&
    window.startDate <= window.endDate &&
    from <= window.endDate &&
    through >= window.startDate
  );
}

export function sourceDomain(url: string): string {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return "";
    const domain = u.hostname.toLowerCase().replace(/^www\./, "");
    if (
      !domain.includes(".") ||
      /(^|\.)(wikipedia\.org|wikimedia\.org|google\.com|bing\.com)$/.test(domain)
    )
      return "";
    const labels = domain.split(".");
    const last = labels.at(-1)!;
    const second = labels.at(-2)!;
    const parts = last.length === 2 && ["co", "com", "org", "net"].includes(second) ? 3 : 2;
    return labels.slice(-parts).join(".");
  } catch {
    return "";
  }
}

/** Accept a source's stated publication/update month rather than inventing a day.
 * An undated general listing never establishes recent popularity. */
function sourceAge(s: string, now: number) {
  const day = /^\d{4}-\d{2}$/.test(s) ? s + "-01" : s;
  return dateOnly(day) ? now - Date.parse(day) : Infinity;
}
export function recentTrendSources(sources: TrendSource[], now = Date.now()): TrendSource[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    const domain = sourceDomain(source.url);
    const age = sourceAge(source.publishedDate, now);
    if (!domain || !source.title.trim() || age < 0 || age > SOURCE_MAX_AGE || seen.has(domain))
      return false;
    seen.add(domain);
    return true;
  });
}

export function isWebTrending(trend: WebTrend | undefined, now = Date.now()): trend is WebTrend {
  if (!trend || !trend.reason.trim()) return false;
  const age = now - Date.parse(trend.checkedAt);
  if (!Number.isFinite(age) || age < 0 || !!trend.curatedUntil || age >= TREND_CACHE_MS)
    return false;
  if (trend.signal === "seasonal") {
    return (
      !!trend.activeFrom &&
      !!trend.activeThrough &&
      dateOnly(trend.activeFrom) &&
      dateOnly(trend.activeThrough) &&
      trend.activeFrom <= trend.activeThrough &&
      trend.activeThrough >= new Date(now).toISOString().slice(0, 10) &&
      trend.sources.some((s) => sourceDomain(s.url) && s.title.trim())
    );
  }
  const sources = recentTrendSources(trend.sources, now);
  // V2 searches require a source that explicitly describes recent attention.
  // Keep existing saved legacy trend validation unchanged.
  return trend.signal === "now"
    ? sources.length >= 1
    : sources.length >= 2 || (sources.length === 1 && trend.newOrSeasonal);
}

export function trendFitsTrip(
  trend: WebTrend | undefined,
  trip: TripWindow,
  now = Date.now(),
): trend is WebTrend {
  if (!isWebTrending(trend, now)) return false;
  if (trend.signal === "seasonal")
    return overlapsWindow(trend.activeFrom!, trend.activeThrough!, trip);
  return (
    !trend.travelMonth ||
    trend.travelMonth === (trip.startDate?.slice(0, 7) || new Date(now).toISOString().slice(0, 7))
  );
}

/** Finite seasonal experiences must not leak into trips outside their dates. */
export function placeFitsTripDates(place: Place, window: TripWindow) {
  if (place.eventDate && (place.eventDate < window.startDate || place.eventDate > window.endDate))
    return false;
  // A distinct event place, rather than its permanent host venue.
  if (place.id.startsWith("web-event-") && place.webTrend?.signal === "seasonal")
    return overlapsWindow(place.webTrend.activeFrom!, place.webTrend.activeThrough!, window);
  return true;
}

export function placeFitsDay(place: Place, date: string) {
  return placeFitsTripDates(place, { startDate: date, endDate: date });
}
export function hasSpecificDates(place: Place) {
  return (
    !!place.eventDate ||
    (place.id.startsWith("web-event-") && place.webTrend?.signal === "seasonal")
  );
}
export function availabilityDatesLabel(place: Place) {
  if (place.eventDate) return place.eventDate;
  if (place.id.startsWith("web-event-") && place.webTrend?.signal === "seasonal")
    return `${place.webTrend.activeFrom} to ${place.webTrend.activeThrough}`;
  return "";
}

export function trendBadge(trend: WebTrend | undefined) {
  return trend?.signal === "seasonal" ? "During your trip" : "Recently recommended";
}

export function webTrendScore(place: Place, trip: Trip, now = Date.now()): number {
  const trend = place.webTrend;
  if (!trendFitsTrip(trend, trip, now)) return 0;
  const sources = recentTrendSources(trend.sources, now);
  const age = sources.length
    ? Math.min(...sources.map((s) => sourceAge(s.publishedDate, now)))
    : SOURCE_MAX_AGE;
  const interests = trip.interests.filter((t) => t !== "Trendy");
  const matches = interests.filter((t) => place.tags.includes(t)).length;
  return (
    (trend.signal === "seasonal" ? 35 : 35 * (1 - age / SOURCE_MAX_AGE)) +
    Math.min(25, Math.max(sources.length, trend.signal === "seasonal" ? 1 : 0) * 12.5) +
    (interests.length ? (25 * matches) / interests.length : 25) +
    (trend.newOrSeasonal || trend.signal === "seasonal" ? 15 : 0)
  );
}
