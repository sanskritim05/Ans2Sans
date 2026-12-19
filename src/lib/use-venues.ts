import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { City } from "./types";
import { useDebounced } from "./hooks";
import { nearNYC, rankVenues, searchMap, searchNYC, searchNYCGeo } from "@/services/place-search";

export function useVenues(input: string, city?: City) {
  const text = input.trim();
  const query = useDebounced(text, 450);
  const enabled = text.length >= 3 && text === query;
  const [worldQuery, setWorldQuery] = useState("");
  const worldwide = !!city && enabled && worldQuery === text;
  const area = worldwide ? undefined : city;
  const includeNYC = !area || nearNYC(area);
  const map = useQuery({
    queryKey: ["venue-map", query, area?.lat, area?.lng],
    enabled,
    staleTime: 15 * 60_000,
    retry: false,
    queryFn: ({ signal }) => searchMap(query, signal, area),
  });
  const geo = useQuery({
    queryKey: ["venue-nyc-geo", query],
    enabled: enabled && includeNYC,
    staleTime: 15 * 60_000,
    retry: false,
    queryFn: ({ signal }) => searchNYCGeo(query, signal),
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
    worldwide,
    toggleScope: city && enabled ? () => setWorldQuery(worldwide ? "" : text) : undefined,
    hits: enabled
      ? rankVenues(
          query,
          [
            ...(includeNYC ? (nyc.data ?? []) : []),
            ...(map.data ?? []),
            ...(includeNYC ? (geo.data ?? []) : []),
          ],
          area,
        )
      : [],
    loading:
      text.length >= 3 &&
      (!enabled || map.isFetching || (includeNYC && (nyc.isFetching || geo.isFetching))),
    failed: enabled && (map.isError || (includeNYC && nyc.isError)),
    retry: () => {
      if (map.isError) void map.refetch();
      if (includeNYC && geo.isError) void geo.refetch();
      if (includeNYC && nyc.isError) void nyc.refetch();
    },
  };
}
