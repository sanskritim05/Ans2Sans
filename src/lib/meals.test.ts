import { expect, it } from "vitest";
import { getPlace } from "@/data/registry";
import "./test-fixtures";
import { generateItinerary, layoutDay, refreshSavedDay, replanDay } from "./itinerary";
import type { Activity, Day, Place } from "./types";

const date = "2027-03-12";
const venues = new Map<string, Place>();
function stop(id: string, duration: number, food = false, open = 0, close = 24): Activity {
  venues.set(id, {
    ...getPlace("eiffel")!,
    id,
    name: id,
    description: id,
    category: food ? "Food" : "Museum",
    duration,
    open,
    close,
  });
  return { id, placeId: id, kind: "place", start: 0, duration, travelMin: 0, status: "pending" };
}
const ctx = { startHour: 8, mode: "walk" as const, lookup: (id: string) => venues.get(id) };
const sights = [stop("morning", 120), stop("park", 100), stop("market", 60), stop("store", 60)];
const cafe = stop("Caffe Paradiso", 30, true, 8, 17);
const lunch = stop("Noodles", 60, true, 11, 15);
const dinner = stop("Pizza", 60, true, 17, 22);
const oldLunch: Activity = {
  id: "meal",
  kind: "meal",
  placeId: null,
  label: "Lunch break",
  start: 720,
  duration: 60,
  travelMin: 0,
  status: "pending",
};
function planStops(activities: Activity[], startHour = 8) {
  return generateItinerary({
    ...ctx,
    startHour,
    startDate: date,
    endDate: date,
    pace: "packed",
    selected: activities.map((a) => ({ placeId: a.id, source: "must", priority: true })),
  });
}

it("uses venue hours even outside former meal windows", () => {
  for (const [place, hour] of [
    [lunch, 11],
    [dinner, 17],
    [cafe, 16.5],
    [stop("Breakfast", 45, true, 8, 10), 8],
  ] as const) {
    const plan = planStops([place], hour);
    expect(plan.unscheduled).toEqual([]);
    expect(plan.days[0]!.activities.map((a) => [a.placeId, a.start, a.meal])).toEqual([
      [place.id, hour * 60, undefined],
    ]);
  }
});

it("ignores legacy labels and the former 90-minute delay when editing a day", () => {
  const day: Day = {
    date,
    activities: [
      { ...cafe, meal: "snack" },
      { ...lunch, meal: "lunch" },
    ],
  };
  expect(
    layoutDay(day.activities, ctx.lookup, 630, ctx.mode).activities.map((a) => a.start),
  ).toEqual([630, 665]);
  const next = replanDay(
    { date, activities: [{ ...dinner, meal: "dinner" }] },
    { type: "rearrange" },
    { ...ctx, priorityIds: new Set(), nowMin: 480 },
  );
  expect(next.day.activities[0]!.start).toBe(1020);
});

it("adds no automatic meals on a long day", () => {
  expect(planStops(sights).days[0]!.activities.length).toBe(sights.length);
});

it("fits multiple restaurants before noon with sights between them", () => {
  const selected = [
    stop("A", 25, true),
    stop("B", 25, true),
    stop("C", 25, true),
    stop("D", 20),
    stop("E", 20),
  ];
  const plan = planStops(selected);
  expect(plan.unscheduled).toEqual([]);
  const acts = plan.days[0]!.activities;
  expect(acts.map((a) => ctx.lookup(a.placeId!)?.category)).toEqual([
    "Food",
    "Museum",
    "Food",
    "Museum",
    "Food",
  ]);
  expect(acts.at(-1)!.start).toBeLessThan(720);
});

it("does not wait or travel to a skipped stop and preserves the last completed visit", () => {
  const first = { ...sights[0]!, start: 480, status: "done" as const };
  const skipped = {
    ...dinner,
    meal: "dinner" as const,
    start: 1110,
    status: "skipped" as const,
    travelMin: 60,
  };
  const result = layoutDay([first, skipped, { ...cafe, meal: "snack" }], ctx.lookup, 480, ctx.mode);
  expect(result.activities[0]).toEqual(first);
  expect(result.activities[1]!.travelMin).toBe(0);
  expect(result.activities[2]!.start).toBe(605);
});

it("removes a saved placeholder and closes the gap without removing a real café", () => {
  const first = { ...sights[0]!, start: 815 };
  const snack: Activity = {
    ...oldLunch,
    label: "Coffee or snack",
    meal: "snack",
    start: 935,
    duration: 25,
  };
  const next = { ...sights[1]!, start: 965, travelMin: 5 };
  const saved = { date, activities: [first, snack, next] };
  const updated = refreshSavedDay(saved, ctx.lookup, ctx.mode);
  expect(updated.activities.map((a) => a.start)).toEqual([815, 940]);
  expect(refreshSavedDay(updated, ctx.lookup, ctx.mode)).toBe(updated);
  const real = { date, activities: [first, { ...cafe, meal: "snack" as const, start: 940 }] };
  expect(refreshSavedDay(real, ctx.lookup, ctx.mode)).toBe(real);
});

function route(offsets: number[], endDate = date) {
  const selected = offsets.map((delta, i) => {
    const id = "route-" + i;
    stop(id, 35);
    const place = venues.get(id)!;
    place.lat = 40.72 + delta;
    place.lng = -74;
    return { placeId: id, source: "must" as const, priority: i === 0 };
  });
  return generateItinerary({
    ...ctx,
    startDate: date,
    endDate,
    selected,
    pace: "balanced",
    crowds: true,
  });
}
it("starts at an end of the route instead of doubling back from a central must-visit", () => {
  const plan = route([0.004, 0, 0.009, 0.012]);
  const ids = plan.days[0]!.activities.map((a) => a.placeId);
  if (ids[0] === "route-3") ids.reverse();
  expect(ids).toEqual(["route-1", "route-0", "route-2", "route-3"]);
});
it("keeps nearby stops on the same day when a second neighborhood fits tomorrow", () => {
  const plan = route([0, 0.04, 0.001, 0.041], "2027-03-13");
  expect(plan.days.map((day) => day.activities.map((a) => a.placeId).sort())).toEqual([
    ["route-0", "route-2"],
    ["route-1", "route-3"],
  ]);
  expect(plan.unscheduled).toEqual([]);
});

it("shortens an existing zigzag around a completed stop without moving it", () => {
  const plan = route([0, 0.001, 0.01, 0.011]);
  const order = [0, 2, 1, 3].map((i) =>
    plan.days[0]!.activities.find((a) => a.placeId === "route-" + i)!,
  );
  const first = { ...order[0]!, status: "done" as const, start: 480 };
  const result = replanDay(
    { date, activities: [first, ...order.slice(1)] },
    { type: "rearrange" },
    { ...ctx, nowMin: 515, priorityIds: new Set(["route-2"]) },
  );
  expect(result.day.activities[0]).toEqual(first);
  expect(result.day.activities.map((a) => a.placeId)).toEqual([
    "route-0",
    "route-1",
    "route-2",
    "route-3",
  ]);
});

it("removes saved lunch and dinner placeholders while keeping manual breaks and selected restaurants", () => {
  const manual: Activity = { ...oldLunch, id: "meal-x1", label: "Café break", duration: 45 };
  const saved = {
    date,
    activities: [
      oldLunch,
      sights[0]!,
      manual,
      { ...oldLunch, id: "auto", meal: "dinner" as const, label: "Dinner", start: 1110 },
      { ...dinner, meal: "dinner" as const, start: 1260 },
    ],
  };
  const updated = refreshSavedDay(saved, ctx.lookup, ctx.mode, 9);
  expect(updated.activities.map((a) => [a.id, a.start])).toEqual([
    ["morning", 540],
    ["meal-x1", 660],
    ["Pizza", 1020],
  ]);
});

it("uses the noon hour for a visit that would otherwise miss closing", () => {
  const selected = [stop("Gallery", 180), stop("Lookout", 40, false, 12, 13)].map((a) => ({
    placeId: a.id,
    source: "must" as const,
    priority: true,
  }));
  const plan = generateItinerary({
    ...ctx,
    startHour: 9,
    startDate: date,
    endDate: date,
    selected,
    pace: "balanced",
  });
  expect(plan.days[0]!.activities.map((a) => [a.placeId, a.start])).toEqual([
    ["Gallery", 540],
    ["Lookout", 725],
  ]);
  expect(plan.unscheduled).toEqual([]);
});
