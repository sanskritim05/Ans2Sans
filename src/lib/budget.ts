import { placeFitsDay } from "@/lib/web-trends";
import { cityPlaces, getCity, getPlace } from "@/data/registry";
import { legCost } from "@/services/routing";
import { dayStops } from "./day-stops";
import { tripLength } from "./dates";
import { distanceKm, findAlternatives } from "./itinerary";
import type { Accommodation, Place, Trip } from "./types";

/** Nightly cost multiplier vs a standard double hotel room, and how many people share one unit. */
export const STAY: Record<Accommodation, { mult: number; sleeps: number; label: string }> = {
  own: { mult: 0, sleeps: 1, label: "Own place" },
  airbnb: { mult: 1.15, sleeps: 4, label: "Rental (sleeps 4)" },
  hotel: { mult: 1, sleeps: 2, label: "Hotel room" },
  resort: { mult: 1.8, sleeps: 2, label: "Resort room" },
};

export type BudgetEstimate = Record<
  "Accommodation" | "Food" | "Transportation" | "Attractions" | "Shopping",
  number
>;

/** Use the same scheduled stops as the map. An unassigned meal break has no price. */
export function budgetBreakdown(trip: Trip) {
  const nights = Math.max(
    0,
    trip.startDate && trip.endDate
      ? tripLength(trip.startDate, trip.endDate) - 1
      : trip.days.length - 1,
  );
  const stay = STAY[trip.accommodation ?? "hotel"];
  const rate = getCity(trip.cityId)?.dailyCost[trip.budgetStyle] ?? 0;
  const nightly = rate * 0.9 * stay.mult * Math.ceil(trip.travelers / stay.sleeps);
  const estimate: BudgetEstimate = {
    Accommodation: Math.round(nightly * nights),
    Food: 0,
    Transportation: 0,
    Attractions: 0,
    Shopping: 0,
  };
  const fares = trip.transport === "drive" ? Math.ceil(trip.travelers / 4) : trip.travelers;
  const perDay = trip.days.map((day, i) => {
    // Assign lodging to the night it covers, keeping rounding consistent across days.
    let amount = i < nights ? Math.round((i + 1) * nightly) - Math.round(i * nightly) : 0;
    const stops = dayStops(day);
    for (const [j, { place, act }] of stops.entries()) {
      const category =
        place.category === "Food" || place.category === "Shopping" ? place.category : "Attractions";
      const price = (act.costOverride ?? place.cost ?? 0) * trip.travelers;
      estimate[category] += price;
      amount += price;
      const previous = stops[j - 1];
      if (previous) {
        const fare = legCost(trip.transport, distanceKm(previous.place, place) * 1.3) * fares;
        estimate.Transportation += fare;
        amount += fare;
      }
    }
    return amount;
  });
  return { estimate, perDay };
}

export function estimateBudget(trip: Trip) {
  return budgetBreakdown(trip).estimate;
}

export const total = (e: BudgetEstimate) => Object.values(e).reduce((a, b) => a + b, 0);

export type Saving =
  | { kind: "swap"; activityId: string; dayIdx: number; from: Place; to: Place; save: number }
  | { kind: "stay"; to: Accommodation; save: number }
  | { kind: "mode"; save: number };

/** Ways to bring an over-budget trip back in line, biggest savings first. */
export function cheaperOptions(trip: Trip): Saving[] {
  const out: Saving[] = [];
  const base = total(estimateBudget(trip));
  const scheduled = new Set(trip.days.flatMap((d) => d.activities.map((a) => a.placeId)));
  const pool = cityPlaces(trip.cityId).filter((p) => !scheduled.has(p.id));
  const used = new Set<string>();
  trip.days.forEach((d, dayIdx) =>
    d.activities.forEach((a) => {
      const place = getPlace(a.placeId);
      if (!place || a.status !== "pending") return;
      const from = { ...place, cost: a.costOverride ?? place.cost };
      if (from.cost < 8) return;
      const priority = trip.places.find(
        (p) => p.placeId === from.id && (p.priority || p.source === "must"),
      );
      if (priority) return;
      const to = findAlternatives(
        from,
        pool.filter((p) => !used.has(p.id) && placeFitsDay(p, d.date)),
        { cheaper: true, limit: 1 },
      )[0];
      if (!to) return;
      used.add(to.id);
      out.push({
        kind: "swap",
        activityId: a.id,
        dayIdx,
        from,
        to,
        save: (from.cost - to.cost) * trip.travelers,
      });
    }),
  );
  const order: Accommodation[] = ["airbnb", "hotel", "resort"];
  for (const acc of order) {
    if (acc === trip.accommodation) continue;
    const save = base - total(estimateBudget({ ...trip, accommodation: acc }));
    if (save > 20) out.push({ kind: "stay", to: acc, save: Math.round(save) });
  }
  if (trip.transport === "drive") {
    const save = base - total(estimateBudget({ ...trip, transport: "transit" }));
    if (save > 10) out.push({ kind: "mode", save: Math.round(save) });
  }
  return out.sort((a, b) => b.save - a.save).slice(0, 6);
}
