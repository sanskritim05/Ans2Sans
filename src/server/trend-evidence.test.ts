import { expect, it, vi } from "vitest";
import { TREND_CACHE_MS } from "@/lib/web-trends";
import { createEvidenceCache } from "./trend-evidence";

const docs = vi.hoisted(() => new Map<string, unknown>());
vi.mock("./db", () => ({
  get: async (_collection: string, key: string) => docs.get(key),
  put: async (_collection: string, key: string, data: unknown) => docs.set(key, data),
}));

it("shares identical searches across concurrent trips and server restarts for one day", async () => {
  vi.useFakeTimers();
  try {
    const search = createEvidenceCache();
    const load = vi.fn(async () => [
      { title: "Guide", url: "https://travel.example/guide", content: "Guide" },
    ]);
    await Promise.all([search("NYC", load), search("nyc", load)]);
    const restarted = createEvidenceCache();
    await restarted("NYC", load);
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(TREND_CACHE_MS);
    await restarted("NYC", load);
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
