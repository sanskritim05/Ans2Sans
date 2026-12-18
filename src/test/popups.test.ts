import { expect, it, vi } from "vitest";
import { announcedPopups, permittedPopups, newYorkTime, waitLabel } from "@/services/popups";
import { generateItinerary } from "@/lib/itinerary";
import "@/lib/test-fixtures";
import { getPlace } from "@/data/registry";

it("uses the event date in New York and expires old reports", () => {
  const now = Date.parse("2026-12-21T04:59:59Z");
  expect(newYorkTime(now)).toEqual({ date: "2026-12-20", hour: 23 });
  expect(
    announcedPopups(newYorkTime(now + 1000).date).some((p) => p.id === "ugg-blank-street-2026"),
  ).toBe(false);
  expect(waitLabel({ minutes: 25, at: now - 120000 }, now)).toBe("25 min wait · 2 min ago");
  expect(waitLabel({ minutes: 0, at: now - 3600000 }, now)).toBe("No recent wait report");
});

it("schedules a pop-up only on the chosen event day", () => {
  const place = { ...getPlace("eiffel")!, eventDate: "2026-12-19" };
  const plan = generateItinerary({
    startDate: "2026-12-18",
    endDate: "2026-12-19",
    selected: [{ placeId: place.id, source: "must", priority: true }],
    lookup: () => place,
    pace: "balanced",
    mode: "walk",
    startHour: 9,
  });
  expect(plan.days.map((day) => day.activities.some((a) => a.placeId === place.id))).toEqual([
    false,
    true,
  ]);
});

it("separates lines at different locations under one permit and removes duplicate locations", async () => {
  const rows = ["10 Broadway", "20 Broadway", "10  Broadway"].map((event_location) => ({
    event_name: "Sample Sale",
    event_id: "213",
    event_borough: "Manhattan",
    event_location,
  }));
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => rows }));
  try {
    const results = await permittedPopups("2026-12-18", new AbortController().signal);
    expect(results).toHaveLength(2);
    expect(results[0]?.id).not.toEqual(results[1]?.id);
  } finally {
    vi.unstubAllGlobals();
  }
});
