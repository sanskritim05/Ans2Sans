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
