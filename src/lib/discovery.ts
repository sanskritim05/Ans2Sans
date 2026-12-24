import type { Place } from "./types";
import { isWebTrending } from "./web-trends";

/** Keep saved places in the registry, but don't recycle old article-based suggestions. */
export function isDiscoveryCandidate(p: Place) {
  if (p.film || p.eventDate || p.source === "custom" || p.source === undefined) return true;
  if (p.source === "wiki" || p.source === "ai") return false;
  if (p.source === "web") return !!p.discovery && isWebTrending(p.webTrend);
  return true;
}

export function placeCostLabel(p: Place, format: (n: number) => string) {
  if (p.discovery?.costBasis === "free") return "Free (listed)";
  if (
    p.discovery ||
    p.source === "osm" ||
    p.source === "nyc" ||
    p.source === "web" ||
    p.source === "custom"
  )
    return p.cost ? `~${format(p.cost)} est.` : "Cost varies";
  return p.cost ? `~${format(p.cost)}` : "Free";
}
