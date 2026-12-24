import { createHash } from "node:crypto";
import { TREND_CACHE_MS } from "@/lib/web-trends";
import { get, put } from "./db";

export type SearchHit = {
  title: string;
  url: string;
  content: string;
  published_date?: string | null;
};
type Evidence = { checkedAt: number; hits: SearchHit[] };
const collection = "trend-evidence-v1";

// Cache by public query. Only event queries include dates, so guides work across trips.
export function createEvidenceCache() {
  const memory = new Map<string, Evidence>();
  const pending = new Map<string, Promise<SearchHit[]>>();
  return async (query: string, load: () => Promise<SearchHit[]>) => {
    const key = createHash("sha256").update(query.trim().toLowerCase()).digest("hex");
    const active = pending.get(key);
    if (active) return active;
    const run = async () => {
      const local = memory.get(key);
      if (local && Date.now() - local.checkedAt < TREND_CACHE_MS) return local.hits;
      const saved = await get<Evidence>(collection, key).catch(() => null);
      const valid = saved && Date.now() - saved.checkedAt < TREND_CACHE_MS;
      const doc = valid ? saved : { checkedAt: Date.now(), hits: await load() };
      if (doc.hits.length) {
        if (memory.size >= 200) memory.delete(memory.keys().next().value!);
        memory.set(key, doc);
        if (!valid) await put(collection, key, doc).catch(() => null);
      }
      return doc.hits;
    };
    const request = run().finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}
export const cachedEvidence = createEvidenceCache();
