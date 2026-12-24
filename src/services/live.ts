import { tidy } from "@/lib/text";
/**
 * Live destination data: discover a city's places from open data, optionally have
 * the AI enrich them (accurate prices/hours, fun facts, dietary-friendly restaurants,
 * local gems), and ground every AI suggestion against Wikipedia for real
 * coordinates and photos.
 */
import { aiDestinationsFn, aiEnrichFn, aiFilmingFn, aiTrendsFn } from "@/server/fns";
import { getPlace } from "@/data/registry";
import { isWebTrending, type TripWindow } from "@/lib/web-trends";
import { matchTrendVenue, trendAddressMatches } from "./trend-match";
import { discoverMappedPlaces } from "./map-discovery";
import { isDiscoveryCandidate } from "@/lib/discovery";
import { distanceKm } from "@/lib/itinerary";
import { asPlace, rankVenues, searchMap, searchNYC, nearNYC, findAddresses } from "./place-search";
import { INTERESTS, type Category, type City, type Interest, type Place } from "@/lib/types";
import { fillPhotos, findPhoto, pickFunFact, placeholderImage, resolveTitles } from "./wiki";

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
const clampHour = (h: number) => Math.max(0, Math.min(24, Math.round(h)));

const CATEGORIES: Category[] = [
  "Landmark",
  "Museum",
  "Food",
  "Nature",
  "Shopping",
  "Neighborhood",
  "Beach",
  "Adventure",
  "Entertainment",
];
/** Keep only values the app understands (the AI may get creative). */
export const toCategory = (c: string, fallback: Category = "Landmark"): Category =>
  CATEGORIES.find((x) => x.toLowerCase() === c.trim().toLowerCase()) ?? fallback;
export const toTags = (tags: string[]): Interest[] => [
  ...new Set(
    tags
      .map((t) => INTERESTS.find((i) => i.toLowerCase() === t.trim().toLowerCase()))
      .filter((t): t is Interest => !!t),
  ),
];

/** Fast: places from open data, shown immediately. */
export async function discoverPlaces(city: City, _existing: Place[]): Promise<Place[]> {
  return discoverMappedPlaces(city);
}

/** Enrich the most popular places this many at a time (keeps requests within free-tier AI limits). */
const ENRICH_BATCH = 20;

/**
 * Slow, optional: AI-tuned prices/hours/fun facts for the top places, plus extra
 * picks (dietary-friendly restaurants, local gems) grounded via Wikipedia.
 * Returns the updated and new places, or null if the AI is unavailable.
 */
export async function enrichPlaces(
  city: City,
  places: Place[],
  prefs: { interests: string[]; dietary: string[]; budgetStyle: string },
): Promise<Place[] | null> {
  const batch = places.filter((p) => p.source === "wiki").slice(0, ENRICH_BATCH);
  const res = await aiEnrichFn({
    data: {
      city: city.name,
      country: city.country,
      places: batch.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        category: p.category,
      })),
      interests: prefs.interests,
      dietary: prefs.dietary,
      budgetStyle: prefs.budgetStyle,
    },
  }).catch(() => null);
  if (!res) return null;

  const byId = new Map(res.places.map((x) => [x.id, x]));
  const updated = batch.flatMap((p): Place[] => {
    const x = byId.get(p.id);
    if (!x) return [];
    const gem = p.tags.includes("Hidden gems");
    const tags = toTags(x.tags).filter((tag) => tag !== "Trendy");
    return [
      {
        ...p,
        category: toCategory(x.category, p.category),
        cost: Math.max(0, Math.round(x.costUsd)),
        duration: Math.max(15, Math.round(x.durationMin)),
        open: clampHour(x.openHour),
        close: clampHour(x.closeHour) || 24,
        indoor: x.indoor,
        tags: tags.length
          ? [...new Set<Interest>([...tags, ...(gem ? (["Hidden gems"] as Interest[]) : [])])]
          : p.tags,
        description: x.blurb || p.description,
        ...(x.funFact || p.funFact ? { funFact: x.funFact || p.funFact! } : {}),
        source: "ai",
      },
    ];
  });

  const known = new Set(places.map((p) => p.name.toLowerCase()));
  const wiki = await resolveTitles(res.extra.map((e) => e.wikipediaTitle)).catch(() => null);
  const extras: Place[] = res.extra
    .filter((e) => !known.has(e.name.toLowerCase()))
    .map((e) => {
      const w = e.wikipediaTitle ? wiki?.get(e.wikipediaTitle) : null;
      const category = toCategory(e.category);
      return {
        id: `ai-${city.id}-${slug(e.name)}`,
        cityId: city.id,
        name: e.name,
        category,
        description: e.blurb,
        image: w?.image ?? placeholderImage(category, e.name),
        lat: w?.lat ?? e.lat,
        lng: w?.lng ?? e.lng,
        cost: Math.max(0, Math.round(e.costUsd)),
        duration: Math.max(15, Math.round(e.durationMin)),
        open: clampHour(e.openHour),
        close: clampHour(e.closeHour) || 24,
        tags: toTags(e.tags).filter((tag) => tag !== "Trendy"),
        indoor: e.indoor,
        ...(e.address ? { address: e.address } : {}),
        ...(e.funFact ? { funFact: e.funFact } : {}),
        ...(e.diet.length ? { diet: e.diet } : {}),
        ...(w?.popularity != null ? { popularity: w.popularity } : {}),
        ...(w?.trend ? { trend: w.trend } : {}),
        source: "ai",
        ...(w?.title ? { wiki: w.title } : {}),
      };
    });
  return [...updated, ...(await fillPhotos(extras, () => city.name).catch(() => extras))];
}

/** Filming locations for any movie/show (AI), grounded via Wikipedia. Null when AI is unavailable. */
export async function findFilmingLocations(
  title: string,
  city?: string,
): Promise<{
  title: string;
  kind: "Movie" | "TV";
  places: Place[];
  cities: { name: string; country: string; lat: number; lng: number }[];
} | null> {
  const res = await aiFilmingFn({ data: { title, ...(city ? { city } : {}) } }).catch(() => null);
  if (!res) return null;
  const locations = res.locations.filter(
    (l) =>
      l.visitable &&
      l.name.trim() &&
      l.city.trim() &&
      Math.abs(l.lat) <= 90 &&
      Math.abs(l.lng) <= 180 &&
      (l.lat !== 0 || l.lng !== 0),
  );
  const wiki = await resolveTitles(
    locations.map((l) => l.wikipediaTitle),
    AbortSignal.timeout(4500),
  ).catch(() => null);
  const places: Place[] = locations.map((l) => {
    const locationKey = [res.title, l.city, l.name]
      .map((value) =>
        value
          .toLowerCase()
          .normalize("NFKC")
          .replace(/[^\p{L}\p{N}]+/gu, "-"),
      )
      .join("-");
    const w = l.wikipediaTitle ? wiki?.get(l.wikipediaTitle) : null;
    return {
      id: `film-${locationKey}`,
      cityId: `pending:${l.city}|${l.country}`,
      name: l.name,
      category: toCategory(l.category),
      description: w?.description
        ? w.description.charAt(0).toUpperCase() + w.description.slice(1) + "."
        : l.scene,
      image: w?.image ?? placeholderImage(toCategory(l.category), l.name),
      lat: w?.lat ?? l.lat,
      lng: w?.lng ?? l.lng,
      cost: Math.max(0, Math.round(l.costUsd)),
      duration: Math.max(15, Math.round(l.durationMin)),
      open: clampHour(l.openHour),
      close: clampHour(l.closeHour) || 24,
      tags: ["Filming locations", "Photography"],
      ...(l.address ? { address: l.address } : {}),
      film: { title: res.title, kind: res.kind, scene: l.scene },
      ...(pickFunFact(w?.extract) ? { funFact: pickFunFact(w?.extract)! } : {}),
      source: "ai",
    };
  });
  const cities = [
    ...new Map(
      locations.map((l) => [
        `${l.city}|${l.country}`,
        { name: l.city, country: l.country, lat: l.lat, lng: l.lng },
      ]),
    ).values(),
  ];
  return { title: res.title, kind: res.kind, places, cities };
}

export async function aiDestinationIdeas(input: Parameters<typeof aiDestinationsFn>[0]["data"]) {
  const res = await aiDestinationsFn({ data: input }).catch(() => null);
  if (!res) return null;
  const wiki = await resolveTitles(res.destinations.map((d) => d.wikipediaTitle)).catch(() => null);
  return Promise.all(
    res.destinations.map(async (d) => {
      const image =
        (d.wikipediaTitle && wiki?.get(d.wikipediaTitle)?.image) ||
        (await findPhoto({
          name: d.name,
          context: d.country,
          lat: d.lat,
          lng: d.lng,
          radius: 3000,
        }).catch(() => undefined)) ||
        placeholderImage("Neighborhood", d.name);
      return { ...d, why: tidy(d.why), image };
    }),
  );
}

/** Independently ground search proposals against existing venues and public map data.
 * A seasonal event can have its own name while sharing its host's coordinates. */
export async function discoverTrendyPlaces(city: City, existing: Place[], window: TripWindow) {
  const result = await aiTrendsFn({
    data: { city: city.name, country: city.country, region: city.region, ...window },
  });
  if (!result) throw new Error("Groq trend search is unavailable");
  const known = existing.filter(isDiscoveryCandidate);
  const updated: Place[] = [];
  const match = async (item: (typeof result.result.places)[number]): Promise<Place | null> => {
    const webTrend = {
      checkedAt: result.checkedAt,
      reason: item.reason,
      signal: item.signal,
      newOrSeasonal: item.signal === "seasonal",
      activeFrom: item.activeFrom,
      activeThrough: item.activeThrough,
      sources: item.sources,
    };
    if (!isWebTrending(webTrend)) return null;
    const discovery = {
      provider: "web" as const,
      checkedAt: result.checkedAt,
      sourceUrl: item.sources[0]!.url,
      costBasis: "estimate" as const,
    };
    // Prefer a previously matched exact recommendation or an independently mapped host.
    const direct = matchTrendVenue(item.name, item.address, known);
    if (direct && (item.signal === "now" || direct.id.startsWith("web-event-"))) {
      return { ...direct, discovery: direct.discovery ?? discovery, webTrend };
    }
    const category = toCategory(item.category);
    let host = matchTrendVenue(item.venueName, item.address, known);
    if (!host) {
      const signal = AbortSignal.timeout(10000);
      const hits = await Promise.all([
        searchMap(item.venueName, signal, city).catch(() => []),
        nearNYC(city) && category === "Food"
          ? searchNYC(item.venueName, signal).catch(() => [])
          : Promise.resolve([]),
      ]);
      const venue = matchTrendVenue(
        item.venueName,
        item.address,
        rankVenues(item.venueName, hits.flat(), city),
      );
      if (venue) host = getPlace(venue.id) ?? asPlace(venue, city.id);
    }
    // A sourced street address is also a valid geographic anchor (common for
    // new cafés and pop-ups that have not yet been added to a venue database).
    if (!host && /^\d+\s/.test(item.address)) {
      const signal = AbortSignal.timeout(10000);
      const addresses = await findAddresses(item.address, signal, city).catch(() => []);
      const candidates = addresses.filter(
        (p) => trendAddressMatches(item.address, p.address) && distanceKm(city, p) < 30,
      );
      if (candidates.length && candidates.every((p) => distanceKm(p, candidates[0]!) < 0.15)) {
        const location = candidates[0]!;
        host = asPlace(
          { ...location, name: item.name, category, kind: category === "Food" ? "cafe" : category },
          city.id,
        );
      }
    }
    if (!host) return null;
    if (item.signal === "now" && direct)
      return { ...direct, discovery: direct.discovery ?? discovery, webTrend };
    if (
      item.signal === "now" &&
      slug(host.name) === slug(item.name) &&
      !host.id.startsWith("address-") &&
      !host.id.startsWith("nyc-geo-")
    ) {
      const previous = matchTrendVenue(item.name, item.address, known);
      return {
        ...(previous ?? host),
        discovery: (previous ?? host).discovery ?? discovery,
        webTrend,
      };
    }
    const id = `${item.signal === "seasonal" ? "web-event" : "web-venue"}-${city.id}-${slug(item.name)}-${slug(item.address)}`;
    const tags: Interest[] =
      category === "Food"
        ? ["Food"]
        : category === "Shopping"
          ? ["Shopping"]
          : category === "Museum"
            ? ["Art", "History"]
            : category === "Landmark"
              ? ["Photography"]
              : category === "Nature"
                ? ["Nature"]
                : ["Entertainment"];
    return {
      ...host,
      id,
      cityId: city.id,
      name: item.name,
      category,
      tags,
      webTrend,
      description: item.reason,
      image: placeholderImage(category, item.name),
      source: "web",
      discovery,
      ...(category === "Food" ? { cost: 12, duration: 45 } : { duration: 60 }),
    };
  };
  // Bound map-provider concurrency. Reuse independently mapped places and merge duplicate research hits.
  for (let i = 0; i < result.result.places.length; i += 5) {
    const batch = await Promise.all(
      result.result.places.slice(i, i + 5).map((item) => match(item).catch(() => null)),
    );
    for (const place of batch)
      if (place) {
        const duplicate = updated.findIndex(
          (p) =>
            p.id === place.id || (slug(p.name) === slug(place.name) && distanceKm(p, place) < 0.15),
        );
        if (duplicate >= 0) updated[duplicate] = place;
        else updated.push(place);
        known.push(place);
      }
  }
  return {
    places: updated,
    guides: result.result.guides ?? [],
    retryAt: result.result.retryAt ?? 0,
    researched: result.result.places.length,
    complete: result.result.complete !== false,
    errors: result.result.errors ?? [],
  };
}
