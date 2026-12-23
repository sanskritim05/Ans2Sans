import { describe, expect, it } from "vitest";
import { isTrending, trendFromPageviews } from "./trends";
import { isWebTrending, recentTrendSources } from "./web-trends";
import { recommend } from "./recommend";
import { newDraftTrip } from "./store";
import type { Place } from "./types";

const now = Date.now();
const day = 86_400_000;
const views = Object.fromEntries(
  Array.from({ length: 14 }, (_, i) => [
    new Date(now - (15 - i) * day).toISOString().slice(0, 10),
    i < 7 ? 50 : 100,
  ]),
);
const candidate: Place = {
  id: "venue-a",
  cityId: "test",
  name: "A notable café",
  category: "Food",
  description: "",
  image: "",
  lat: 0,
  lng: 0,
  cost: 10,
  duration: 30,
  open: 9,
  close: 18,
  tags: ["Food"],
  popularity: 500,
};

describe("Trendy interest", () => {
  it("measures current growth from two consecutive complete weeks", () => {
    const trend = trendFromPageviews(views);
    expect(trend).toMatchObject({ recentViews: 700, previousViews: 350 });
    expect(isTrending(trend, now)).toBe(true);
  });
  it("ignores missing days, stale, flat and low-volume activity", () => {
    const sparse: Record<string, number | null> = { ...views };
    sparse[Object.keys(sparse)[3]!] = null;
    expect(trendFromPageviews(sparse)).toBeUndefined();
    const trend = trendFromPageviews(views)!;
    expect(isTrending(trend, now + 20 * day)).toBe(false);
    expect(isTrending({ ...trend, previousViews: 690 }, now)).toBe(false);
    expect(isTrending({ ...trend, recentViews: 15, previousViews: 1 }, now)).toBe(false);
  });
  const webEvidence = {
    checkedAt: new Date(now).toISOString(),
    reason: "Recently featured by two local publications",
    newOrSeasonal: false,
    sources: [
      {
        title: "Local coverage",
        url: "https://local.example/cafe",
        publishedDate: new Date(now - day).toISOString().slice(0, 10),
      },
      {
        title: "Travel guide",
        url: "https://guide.example/cafe",
        publishedDate: new Date(now - 2 * day).toISOString().slice(0, 10),
      },
    ],
  };
  it("requires recent independent web coverage and expires after 24 hours", () => {
    expect(isWebTrending(webEvidence, now)).toBe(true);
    expect(isWebTrending(webEvidence, now + day)).toBe(false);
    expect(isWebTrending({ ...webEvidence, sources: [webEvidence.sources[0]!] }, now)).toBe(false);
    expect(
      isWebTrending(
        { ...webEvidence, newOrSeasonal: true, sources: [webEvidence.sources[0]!] },
        now,
      ),
    ).toBe(true);
    expect(
      recentTrendSources(
        [
          webEvidence.sources[0]!,
          { ...webEvidence.sources[0]!, url: "https://www.local.example/other" },
          { ...webEvidence.sources[1]!, url: "https://en.wikipedia.org/wiki/Cafe" },
          { ...webEvidence.sources[1]!, url: "javascript:alert(1)" },
          { ...webEvidence.sources[1]!, publishedDate: "2000-01-01" },
        ],
        now,
      ),
    ).toHaveLength(1);
  });
  it("ranks web-backed places higher only when the traveler chooses Trendy", () => {
    const regular = { ...candidate, id: "a-popular", popularity: 20000 };
    const rising = { ...candidate, id: "b-rising", webTrend: webEvidence };
    const fake = {
      ...candidate,
      id: "c-unsupported",
      tags: ["Trendy" as const],
      trend: trendFromPageviews(views)!,
    };
    const trip = newDraftTrip("test", "test");
    expect(recommend(trip, new Set(), {}, [regular, rising, fake])[0]?.place.id).toBe(regular.id);
    const results = recommend({ ...trip, interests: ["Trendy"] }, new Set(), {}, [
      regular,
      rising,
      fake,
    ]);
    expect(results[0]?.place.id).toBe(rising.id);
    expect(results[0]?.trending).toBe(true);
    expect(results[0]?.reasons[0]).toBe(webEvidence.reason);
    expect(results.find((r) => r.place.id === fake.id)?.trending).toBe(false);
  });
});
