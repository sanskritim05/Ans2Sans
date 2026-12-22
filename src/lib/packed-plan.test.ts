import { expect, it } from "vitest";
import { generateItinerary, capacityCheck } from "./itinerary";
import { migrate, emptyState, newDraftTrip } from "./store";
import type { Place, TripPlace } from "./types";
import { TEST_PLACES } from "./test-fixtures";
import { sameStop } from "./place-identity";

// Approximate pins and the traveler's example hours, not live venue data.
function venue(
  name: string,
  lat: number,
  lng: number,
  duration = 60,
  open = 9,
  close = 20,
  category: Place["category"] = "Landmark",
): Place {
  return {
    ...TEST_PLACES[0]!,
    cityId: "nyc",
    id: name,
    name,
    description: name,
    category,
    lat,
    lng,
    duration,
    open,
    close,
  };
}
const stops = [
  venue("Carl Schurz Park", 40.775, -73.943, 60, 0, 24),
  venue("Belvedere Castle", 40.779, -73.969, 45, 0, 24),
  venue("Bethesda Terrace", 40.774, -73.971, 15, 6, 22),
  venue("Metropolitan Museum of Art", 40.779, -73.963, 120, 10, 18, "Museum"),
  venue("Din Tai Fung", 40.762, -73.984, 60, 9, 20, "Food"),
  venue("Times Square", 40.758, -73.985),
  venue("Rockefeller Center", 40.759, -73.979),
  venue("Bryant Park", 40.754, -73.984),
  venue("The High Line", 40.747, -74.005, 90, 7, 23),
  venue("Chelsea Market", 40.742, -74.006, 60, 9, 18),
  venue("Genesis House", 40.741, -74.008, 60, 9, 20, "Food"),
  venue("SoHo Glossier", 40.722, -73.998, 60, 10, 20, "Shopping"),
  venue("Caffe Paradiso", 40.722, -73.994, 30, 8, 17, "Food"),
  venue("Staten Island Ferry", 40.701, -74.013, 60, 5, 23),
  venue("Battery Park", 40.704, -74.017),
  venue("Mei Lai Xuan", 40.716, -73.998, 60, 9, 20, "Food"),
  venue("MacLaren’s Pub exterior", 40.765, -73.982, 30, 9, 22),
];
const pick = (p: Place): TripPlace => ({
  placeId: p.id,
  source: "must",
  priority: [2, 3, 4, 9, 11, 12, 15, 16].includes(stops.indexOf(p)),
});
const lookup = (id: string) => stops.find((p) => p.id === id);
const input = {
  crowds: true,
  weather: { "2026-12-28": { rainy: false }, "2026-12-29": { rainy: false } },
  startDate: "2026-12-28",
  endDate: "2026-12-29",
  startHour: 8,
  pace: "packed" as const,
  mode: "walk" as const,
  lookup,
  selected: stops.map(pick),
};
it("fits the two-day NYC example without repeated picks or reserved breaks", () => {
  const plan = generateItinerary({
    ...input,
    selected: [...input.selected, pick(stops[5]!), pick(stops[7]!)],
  });
  expect(plan.unscheduled).toEqual([]);
  expect(plan.days.flatMap((d) => d.activities.map((a) => a.placeId)).sort()).toEqual(
    stops.map((p) => p.id).sort(),
  );
  for (const day of plan.days) {
    for (const [i, stop] of day.activities.entries()) {
      const p = lookup(stop.placeId!)!;
      expect(stop.start).toBeGreaterThanOrEqual(p.open * 60);
      expect(stop.start + stop.duration).toBeLessThanOrEqual(p.close * 60);
      if (i && p.category === "Food")
        expect(lookup(day.activities[i - 1]!.placeId!)?.category).not.toBe("Food");
    }
  }
  expect(capacityCheck(stops, 2, "packed").over).toBe(false);
});
it("cleans a saved missing list without touching scheduled stops or merging separate branches", () => {
  const aliases = [
    { ...stops[5]!, name: "Times square", id: "times2", lat: 40.759 },
    { ...stops[7]!, id: "bryant2" },
  ];
  const missing = [
    venue("Shu Jiao", 40.718, -73.99),
    venue("Levain Bakery", 40.72, -73.99),
    venue("Google Chelsea Market", 40.742, -74.006),
  ];
  const all = [...stops, ...aliases, ...missing];
  const trip = newDraftTrip("trip", "nyc");
  trip.places = all.map(pick);
  trip.days = [
    {
      date: input.startDate,
      activities: stops.map((p, i) => ({
        id: p.id,
        placeId: p.id,
        kind: "place",
        status: "pending",
        start: i * 60,
        duration: p.duration,
        travelMin: 5,
      })),
    },
  ];
  trip.unscheduled = [...aliases, ...missing, ...[5, 7, 10, 13, 14, 15].map((i) => stops[i]!)].map(
    (p) => ({ placeId: p.id, reason: "old" }),
  );
  const updated = migrate({
    ...emptyState(),
    places: Object.fromEntries(all.map((p) => [p.id, p])),
    trips: [trip],
  })!.trips[0]!;
  expect(updated.unscheduled.map((u) => u.placeId)).toEqual(missing.map((p) => p.id));
  expect(updated.days).toEqual(trip.days);
  const branches = [
    { ...missing[1]!, category: "Food" as const, address: "45 Spring St" },
    { ...missing[1]!, category: "Food" as const, address: "60 Spring St", id: "other" },
  ];
  expect(sameStop("Levain Bakery", "other", (id) => branches.find((p) => p.id === id))).toBe(false);
});
