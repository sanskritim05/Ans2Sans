import { expect, it } from "vitest";
import { addStops, placement } from "./add-stop";
import { newDraftTrip } from "./store";
import { TEST_PLACES } from "./test-fixtures";
import type { Activity, Place, Trip } from "./types";
import { generateItinerary, findStopSlot, travelMinutes } from "./itinerary";

const place = (id: string, lat: number): Place => ({
  ...TEST_PLACES[0]!,
  id,
  name: id,
  lat,
  lng: -74,
  duration: 30,
  open: 9,
  close: 18,
});
const a = place("a", 40.72);
const b = place("b", 40.73);
const mid = place("mid", 40.725);
const lookup = (id: string) => [a, b, mid].find((p) => p.id === id);
const stop = (p: Place, start: number): Activity => ({
  id: p.id,
  placeId: p.id,
  kind: "place",
  status: "pending",
  duration: 40,
  start,
  travelMin: 0,
});
const date = "2099-12-28";
const trip: Trip = {
  ...newDraftTrip("test", "ny"),
  startDate: date,
  endDate: "2099-12-29",
  startHour: 9,
  transport: "walk",
  days: [
    { date, activities: [stop(a, 540), stop(b, 680)] },
    { date: "2099-12-29", startHour: 11, activities: [stop(b, 660)] },
  ],
};
const pick = { place: mid, source: "group" as const };
it("uses a nearby gap with travel on both sides, preserving all other visits and days", () => {
  const next = addStops(trip, [pick, pick], lookup);
  const acts = next.days[0]!.activities;
  expect(acts.map((x) => x.placeId)).toEqual(["a", "mid", "b"]);
  expect(acts[0]).toEqual(trip.days[0]!.activities[0]);
  expect(acts[1]?.start).toBe(580 + travelMinutes(a, mid, "walk"));
  expect(acts[2]).toEqual({
    ...trip.days[0]!.activities[1],
    travelMin: travelMinutes(mid, b, "walk"),
  });
  expect(next.days[1]).toBe(trip.days[1]);
  expect(next.places).toHaveLength(1);
  expect(trip.days[0]!.activities).toHaveLength(2);
});
it("saves an unplaceable pick without shifting anything or spilling onto another day", () => {
  const tight = {
    ...trip,
    days: [{ date, activities: [stop(a, 540), stop(b, 615)] }, trip.days[1]!],
  };
  const result = addStops(tight, [{ ...pick, place: { ...mid, close: 11 } }], lookup, { date });
  expect(result.days).toEqual(tight.days);
  expect(result.unscheduled[0]?.placeId).toBe(mid.id);
  const retry = addStops(result, [pick], lookup, { date: trip.endDate });
  expect(placement(retry, mid.id)).toMatch(/Day 2/);
  expect(retry.unscheduled).toEqual([]);
});
it("honors fixed event dates, active stops, and the current time", () => {
  const result = addStops(trip, [{ ...pick, place: { ...mid, eventDate: trip.endDate } }], lookup);
  expect(placement(result, mid.id)).toMatch(/Day 2/);
  const done = { ...stop(a, 600), status: "done" as const };
  const day = { date, activities: [done] };
  const slot = findStopSlot(day, mid, lookup, 9, "walk", 735)!;
  expect(slot.day.activities[0]).toEqual(done);
  expect(slot.start).toBeGreaterThanOrEqual(735);
  expect(addStops(trip, [pick], lookup, { today: "2100-01-01" }).days).toEqual(trip.days);
});

it("keeps both collaborators’ additions and protects the latest schedule from a stale vote", async () => {
  const { addedStopIds, mergeShared, rebaseAdditions, toShared } = await import("./group");
  const other = place("other", 40.728);
  const resolve = (id: string) => (id === other.id ? other : lookup(id));
  const share = (t: Trip) => toShared(t, resolve, undefined);
  const first = addStops(trip, [pick], resolve, { date });
  const second = addStops(trip, [{ ...pick, place: other }], resolve, { date });
  const base = share(first);
  const delta = addedStopIds(trip, second)!;
  expect(delta).toHaveLength(1);
  const result = mergeShared(base, rebaseAdditions(base, share(second), delta));
  expect(result.days[0]!.activities.map((x) => x.placeId)).toEqual(["a", "mid", "other", "b"]);
  expect(result.days[0]!.activities.at(-1)?.start).toBe(680);
  expect(rebaseAdditions(base, share(trip), []).days).toEqual(first.days);
  expect(addedStopIds(first, trip)).toBeUndefined();
});

it("keeps a seasonal listing distinct from its host and respects its dates on new and existing plans", () => {
  const event: Place = {
    ...a,
    id: "web-event-market",
    webTrend: {
      signal: "seasonal",
      reason: "Market",
      checkedAt: date,
      activeFrom: trip.endDate,
      activeThrough: trip.endDate,
      sources: [],
      newOrSeasonal: true,
    },
  };
  const resolve = (id: string) => (id === event.id ? event : lookup(id));
  const next = addStops(trip, [{ ...pick, place: event }], resolve);
  expect(next.days[0]).toEqual(trip.days[0]);
  expect(placement(next, event.id)).toMatch(/Day 2/);
  const wrongDay = addStops(trip, [{ ...pick, place: event }], resolve, { date });
  expect(wrongDay.days).toEqual(trip.days);
  expect(wrongDay.unscheduled[0]?.reason).toContain(trip.endDate);
  const generated = generateItinerary({
    startDate: date,
    endDate: trip.endDate,
    selected: [a, event].map((p) => ({ placeId: p.id, priority: true, source: "must" })),
    lookup: resolve,
    pace: "packed",
    mode: "walk",
    startHour: 9,
  });
  expect(generated.days.map((day) => day.activities.map((stop) => stop.placeId))).toEqual([
    [a.id],
    [event.id],
  ]);
});
