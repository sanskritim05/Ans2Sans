import { expect, it } from "vitest";
import { fmtHours, fmtLocalTime, fmtTime } from "./dates";
import { fmtMiles } from "./units";

it("uses miles for short distances and city search limits", () => {
  expect(fmtMiles(1.609344)).toBe("1.0 mi");
  expect(fmtMiles(30)).toBe("18.6 mi");
  expect(fmtMiles(0.01)).toBe("<0.1 mi");
});

it("formats noon, midnight and destination wall time without timezone shifts", () => {
  expect(fmtTime(720)).toBe("12:00 PM");
  expect(fmtTime(1440)).toBe("12:00 AM");
  expect(fmtHours(10.75, 18.5)).toBe("10:45 AM – 6:30 PM");
  expect(fmtLocalTime("2026-12-21T15:05")).toBe("2026-12-21 · 3:05 PM");
});
