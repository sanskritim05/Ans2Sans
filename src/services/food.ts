import { distanceKm } from "@/lib/itinerary";
import { miles } from "@/lib/units";
import { timeoutSignal } from "./http";
import { normalizeName, type Venue } from "./place-search";

export type Center = { lat: number; lng: number; city: string };
export const cravings = ["Drinks", "Coffee", "Snack", "Meal", "Dessert"] as const;
export type Craving = (typeof cravings)[number];
export const vibes = [
  "Outdoor seating",
  "Quick bite",
  "Date night",
  "Lively",
  "Laptop friendly",
  "Family friendly",
] as const;
export type Vibe = (typeof vibes)[number];
type Tags = Record<string, string>;
type Element = {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags: Tags;
};
export type FoodSpot = { venue: Venue; types: Craving[]; hints: Vibe[] };

export function describeFood(venue: Venue, tags: Tags = {}): FoodSpot {
  const text = normalizeName(
    [venue.name, venue.kind, tags["amenity"], tags["shop"], tags["cuisine"], tags["bar"]].join(" "),
  );
  const types: Craving[] = [];
  const hints: Vibe[] = [];
  if (
    /\b(bar|bars|pub|brewery|biergarten|tavern|cocktails?|wine|lounge|taproom|beer|juice|smoothies?|bubble tea|boba)\b/.test(
      text,
    )
  )
    types.push("Drinks");
  if (/\b(caff?e|coffee|espresso|roasters?|tea house)\b/.test(text)) types.push("Coffee");
  if (
    /\b(snacks?|deli|bakery|bagels?|pretzels?|sandwiches|sandwich|fast food|donuts?|doughnuts?|pastries|pastry|street food|boba)\b/.test(
      text,
    )
  )
    types.push("Snack");
  if (
    /\b(desserts?|bakery|ice cream|gelato|sweets?|cakes?|donuts?|doughnuts?|pastry|chocolate|confectionery|patisserie|frozen yogurt)\b/.test(
      text,
    )
  )
    types.push("Dessert");
  if (
    !types.length ||
    /\b(restaurant|bistro|brasserie|diner|pizza|grill|kitchen|fast food|food court|sandwiches|sushi|tacos?)\b/.test(
      text,
    )
  )
    types.push("Meal");
  if (tags["outdoor_seating"] === "yes" || /\b(patio|rooftop|beer garden)\b/.test(text))
    hints.push("Outdoor seating");
  if (types.includes("Snack") || tags["takeaway"] === "only") hints.push("Quick bite");
  if (
    /\b(wine|cocktails?|bistro|brasserie|oyster|steakhouse|rooftop)\b/.test(text) ||
    tags["reservation"] === "required"
  )
    hints.push("Date night");
  if (
    /\b(pub|taproom|brewery|sports bar|karaoke|biergarten)\b/.test(text) ||
    tags["live_music"] === "yes"
  )
    hints.push("Lively");
  if (tags["internet_access"] === "wlan" && types.includes("Coffee") && tags["laptop"] !== "no")
    hints.push("Laptop friendly");
  if (
    tags["highchair"] === "yes" ||
    tags["kids_area"] === "yes" ||
    tags["diet:child"] === "yes" ||
    tags["changing_table"] === "yes"
  )
    hints.push("Family friendly");
  return { venue, types, hints };
}

export async function mapFood(center: Center, signal: AbortSignal, radius = 1) {
  const { lat, lng } = center;
  const dy = radius * 0.0146;
  const dx = dy / Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  const area = `(${Math.max(-90, lat - dy)},${Math.max(-180, lng - dx)},${Math.min(90, lat + dy)},${Math.min(180, lng + dx)})`;
  const data = `[out:json][timeout:7];(nwr["amenity"~"^(restaurant|cafe|bar|pub|biergarten|fast_food|ice_cream|food_court)$"]["name"]${area};nwr["shop"~"^(bakery|confectionery|pastry|chocolate|deli)$"]["name"]${area};);out center;`;
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: new URLSearchParams({ data }),
    signal: timeoutSignal(8000, signal),
  });
  if (!res.ok) throw Error("Map listings unavailable");
  const json = (await res.json()) as { elements: Element[]; remark?: string };
  if (!json.elements?.length && json.remark) throw Error("Map query incomplete");
  return json.elements.flatMap((e) => {
    const p = e.center ?? e,
      t = e.tags;
    if (!t?.["name"] || p.lat == null || p.lon == null || t["access"] === "private") return [];
    const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
    const city = t["addr:city"] || center.city;
    const kind = [t["amenity"] || t["shop"], t["cuisine"]]
      .filter(Boolean)
      .join(" · ")
      .replaceAll("_", " ")
      .replaceAll(";", ", ");
    return [
      describeFood(
        {
          id: `osm-${e.type[0]!.toUpperCase()}-${e.id}`,
          name: t["name"],
          lat: p.lat,
          lng: p.lon,
          city,
          countryCode: t["addr:country"] ?? "",
          address: [street, city].filter(Boolean).join(", "),
          category: "Food",
          kind,
        },
        t,
      ),
    ];
  });
}

export function foodMatches(
  spots: FoodSpot[],
  center: Center,
  choice: Craving | null,
  wanted: Vibe[],
  radius: number,
) {
  const ranked = spots
    .filter((s) => !choice || s.types.includes(choice))
    .map((s) => ({
      ...s,
      km: distanceKm(center, s.venue),
      matches: s.hints.filter((v) => wanted.includes(v)),
    }))
    .filter((s) => miles(s.km) <= radius)
    .sort((a, b) => b.matches.length - a.matches.length || a.km - b.km);
  const seen = new Map<string, Venue[]>();
  return ranked.filter(({ venue }) => {
    const key = normalizeName(venue.name);
    const branches = seen.get(key) ?? [];
    if (branches.some((v) => v.id === venue.id || distanceKm(v, venue) < 0.06)) return false;
    branches.push(venue);
    seen.set(key, branches);
    return true;
  });
}
