import { useQuery } from "@tanstack/react-query";
import type { City } from "./types";
import { useDebounced } from "./hooks";
import { nearNYC, rankVenues, searchMap, searchNYC } from "@/services/place-search";

export function useVenues(input: string, city?: City) {
  const text = input.trim();
  const query = useDebounced(text, 450);
  const enabled = text.length >= 3 && text === query;
  const includeNYC = !city || nearNYC(city);
  const map = useQuery({
    queryKey: ["venue-map", query, city?.lat, city?.lng],
    enabled,
    staleTime: 15 * 60_000,
    retry: false,
    queryFn: ({ signal }) => searchMap(query, signal, city),
  });
  const nyc = useQuery({
    queryKey: ["venue-nyc", query],
    enabled: enabled && includeNYC,
    staleTime: 15 * 60_000,
    retry: false,
    queryFn: ({ signal }) => searchNYC(query, signal),
  });
  return {
    text,
    hits: enabled
      ? rankVenues(query, [...(includeNYC ? (nyc.data ?? []) : []), ...(map.data ?? [])], city)
      : [],
    loading: text.length >= 3 && (!enabled || map.isFetching || (includeNYC && nyc.isFetching)),
    failed: enabled && (map.isError || (includeNYC && nyc.isError)),
    retry: () => {
      if (map.isError) void map.refetch();
      if (includeNYC && nyc.isError) void nyc.refetch();
    },
  };
}
