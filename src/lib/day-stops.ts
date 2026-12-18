import { getPlace } from "@/data/registry";
import type { Day } from "./types";

export function dayStops(day: Day | undefined) {
  return (day?.activities ?? [])
    .flatMap((act) => {
      if (act.kind !== "place" || act.status === "skipped") return [];
      const place = getPlace(act.placeId);
      return place ? [{ place, act, status: act.status }] : [];
    })
    .map((s, i) => ({ ...s, n: i + 1 }));
}
