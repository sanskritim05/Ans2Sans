import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { describeFood, type Center, type FoodSpot } from "./food";
import { timeoutSignal } from "./http";

// Individual points of interest appear at zoom 14. Limit the fallback to the
// closest four tiles to avoid downloading a whole city's geometry on mobile.
export async function tileFood(center: Center, signal: AbortSignal) {
  const timeout = timeoutSignal(12000, signal);
  const meta = await fetch("https://tiles.openfreemap.org/planet", { signal: timeout });
  if (!meta.ok) throw Error("Map data unavailable");
  const template: string = (await meta.json()).tiles[0];
  if (!template.startsWith("https://tiles.openfreemap.org/planet/"))
    throw Error("Unknown tile source");
  const z = 14,
    n = 2 ** z;
  const lat = Math.max(-85.0511, Math.min(85.0511, center.lat));
  const col = Math.round((n * (center.lng + 180)) / 360);
  const row = Math.round((n * (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI)) / 2);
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
  const tiles = await Promise.allSettled(
    [col - 1, col].flatMap((x) =>
      [row - 1, row].filter((y) => y >= 0 && y < n).map((y) => read((x + n) % n, y)),
    ),
  );
  if (tiles.every((t) => t.status === "rejected")) throw Error("Nearby map tiles unavailable");
  return tiles.flatMap((t) => (t.status === "fulfilled" ? t.value : []));
}
