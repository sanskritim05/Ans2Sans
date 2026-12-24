import { hasSpecificDates, availabilityDatesLabel } from "./web-trends";
import { sameStop, reconcilePlaces } from "./place-identity";
import { fmtTime, formatShort } from "./dates";
import { findStopSlot, type Lookup } from "./itinerary";
import type { Place, Trip, TripPlace } from "./types";

export type Addition = { place: Place; source: TripPlace["source"]; priority?: boolean };
type Options = { date?: string; today?: string };

export function bestSlot(trip: Trip, place: Place, lookup: Lookup, options: Options = {}) {
  let best: { index: number; slot: NonNullable<ReturnType<typeof findStopSlot>> } | undefined;
  for (const [index, day] of trip.days.entries()) {
    if (options.date ? day.date !== options.date : options.today && day.date < options.today)
      continue;
    const slot = findStopSlot(day, place, lookup, trip.startHour, trip.transport);
    if (slot && (!best || slot.score < best.slot.score)) best = { index, slot };
  }

  return best;
}

export function slotReason(place: Place, date?: string) {
  if (!place.eventDate && hasSpecificDates(place))
    return `Needs an open slot during ${availabilityDatesLabel(place)}.`;
  return place.eventDate
    ? `Needs an open slot on ${formatShort(place.eventDate)}.`
    : `Needs ${place.duration} min plus travel during opening hours${date ? " on " + formatShort(date) : ""}.`;
}

// A day chosen by the user is binding. Group and review picks can use any
// remaining day. Each new placement becomes fixed for the next pick.
export function addStops(
  trip: Trip,
  additions: Addition[],
  lookup: Lookup,
  options: Options = {},
): Trip {
  const places = [...trip.places];
  const days = [...trip.days];
  const scheduled = new Set(days.flatMap((d) => d.activities.map((a) => a.placeId)));
  const available = new Map(additions.map((a) => [a.place.id, a.place]));
  const resolve: Lookup = (id) => available.get(id) ?? lookup(id);
  let unscheduled = trip.unscheduled;
  for (const { place, source, priority = false } of additions) {
    if ([...scheduled].some((id) => id && sameStop(id, place.id, resolve))) continue;
    if (!places.some((x) => x.placeId === place.id))
      places.push({ placeId: place.id, source, priority });
    if (!days.length) continue;
    const best = bestSlot({ ...trip, days }, place, resolve, options);
    unscheduled = unscheduled.filter((u) => u.placeId !== place.id);
    if (best) {
      days[best.index] = best.slot.day;
      scheduled.add(place.id);
    } else {
      const reason = slotReason(place, options.date);
      unscheduled.push({ placeId: place.id, reason });
    }
  }
  return reconcilePlaces({ ...trip, days, places, unscheduled }, resolve);
}

export function placement(trip: Trip, placeId: string) {
  for (const [i, day] of trip.days.entries()) {
    const stop = day.activities.find((a) => a.placeId === placeId);
    if (stop) return `Day ${i + 1} at ${fmtTime(stop.start)}`;
  }
  return null;
}
