import { distanceKm } from "@/lib/itinerary";
import { normalizeName } from "./place-search";

type Matchable = { name: string; address?: string; lat: number; lng: number };
const venueName = (s: string) =>
  normalizeName(s)
    .replace(/\bcaffe\b/g, "cafe")
    .replace(/\bcentre\b/g, "center")
    .replace(/\bthe\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
const street = (s: string) =>
  normalizeName(s)
    .split(" ")
    .map(
      (token) =>
        ({
          w: "west",
          e: "east",
          n: "north",
          s: "south",
          st: "street",
          ave: "avenue",
          plz: "plaza",
          rd: "road",
          blvd: "boulevard",
          dr: "drive",
          ln: "lane",
        })[token] ?? token,
    );
function streetPart(s: string) {
  return street(s.split(",")[0] ?? "");
}
export function trendAddressMatches(request: string, candidate: string): boolean {
  const a = streetPart(request),
    b = streetPart(candidate);
  if (!a[0] || !b[0] || !/^\d+[a-z]?$/.test(a[0]) || a[0] !== b[0]) return false;
  const generic = new Set([
    "west",
    "east",
    "north",
    "south",
    "street",
    "avenue",
    "plaza",
    "road",
    "boulevard",
    "drive",
    "lane",
  ]);
  const specific = a.slice(1).filter((t) => !generic.has(t));
  const dirs = ["west", "east", "north", "south"];
  if (dirs.some((d) => a.includes(d) && dirs.some((other) => other !== d && b.includes(other))))
    return false;
  return specific.length > 0 && specific.some((t) => b.includes(t));
}
function hasStreet(s: string) {
  return /^\d+[a-z]?\s+/i.test(s.trim());
}
function similar(a: string, b: string) {
  const aa = venueName(a),
    bb = venueName(b);
  if (aa === bb) return true;
  const tokens = aa.split(" ").filter(Boolean);
  const other = new Set(bb.split(" "));
  return (
    tokens.length >= 2 &&
    tokens.filter((t) => other.has(t)).length / Math.max(tokens.length, other.size) >= 0.6
  );
}

/** Match an independently geolocated name/address. Do not silently choose a different branch. */
export function matchTrendVenue<T extends Matchable>(
  name: string,
  address: string,
  candidates: T[],
): T | undefined {
  const hits = candidates.filter((p) => similar(name, p.name));
  const matching = hits.filter((p) => trendAddressMatches(address, p.address ?? ""));
  const uniqueNear = (items: T[]) =>
    items.length && items.every((p) => distanceKm(p, items[0]!) < 0.15) ? items[0] : undefined;
  if (matching.length) return uniqueNear(matching);
  // Geocoders may omit house numbers entirely. Accept a unique exact-name
  // result only if there is no contradictory complete street address.
  const exact = hits.filter(
    (p) =>
      venueName(p.name) === venueName(name) && !(hasStreet(address) && hasStreet(p.address ?? "")),
  );
  return uniqueNear(exact);
}
