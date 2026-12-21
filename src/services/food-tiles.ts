import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { describeFood, type Center, type FoodSpot } from "./food";
import { timeoutSignal } from "./http";

// OpenFreeMap includes individual restaurants at zoom 14. Search outward
// from the location instead of rounding to a fixed group of four tiles.
const z = 14,
  n = 2 ** z;
export function nearbyTiles(center: Center, radius: number) {
  const lat = Math.max(-85.0511, Math.min(85.0511, center.lat));
  const col = (n * (center.lng + 180)) / 360;
  const row = (n * (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI)) / 2;
  const tileMiles = (24901.46 * Math.cos((lat * Math.PI) / 180)) / n;
  const reach = radius / tileMiles;
  const cells = [];
  for (let x = Math.floor(col - reach); x <= Math.floor(col + reach); x++) {
    for (
      let y = Math.max(0, Math.floor(row - reach));
      y <= Math.min(n - 1, Math.floor(row + reach));
      y++
    ) {
      const dx = Math.abs(x + 0.5 - col),
        dy = Math.abs(y + 0.5 - row);
      if (Math.hypot(Math.max(0, dx - 0.5), Math.max(0, dy - 0.5)) <= reach)
        cells.push({ x: (x + n) % n, y, distance: Math.hypot(dx, dy) });
    }
  }
  // Bound downloads near the poles, where the map projection makes tiles tiny.
  return cells.sort((a, b) => a.distance - b.distance).slice(0, 24);
}

export async function tileFood(center: Center, signal: AbortSignal, radius = 1) {
  const timeout = timeoutSignal(12000, signal);
  const meta = await fetch("https://tiles.openfreemap.org/planet", { signal: timeout });
  if (!meta.ok) throw Error("Map data unavailable");
  const template: string = (await meta.json()).tiles[0];
  if (!template.startsWith("https://tiles.openfreemap.org/planet/"))
    throw Error("Unknown tile source");
  async function read(x: number, y: number) {
    const url = template
      .replace("{z}", String(z))
      .replace("{x}", String(x))
      .replace("{y}", String(y));
    const res = await fetch(url, { signal: timeout });
    if (!res.ok) throw Error("Could not load map tile");
    const layer = new VectorTile(new Pbf(new Uint8Array(await res.arrayBuffer()))).layers["poi"];
    const spots: FoodSpot[] = [];
    for (let i = 0; layer && i < layer.length; i++) {
      const f = layer.feature(i);
      const t = f.properties;
      const name = t["name:en"] || t["name"];
      const kind = String(t["subclass"] || t["class"]);
      if (
        f.type !== 1 ||
        typeof name !== "string" ||
        !/^(restaurant|cafe|bar|pub|biergarten|fast_food|ice_cream|food_court|bakery|confectionery|pastry|chocolate|deli)$/.test(
          kind,
        )
      )
        continue;
      const point = f.toGeoJSON(x, y, z).geometry;
      if (point.type !== "Point") continue;
      const [lng, lat] = point.coordinates;
      if (lng == null || lat == null) continue;
      spots.push(
        describeFood({
          id: `osm-poi-${f.id ?? [lat, lng, name].join("-")}`,
          name,
          lat,
          lng,
          city: center.city,
          countryCode: "",
          address: center.city,
          category: "Food",
          kind: kind.replaceAll("_", " "),
        }),
      );
    }
    return spots;
  }
  const cells = nearbyTiles(center, radius);
  const spots: FoodSpot[] = [];
  let successes = 0;
  // Keep usable results when one tile is missing or slow.
  for (let i = 0; i < cells.length && !timeout.aborted; i += 4) {
    const batch = await Promise.allSettled(cells.slice(i, i + 4).map(({ x, y }) => read(x, y)));
    for (const result of batch)
      if (result.status === "fulfilled") {
        successes++;
        spots.push(...result.value);
      }
  }
  if (!successes) throw Error("Nearby map tiles unavailable");
  return spots;
}
