import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { nearbyTiles } from "./food-tiles";
import { distanceKm } from "@/lib/itinerary";
import type { Category, City, Interest, Place } from "@/lib/types";
import { normalizeName } from "./place-search";
import { placeholderImage } from "./wiki";

type Tags = Record<string, string>;
export type MapElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Tags;
  indexed?: boolean;
  tile?: boolean;
  rank?: number;
};

type Kind = {
  category: Category;
  label: string;
  tags: Interest[];
  cost: number;
  duration: number;
  indoor: boolean;
};
function kind(t: Tags): Kind | undefined {
  const is = (key: string, values: string[]) => values.includes(t[key] ?? "");
  if (
    is("amenity", ["cafe", "ice_cream"]) ||
    is("shop", ["bakery", "pastry", "confectionery", "chocolate"])
  )
    return {
      category: "Food",
      label: t["amenity"] || t["shop"]!,
      tags: ["Food"],
      cost: 10,
      duration: 45,
      indoor: true,
    };
  if (is("amenity", ["restaurant", "food_court", "marketplace"]))
    return {
      category: "Food",
      label: t["amenity"]!,
      tags: ["Food"],
      cost: 30,
      duration: 75,
      indoor: true,
    };
  if (is("tourism", ["museum", "gallery"]))
    return {
      category: "Museum",
      label: t["tourism"]!,
      tags: ["Art", "History"],
      cost: 20,
      duration: 120,
      indoor: true,
    };
  if (is("shop", ["mall", "department_store", "books", "gift", "clothes"]))
    return {
      category: "Shopping",
      label: t["shop"]!,
      tags: ["Shopping"],
      cost: 0,
      duration: 60,
      indoor: true,
    };
  if (is("leisure", ["park", "garden", "nature_reserve"]) || t["natural"] === "beach")
    return {
      category: t["natural"] === "beach" ? "Beach" : "Nature",
      label: t["leisure"] || "beach",
      tags: t["natural"] === "beach" ? ["Beaches", "Nature"] : ["Nature", "Photography"],
      cost: 0,
      duration: 75,
      indoor: false,
    };
  if (
    is("amenity", ["theatre", "arts_centre", "cinema"]) ||
    is("tourism", ["theme_park", "zoo", "aquarium"])
  )
    return {
      category: "Entertainment",
      label: t["amenity"] || t["tourism"]!,
      tags: ["Entertainment"],
      cost: 30,
      duration: 120,
      indoor: true,
    };
  if (
    is("tourism", ["attraction", "viewpoint"]) ||
    is("historic", ["castle", "fort"]) ||
    t["place"] === "square"
  )
    return {
      category: "Landmark",
      label: t["tourism"] || t["historic"] || "public square",
      tags: ["Photography", "History"],
      cost: t["tourism"] === "viewpoint" || t["place"] === "square" ? 0 : 15,
      duration: 60,
      indoor: false,
    };
  return undefined;
}
function unavailable(t: Tags) {
  return (
    /^(private|no|customers_only)$/.test(t["access"] ?? "") ||
    /^(closed|off)$/i.test(t["opening_hours"]?.trim() ?? "") ||
    /^(yes|true)$/.test(t["disused"] ?? "") ||
    Object.keys(t).some((k) =>
      /^(disused|abandoned|demolished|razed|construction|proposed)(:|$)/.test(k),
    ) ||
    /\b(former|demolished|permanently closed)\b/i.test(t["name"] ?? "") ||
    (t["office"] != null && !["museum", "gallery"].includes(t["tourism"] ?? "")) ||
    (["office", "apartments", "residential", "government", "construction", "industrial"].includes(
      t["building"] ?? "",
    ) &&
      !t["tourism"])
  );
}

/** Only simple daily hours are used by the hour-based scheduler. Complex schedules stay visible as source data. */
function hours(t: Tags): [number, number] | undefined {
  if (t["opening_hours"] === "24/7") return [0, 24];
  const m = /^(?:Mo-Su )?(\d\d):00-(\d\d):00$/.exec(t["opening_hours"] ?? "");
  return m && Number(m[1]) < Number(m[2]) && Number(m[2]) <= 24
    ? [Number(m[1]), Number(m[2])]
    : undefined;
}

export function mappedPlaces(
  city: City,
  elements: MapElement[],
  checkedAt = new Date().toISOString(),
): Place[] {
  const ranked = elements
    .flatMap((e) => {
      const t = e.tags,
        point = e.center ?? e;
      if (!t?.["name"]?.trim() || unavailable(t) || point.lat == null || point.lon == null)
        return [];
      const k = kind(t);
      if (!k || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return [];
      const distance = distanceKm(city, { lat: point.lat, lng: point.lon });
      if (distance > (k.category === "Food" ? 8 : 13)) return [];
      // Map completeness and visitor-specific tags, not a fabricated popularity score.
      const website = t["website"] || t["contact:website"];
      if (k.category === "Food" && !e.indexed && !website && !t["opening_hours"] && !t["cuisine"])
        return [];
      const score =
        (e.rank != null ? Math.max(0, 5 - e.rank / 5) : 0) +
        (t["wikidata"] ? 7 : 0) +
        (website ? 3 : 0) +
        (t["opening_hours"] ? 2 : 0) +
        (t["addr:street"] ? 1 : 0) +
        (t["tourism"] ? 4 : 0) +
        (t["brand"] ? -3 : 0) -
        Math.min(distance / 3, 4);
      const address = [
        [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "),
        t["addr:city"] || city.name,
      ]
        .filter(Boolean)
        .join(", ");
      const listedHours = hours(t);
      const label = k.label.replaceAll("_", " ");
      const place: Place = {
        id: e.tile ? `osm-tile-${e.id}` : `osm-${e.type[0]!.toUpperCase()}-${e.id}`,
        cityId: city.id,
        name: t["name"],
        category: k.category,
        address,
        description: [
          label[0]!.toUpperCase() + label.slice(1),
          t["cuisine"]?.replaceAll(";", ", ").replaceAll("_", " "),
        ]
          .filter(Boolean)
          .join(" · "),
        image: placeholderImage(k.category, t["name"]),
        lat: point.lat,
        lng: point.lon,
        cost: t["fee"] === "no" && k.category !== "Food" ? 0 : k.cost,
        duration: k.duration,
        open: listedHours?.[0] ?? (k.category === "Food" ? 8 : 9),
        close: listedHours?.[1] ?? (k.category === "Food" ? 20 : 18),
        tags: k.tags,
        indoor: k.indoor,
        source: "osm",
        discovery: {
          provider: "osm",
          checkedAt,
          sourceUrl: e.tile
            ? `https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lon}#map=18/${point.lat}/${point.lon}`
            : `https://www.openstreetmap.org/${e.type}/${e.id}`,
          costBasis: t["fee"] === "no" && k.category !== "Food" ? "free" : "estimate",
          ...(listedHours
            ? { listedHours: t["opening_hours"] }
            : t["opening_hours"]
              ? { listedHours: t["opening_hours"] }
              : {}),
        },
      };
      return [{ place, score }];
    })
    .sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name));
  const groups = new Map<Category, Place[]>();
  const seen = new Set<string>();
  for (const { place } of ranked) {
    const name = normalizeName(place.name);
    if (seen.has(name)) continue;
    const group = groups.get(place.category) ?? [];
    if (group.length >= (place.category === "Food" ? 16 : 10)) continue;
    seen.add(name);
    group.push(place);
    groups.set(place.category, group);
  }
  // Interleave categories so the first screen is not just one type.
  const order: Category[] = [
    "Landmark",
    "Food",
    "Museum",
    "Nature",
    "Shopping",
    "Entertainment",
    "Beach",
  ];
  const result: Place[] = [];
  for (let i = 0; i < 16; i++)
    for (const category of order) {
      const p = groups.get(category)?.[i];
      if (p) result.push(p);
    }
  return result;
}

/** OpenFreeMap's vector POI index has worldwide category tags, independent of local-language names.
 * It is a mapped listing, not a live opening-status or popularity feed. */
async function discoverTilePlaces(city: City): Promise<Place[]> {
  const signal = AbortSignal.timeout(25000);
  const meta = await fetch("https://tiles.openfreemap.org/planet", { signal });
  if (!meta.ok) throw new Error("Map tiles unavailable");
  const template = ((await meta.json()) as { tiles?: string[] }).tiles?.[0];
  if (!template?.startsWith("https://tiles.openfreemap.org/planet/"))
    throw new Error("Invalid map tile source");
  const cells = nearbyTiles({ lat: city.lat, lng: city.lng, city: city.name }, 4).slice(0, 12);
  const elements: MapElement[] = [];
  const keyFor = (type: string) => {
    if (
      ["attraction", "museum", "gallery", "viewpoint", "theme_park", "zoo", "aquarium"].includes(
        type,
      )
    )
      return "tourism";
    if (["castle", "fort"].includes(type)) return "historic";
    if (["park", "garden", "nature_reserve"].includes(type)) return "leisure";
    if (type === "beach") return "natural";
    if (
      [
        "theatre",
        "arts_centre",
        "cinema",
        "marketplace",
        "restaurant",
        "cafe",
        "ice_cream",
        "food_court",
      ].includes(type)
    )
      return "amenity";
    if (
      [
        "mall",
        "department_store",
        "books",
        "gift",
        "bakery",
        "pastry",
        "confectionery",
        "chocolate",
      ].includes(type)
    )
      return "shop";
    return "";
  };
  for (let i = 0; i < cells.length && !signal.aborted; i += 4) {
    await Promise.allSettled(
      cells.slice(i, i + 4).map(async ({ x, y }) => {
        const response = await fetch(
          template.replace("{z}", "14").replace("{x}", String(x)).replace("{y}", String(y)),
          { signal },
        );
        if (!response.ok) return;
        const layer = new VectorTile(new Pbf(new Uint8Array(await response.arrayBuffer()))).layers[
          "poi"
        ];
        for (let j = 0; layer && j < layer.length; j++) {
          const f = layer.feature(j),
            t = f.properties;
          const name = t["name:en"] || t["name"],
            value = String(t["subclass"] || t["class"] || ""),
            key = keyFor(value);
          if (!key || typeof name !== "string" || f.id == null || f.type !== 1) continue;
          const g = f.toGeoJSON(x, y, 14).geometry;
          if (g.type !== "Point") continue;
          const [lng, lat] = g.coordinates;
          if (lat == null || lng == null) continue;
          elements.push({
            type: "node",
            id: f.id,
            lat,
            lon: lng,
            indexed: true,
            tile: true,
            ...(typeof t["rank"] === "number" ? { rank: t["rank"] } : {}),
            tags: { name, [key]: value },
          });
        }
      }),
    );
  }
  const places = mappedPlaces(city, elements);
  if (places.length < 8 || new Set(places.map((p) => p.category)).size < 3)
    throw new Error("Map tile discovery incomplete");
  return places;
}

/** Photon provides an independent index of the same map database when Overpass is busy.
 * Search by visitor type and enforce exact map tags rather than text alone. */
async function discoverIndexedPlaces(city: City): Promise<Place[]> {
  const searches = [
    [city.name, "tourism:attraction"],
    ["museum", "tourism:museum"],
    ["park", "leisure:park"],
    ["cafe", "amenity:cafe"],
    ["restaurant", "amenity:restaurant"],
    ["bakery", "shop:bakery"],
    ["shopping", "shop:mall"],
    ["theatre", "amenity:theatre"],
    [city.name, "place:square"],
  ] as const;
  type Feature = {
    properties: {
      osm_id: number;
      osm_type: string;
      osm_key: string;
      osm_value: string;
      name?: string;
      street?: string;
      housenumber?: string;
      city?: string;
    };
    geometry: { coordinates: [number, number] };
  };
  const dy = 0.12,
    dx = dy / Math.max(0.1, Math.cos((city.lat * Math.PI) / 180));
  const bbox = [
    Math.max(-180, city.lng - dx),
    Math.max(-90, city.lat - dy),
    Math.min(180, city.lng + dx),
    Math.min(90, city.lat + dy),
  ].join(",");
  const elements: MapElement[] = [];
  for (let i = 0; i < searches.length; i += 3) {
    const batch = await Promise.allSettled(
      searches.slice(i, i + 3).map(async ([q, tag]) => {
        const params = new URLSearchParams({
          q,
          lat: String(city.lat),
          lon: String(city.lng),
          bbox,
          osm_tag: tag,
          limit: "15",
        });
        const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error(`Map index HTTP ${response.status}`);
        const data = (await response.json()) as { features?: Feature[] };
        for (const feature of data.features ?? []) {
          const p = feature.properties,
            [lng, lat] = feature.geometry.coordinates;
          const type = ({ N: "node", W: "way", R: "relation" } as const)[
            p.osm_type as "N" | "W" | "R"
          ];
          if (!type || !p.name || `${p.osm_key}:${p.osm_value}` !== tag) continue;
          elements.push({
            type,
            id: p.osm_id,
            lat,
            lon: lng,
            indexed: true,
            tags: {
              name: p.name,
              [p.osm_key]: p.osm_value,
              ...(p.street ? { "addr:street": p.street } : {}),
              ...(p.housenumber ? { "addr:housenumber": p.housenumber } : {}),
              ...(p.city ? { "addr:city": p.city } : {}),
            },
          });
        }
      }),
    );
    if (batch.every((result) => result.status === "rejected") && !elements.length && i > 0) break;
  }
  const places = mappedPlaces(city, elements);
  if (!places.length) throw new Error("No visitor listings from the map index");
  return places;
}

export async function discoverMappedPlaces(city: City): Promise<Place[]> {
  const area = (radius: number) => `(around:${radius},${city.lat},${city.lng})`;
  const query = `[out:json][timeout:25];(
    nwr["name"]["tourism"~"^(attraction|museum|gallery|viewpoint|theme_park|zoo|aquarium)$"]${area(12000)};
    nwr["name"]["historic"~"^(castle|fort)$"]${area(12000)};
    nwr["name"]["place"="square"]${area(10000)};
    nwr["name"]["leisure"~"^(park|garden|nature_reserve)$"]${area(10000)};
    nwr["name"]["natural"="beach"]${area(12000)};
    nwr["name"]["amenity"~"^(theatre|arts_centre|cinema|marketplace)$"]${area(10000)};
    nwr["name"]["shop"~"^(mall|department_store|books|gift)$"]${area(8000)};
    nwr["name"]["amenity"~"^(restaurant|cafe|ice_cream|food_court)$"]["website"]${area(6500)};
    nwr["name"]["amenity"~"^(restaurant|cafe|ice_cream|food_court)$"]["contact:website"]${area(6500)};
    nwr["name"]["shop"~"^(bakery|pastry|confectionery|chocolate)$"]${area(6500)};
  );out center;`;
  let last: unknown;
  for (const endpoint of ["https://overpass-api.de/api/interpreter"]) {
    try {
      const res = await fetch(`${endpoint}?${new URLSearchParams({ data: query })}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(16_000),
      });
      if (!res.ok) throw new Error(`Map provider HTTP ${res.status}`);
      const json = (await res.json()) as { elements?: MapElement[]; remark?: string };
      if (!json.elements || json.remark)
        throw new Error("Map provider returned incomplete results");
      const places = mappedPlaces(city, json.elements);
      if (!places.length) throw new Error("No eligible mapped visitor places found");
      return places;
    } catch (error) {
      last = error;
    }
  }
  return discoverTilePlaces(city)
    .catch(() => discoverIndexedPlaces(city))
    .catch(() => {
      throw last ?? new Error("Map provider unavailable");
    });
}
