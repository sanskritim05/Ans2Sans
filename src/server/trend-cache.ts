import { createHash } from "node:crypto";
import { TREND_CACHE_MS, dateOnly } from "@/lib/web-trends";
import { searchTrendyPlaces, type WebTrendInput, type WebTrendResult } from "./ai";
import { get, put } from "./db";

type Cache = { checkedAt: string; result: WebTrendResult };
const inFlight = new Map<string, Promise<Cache | null>>();
const memory = new Map<string, Cache>();
const misses: number[] = [];
let providerRetryAt = 0;
let extractionRetryAt = 0;
const fresh = (saved: Cache) =>
  saved.result.retryAt
    ? saved.result.retryAt > Date.now()
    : Date.now() - Date.parse(saved.checkedAt) <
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
    const local = memory.get(key);
    if (local && fresh(local)) return local;
    const saved = await get<Cache>("web-trends-v3", key).catch(() => null);
    if (saved && fresh(saved)) return saved;
    const now = Date.now();
    while (misses.length && now - misses[0]! >= 10 * 60_000) misses.shift();
    const retryAt = Math.max(providerRetryAt, misses.length >= 6 ? misses[0]! + 600_000 : 0);
    const fallback = [local, saved].find(
      (doc) => doc?.result.places.length && now - Date.parse(doc.checkedAt) < TREND_CACHE_MS,
    );
    const limited = (until: number): Cache => ({
      checkedAt: fallback?.checkedAt ?? new Date(now).toISOString(),
      result: {
        places: fallback?.result.places ?? [],
        guides:
          [local, saved].find(
            (doc) => doc?.result.guides?.length && now - Date.parse(doc.checkedAt) < TREND_CACHE_MS,
          )?.result.guides ?? [],
        complete: false,
        retryAt: until,
        errors: ["Live search is temporarily busy."],
      },
    });
    if (retryAt > now) return limited(retryAt);
    misses.push(now);
    const result = await searchTrendyPlaces(input, extractionRetryAt);
    if (!result) return null;
    if (result.retryAt) {
      if (result.guides?.length) {
        // Tavily succeeded. Other destinations can still retrieve their own guides.
        extractionRetryAt = Math.max(extractionRetryAt, result.retryAt);
        const doc = limited(extractionRetryAt);
        doc.result.guides = result.guides;
        if (memory.size >= 200) memory.delete(memory.keys().next().value!);
        memory.set(key, doc);
        await put("web-trends-v3", key, doc).catch(() => null);
        return doc;
      }
      providerRetryAt = Math.max(providerRetryAt, result.retryAt);
      return limited(providerRetryAt);
    }
    const doc = { checkedAt: new Date().toISOString(), result };
    if (result.complete !== false || result.places.length || result.guides?.length) {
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
