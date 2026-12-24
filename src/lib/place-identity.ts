import { availabilityDatesLabel } from "./web-trends";
import type { Place, Trip, TripPlace } from "./types";

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const normalizeName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

type Lookup = (id: string) => Place | undefined;

// A landmark may have different IDs and slightly different pins across providers.
// Avoid combining branches with different street numbers or different event dates.
export function sameStop(a: string, b: string, lookup: Lookup) {
  if (a === b) return true;
  const p = lookup(a),
    q = lookup(b);
  return !!p && !!q && samePlace(p, q);
}
export function samePlace(p: Place, q: Place) {
  if (p.id === q.id) return true;
  if (availabilityDatesLabel(p) !== availabilityDatesLabel(q) || p.cityId !== q.cityId)
    return false;
  const key = normalizeName(p.name);
  if (!key || key !== normalizeName(q.name)) return false;
  const number = (place: Place) =>
    place.address
      ?.trim()
      .match(/^\d+[a-z]?\b/i)?.[0]
      ?.toLowerCase();
  if (number(p) && number(q) && number(p) !== number(q)) return false;
  const landmark = [p, q].some((x) => x.category === "Landmark" || x.category === "Nature");
  return distanceKm(p, q) < (landmark ? 0.3 : 0.08);
}

export function uniquePicks(picks: TripPlace[], lookup: Lookup) {
  const result: TripPlace[] = [];
  for (const pick of picks) {
    const i = result.findIndex((p) => sameStop(p.placeId, pick.placeId, lookup));
    const existing = result[i];
    if (!existing) result.push(pick);
    else if (pick.priority && !existing.priority) result[i] = pick;
  }
  return result;
}

export function reconcilePlaces(trip: Trip, lookup: Lookup): Trip {
  const scheduled = trip.days.flatMap((d) =>
    d.activities.flatMap((a) => (a.placeId ? [a.placeId] : [])),
  );
  const scheduledId = (id: string) => scheduled.find((other) => sameStop(id, other, lookup));
  const places = uniquePicks(
    trip.places.map((p) => {
      const id = scheduledId(p.placeId);
      return id && id !== p.placeId ? { ...p, placeId: id } : p;
    }),
    lookup,
  );
  const unscheduled: Trip["unscheduled"] = [];
  for (const u of trip.unscheduled ?? []) {
    if (scheduledId(u.placeId) || unscheduled.some((x) => sameStop(x.placeId, u.placeId, lookup)))
      continue;
    const match = places.find((p) => sameStop(p.placeId, u.placeId, lookup));
    unscheduled.push({ ...u, placeId: match?.placeId ?? u.placeId });
  }
  return { ...trip, places, unscheduled };
}

// Match within each name so a large discovery list doesn't require comparing every pair.
export function distinctPlaces(places: Place[], excluded: Place[] = []) {
  const byName = new Map<string, Place[]>();
  const ids = new Set<string>();
  const include = (place: Place) => {
    if (ids.has(place.id)) return false;
    ids.add(place.id);
    const name = normalizeName(place.name);
    const group = byName.get(name) ?? [];
    if (group.some((other) => samePlace(place, other))) return false;
    group.push(place);
    byName.set(name, group);
    return true;
  };
  excluded.forEach(include);
  return places.filter(include);
}
