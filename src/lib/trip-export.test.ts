import { describe, expect, it } from "vitest";
import { newDraftTrip } from "./store";
import { itineraryCalendar, itineraryText, exportName } from "./trip-export";
import { defaultPreparation, preparationProgress } from "./preparation";
import { applyShared, sharedHash, toShared } from "./group";
import type { Place } from "./types";

const trip = newDraftTrip("trip-123", "paris");
trip.name = "Paris; cafés, museums";
trip.startDate = trip.endDate = "2027-03-28";
trip.days = [
  {
    date: trip.startDate,
    activities: [
      {
        id: "museum1",
        kind: "place",
        placeId: "museum",
        start: 600,
        duration: 90,
        travelMin: 15,
        status: "pending",
      },
    ],
  },
];
const place = { name: "Musée d’Orsay", address: "1 Rue de la Légion d’Honneur" } as Place;
const lookup = (id: string | null) => (id === "museum" ? place : undefined);

describe("preparation and itinerary export", () => {
  it("creates independent starter checklists with progress counts", () => {
    const list = defaultPreparation();
    list[0]!.done = true;
    expect(preparationProgress(list)).toEqual({ done: 1, total: 14, percent: 7 });
    expect(preparationProgress(defaultPreparation()).done).toBe(0);
    expect(preparationProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
  });
  it("keeps private preparation out of shared documents and preserves it on pull", () => {
    const personal = { ...trip, preparation: defaultPreparation() };
    const shared = toShared(personal, lookup, undefined);
    expect(shared).not.toHaveProperty("preparation");
    expect(sharedHash(personal)).toBe(sharedHash(trip));
    expect(applyShared(personal, shared, 1).preparation).toEqual(personal.preparation);
  });
  it("exports local times and readable addresses", () => {
    const text = itineraryText(trip, "Paris, France", lookup);
    expect(text).toContain("10:00 AM · Musée d’Orsay · 1h 30m · 1 Rue");
    expect(exportName(trip)).toBe("Paris-cafés-museums");
  });
  it("writes all-day calendar dates across DST with escaped and folded lines", () => {
    const content = itineraryCalendar(
      trip,
      "Paris, France",
      lookup,
      new Date("2026-12-22T00:00:00Z"),
    );
    const unfolded = content.replace(/\r\n /g, "");
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20270328\r\nDTEND;VALUE=DATE:20270329");
    expect(unfolded).toContain("SUMMARY:Paris\\; cafés\\, museums · Day 1");
    expect(unfolded).toContain("LOCATION:Paris\\, France");
    expect(unfolded).toContain("DTSTAMP:20261222T000000Z");
    expect(content.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});
