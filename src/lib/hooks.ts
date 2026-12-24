import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  cityPlaces,
  getCity,
  getPlace,
  getRegistryVersion,
  onRegistryChange,
} from "@/data/registry";
import { buildCity, searchCities, type GeoResult } from "@/services/geo";
import { discoverPlaces, discoverTrendyPlaces } from "@/services/live";
import { fillPhotos, isPlaceholderImage } from "@/services/wiki";
import { getRoute } from "@/services/routing";
import { getTripWeather, type DayWeather } from "@/services/weather";
import { addDays, tripLength } from "./dates";
import { useApp } from "./store";
import { TREND_CACHE_MS, trendFitsTrip, type TripWindow } from "./web-trends";
import { isDiscoveryCandidate } from "./discovery";
import type { Mode, Place, Trip } from "./types";

/** Places we've already looked for a photo for this session, so we never search twice. */
const photoTried = new Set<string>();

/** Re-render when places/cities are registered at runtime. */
export function useRegistry() {
  return useSyncExternalStore(onRegistryChange, getRegistryVersion, () => 0);
}

export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * Mapped visitor places plus separately researched current trends. Discovery is saved and refreshed daily.
 */
export function useCityPlaces(
  cityId: string | undefined,
  prefs?: Pick<Trip, "interests" | "dietary" | "budgetStyle"> &
    Partial<Pick<Trip, "startDate" | "endDate">>,
  /** Ask the AI to fine-tune places only while actively planning, to stay within AI rate limits. */
  opts: { enrich?: boolean } = {},
) {
  const app = useApp();
  useRegistry();
  const city = getCity(cityId);
  const discovered =
    !!cityId &&
    Object.values(app.state.places).filter(
      (p) =>
        p.cityId === cityId &&
        p.discovery?.provider === "osm" &&
        Date.now() - Date.parse(p.discovery.checkedAt) < TREND_CACHE_MS,
    ).length >= 8;
  const q = useQuery({
    queryKey: ["city-mapped-places-v3", cityId],
    enabled: !!city && !discovered,
    staleTime: TREND_CACHE_MS,
    retry: false,
    queryFn: async () => {
      const list = await discoverPlaces(city!, cityPlaces(city!.id));
      app.savePlaces(list);
      return list.length;
    },
  });
  const places = useMemo(
    () => (cityId ? cityPlaces(cityId).filter(isDiscoveryCandidate) : []),
    // The registry is updated alongside the saved place collection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cityId, app.state.places],
  );
  const wantsTrends =
    !!opts.enrich && (prefs?.interests ?? app.state.prefs.activities).includes("Trendy");
  const today = new Date().toISOString().slice(0, 10);
  const window: TripWindow = {
    startDate: prefs?.startDate || today,
    endDate: prefs?.endDate || prefs?.startDate || today,
  };
  const trendQuery = useQuery({
    queryKey: ["city-web-trends-v3", cityId, window.startDate, window.endDate],
    enabled: !!city && wantsTrends && app.ai,
    staleTime: Math.min(TREND_CACHE_MS, 10 * 60_000),
    retry: false,
    queryFn: async () => {
      const result = await discoverTrendyPlaces(
        city!,
        cityPlaces(city!.id).filter(isDiscoveryCandidate),
        window,
      );
      app.savePlaces(result.places);
      return result;
    },
  });
  const trendReport = trendQuery.data;
  const trendMessage = !wantsTrends
    ? ""
    : !app.ai
      ? "Live trends need a server-side GROQ_API_KEY. General places are still available."
      : trendQuery.isError
        ? "Live search could not finish. Check your server connection and try again."
        : trendReport?.errors.length
          ? `Some searches failed: ${trendReport.errors.join("; ")}. ${trendReport.places.length} mapped recommendations found.`
          : trendReport
            ? `${trendReport.researched} source-backed results found; ${trendReport.places.length} matched to real locations.`
            : "";
  // 3) Finally, find real photos for anything still showing a placeholder.
  const needPhotos = places
    .filter((p) => isPlaceholderImage(p.image) && !photoTried.has(p.id))
    .map((p) => p.id);
  useQuery({
    queryKey: ["city-photos", cityId, needPhotos.join(",")],
    enabled: !!city && needPhotos.length > 0 && !q.isFetching,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      needPhotos.forEach((id) => photoTried.add(id));
      const todo = cityPlaces(city!.id).filter((p) => needPhotos.includes(p.id));
      const filled = await fillPhotos(todo, () => city!.name);
      const changed = filled.filter((p, i) => p.image !== todo[i]!.image);
      if (changed.length) app.savePlaces(changed);
      return changed.length;
    },
  });
  return {
    places,
    loading: q.isFetching,
    enriching: false,
    checkingTrends: trendQuery.isFetching,
    trendMessage,
    retryTrends: () => void trendQuery.refetch(),
    retryPlaces: () => void q.refetch(),
    trendUnavailable:
      wantsTrends &&
      (!app.ai ||
        (!trendQuery.isFetching && (!trendReport?.places.length || trendQuery.isError))) &&
      !places.some((p) => trendFitsTrip(p.webTrend, window)),
    failed: q.isError,
    ai: app.ai,
  };
}

/** Weather for each day of a trip (forecast within 16 days, otherwise last year's conditions). */
export function useTripWeather(trip: Pick<Trip, "cityId" | "startDate" | "endDate"> | undefined) {
  const { today } = useApp();
  const city = getCity(trip?.cityId);
  const dates =
    trip?.startDate && trip.endDate
      ? Array.from({ length: Math.min(30, tripLength(trip.startDate, trip.endDate)) }, (_, i) =>
          addDays(trip.startDate, i),
        )
      : [];
  const q = useQuery({
    queryKey: ["weather", city?.lat, city?.lng, dates[0], dates.length, today],
    enabled: !!city && dates.length > 0,
    staleTime: 30 * 60_000,
    queryFn: () => getTripWeather(city!.lat, city!.lng, dates, today),
  });
  return { weather: (q.data ?? {}) as Record<string, DayWeather>, loading: q.isLoading };
}

/** Street route through stops (walking/driving via OSM routing, transit estimated). */
export function useRoute(points: Pick<Place, "lat" | "lng">[], mode: Mode) {
  const key = points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";");
  return useQuery({
    queryKey: ["route", mode, key],
    enabled: points.length > 1,
    staleTime: Infinity,
    queryFn: () => getRoute(points, mode),
  });
}

/** Worldwide city search (debounced). */
export function useCitySearch(query: string) {
  const q = useDebounced(query.trim(), 300);
  const pending = query.trim() !== q;
  const result = useQuery({
    queryKey: ["city-search", q],
    retry: false,
    enabled: q.length >= 2,
    staleTime: 10 * 60_000,
    queryFn: ({ signal }) => searchCities(q, signal),
  });
  return {
    data: pending ? undefined : result.data,
    isFetching: pending || result.isFetching,
    isError: !pending && result.isError,
    retry: () => void result.refetch(),
  };
}

/** Turn a geocoding result into a saved City and return its id. */
export function useOpenCity() {
  const app = useApp();
  const [busy, setBusy] = useState<number | null>(null);
  const open = async (g: GeoResult) => {
    setBusy(g.geoId);
    try {
      const city = await buildCity(g, app.today);
      app.saveCity(city);
      return city.id;
    } finally {
      setBusy(null);
    }
  };
  return { open, busy };
}
