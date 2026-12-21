import { distanceKm } from "@/lib/itinerary";
import type { Category, City, Place } from "@/lib/types";
import { timeoutSignal } from "./http";
import { placeholderImage } from "./wiki";

export type Venue = {
  id: string;
  name: string;
  city: string;
  countryCode: string;
  address: string;
  lat: number;
  lng: number;
  category: Category;
  kind: string;
  eventDate?: string;
  hours?: [number, number] | undefined;
};

export const normalizeName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// Accept common spellings without changing how names are displayed.
export function placeQuery(query: string) {
  return query.replace(/\btimes?\s*(?:squares?|sq)\b/gi, "Times Square");
}

// OpenStreetMap way 702540318. Keep the square available when the map service is down.
const timesSquare: Venue = {
  id: "osm-W-702540318",
  name: "Times Square",
  city: "New York",
  countryCode: "US",
  address: "Broadway & Seventh Avenue, Midtown Manhattan, New York, NY",
  lat: 40.75726,
  lng: -73.98601,
  category: "Landmark",
  kind: "public square",
};

const nyc = { lat: 40.71427, lng: -74.00597 };
const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/\s+/g, " ");
const address = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(", ");

async function lookup<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal: timeoutSignal(8000, signal) });
  if (!response.ok) throw new Error(`Place search failed (${response.status})`);
  return response.json();
}

type Restaurant = {
  camis: string;
  dba: string;
  building?: string;
  street: string;
  boro: string;
  zipcode?: string;
  latitude: string;
  longitude: string;
  cuisine_description?: string;
};

export async function searchNYC(query: string, signal: AbortSignal): Promise<Venue[]> {
  const words = normalizeName(query)
    .replace(
      /\b(new york city|new york|nyc|manhattan|brooklyn|queens|bronx|staten island|ny)\b/g,
      " ",
    )
    .trim();
  if (words.length < 3) return [];
  return nycRestaurants({ $q: words, $limit: "12" }, signal);
}

export function nearbyNYC(lat: number, lng: number, signal: AbortSignal, radius = 1) {
  // Apply the precise radius after the bounding box lookup.
  return nycRestaurants(
    {
      $where: `latitude::number between ${lat - radius * 0.015} and ${lat + radius * 0.015} AND longitude::number between ${lng - radius * 0.02} and ${lng + radius * 0.02} AND dba is not null`,
      $limit: "15000",
    },
    signal,
  );
}

async function nycRestaurants(
  filters: Record<string, string>,
  signal: AbortSignal,
): Promise<Venue[]> {
  const params = new URLSearchParams({
    $select:
      "distinct camis,dba,building,street,boro,zipcode,latitude,longitude,cuisine_description",
    ...filters,
  });
  const rows = await lookup<Restaurant[]>(
    `https://data.cityofnewyork.us/resource/43nn-pn8j.json?${params}`,
    signal,
  );
  return rows
    .filter(
      (r) =>
        r.dba &&
        r.street &&
        r.latitude &&
        r.longitude &&
        distanceKm(nyc, { lat: Number(r.latitude), lng: Number(r.longitude) }) < 40,
    )
    .map((r) => ({
      id: `nyc-${r.camis}`,
      name: titleCase(r.dba),
      city: "New York",
      countryCode: "US",
      address: address(
        [r.building, titleCase(r.street)].filter(Boolean).join(" "),
        r.boro,
        "New York",
        r.zipcode,
      ),
      lat: Number(r.latitude),
      lng: Number(r.longitude),
      category: "Food",
      kind: r.cuisine_description || "Restaurant",
    }));
}

type Feature = {
  properties: {
    osm_id: number;
    osm_type: string;
    osm_key: string;
    osm_value: string;
    name?: string;
    city?: string;
    district?: string;
    locality?: string;
    county?: string;
    postcode?: string;
    countrycode?: string;
    housenumber?: string;
    street?: string;
    state?: string;
    country?: string;
  };
  geometry: { coordinates: [number, number] };
};

function category(key: string, value: string): Category {
  if (
    ["cafe", "bar", "restaurant", "fast_food", "pub", "bakery", "ice_cream", "food_court"].includes(
      value,
    )
  )
    return "Food";
  if (["neighbourhood", "neighborhood", "suburb", "quarter", "district", "borough"].includes(value))
    return "Neighborhood";
  if (key === "shop") return "Shopping";
  if (["museum", "gallery"].includes(value)) return "Museum";
  if (["park", "garden", "nature_reserve"].includes(value)) return "Nature";
  if (value === "beach") return "Beach";
  if (["cinema", "nightclub", "theatre", "theme_park"].includes(value)) return "Entertainment";
  return "Landmark";
}

async function photon(query: string, signal: AbortSignal, city?: City) {
  const params = new URLSearchParams({ q: query, limit: "20", lang: "en" });
  if (city) {
    params.set("lat", String(city.lat));
    params.set("lon", String(city.lng));
    const dx = 0.27 / Math.cos((city.lat * Math.PI) / 180);
    params.set(
      "bbox",
      [
        Math.max(-180, city.lng - dx),
        Math.max(-90, city.lat - 0.27),
        Math.min(180, city.lng + dx),
        Math.min(90, city.lat + 0.27),
      ].join(","),
    );
  }
  const { features } = await lookup<{ features: Feature[] }>(
    `https://photon.komoot.io/api/?${params}`,
    signal,
  );
  return features;
}

function streetAddress(p: Feature["properties"]) {
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  return [
    ...new Set(
      [street, p.locality, p.district, p.city, p.state, p.postcode, p.country].filter(Boolean),
    ),
  ].join(", ");
}

function mapVenues(features: Feature[], city?: City): Venue[] {
  return features.flatMap(
    ({
      properties: p,
      geometry: {
        coordinates: [lng, lat],
      },
    }) => {
      // Unnamed buildings belong in the separate address picker.
      const name = p.name?.trim();
      const town =
        p.city ||
        city?.name ||
        p.locality ||
        p.district ||
        (p.osm_key === "place" ? name : p.county);
      if (!name || !town || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
      return [
        {
          id: `osm-${p.osm_type}-${p.osm_id}`,
          name,
          city: town,
          countryCode: p.countrycode ?? "",
          address: streetAddress(p),
          lat,
          lng,
          category: category(p.osm_key, p.osm_value),
          kind:
            p.osm_key === "highway" && p.street === name
              ? "street"
              : (p.osm_value || p.osm_key || "place").replaceAll("_", " "),
        },
      ];
    },
  );
}

// Compare the name and address separately so branches of a chain stay distinguishable.
function searchTerms(query: string) {
  return normalizeName(placeQuery(query))
    .replace(/\b(nyc|ny|new york city)\b/g, "new york")
    .split(" ")
    .filter((word) => word && !["in", "near", "at"].includes(word));
}

export function matchesPlace(p: Place, query: string) {
  const details = normalizeName(
    [p.name, p.category, p.address, p.description, ...p.tags].join(" "),
  );
  return searchTerms(query).every((word) => details.includes(word));
}

export async function searchMap(query: string, signal: AbortSignal, city?: City): Promise<Venue[]> {
  const cleaned = placeQuery(query)
    .replace(/\s+(in|near|at)\s+/gi, " ")
    .replace(/\bnyc\b/gi, "New York")
    .trim();
  const hits = mapVenues(await photon(cleaned, signal, city), city);
  // Some geocoders treat neighborhood names as part of the business name.
  // Retry the name alone when the full query missed it.
  const words = searchTerms(query);
  if (
    words.length > 1 &&
    !hits.some((v) => words.every((w) => normalizeName(v.name + " " + v.address).includes(w)))
  ) {
    const name = query.split(/,|\s+(?:in|near|at)\s+/i)[0]!.trim();
    const shorter = name !== query ? name : query.split(/\s+/).slice(0, -1).join(" ");
    if (shorter.length >= 3 && shorter !== cleaned && !signal.aborted) {
      const more = await photon(shorter, signal, city).catch(() => []);
      hits.push(...mapVenues(more, city));
    }
  }
  return hits;
}

type NYCFeature = {
  properties: {
    gid: string;
    name: string;
    borough?: string;
    postalcode?: string;
    housenumber?: string;
  };
  geometry: { coordinates: [number, number] };
};

// NYC's address directory also indexes public places without a street number.
export async function searchNYCGeo(query: string, signal: AbortSignal): Promise<Venue[]> {
  const params = new URLSearchParams({ text: placeQuery(query), size: "8" });
  const { features } = await lookup<{ features: NYCFeature[] }>(
    `https://geosearch.planninglabs.nyc/v2/search?${params}`,
    signal,
  );
  const words = searchTerms(query);
  const numbers = query.match(/^(\d+)(?:\s*[-–—]\s*(\d+))?\b/);
  return (features ?? []).flatMap(({ properties: p, geometry }) => {
    if (!p.gid || !p.name) return [];
    const [lng, lat] = geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    if (numbers && ![numbers[1], numbers[2], numbers[0]].includes(p.housenumber ?? "")) return [];
    const name = titleCase(p.name);
    const line = address(name, p.borough, "New York", p.postalcode);
    if (!numbers && (p.housenumber || !words.every((w) => normalizeName(line).includes(w))))
      return [];
    return [
      {
        id: "nyc-geo-" + p.gid,
        name,
        city: "New York",
        countryCode: "US",
        address: line,
        lat,
        lng,
        category: "Landmark",
        kind: p.housenumber ? "street address" : "public place",
      },
    ];
  });
}

export async function findAddresses(query: string, signal: AbortSignal, city?: City) {
  const useNYC = city
    ? nearNYC(city)
    : /\b(nyc|new york|ny|manhattan|brooklyn|queens|bronx|staten island)\b/i.test(query);
  const numbered = /^\d+[-–—\w]*\s+/.test(query);
  const mapSearch = async () => {
    if (numbered) return findStreetAddresses(query, signal, city);
    const hits = mapVenues(await photon(placeQuery(query), signal, city), city);
    return rankVenues(query, hits, city).slice(0, 5);
  };
  if (!city && !numbered && !useNYC) {
    const sources = await Promise.allSettled([mapSearch(), searchNYCGeo(query, signal)]);
    if (sources.every((s) => s.status === "rejected")) throw new Error("Map services unavailable");
    return rankVenues(
      query,
      sources.flatMap((s) => (s.status === "fulfilled" ? s.value : [])) as Venue[],
    ).slice(0, 5);
  }
  if (!useNYC) return mapSearch();
  const local = await searchNYCGeo(query, signal).then(
    (hits) => rankVenues(query, hits, city),
    () => null,
  );
  if (local?.length) return local.slice(0, 5);
  return mapSearch();
}

async function findStreetAddresses(query: string, signal: AbortSignal, city?: City) {
  const features = await photon(query, signal, city);
  const unique = new Map<string, Omit<Venue, "name" | "kind" | "category">>();
  for (const {
    properties: p,
    geometry: {
      coordinates: [lng, lat],
    },
  } of features) {
    const town = p.city || city?.name || p.locality;
    if (!p.street || !p.housenumber || !town || (city && distanceKm({ lat, lng }, city) > 30))
      continue;
    const line = streetAddress(p);
    unique.set(line, {
      id: `address-${p.osm_type}-${p.osm_id}`,
      address: line,
      city: town,
      countryCode: p.countrycode ?? "",
      lat,
      lng,
    });
  }
  // Providers often split a building range (62–64) into separate map points.
  const numbers = query.match(/^(\d+)(?:\s*[-–—]\s*(\d+))?\b/);
  const rank = (line: string) => {
    if (!numbers) return 0;
    const number = line.match(/^\d+/)?.[0];
    if (number === numbers[1] || number === numbers[2]) return 2;
    if (number && numbers[2] && +number > Number(numbers[1]) && +number < Number(numbers[2]))
      return 1;
    return 0;
  };
  const hits = [...unique.values()];
  const matching = hits.filter((h) => rank(h.address) > 0);
  return (numbers ? matching : hits).sort((a, b) => rank(b.address) - rank(a.address)).slice(0, 5);
}

export function rankVenues(query: string, hits: Venue[], city?: City) {
  const canonical = normalizeName(placeQuery(query));
  const words = searchTerms(query);
  if (
    /^(?:(?:nyc|new york|new york city) )?times square(?: (?:in |at )?(?:new york city|new york|nyc|ny|manhattan|midtown|usa|us))*$/.test(
      canonical,
    )
  ) {
    hits = [...hits, timesSquare];
  }
  const score = (v: Venue) => {
    const name = normalizeName(v.name);
    const location = normalizeName(v.address + " " + v.city);
    const matched = words.filter((w) => name.includes(w) || location.includes(w)).length;
    return (
      matched * 10 +
      (name === canonical ? 8 : 0) +
      (v.kind === "square" || v.kind === "public square" ? 2 : 0) +
      (words[0] && name.startsWith(words[0]) ? 5 : 0)
    );
  };
  const unique: Venue[] = [];
  for (const hit of hits) {
    if (city && distanceKm(city, hit) > 30) continue;
    if (
      unique.some(
        (v) =>
          v.id === hit.id ||
          (normalizeName(v.name) === normalizeName(hit.name) && distanceKm(v, hit) < 0.08),
      )
    )
      continue;
    unique.push(hit);
  }
  return unique.sort(
    (a, b) => score(b) - score(a) || (city ? distanceKm(city, a) - distanceKm(city, b) : 0),
  );
}

export function asPlace(v: Venue, cityId: string): Place {
  const cafe = /coffee|cafe/i.test(v.kind);
  return {
    id: v.id,
    cityId,
    name: v.name,
    address: v.address,
    lat: v.lat,
    lng: v.lng,
    ...(v.eventDate ? { eventDate: v.eventDate } : {}),
    description: v.eventDate
      ? `Pop-up · ${v.eventDate} · ${v.address}`
      : `${v.kind} · ${v.address}`,
    category: v.category,
    image: placeholderImage(v.category, v.name),
    tags: v.category === "Food" ? ["Food"] : v.category === "Shopping" ? ["Shopping"] : [],
    source: v.id.startsWith("address-") ? "custom" : v.id.startsWith("nyc-") ? "nyc" : "osm",
    // The directories provide locations, not verified opening hours or prices.
    open: v.hours?.[0] ?? (cafe ? 8 : v.category === "Shopping" ? 10 : 9),
    close: v.hours?.[1] ?? (cafe ? 17 : 20),
    duration: cafe ? 30 : 60,
    cost: cafe ? 8 : v.category === "Food" ? 20 : 0,
  };
}

export const nearNYC = (city: City) => distanceKm(city, nyc) < 55;
