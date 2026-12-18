import { addDays } from "@/lib/dates";
import { timeoutSignal } from "./http";

export type Popup = {
  id: string;
  name: string;
  address: string;
  source: string;
  hours?: [number, number];
};

export const lineTracker = "https://www.whatisthislinefor.nyc/";
const permits = "https://data.cityofnewyork.us/d/tvpp-9vvx";
const nyTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const newYorkTime = (now = Date.now()) => {
  const local = nyTime.format(now);
  return { date: local.slice(0, 10), hour: Number(local.slice(11, 13)) };
};

// Public event announcements supplement the city's outdoor permit feed.
const announced: (Popup & { start: string; end: string })[] = [
  {
    id: "ugg-blank-street-2026",
    name: "UGG × Blank Street",
    address: "530 Fifth Avenue, New York, NY",
    start: "2026-12-18",
    end: "2026-12-20",
    hours: [11, 15],
    source:
      "https://www.eventbrite.com/e/nyc-activation-blank-street-and-ugg-reimagine-the-sleeve-tickets-2006388278351",
  },
  {
    id: "phillips-jujus-2026",
    name: "CJ Hendry at Phillips Dropshop",
    address: "432 Park Avenue, New York, NY",
    start: "2026-12-18",
    end: "2026-12-18",
    hours: [10, 16],
    source:
      "https://dist.phillips.com/content/web/press/PHILLIPS-DROPSHOP-AND-CJ-HENDRY-TO-HOST-SALE-OF-CHRISTMAS-JUJUS-ON-18-DECEMBER_kv5h2chy.pdf",
  },
  {
    id: "skin1004-2026",
    name: "SKIN1004 year-end celebration",
    address: "470 Broadway, New York, NY",
    start: "2026-12-19",
    end: "2026-12-20",
    hours: [11, 20],
    source:
      "https://www.averagesocialite.com/nyc-events/2026/12/18/skin-1004-year-end-celebration-nyc",
  },
];
export const announcedPopups = (date: string) =>
  announced.filter((p) => p.start <= date && p.end >= date);

type Permit = {
  event_id: string;
  event_name: string;
  event_location: string;
  event_borough: string;
};

export async function permittedPopups(date: string, signal: AbortSignal): Promise<Popup[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid date");
  const kinds = [
    "POP UP",
    "POP-UP",
    "POPUP",
    "HOLIDAY MARKET",
    "NIGHT MARKET",
    "MAKERS MARKET",
    "ARTISAN MARKET",
    "FLEA MARKET",
    "ACTIVATION",
    "GIVEAWAY",
    "SAMPLE SALE",
  ];
  const params = new URLSearchParams({
    $select: "distinct event_id,event_name,event_location,event_borough",
    $where: `start_date_time < '${addDays(date, 1)}T00:00:00' AND end_date_time >= '${date}T00:00:00' AND (${kinds.map((k) => `upper(event_name) like '%${k}%'`).join(" OR ")})`,
    $order: "event_name",
    $limit: "100",
  });
  const response = await fetch(`https://data.cityofnewyork.us/resource/tvpp-9vvx.json?${params}`, {
    signal: timeoutSignal(12000, signal),
  });
  if (!response.ok) throw new Error("Event directory unavailable");
  const rows: Permit[] = await response.json();
  // One permit can cover multiple lines. Keep the key stable when the feed reorders rows.
  const locations = new Map<string, Popup>();
  for (const row of rows) {
    if (!row.event_location || !row.event_name || !/^\d+$/.test(row.event_id)) continue;
    const address = [row.event_location.replace(/\s+/g, " ").trim(), row.event_borough, "NY"]
      .filter(Boolean)
      .join(", ");
    let hash = 0;
    for (const char of address.toLowerCase())
      hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
    const id = `permit-${row.event_id}-${hash.toString(36)}`;
    locations.set(id, { id, name: row.event_name, address, source: permits });
  }
  return [...locations.values()];
}

export type WaitReport = { minutes: number; at: number };
export function waitLabel(report: WaitReport | undefined, now: number) {
  if (!report || now - report.at >= 3600000) return "No recent wait report";
  const age = Math.max(0, Math.floor((now - report.at) / 60000));
  return `${report.minutes === 0 ? "No wait reported" : report.minutes + " min wait"} · ${age ? age + " min ago" : "just now"}`;
}
