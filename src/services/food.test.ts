import { expect, it } from "vitest";
import { describeFood, foodMatches } from "./food";
import type { Venue } from "./place-search";
const center = { city: "New York", lat: 40.75, lng: -74 };
const venue: Venue = {
  ...center,
  id: "1",
  name: "Test",
  category: "Food",
  countryCode: "US",
  kind: "restaurant",
  address: "Main Street",
};
it.each([
  ["bakery", "Dessert"],
  ["pub", "Drinks"],
  ["fast_food", "Snack"],
  ["cafe", "Coffee"],
  ["restaurant", "Meal"],
])("classifies %s for %s", (kind, choice) => {
  expect(describeFood({ ...venue, kind: kind! }).types).toContain(choice);
});
it("respects radius, removes duplicates and keeps separate branches", () => {
  const a = describeFood(venue);
  const b = describeFood({ ...venue, id: "b", lat: 40.76 });
  const copy = describeFood({ ...venue, id: "c", lat: 40.75001 });
  expect(foodMatches([a, b, copy], center, null, [], 0.5)).toHaveLength(1);
  expect(foodMatches([a, b, copy], center, null, [], 1)).toHaveLength(2);
});

it("expands backup map coverage when the radius grows in Edison", async () => {
  const { nearbyTiles } = await import("./food-tiles");
  const edison = { city: "Edison", lat: 40.519, lng: -74.412 };
  const one = nearbyTiles(edison, 1),
    two = nearbyTiles(edison, 2);
  expect(one.length).toBeGreaterThan(4);
  expect(two.length).toBeGreaterThan(one.length);
  expect(two).toEqual(expect.arrayContaining(one));
});

it("can still time out map requests on browsers without AbortSignal.any", async () => {
  const { timeoutSignal } = await import("./http");
  const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, "any");
  Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
  try {
    const caller = new AbortController();
    const request = timeoutSignal(1000, caller.signal);
    expect(request.aborted).toBe(false);
    caller.abort();
    expect(request.aborted).toBe(true);
    const timed = timeoutSignal(1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(timed.aborted).toBe(true);
  } finally {
    if (descriptor) Object.defineProperty(AbortSignal, "any", descriptor);
    else Reflect.deleteProperty(AbortSignal, "any");
  }
});
