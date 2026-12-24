import { mergeLedger } from "./expenses";
import { reconcilePlaces } from "./place-identity";
import { normalizeBudgetSplit } from "./budget-split";
/**
 * Shared group trips. The server keeps one document per invite code; every member
 * pushes their edits and pulls everyone else's. Plan fields are last-writer-wins,
 * while additive things (members, suggestions & votes, photos, check-ins) are merged
 * so nobody's contribution is lost.
 */
import { findStopSlot, refreshSavedDay } from "./itinerary";
import { savedAccommodation } from "./types";
import type { Activity, City, Day, GroupMember, Place, Suggestion, Trip } from "./types";

export const SHARED_KEYS = [
  "id",
  "cityId",
  "name",
  "startDate",
  "endDate",
  "flexible",
  "budget",
  "currency",
  "budgetStyle",
  "budgetSplit",
  "accommodation",
  "travelers",
  "travelerType",
  "interests",
  "pace",
  "walking",
  "transport",
  "transportModes",
  "dietary",
  "startHour",
  "status",
  "step",
  "places",
  "passed",
  "days",
  "unscheduled",
  "photos",
  "group",
  "confirmed",
] as const satisfies readonly (keyof Trip)[];

type SharedKey = (typeof SHARED_KEYS)[number];
export type SharedTrip = Pick<Trip, SharedKey> & { placeData: Place[]; cityData: City | null };
export type GroupDoc = {
  code: string;
  ownerId: string;
  version: number;
  updatedAt: string;
  updatedBy: string;
  trip: SharedTrip;
};

const COLORS: GroupMember["color"][] = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"];
export const memberColor = (i: number) => COLORS[i % COLORS.length]!;

/** Everything other members need, including the place and city data so they can render them. */
export function toShared(
  trip: Trip,
  lookupPlace: (id: string) => Place | undefined,
  city: City | undefined,
): SharedTrip {
  const out = {} as SharedTrip;
  for (const k of SHARED_KEYS) (out as Record<string, unknown>)[k] = trip[k];
  const ids = new Set<string>([
    ...trip.places.map((p) => p.placeId),
    ...trip.days.flatMap((d) => d.activities.map((a) => a.placeId ?? "")),
    ...(trip.group?.suggestions ?? []).map((s) => s.placeId),
  ]);
  out.placeData = [...ids].map((id) => lookupPlace(id)).filter((p): p is Place => !!p);
  out.cityData = city ?? null;
  return out;
}

/** Stable fingerprint of the shared part of a trip (ignores the sync version). */
export function sharedHash(trip: Trip | SharedTrip): string {
  const pick: Record<string, unknown> = {};
  for (const k of SHARED_KEYS)
    pick[k] = k === "group" && trip.group ? { ...trip.group, version: 0 } : trip[k];
  return JSON.stringify(pick);
}

const RANK: Record<Activity["status"], number> = { pending: 0, skipped: 1, done: 2 };

function mergeDays(base: Day[], incoming: Day[]): Day[] {
  const baseByDate = new Map(base.map((d) => [d.date, d]));
  return incoming.map((d) => {
    const old = baseByDate.get(d.date);
    if (!old) return d;
    const oldById = new Map(old.activities.map((a) => [a.id, a]));
    return {
      ...d,
      activities: d.activities.map((a) => {
        const o = oldById.get(a.id);
        // A check-in by any member counts for the group.
        return o && RANK[o.status] > RANK[a.status] ? { ...a, status: o.status } : a;
      }),
    };
  });
}

function unionBy<T>(
  a: T[],
  b: T[],
  key: (x: T) => string,
  combine: (x: T, y: T) => T = (_x, y) => y,
): T[] {
  const m = new Map<string, T>();
  for (const x of a) m.set(key(x), x);
  for (const y of b) {
    const k = key(y);
    const x = m.get(k);
    m.set(k, x ? combine(x, y) : y);
  }
  return [...m.values()];
}

// Distinguish pure additions (including a vote with no day changes) from
// an explicit move or removal. Never send the previous photos back as a baseline.
export function addedStopIds(
  previous: Pick<Trip, "days" | "startDate" | "endDate">,
  trip: Trip,
): string[] | undefined {
  if (
    previous.startDate !== trip.startDate ||
    previous.endDate !== trip.endDate ||
    !previous.days.length ||
    previous.days.length !== trip.days.length
  )
    return;
  const added: string[] = [];
  for (const [i, day] of trip.days.entries()) {
    const old = previous.days[i]!;
    if (day.date !== old.date || day.startHour !== old.startHour) return;
    const ids = new Set(old.activities.map((a) => a.id));
    let index = 0;
    for (const a of day.activities) {
      if (!ids.has(a.id)) {
        if (!a.placeId || a.status !== "pending") return;
        added.push(a.id);
      } else {
        const was = old.activities[index++]!;
        if (
          a.id !== was.id ||
          a.start !== was.start ||
          a.duration !== was.duration ||
          a.costOverride !== was.costOverride ||
          a.placeId !== was.placeId
        )
          return;
      }
    }
    if (index !== old.activities.length) return;
  }
  return added;
}

// The server already accepted someone else's edits. Fit only the submitting
// member's new places into that newer schedule rather than posting a stale day.
export function rebaseAdditions(
  base: SharedTrip,
  incoming: SharedTrip,
  addedIds: string[],
): SharedTrip {
  const data = new Map([...incoming.placeData, ...base.placeData].map((p) => [p.id, p]));
  const days = [...base.days];
  const scheduled = new Set(days.flatMap((d) => d.activities.map((a) => a.placeId)));
  const unscheduled = unionBy(base.unscheduled, incoming.unscheduled, (u) => u.placeId);
  const added = new Set(addedIds);
  for (const day of incoming.days) {
    const index = days.findIndex((d) => d.date === day.date);
    for (const a of day.activities) {
      if (!added.has(a.id) || !a.placeId || scheduled.has(a.placeId)) continue;
      const p = data.get(a.placeId);
      const slot =
        p &&
        index >= 0 &&
        findStopSlot(
          days[index]!,
          { ...p, duration: a.duration },
          (id) => data.get(id),
          base.startHour,
          base.transport,
        );
      if (slot) {
        days[index] = slot.day;
        scheduled.add(a.placeId);
      } else if (!unscheduled.some((u) => u.placeId === a.placeId)) {
        unscheduled.push({
          placeId: a.placeId,
          reason: "The group schedule changed. Try another time.",
        });
      }
    }
  }
  return {
    ...incoming,
    days: mergeDays(incoming.days, days),
    startDate: base.startDate,
    endDate: base.endDate,
    travelers: Math.max(base.travelers, incoming.travelers),
    places: unionBy(base.places, incoming.places, (p) => p.placeId),
    unscheduled: unscheduled.filter((u) => !scheduled.has(u.placeId)),
  };
}

export function mergeShared(base: SharedTrip, incoming: SharedTrip, voter?: string): SharedTrip {
  const bg = base.group;
  const ig = incoming.group;
  const group =
    bg && ig
      ? {
          ...ig,
          ...(bg.ledger || ig.ledger ? { ledger: mergeLedger(bg.ledger, ig.ledger) } : {}),
          finalized: bg.finalized || ig.finalized,
          members: unionBy(bg.members, ig.members, (m) => m.id),
          suggestions: unionBy<Suggestion>(
            bg.suggestions,
            ig.suggestions,
            (s) => s.placeId,
            (x, y) => ({
              ...y,
              votes: voter
                ? { ...x.votes, ...(y.votes[voter] ? { [voter]: y.votes[voter] } : {}) }
                : { ...x.votes, ...y.votes },
            }),
          ),
        }
      : (ig ?? bg);
  return {
    ...incoming,
    group,
    days: mergeDays(base.days, incoming.days),
    photos: unionBy(base.photos, incoming.photos, (p) => p.id),
    placeData: unionBy(base.placeData, incoming.placeData, (p) => p.id),
    cityData: incoming.cityData ?? base.cityData,
  };
}

/** Overlay the shared document onto a member's local copy (personal fields like expenses stay). */
export function applyShared(local: Trip | undefined, shared: SharedTrip, version: number): Trip {
  const { placeData: _p, cityData: _c, ...plan } = shared;
  const base: Trip =
    local ??
    ({
      ...plan,
      expenses: [],
      scrapbook: null,
      unavailableMonths: [],
      updatedAt: new Date().toISOString(),
    } as Trip);
  const places = new Map(shared.placeData.map((p) => [p.id, p]));
  return reconcilePlaces(
    {
      ...base,
      ...plan,
      days: plan.days.map((day) =>
        refreshSavedDay(day, (id) => places.get(id), plan.transport, plan.startHour),
      ),
      accommodation: savedAccommodation(plan.accommodation),
      budgetSplit: normalizeBudgetSplit(
        plan.budgetSplit,
        savedAccommodation(plan.accommodation) === "own",
      ),
      group: plan.group ? { ...plan.group, shared: true, version } : null,
      updatedAt: new Date().toISOString(),
    },
    (id) => places.get(id),
  );
}

/** Which member id represents the signed-in user on this trip. */
export function myMemberId(trip: Pick<Trip, "group">, userId: string | undefined) {
  const members = trip.group?.members ?? [];
  if (userId && members.some((m) => m.id === userId)) return userId;
  return members.find((m) => m.id === "me") ? "me" : (userId ?? "me");
}
