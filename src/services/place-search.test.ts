import { afterEach, expect, it, vi } from "vitest";
import { rankVenues, searchMap } from "./place-search";

afterEach(() => vi.unstubAllGlobals());

it.each(["Times Square", "timesquares", "Times Sq", "timesquare in NYC"])(
  "finds the public square for %s",
  (query) => {
    expect(rankVenues(query, [])[0]).toMatchObject({ name: "Times Square", city: "New York" });
  },
);

it.each([
  ["place", "neighbourhood", "SoHo", "Neighborhood"],
  ["boundary", "administrative", "Chelsea", "Landmark"],
  ["highway", "pedestrian", "Stone Street", "Landmark"],
  ["place", "square", "Union Square", "Landmark"],
])("includes named %s features such as %s", async (key, value, name, category) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({
        features: [
          {
            properties: {
              osm_type: "W",
              osm_id: 1,
              osm_key: key,
              osm_value: value,
              name,
              city: "New York",
            },
            geometry: { coordinates: [-74, 40.73] },
          },
        ],
      }),
    })),
  );
  expect(await searchMap(name!, new AbortController().signal)).toMatchObject([{ name, category }]);
});
