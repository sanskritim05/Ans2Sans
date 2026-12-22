import { distanceKm, sameStop, uniquePicks } from "./place-identity";
export { distanceKm } from "./place-identity";
import { crowdAt } from "./crowds";
import { addDays, tripLength, fmtTime } from "./dates";
import type { Activity, Day, Mode, Pace, Place, TripPlace } from "./types";

export const PACE_CAPACITY: Record<Pace, number> = {
  relaxed: 6 * 60,
  balanced: 7.5 * 60,
  packed: 12 * 60,
};
const DAY_END = 21 * 60; // latest a stop may start
type Meal = NonNullable<Activity["meal"]>;
export const mealLabels = { lunch: "Lunch", snack: "Café", dinner: "Dinner" };
export const mealStart = { lunch: 11 * 60 + 45, snack: 0, dinner: 18 * 60 + 30 };
const mealLatest = { lunch: 14 * 60, snack: 16 * 60 + 30, dinner: 21 * 60 };

/** Estimated travel minutes between two places (straight line × 1.3 detour factor). */
export function travelMinutes(a: Place, b: Place, mode: Mode) {
  const km = distanceKm(a, b) * 1.3;
  const raw = mode === "walk" ? km * 12 : mode === "transit" ? 8 + km * 3 : 5 + km * 2.2;
  // Long walks fall back to transit-like speeds; nobody walks 10km between stops.
  const capped = mode === "walk" && km > 3 ? 8 + km * 3 : raw;
  return Math.max(5, Math.round(capped / 5) * 5);
}

export type Lookup = (id: string) => Place | undefined;

/**
 * Recompute start times for a day in order. Completed/skipped activities keep their times;
 * pending ones flow after them, starting no earlier than `floorMin`.
 */
export function layoutDay(
  acts: Activity[],
  lookup: Lookup,
  startMin: number,
  mode: Mode,
  floorMin = 0,
) {
  let t = startMin;
  let nextMeal = 0;
  let prev: Place | undefined;
  const conflicts: string[] = [];
  const out = acts.map((a) => {
    const place = lookup(a.placeId ?? "");
    if (a.status === "skipped") return { ...a, travelMin: 0, conflict: null };
    if (a.status === "done") {
      t = Math.max(t, a.start + a.duration);
      if (a.meal) nextMeal = t + 90;
      if (place) prev = place;
      return { ...a };
    }
    t = Math.max(t, floorMin);
    const travel = place && prev ? travelMinutes(prev, place, mode) : 0;
    let start = Math.max(t + travel, a.meal ? Math.max(mealStart[a.meal], nextMeal) : 0);
    let conflict: string | null = null;
    if (place) {
      start = Math.max(start, place.open * 60);
      if (start + a.duration > place.close * 60) {
        conflict = `${place.name} closes at ${fmtTime(place.close * 60)}, so this visit runs past closing.`;
        conflicts.push(conflict);
      }
      prev = place;
    }
    if (start > 23 * 60 && !conflict) {
      conflict = "Runs very late in the day.";
      conflicts.push(conflict);
    }
    t = start + a.duration;
    if (a.meal) nextMeal = t + 90;
    return { ...a, start, travelMin: travel, conflict };
  });
  return { activities: out, conflicts };
}

/** Older generated meal slots have a meal type or a standard label. Keep manual breaks. */
function isAutomaticBreak(a: Activity) {
  return (
    a.kind === "meal" &&
    !a.placeId &&
    (!!a.meal || /^(lunch( break)?|dinner( break)?|coffee or snack)$/i.test(a.label?.trim() ?? ""))
  );
}
export function refreshSavedDay(day: Day, lookup: Lookup, mode: Mode, startHour?: number) {
  const acts = day.activities.filter((a) => !isAutomaticBreak(a));
  if (acts.length !== day.activities.length) {
    if (!acts.length || acts.some((a) => a.placeId && !lookup(a.placeId)))
      return { ...day, activities: acts };
    // Keep all times before the removed break, including any manual delays.
    const firstChange = acts.findIndex((a, i) => day.activities[i] !== a);
    if (firstChange < 0) return { ...day, activities: acts };
    const prefix = acts.slice(0, firstChange);
    const locked = prefix.map((a) =>
      a.status === "pending" ? { ...a, status: "done" as const } : a,
    );
    const updated = layoutDay(
      [...locked, ...acts.slice(firstChange)],
      lookup,
      firstChange === 0
        ? (day.startHour ?? startHour ?? day.activities[0]!.start / 60) * 60
        : day.activities[0]!.start,
      mode,
    );
    return { ...day, activities: [...prefix, ...updated.activities.slice(firstChange)] };
  }
  // Old selected cafés were always held until 3 PM.

  const index = acts.findIndex((a) => a.meal === "snack" && a.start === 900);
  if (index < 1 || acts.some((a) => a.status !== "pending" || (a.placeId && !lookup(a.placeId))))
    return day;
  const updated = layoutDay(acts, lookup, acts[0]!.start, mode).activities;
  if (
    updated[index]!.start >= 900 ||
    acts.slice(0, index).some((a, i) => a.start !== updated[i]!.start)
  )
    return day;
  return { ...day, activities: updated };
}

/** Apply a trip-wide transport change without shifting the start of an active day backwards. */
export function changeDayMode(day: Day, lookup: Lookup, hour: number, mode: Mode): Day {
  const first = day.activities.find((a) => a.status === "pending");
  if (!first) return day;
  const floor = day.activities.some((a) => a.status !== "pending")
    ? first.start - first.travelMin
    : 0;
  return {
    ...day,
    activities: layoutDay(day.activities, lookup, (day.startHour ?? hour) * 60, mode, floor)
      .activities,
  };
}

export function daySpan(activities: Activity[]) {
  const stops = activities.filter((a) => a.status !== "skipped");
  if (!stops.length) return 0;
  return Math.max(...stops.map((a) => a.start + a.duration)) - stops[0]!.start;
}

export type GenerateInput = {
  startDate: string;
  endDate: string;
  selected: TripPlace[];
  lookup: Lookup;
  pace: Pace;
  mode: Mode;
  startHour: number;
  /** Per-date weather; rainy days favour indoor stops. */
  weather?: Record<string, { rainy: boolean }>;
  /** Steer popular places away from their peak hours. */
  crowds?: boolean;
};

export type GenerateResult = { days: Day[]; unscheduled: { placeId: string; reason: string }[] };

export function isIndoor(p: Place) {
  return p.indoor ?? ["Museum", "Food", "Shopping", "Entertainment"].includes(p.category);
}

function isCafe(p: Place) {
  return /\b(caff?e|coffee|espresso|bakery|dessert|gelato|ice cream|tea house|boba|pastry|donuts?)\b/i.test(
    (p.name + " " + p.description.split(" · ")[0]).normalize("NFD").replace(/\p{M}/gu, ""),
  );
}

/** Fit selected food venues into the sightseeing order without adding placeholder breaks. */
export function spaceMeals(
  day: Day,
  ctx: Pick<GenerateInput, "lookup" | "mode" | "startHour">,
  food: Activity[] = [],
  cap = Infinity,
) {
  const { lookup, mode } = ctx;
  const start = (day.startHour ?? ctx.startHour) * 60;
  const restaurants = [...food];
  const sights = day.activities.filter((a) => {
    if (isAutomaticBreak(a)) return false;
    if (a.status !== "pending") return true;
    if (a.placeId && lookup(a.placeId)?.category === "Food") {
      restaurants.push(a);
      return false;
    }
    return true;
  });
  if (!sights.length && !restaurants.length) return { ...day, activities: [] };
  const layout = (items: Activity[]) => layoutDay(items, lookup, start, mode).activities;
  let plan = layout(sights);
  const fixed = plan.filter((a) => a.status !== "pending").length;
  const used = new Set<string>();
  const hasMeal = (a: Activity) =>
    a.kind === "meal" || !!a.meal || (!!a.placeId && lookup(a.placeId)?.category === "Food");
  const hasCafe = restaurants.some((a) => {
    const p = lookup(a.placeId ?? "");
    return p && isCafe(p);
  });
  const insert = (meal: Meal) => {
    if (plan.some((a) => a.meal === meal)) return;
    const candidates = restaurants.filter((a) => {
      const p = lookup(a.placeId ?? "");
      return (
        p &&
        !used.has(a.id) &&
        (!p.eventDate || p.eventDate === day.date) &&
        (meal === "snack" ? isCafe(p) : !isCafe(p))
      );
    });
    let best: { score: number; items: Activity[]; id: string } | undefined;
    for (const [rank, a] of candidates.entries()) {
      for (let i = fixed; i <= plan.length; i++) {
        if ((i && hasMeal(plan[i - 1]!)) || (i < plan.length && hasMeal(plan[i]!))) continue;
        if (meal === "snack" && (i === 0 || i === plan.length)) continue;
        const items = layout([...plan.slice(0, i), { ...a, meal }, ...plan.slice(i)]);
        const stop = items[i]!;
        if (
          stop.start > mealLatest[meal] ||
          items.some(
            (x) =>
              x.status === "pending" &&
              (x.conflict || (x.meal ? x.start > mealLatest[x.meal] : x.start >= DAY_END)),
          )
        )
          continue;
        const meals = items.filter(hasMeal);
        if (
          meals.some(
            (m, j) => j > 0 && m.start - (meals[j - 1]!.start + meals[j - 1]!.duration) < 90,
          )
        )
          continue;
        const time = items.reduce(
          (sum, x) => sum + (x.kind === "place" ? x.duration + x.travelMin : 0),
          0,
        );
        if (time > cap) continue;
        const target = meal === "lunch" ? 750 : meal === "snack" ? 930 : 1110;
        const score =
          rank * 3 +
          (meal === "lunch" && hasCafe && plan.length - i < 2 ? 65 : 0) +
          Math.max(0, stop.start - (i ? plan[i - 1]!.start + plan[i - 1]!.duration : start) - 30) +
          Math.abs(stop.start - target) +
          items.reduce((sum, x) => sum + x.travelMin, 0) +
          routeKm(items, lookup) * 20;
        if (!best || score < best.score) best = { score, items, id: a.id };
      }
    }
    if (best) {
      plan = best.items;
      used.add(best.id);
    }
  };

  if (start <= mealLatest.lunch) insert("lunch");
  if (start <= mealLatest.dinner) insert("dinner");
  if (hasCafe) insert("snack");
  return { ...day, activities: plan };
}

function routeKm(activities: Activity[], lookup: Lookup) {
  let prev: Place | undefined;
  let total = 0;
  for (const a of activities) {
    if (!a.placeId || a.status === "skipped") continue;
    const place = lookup(a.placeId);
    if (!place) continue;
    if (prev) total += distanceKm(prev, place);
    prev = place;
  }
  return total;
}

// Open-route 2-opt. Reverse segments of sights, keeping meal slots fixed and
// counting the detour to each actual restaurant in the route length.
function shortenRoute(
  activities: Activity[],
  input: Pick<GenerateInput, "lookup" | "mode" | "startHour">,
  cap: number,
  floorMin = 0,
) {
  const { lookup, mode, startHour } = input;
  let best = activities;
  let length = routeKm(best, lookup);
  const slots = activities.flatMap((a, i) =>
    a.kind === "place" && !a.meal && a.status === "pending" ? [i] : [],
  );
  const finish = (items: Activity[]) => {
    const last = items.at(-1);
    return last ? last.start + last.duration : 0;
  };
  const latestFinish = finish(activities);
  for (let pass = 0; pass < slots.length; pass++) {
    const base = best;
    for (let i = 0; i < slots.length - 1; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const candidate = base.slice();
        for (let k = i; k <= j; k++) candidate[slots[k]!] = base[slots[i + j - k]!]!;
        const km = routeKm(candidate, lookup);
        if (km >= length - 0.001) continue;
        const { activities: items, conflicts } = layoutDay(
          candidate,
          lookup,
          startHour * 60,
          mode,
          floorMin,
        );
        if (
          conflicts.length ||
          finish(items) > latestFinish ||
          items.some(
            (a) =>
              a.status === "pending" &&
              (a.meal ? a.start > mealLatest[a.meal] : a.start >= DAY_END),
          ) ||
          items.reduce((sum, a) => sum + (a.kind === "place" ? a.duration + a.travelMin : 0), 0) >
            cap
        )
          continue;
        best = items;
        length = km;
      }
    }
    if (best === base) break;
  }
  return best;
}

export function generateItinerary(input: GenerateInput): GenerateResult {
  const plan = buildItinerary(input, false);
  if (plan.days.length < 2) return plan;
  // Try saving a distant neighborhood for tomorrow. Never trade a selected
  // stop away just to reduce travel.
  const grouped = buildItinerary(input, true);
  const missing = new Set(plan.unscheduled.map((u) => u.placeId));
  if (grouped.unscheduled.some((u) => !missing.has(u.placeId))) return plan;
  const distance = (result: GenerateResult) =>
    result.days.reduce((sum, d) => sum + routeKm(d.activities, input.lookup), 0);
  return grouped.unscheduled.length < plan.unscheduled.length ||
    distance(grouped) < distance(plan) - 0.001
    ? grouped
    : plan;
}

// About three quarters of a mile between neighborhoods.
const NEIGHBORHOOD_GAP_KM = 1.2;

// Retry leftover picks only while building new days. A food listing may be a
// market or showroom. Keep an outing between food stops without requiring a meal.
function retryPlace(days: Day[], place: Place, input: GenerateInput, cap: number) {
  const { lookup, mode, startHour } = input;
  let best: { score: number; day: Day; items: Activity[] } | undefined;
  const food = (a: Activity | undefined) => !!a?.placeId && lookup(a.placeId)?.category === "Food";
  for (const [index, day] of days.entries()) {
    if (place.eventDate && place.eventDate !== day.date) continue;
    const acts = day.activities;
    const originalKm = routeKm(acts, lookup);
    const stop: Activity = {
      id: place.id + "-d" + index,
      kind: "place",
      placeId: place.id,
      start: 0,
      duration: place.duration,
      travelMin: 0,
      status: "pending",
    };
    for (let i = 0; i <= acts.length; i++) {
      if (place.category === "Food" && (food(acts[i - 1]) || food(acts[i]))) continue;
      const { activities: items, conflicts } = layoutDay(
        [...acts.slice(0, i), stop, ...acts.slice(i)],
        lookup,
        startHour * 60,
        mode,
      );
      if (
        conflicts.length ||
        items.some((a) => (a.meal ? a.start > mealLatest[a.meal] : a.start >= DAY_END))
      )
        continue;
      const used = items.reduce((sum, a) => sum + a.duration + a.travelMin, 0);
      if (used > cap) continue;
      const score =
        (routeKm(items, lookup) - originalKm) * 20 +
        (used / cap) * 30 +
        Math.max(0, daySpan(items) - daySpan(acts) - place.duration);
      if (!best || score < best.score) best = { score, day, items };
    }
  }
  if (!best) return false;
  best.day.activities = best.items;
  return true;
}

function buildItinerary(input: GenerateInput, groupNearby: boolean): GenerateResult {
  const n = tripLength(input.startDate, input.endDate);
  const cap = PACE_CAPACITY[input.pace];
  const pool = uniquePicks(input.selected, input.lookup)
    .map((s) => ({ s, place: input.lookup(s.placeId) }))
    .filter((x): x is { s: TripPlace; place: Place } => !!x.place)
    .sort(
      (a, b) =>
        Number(b.s.priority) - Number(a.s.priority) ||
        b.place.duration - a.place.duration ||
        a.place.id.localeCompare(b.place.id),
    );
  const remaining = [...pool];
  const days: Day[] = [];

  for (let d = 0; d < n; d++) {
    const acts: Activity[] = [];
    let t = input.startHour * 60;
    let used = 0;
    let prev: Place | undefined;
    const date = addDays(input.startDate, d);
    const rainy = !!input.weather?.[date]?.rainy;

    // Leave room for selected food stops in the daily activity allowance.
    const venues = remaining.filter(
      ({ place }) => place.category === "Food" && (!place.eventDate || place.eventDate === date),
    );
    const allowance =
      venues
        .filter(({ place }) => !isCafe(place))
        .slice(0, 2)
        .reduce((sum, { place }) => sum + place.duration + 15, 0) +
      (venues.some(({ place }) => isCafe(place)) ? 40 : 0);
    for (;;) {
      if (t >= DAY_END || !remaining.length) break;
      const here = prev;
      const now = t;
      const cost = (x: { s: TripPlace; place: Place }) => {
        let c = (here ? 4 * distanceKm(here, x.place) : 0) - (x.s.priority ? 3 : 0);
        if (input.weather) {
          const indoor = isIndoor(x.place);
          c += rainy ? (indoor ? -1.5 : 4) : indoor ? 0.4 : -0.4;
        }
        if (input.crowds) c += crowdAt(x.place, date, Math.max(now, x.place.open * 60)) / 30;
        return c;
      };
      const ranked = [...remaining].sort((a, b) => cost(a) - cost(b));
      const pick = ranked.find(({ place }) => {
        if (place.category === "Food" || (place.eventDate && place.eventDate !== date))
          return false;
        const travel = here ? travelMinutes(here, place, input.mode) : 0;
        const start = Math.max(t + travel, place.open * 60);
        return (
          start + place.duration <= place.close * 60 &&
          used + travel + place.duration <=
            (acts.length && d + 1 < n && !place.eventDate
              ? cap - Math.min(allowance, cap / 3)
              : cap) &&
          start < DAY_END
        );
      });
      if (!pick) break;
      if (
        groupNearby &&
        here &&
        d + 1 < n &&
        distanceKm(here, pick.place) > NEIGHBORHOOD_GAP_KM &&
        !remaining.some((x) => x.place.eventDate === date && x.place.category !== "Food")
      )
        break;
      const travel = here ? travelMinutes(here, pick.place, input.mode) : 0;
      const start = Math.max(t + travel, pick.place.open * 60);
      acts.push({
        id: `${pick.place.id}-d${d}`,
        kind: "place",
        placeId: pick.place.id,
        start,
        duration: pick.place.duration,
        travelMin: travel,
        status: "pending",
      });
      used += travel + pick.place.duration;
      t = start + pick.place.duration;
      prev = pick.place;
      remaining.splice(remaining.indexOf(pick), 1);
    }
    const food = venues
      .filter(
        ({ place }) =>
          !groupNearby ||
          d + 1 === n ||
          place.eventDate ||
          !acts.length ||
          acts.some((a) => distanceKm(input.lookup(a.placeId!)!, place) <= NEIGHBORHOOD_GAP_KM),
      )
      .map(({ place }): Activity => ({
        id: `${place.id}-d${d}`,
        kind: "place",
        placeId: place.id,
        start: 0,
        travelMin: 0,
        duration: place.duration,
        status: "pending",
      }));
    const ordered = shortenRoute(acts, input, cap);
    const planned = spaceMeals({ date, activities: ordered }, input, food, cap);
    planned.activities = shortenRoute(planned.activities, input, cap);
    days.push(planned);
    for (const a of planned.activities) {
      if (!a.meal || !a.placeId) continue;
      const index = remaining.findIndex((x) => x.place.id === a.placeId);
      if (index >= 0) remaining.splice(index, 1);
    }
  }

  const unscheduled = remaining
    .filter(({ place }) => !retryPlace(days, place, input, cap))
    .map(({ place }) => ({
      placeId: place.id,
      reason: place.eventDate
        ? `This pop-up is only available on ${place.eventDate}. Check your dates and schedule.`
        : place.category === "Food"
          ? "No open slot found with a stop between meals."
          : place.close - place.open < place.duration / 60
            ? `${place.name} isn't open long enough for a full visit.`
            : "No open slot found within the selected pace and opening hours.",
    }));
  return { days, unscheduled };
}

/** Rough check of whether selected places fit the trip. */
export function capacityCheck(selected: Place[], days: number, pace: Pace, mode: Mode = "walk") {
  // Estimate transfers with the same distances as the planner, excluding overnight gaps.
  const left = [...selected];
  const legs: number[] = [];
  let current = left.pop();
  while (current && left.length) {
    const here = current;
    let nearest = 0;
    for (let i = 1; i < left.length; i++)
      if (distanceKm(here, left[i]!) < distanceKm(here, left[nearest]!)) nearest = i;
    current = left.splice(nearest, 1)[0]!;
    legs.push(travelMinutes(here, current, mode));
  }
  const need =
    selected.reduce((sum, p) => sum + p.duration, 0) +
    legs
      .sort((a, b) => b - a)
      .slice(Math.max(0, days - 1))
      .reduce((a, b) => a + b, 0);
  const have = days * PACE_CAPACITY[pace];
  return { need, have, over: need > have, ratio: have ? need / have : 0 };
}

/** Try gaps and the end of the day. Only the next stop's travel time may change. */
export function findStopSlot(
  day: Day,
  place: Place,
  lookup: Lookup,
  startHour: number,
  mode: Mode,
  floor = 0,
) {
  const acts = day.activities;
  if (
    (place.eventDate && place.eventDate !== day.date) ||
    acts.some(
      (a) =>
        a.placeId && sameStop(a.placeId, place.id, (id) => (id === place.id ? place : lookup(id))),
    )
  )
    return;
  let best: { day: Day; score: number; start: number } | undefined;
  let first = 0;
  for (const [i, a] of acts.entries()) if (a.status !== "pending") first = i + 1;
  for (let i = first; i <= acts.length; i++) {
    const before = acts.slice(0, i).filter((a) => a.status !== "skipped");
    const last = before.at(-1);
    const prevId = before.reverse().find((a) => a.placeId)?.placeId;
    const next = acts.slice(i).find((a) => a.placeId);
    const prev = prevId ? lookup(prevId) : undefined;
    const after = next?.placeId ? lookup(next.placeId) : undefined;
    if ((prevId && !prev) || (next && !after)) continue;
    const ready = Math.max(
      floor,
      last ? last.start + last.duration : (day.startHour ?? startHour) * 60,
    );
    const travelMin = prev ? travelMinutes(prev, place, mode) : 0;
    const onward = after ? travelMinutes(place, after, mode) : 0;
    const start = Math.max(ready + travelMin, place.open * 60);
    const end = start + place.duration;
    if (start >= DAY_END || end > place.close * 60 || end > 24 * 60) continue;
    const following = acts[i];
    if (following && end + (following === next ? onward : 0) > following.start) continue;
    if (next && next !== following) {
      const prior = acts[acts.indexOf(next) - 1]!;
      if (prior.start + prior.duration + onward > next.start) continue;
    }
    const detour =
      (prev ? distanceKm(prev, place) : 0) +
      (after ? distanceKm(place, after) : 0) -
      (prev && after ? distanceKm(prev, after) : 0);
    // Prefer nearby gaps over extending an already full day.
    const score =
      detour * 20 +
      Math.max(0, start - ready - travelMin) * 0.2 +
      (i === acts.length && last ? place.duration + travelMin : 0);
    if (best && best.score <= score) continue;
    const activities = acts.slice();
    if (next) activities[acts.indexOf(next)] = { ...next, travelMin: onward };
    activities.splice(i, 0, {
      id: `${place.id}-${day.date}`,
      kind: "place",
      placeId: place.id,
      start,
      travelMin,
      duration: place.duration,
      status: "pending",
    });
    best = { day: { ...day, activities }, score, start };
  }
  return best;
}

export type AssistantAction =
  | { type: "late"; minutes: number }
  | { type: "replace"; activityId: string; placeId: string }
  | { type: "rain"; candidates: string[] }
  | { type: "skip"; activityId: string }
  | { type: "add"; placeId: string }
  | { type: "mode"; mode: Mode }
  | { type: "extend"; activityId: string; minutes: number }
  | { type: "rearrange" };

/** Re-plan the rest of a day while traveling. Completed activities are always preserved. */
export function replanDay(
  day: Day,
  action: AssistantAction,
  ctx: { lookup: Lookup; mode: Mode; nowMin: number; startHour: number; priorityIds: Set<string> },
) {
  let acts = day.activities.map((a) => ({ ...a }));
  let mode = ctx.mode;
  let delay = 0;
  const notes: string[] = [];

  switch (action.type) {
    case "late":
      delay = action.minutes;
      notes.push(`Shifted remaining stops by ${action.minutes} min.`);
      break;
    case "skip": {
      const a = acts.find((x) => x.id === action.activityId);
      if (a) {
        a.status = "skipped";
        a.start = Math.max(a.start, ctx.nowMin);
        a.duration = 0;
        notes.push(`Skipped ${ctx.lookup(a.placeId ?? "")?.name ?? "stop"}.`);
      }
      break;
    }
    case "add": {
      const place = ctx.lookup(action.placeId);
      const slot = place && findStopSlot(day, place, ctx.lookup, ctx.startHour, mode, ctx.nowMin);
      if (!slot || !place)
        return {
          day,
          mode,
          notes,
          conflicts: ["No open slot during visiting hours. Try another day."],
        };
      return {
        day: slot.day,
        mode,
        notes: [`Added ${place.name} at ${fmtTime(slot.start)}. Your other times stay the same.`],
        conflicts: [] as string[],
      };
    }
    case "replace": {
      const a = acts.find((x) => x.id === action.activityId);
      const from = ctx.lookup(a?.placeId ?? "");
      const to = ctx.lookup(action.placeId);
      if (a && to) {
        a.placeId = to.id;
        a.id = `${to.id}-swap-${acts.length}`;
        a.duration = to.duration;
        notes.push(`Swapped ${from?.name ?? "that stop"} for ${to.name}.`);
      }
      break;
    }
    case "rain": {
      const used = new Set(acts.map((x) => x.placeId));
      for (const a of acts) {
        const p = ctx.lookup(a.placeId ?? "");
        if (a.status !== "pending" || a.kind !== "place" || !p || isIndoor(p)) continue;
        const alt = findAlternatives(
          p,
          action.candidates.map(ctx.lookup).filter((x): x is Place => !!x && !used.has(x.id)),
          { indoorOnly: true },
        )[0];
        if (alt) {
          used.add(alt.id);
          notes.push(`Rain plan: ${p.name} → ${alt.name} (indoors).`);
          a.placeId = alt.id;
          a.id = `${alt.id}-rain-${acts.length}`;
          a.duration = alt.duration;
        } else notes.push(`Couldn't find an indoor swap for ${p.name}. Bring an umbrella!`);
      }
      if (!notes.length) notes.push("Everything left today is already indoors.");
      break;
    }
    case "mode":
      mode = action.mode;
      notes.push(
        `Travel times recalculated for ${action.mode === "walk" ? "walking" : action.mode}.`,
      );
      break;
    case "extend": {
      const a = acts.find((x) => x.id === action.activityId);
      if (a) {
        a.duration += action.minutes;
        notes.push(
          `Added ${action.minutes} min at ${ctx.lookup(a.placeId ?? "")?.name ?? "this stop"}.`,
        );
      }
      break;
    }
    case "rearrange": {
      const current = layoutDay(acts, ctx.lookup, ctx.startHour * 60, mode, ctx.nowMin).activities;
      acts = shortenRoute(current, ctx, Infinity, ctx.nowMin);
      notes.push(
        acts === current
          ? "Kept the current order after checking nearby stops."
          : "Grouped nearby stops to reduce travel.",
      );
      break;
    }
  }

  const laid = layoutDay(acts, ctx.lookup, ctx.startHour * 60, mode, ctx.nowMin + delay);
  // Suggest dropping the lowest-priority stop if the day overruns.
  const last = [...laid.activities].reverse().find((a) => a.status === "pending");
  if (last && last.start + last.duration > 22 * 60) {
    const droppable = laid.activities.filter(
      (a) => a.status === "pending" && a.kind === "place" && !ctx.priorityIds.has(a.placeId ?? ""),
    );
    const victim = droppable[droppable.length - 1];
    if (victim)
      notes.push(`Day now runs late. Consider skipping ${ctx.lookup(victim.placeId ?? "")?.name}.`);
  }
  return { day: { ...day, activities: laid.activities }, conflicts: laid.conflicts, notes, mode };
}

/**
 * Nearby alternatives for a place: same category first, close by, and optionally
 * indoors-only (rain) or cheaper (budget).
 */
export function findAlternatives(
  p: Place,
  candidates: Place[],
  opts: { indoorOnly?: boolean; cheaper?: boolean; limit?: number } = {},
) {
  return candidates
    .filter(
      (c) =>
        c.id !== p.id && (!opts.indoorOnly || isIndoor(c)) && (!opts.cheaper || c.cost < p.cost),
    )
    .map((c) => ({
      c,
      score:
        distanceKm(p, c) +
        (c.category === p.category ? 0 : 1.5) -
        c.tags.filter((t) => p.tags.includes(t)).length * 0.4 +
        (opts.cheaper ? c.cost / 20 : 0),
    }))
    .sort((a, b) => a.score - b.score)
    .slice(0, opts.limit ?? 4)
    .map((x) => x.c);
}

/**
 * Best later day to fit a missed stop: needs spare capacity, prefers days whose
 * stops are nearby. Returns the day index or null if nothing fits.
 */
export function suggestDayFor(
  place: Place,
  days: Day[],
  fromDay: number,
  pace: Pace,
  lookup: Lookup,
): number | null {
  const cap = PACE_CAPACITY[pace];
  let best: { i: number; score: number } | null = null;
  days.forEach((d, i) => {
    if (i < fromDay) return;
    const used = d.activities.reduce(
      (s, a) => s + (a.status === "skipped" ? 0 : a.duration + a.travelMin),
      0,
    );
    const free = cap - used;
    if (free < place.duration + 15) return;
    const stops = d.activities.map((a) => lookup(a.placeId ?? "")).filter((x): x is Place => !!x);
    const near = stops.length ? Math.min(...stops.map((s) => distanceKm(s, place))) : 3;
    const score = near + (i === fromDay ? 1 : 0) - free / 240;
    if (!best || score < best.score) best = { i, score };
  });
  return (best as { i: number; score: number } | null)?.i ?? null;
}
