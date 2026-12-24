import { createHash } from "node:crypto";
import { TREND_CACHE_MS, dateOnly } from "@/lib/web-trends";
import { searchTrendyPlaces, type WebTrendInput, type WebTrendResult } from "./ai";
import { get, put } from "./db";

type Cache = { checkedAt: string; result: WebTrendResult };
const inFlight = new Map<string, Promise<Cache | null>>();
const memory = new Map<string, Cache>();
const misses: number[] = [];
const fresh = (saved: Cache) =>
  Date.now() - Date.parse(saved.checkedAt) <
  (saved.result.complete === false ? 5 * 60_000 : TREND_CACHE_MS);

/** Public city/date research; coalesce requests, cap cache misses and survive optional DB outages. */
export async function cachedTrendyPlaces(input: WebTrendInput): Promise<Cache | null> {
  if (
    !input.city ||
    !dateOnly(input.startDate) ||
    !dateOnly(input.endDate) ||
    input.startDate > input.endDate
  )
    throw new Error("Enter valid trip dates and a destination");
  const key = createHash("sha256").update(JSON.stringify(input).toLowerCase()).digest("hex");
  const active = inFlight.get(key);
  if (active) return active;
  const run = async () => {
    const saved = await get<Cache>("web-trends-v3", key).catch(() => null);
    if (saved && fresh(saved)) return saved;
    const local = memory.get(key);
    if (local && fresh(local)) return local;
    const now = Date.now();
    while (misses.length && now - misses[0]! > 10 * 60_000) misses.shift();
    if (misses.length >= 6)
      return {
        checkedAt: new Date().toISOString(),
        result: {
          places: [],
          complete: false,
          errors: ["Search temporarily rate limited; try again in a few minutes"],
        },
      };
    misses.push(now);
    const result = await searchTrendyPlaces(input);
    if (!result) return null;
    const doc = { checkedAt: new Date().toISOString(), result };
    if (result.complete !== false || result.places.length) {
      if (memory.size >= 200) memory.delete(memory.keys().next().value!);
      memory.set(key, doc);
      await put("web-trends-v3", key, doc).catch(() => null);
    }
    return doc;
  };
  const request = run().finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}
