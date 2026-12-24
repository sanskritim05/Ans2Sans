import { expect, it } from "vitest";
import { guideMentions, seasonalHighlights } from "./trip-highlights";
import { placeFitsDay, isWebTrending } from "./web-trends";
import type { City } from "./types";

const ny = { id: "ny", name: "New York", lat: 40.71, lng: -74 } as City;
const dates = { startDate: "2026-12-28", endDate: "2026-12-29" };
it("restricts published events to NYC and the event window", () => {
  const places = seasonalHighlights(ny, dates);
  expect(places).toHaveLength(3);
  expect(isWebTrending(places[0]!.webTrend)).toBe(false);
  expect(placeFitsDay(places[0]!, "2027-01-04")).toBe(false);
  expect(seasonalHighlights(ny, { startDate: "2027-01-11", endDate: "2027-01-12" })).toEqual([]);
  expect(seasonalHighlights({ ...ny, name: "Jersey City" }, dates)).toEqual([]);
});
it("links named places to guides without assuming a city name or an ambiguous branch is a venue", () => {
  const sample = seasonalHighlights(ny, dates)[0]!;
  const guide = {
    title: "New York",
    domain: "example.org",
    url: "https://example.org",
    excerpt: "Visit Staple Street Skybridge and Garden Café.",
  };
  const places = [
    "New York",
    "Staple Street Skybridge",
    "Garden Café",
    "Garden Cafe",
    "Garden Cafeteria",
  ].map((name) => ({ ...sample, name }));
  expect(guideMentions(ny, places, [guide]).map((m) => m.place.name)).toEqual([
    "Staple Street Skybridge",
  ]);
});
