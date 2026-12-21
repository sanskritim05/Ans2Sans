import { expect, it } from "vitest";
import { getPlace } from "@/data/registry";
import "./test-fixtures";
import { generateItinerary, layoutDay, replanDay, spaceMeals } from "./itinerary";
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
const old: Day = { date, activities: [...sights, oldLunch, lunch, cafe, dinner] };
it("replaces generic lunch and separates the café and dinner with other stops", () => {
  const spaced = spaceMeals(old, ctx);
  expect(spaced.activities.filter((a) => a.meal).map((a) => [a.meal, a.placeId])).toEqual([
    ["lunch", "Noodles"],
    ["snack", "Caffe Paradiso"],
    ["dinner", "Pizza"],
  ]);
  expect(spaced.activities.every((a, i) => !a.meal || !spaced.activities[i - 1]?.meal)).toBe(true);
  expect(spaced.activities.filter((a) => !a.meal).map((a) => a.id)).toEqual(
    sights.map((s) => s.id),
  );
  expect(spaced.activities.find((a) => a.meal === "dinner")!.start).toBe(1110);
  expect(spaced.activities.every((a) => !a.conflict)).toBe(true);
  expect(old.activities).toContain(oldLunch);
});
it("keeps dinner at 6:30 PM or later on relayout and assistant rearrange", () => {
  const day = spaceMeals(old, ctx);
  const early = layoutDay(day.activities, ctx.lookup, 360, ctx.mode);
  expect(early.activities.find((a) => a.meal === "dinner")!.start).toBeGreaterThanOrEqual(1110);
  const next = replanDay(
    day,
    { type: "rearrange" },
    { ...ctx, priorityIds: new Set(), nowMin: 480 },
  );
  expect(next.day.activities.map((a) => a.meal)).toEqual(day.activities.map((a) => a.meal));
});
it("adds optional breaks only on long days with room between stops", () => {
  expect(
    spaceMeals({ date, activities: sights.slice(0, 1) }, ctx).activities.map((a) => a.id),
  ).toEqual(["morning"]);
  expect(spaceMeals({ date, activities: [] }, ctx).activities).toEqual([]);
  const plan = spaceMeals({ date, activities: sights }, ctx);
  expect(plan.activities.filter((a) => a.meal).map((a) => a.meal)).toEqual([
    "lunch",
    "snack",
    "dinner",
  ]);
});
it("keeps excess restaurant picks available instead of stacking meals", () => {
  const selected = [...sights, lunch, dinner, stop("Second dinner", 45, true, 18, 22)].map((a) => ({
    placeId: a.placeId!,
    source: "must" as const,
    priority: true,
  }));
  const plan = generateItinerary({
    ...ctx,
    startDate: date,
    endDate: date,
    selected,
    pace: "packed",
  });
  const acts = plan.days[0]!.activities;
  expect(acts.filter((a) => a.meal === "lunch")).toHaveLength(1);
  expect(acts.filter((a) => a.meal === "dinner")).toHaveLength(1);
  expect(acts.find((a) => a.meal === "dinner")!.start).toBeGreaterThanOrEqual(1110);
  expect(acts.every((a, i) => !a.meal || !acts[i - 1]?.meal)).toBe(true);
  expect(plan.unscheduled.some((u) => u.reason.includes("meal"))).toBe(true);
  expect(acts.filter((a) => a.placeId).length + plan.unscheduled.length).toBe(selected.length);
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
