import { addDays, fmtTime, fmtDuration } from "./dates";
import type { Place, Trip } from "./types";

type Lookup = (id: string | null) => Place | undefined;

function dayLines(trip: Trip, index: number, lookup: Lookup): string[] {
  const day = trip.days[index]!;
  return day.activities.map((a) => {
    const place = lookup(a.placeId);
    return [
      fmtTime(a.start),
      place?.name ?? a.label ?? "Stop",
      fmtDuration(a.duration),
      place?.address,
      a.status === "skipped" ? "Skipped" : undefined,
      a.travelMin ? `${a.travelMin} min travel` : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
  });
}

export function itineraryText(trip: Trip, destination: string, lookup: Lookup): string {
  return [
    trip.name,
    destination,
    `${trip.startDate} to ${trip.endDate}`,
    "Times are local to the destination. Costs and travel times are estimates.",
    ...trip.days.flatMap((d, i) => ["", `DAY ${i + 1} · ${d.date}`, ...dayLines(trip, i, lookup)]),
    ...(trip.unscheduled.length
      ? [
          "",
          "Not yet scheduled",
          ...trip.unscheduled.map(
            (u) => `${lookup(u.placeId)?.name ?? "Saved place"}: ${u.reason}`,
          ),
        ]
      : []),
  ].join("\n");
}

// RFC 5545 escaping and byte-aware line folding. All-day events preserve dates
// across time zones; local activity times remain visible in each description.
function escapeIcs(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}
function fold(line: string) {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "",
    length = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (length + bytes > 75) {
      parts.push(current);
      current = " ";
      length = 1;
    }
    current += char;
    length += bytes;
  }
  parts.push(current);
  return parts.join("\r\n");
}
export function itineraryCalendar(
  trip: Trip,
  destination: string,
  lookup: Lookup,
  now = new Date(),
): string {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
  const date = (s: string) => s.replace(/-/g, "");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Ans2Sans//Trip itinerary//EN",
      "CALSCALE:GREGORIAN",
      ...trip.days.flatMap((d, i) => [
        "BEGIN:VEVENT",
        "UID:" + escapeIcs(`${trip.id}-${d.date}@ans2sans.local`),
        "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + date(d.date),
        "DTEND;VALUE=DATE:" + date(addDays(d.date, 1)),
        "SUMMARY:" + escapeIcs(`${trip.name} · Day ${i + 1}`),
        "LOCATION:" + escapeIcs(destination),
        "DESCRIPTION:" +
          escapeIcs(["Local destination times:", ...dayLines(trip, i, lookup)].join("\n")),
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}

export function downloadFile(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function exportName(trip: Trip) {
  return (
    trip.name
      .trim()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "trip"
  );
}
