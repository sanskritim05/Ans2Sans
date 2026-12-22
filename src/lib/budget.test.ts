import { expect, it } from "vitest";
import { getPlace, registerPlaces } from "@/data/registry";
import "./test-fixtures";
import { budgetBreakdown, total } from "./budget";
import { newDraftTrip } from "./store";
import type { Activity, Place, Trip } from "./types";

function stop(id: string, category: Place["category"], cost: number, lat: number): Activity {
  registerPlaces([
    { ...getPlace("eiffel")!, cityId: "test-budget", id, category, cost, lat, lng: -74 },
  ]);
  return {
    id,
    placeId: id,
    kind: "place",
    start: 700,
    duration: 45,
    travelMin: 0,
    status: "pending",
  };
}
const trip = (): Trip => ({
  ...newDraftTrip("test-cost", "test-budget"),
  travelers: 2,
  accommodation: "own",
  transport: "walk",
  startDate: "2026-12-28",
  endDate: "2026-12-30",
  days: [
    {
      date: "2026-12-28",
      activities: [
        stop("museum1", "Museum", 27, 40.7),
        stop("restaurant", "Food", 20, 40.8),
        stop("museum2", "Museum", 15, 40.9),
        stop("pizza", "Food", 5, 40.8),
      ],
    },
    {
      date: "2026-12-29",
      activities: [
        {
          id: "break",
          kind: "meal",
          placeId: null,
          label: "Lunch break",
          status: "pending",
          duration: 60,
          travelMin: 0,
          start: 720,
        },
        stop("shop", "Shopping", 0, 40.7),
        stop("coffee", "Food", 8, 40.75),
        stop("lunch", "Food", 20, 40.8),
      ],
    },
    { date: "2026-12-30", activities: [] },
  ],
});

it("charges only scheduled prices per traveler without food or transfer allowances", () => {
  const t = trip();
  const { estimate, perDay } = budgetBreakdown(t);
  expect(estimate).toEqual({
    Food: 106,
    Attractions: 84,
    Transportation: 0,
    Accommodation: 0,
    Shopping: 0,
  });
  expect(perDay).toEqual([134, 56, 0]);
  expect(total(estimate)).toBe(190);
  t.days[0]!.activities.pop();
  expect(total(budgetBreakdown(t).estimate)).toBe(180);
  expect(budgetBreakdown({ ...t, budgetStyle: "luxury" })).toEqual(budgetBreakdown(t));
});
it("skips unvisited costs and fares for skipped stops, and never routes between days", () => {
  const t = trip();
  t.transport = "transit";
  t.days[0]!.activities = [
    stop("first", "Museum", 8, 40.7),
    { ...stop("missed", "Food", 80, 40.8), status: "skipped" },
    stop("last", "Landmark", 0, 40.7),
  ];
  t.days[1]!.activities = [stop("market", "Shopping", 4, 40.9), stop("bakery", "Food", 3, 40.8)];
  const { estimate, perDay } = budgetBreakdown(t);
  expect(estimate).toEqual({
    Food: 6,
    Shopping: 8,
    Attractions: 16,
    Transportation: 5,
    Accommodation: 0,
  });
  expect(perDay).toEqual([16, 19, 0]);
});

it("charges a custom price only for that visit and accepts free tickets for two", () => {
  const t = trip();
  const museum = t.days[0]!.activities[0]!;
  t.days[2]!.activities.push({ ...museum, id: "repeat" });
  museum.costOverride = 0;
  expect(budgetBreakdown(t).perDay).toEqual([80, 56, 54]);
  expect(total(budgetBreakdown(t).estimate)).toBe(190);
  museum.costOverride = 3.25;
  expect(budgetBreakdown(t).perDay).toEqual([86.5, 56, 54]);
  delete museum.costOverride;
  expect(budgetBreakdown(t).perDay).toEqual([134, 56, 54]);
});
