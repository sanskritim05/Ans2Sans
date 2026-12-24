import { describe, expect, it } from "vitest";
import type { City } from "@/lib/types";
import { mappedPlaces, discoverMappedPlaces, type MapElement } from "./map-discovery";

const city = (name: string, lat: number, lng: number) => ({ id: name, name, lat, lng }) as City;
const sample = city("Test", 40.7, -74);
const element = (id: number, tags: Record<string, string>): MapElement => ({
  type: "node",
  id,
  lat: sample.lat,
  lon: sample.lng,
  tags,
});
describe("mapped visitor discovery", () => {
  it("filters closed places, offices, duplicates, and does not generate fake gems or trends", () => {
    const places = mappedPlaces(sample, [
      element(1, { name: "Visitor Museum", tourism: "museum", website: "https://example.com" }),
      element(2, { name: "Visitor Museum", tourism: "museum" }),
      element(3, { name: "Permanently closed bakery", shop: "bakery", opening_hours: "closed" }),
      element(4, { name: "Office Building", office: "government", tourism: "attraction" }),
      element(5, { name: "Actual Cafe", amenity: "cafe", website: "https://example.com" }),
      element(6, { name: "Public Garden", leisure: "garden", fee: "no" }),
      element(7, { name: "Old cinema", amenity: "cinema", "disused:amenity": "cinema" }),
    ]);
    expect(places.map((p) => p.name)).toEqual(["Actual Cafe", "Visitor Museum", "Public Garden"]);
    expect(
      places.every(
        (p) =>
          p.discovery?.sourceUrl.startsWith("https://www.openstreetmap.org/") &&
          !p.tags.includes("Hidden gems") &&
          !p.webTrend,
      ),
    ).toBe(true);
    expect(places.find((p) => p.name === "Public Garden")?.discovery?.costBasis).toBe("free");
  });
  it.skipIf(process.env["RUN_LIVE_DISCOVERY"] !== "1")(
    "discovers real listings in two destinations without seed places",
    async () => {
      for (const destination of [
        city("New York", 40.71427, -74.00597),
        city("Paris", 48.8566, 2.3522),
      ]) {
        const places = await discoverMappedPlaces(destination);
        console.log(
          destination.name,
          places.length,
          places.slice(0, 12).map((p) => p.name),
        );
        expect(places.length).toBeGreaterThan(15);
        expect(new Set(places.map((p) => p.category)).size).toBeGreaterThan(3);
        expect(places.every((p) => p.discovery?.provider === "osm")).toBe(true);
      }
    },
    130_000,
  );
});
