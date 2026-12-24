import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  search: vi.fn(),
}));
vi.mock("./db", () => ({ get: mocks.get, put: mocks.put }));
vi.mock("./ai", () => ({ searchTrendyPlaces: mocks.search }));

import { cachedTrendyPlaces } from "./trend-cache";

const request = {
  city: "Test City",
  country: "US",
  region: "NJ",
  startDate: "2026-12-24",
  endDate: "2026-12-28",
};

describe("shared web trend cache", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.get.mockResolvedValue(null);
    mocks.put.mockResolvedValue(null);
    mocks.search.mockResolvedValue({ places: [] });
  });

  it("reuses a fresh cached result without using Groq", async () => {
    const doc = { checkedAt: new Date().toISOString(), result: { places: [] } };
    mocks.get.mockResolvedValue(doc);
    expect(await cachedTrendyPlaces(request)).toEqual(doc);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it("refreshes expired results and coalesces simultaneous requests", async () => {
    mocks.get.mockResolvedValue({
      checkedAt: new Date(Date.now() - 25 * 3600_000).toISOString(),
      result: { places: [] },
    });
    const results = await Promise.all([cachedTrendyPlaces(request), cachedTrendyPlaces(request)]);
    expect(results[0]).toEqual(results[1]);
    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(mocks.put).toHaveBeenCalledTimes(1);
  });

  it("does not cache a transient upstream failure", async () => {
    mocks.search.mockResolvedValue(null);
    expect(await cachedTrendyPlaces({ ...request, city: "Different city" })).toBeNull();
    expect(mocks.put).not.toHaveBeenCalled();
  });
  it("serves live city research even when the optional shared cache is unavailable", async () => {
    mocks.get.mockRejectedValue(new Error("database down"));
    mocks.put.mockRejectedValue(new Error("database down"));
    const freshRequest = { ...request, city: "Another test city" };
    expect(await cachedTrendyPlaces(freshRequest)).toMatchObject({ result: { places: [] } });
    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(await cachedTrendyPlaces(freshRequest)).toMatchObject({ result: { places: [] } });
    expect(mocks.search).toHaveBeenCalledTimes(1);
  });
  it("shares provider cooldowns across trips and resumes after expiry", async () => {
    vi.useFakeTimers();
    try {
      const retryAt = Date.now() + 193000;
      mocks.search.mockResolvedValueOnce({ places: [], complete: false, retryAt });
      const trip = { ...request, city: "Limited city" };
      const partial = {
        checkedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
        result: { places: [{ name: "Museum" }], complete: false },
      };
      mocks.get.mockResolvedValueOnce(partial);
      expect(await cachedTrendyPlaces(trip)).toMatchObject({
        checkedAt: partial.checkedAt,
        result: { places: partial.result.places, retryAt },
      });
      expect((await cachedTrendyPlaces({ ...trip, city: "Next city" }))?.result.retryAt).toBe(
        retryAt,
      );
      expect(mocks.search).toHaveBeenCalledTimes(1);
      expect(mocks.put).not.toHaveBeenCalled();
      vi.advanceTimersByTime(193000);
      expect((await cachedTrendyPlaces(trip))?.result.retryAt).toBeUndefined();
      expect(mocks.search).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
