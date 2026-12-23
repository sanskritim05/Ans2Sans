import { describe, expect, it } from "vitest";
import { matchTrendVenue, trendAddressMatches } from "./trend-match";
import { isWebTrending } from "@/lib/web-trends";
import { isDiscoveryCandidate } from "@/lib/discovery";
import { findStopSlot } from "@/lib/itinerary";
import { recommend } from "@/lib/recommend";
import { newDraftTrip } from "@/lib/store";
import type { Place } from "@/lib/types";

describe("source-grounded location matching", () => {
  const cafe = {
    name: "Cafe Paradiso",
    address: "144 West 65th Street, Manhattan, New York",
    lat: 40.773383,
    lng: -73.983558,
  };
  const other = {
    ...cafe,
    address: "23 East 3rd Street, Manhattan, New York",
    lat: 40.726,
    lng: -73.99,
  };
  it("matches accents and street abbreviations without choosing another branch", () => {
    expect(trendAddressMatches("144 W 65th St, NYC", cafe.address)).toBe(true);
    expect(matchTrendVenue("Café Paradiso", "144 W 65th St, NYC", [other, cafe])).toBe(cafe);
    expect(matchTrendVenue("Café Paradiso", "144 W 65th St, NYC", [other])).toBeUndefined();
    expect(trendAddressMatches("144 W 65th St, NYC", "144 E 65th St, NYC")).toBe(false);
  });
  it("matches a uniquely named landmark without a numbered mapped address", () => {
    const landmark = {
      name: "Rockefeller Center",
      address: "Midtown Manhattan",
      lat: 40.758678,
      lng: -73.978798,
    };
    expect(
      matchTrendVenue("Rockefeller Centre", "30 Rockefeller Plaza, New York", [landmark]),
    ).toBe(landmark);
  });
  it("excludes old hardcoded trends and limits researched events to actual dates", () => {
    const now = Date.now();
    const startDate = new Date(now).toISOString().slice(0, 10);
    const endDate = new Date(now + 86400000 * 2).toISOString().slice(0, 10);
    const dates = { startDate, endDate };
    const trend = {
      checkedAt: new Date(now).toISOString(),
      reason: "Holiday display",
      signal: "seasonal" as const,
      newOrSeasonal: true,
      activeFrom: startDate,
      activeThrough: endDate,
      sources: [
        { title: "Official listing", url: "https://official.example/event", publishedDate: "" },
      ],
    };
    const event: Place = {
      id: "web-event-example",
      cityId: "test",
      name: "Holiday display",
      category: "Landmark",
      description: "",
      image: "",
      lat: 0,
      lng: 0,
      cost: 0,
      duration: 60,
      open: 9,
      close: 18,
      tags: ["Photography"],
      source: "web",
      webTrend: trend,
      discovery: {
        provider: "web",
        checkedAt: trend.checkedAt,
        sourceUrl: trend.sources[0]!.url,
        costBasis: "estimate",
      },
    };
    expect(isWebTrending({ ...trend, curatedUntil: endDate }, now)).toBe(false);
    expect(isDiscoveryCandidate({ ...event, source: "wiki" })).toBe(false);
    const trip = { ...newDraftTrip("test-trip", "test"), ...dates, interests: ["Trendy" as const] };
    const lookup = (id: string) => (id === event.id ? event : undefined);
    const later = new Date(now + 86400000 * 30).toISOString().slice(0, 10);
    expect(findStopSlot({ date: later, activities: [] }, event, lookup, 9, "walk")).toBeUndefined();
    expect(
      findStopSlot({ date: startDate, activities: [] }, event, lookup, 9, "walk"),
    ).toBeDefined();
    expect(recommend(trip, new Set(), {}, [event])[0]?.place.id).toBe(event.id);
  });
});
