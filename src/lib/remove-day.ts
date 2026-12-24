import { placeFitsDay, availabilityDatesLabel } from "./web-trends";
import { addDays, formatShort } from "./dates";
import { layoutDay, type Lookup } from "./itinerary";
import type { Trip } from "./types";

/** Keep the surviving edge date when trimming an end. Close gaps in the middle. */
export function removeDay(trip: Trip, date: string, lookup: Lookup): Trip {
  const index = trip.days.findIndex((d) => d.date === date);
  if (index < 0 || trip.days.length <= 1) return trip;

  const displaced = new Map<string, string>();
  const days = trip.days.flatMap((day, i) => {
    if (i === index) {
      for (const a of day.activities) {
        if (a.placeId) displaced.set(a.placeId, `Removed with ${formatShort(date)}.`);
      }
      return [];
    }
    if (index === 0 || i < index) return [day];
    const nextDate = addDays(day.date, -1);
    const retained = day.activities.filter((a) => {
      if (!a.placeId) return true;
      const place = lookup(a.placeId);
      if (!place || placeFitsDay(place, nextDate)) return true;
      displaced.set(
        a.placeId,
        `This event is only available during ${availabilityDatesLabel(place)}.`,
      );
      return false;
    });
    const activities =
      retained.length === day.activities.length
        ? day.activities
        : layoutDay(retained, lookup, (day.startHour ?? trip.startHour) * 60, trip.transport)
            .activities;
    return [{ ...day, date: nextDate, activities }];
  });
  for (const d of days) for (const a of d.activities) if (a.placeId) displaced.delete(a.placeId);
  const unscheduled = [
    ...trip.unscheduled.filter((u) => !displaced.has(u.placeId)),
    ...Array.from(displaced, ([placeId, reason]) => ({ placeId, reason })),
  ];

  // Keep photos from the removed day with the next day, or the previous one at the end.
  const newIndex = (i: number) =>
    i < index ? i : i === index ? Math.min(i, days.length - 1) : i - 1;
  const photos = trip.photos.map((p) => ({ ...p, day: newIndex(p.day) }));
  const remapPages = <T>(pages: Record<string, T>, merge?: (a: T, b: T) => T) => {
    const result: Record<string, T> = {};
    for (const [key, value] of Object.entries(pages)) {
      const next = key.replace(/^day(\d+)-/, (_, n: string) => `day${newIndex(Number(n))}-`);
      const prior = result[next];
      result[next] = prior && merge ? merge(prior, value) : value;
    }
    return result;
  };
  const book = trip.scrapbook;
  return {
    ...trip,
    days,
    unscheduled,
    photos,
    startDate: days[0]!.date,
    endDate: days[days.length - 1]!.date,
    scrapbook: book
      ? {
          ...book,
          notes: remapPages<string>(book.notes, (a, b) => [a, b].join("\n")),
          hiddenItems: remapPages(book.hiddenItems ?? {}, (a, b) => [...new Set([...a, ...b])]),
          photoPositions: remapPages(book.photoPositions ?? {}, (a, b) => ({ ...a, ...b })),
          layouts: remapPages(book.layouts ?? {}),
        }
      : null,
  };
}
