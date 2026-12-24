import { sameStop } from "@/lib/place-identity";
import { addStops, bestSlot, slotReason, placement } from "@/lib/add-stop";
import { placeFitsDay } from "@/lib/web-trends";
import { hasPhoto } from "@/lib/checkins";
import { FilmingBoard } from "@/components/app/FilmingBoard";
import { DayMap } from "@/components/app/DayMap";
import { PopupBoard } from "@/components/app/PopupBoard";
import { nearNYC } from "@/services/place-search";
import { AddByAddress } from "@/components/app/AddByAddress";
import { VenueStatus } from "@/components/app/VenueResults";
import { useVenues } from "@/lib/use-venues";
import { asPlace, matchesPlace } from "@/services/place-search";
import { temperatureRange } from "@/lib/temperature";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarHeart,
  Camera,
  CheckCircle2,
  ChevronRight,
  CloudRain,
  Plus,
  Trash2,
  Umbrella,
  Users,
  Wallet,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { PlaceRow } from "@/components/app/cards";
import { Timeline } from "@/components/app/Timeline";
import { WeatherChip } from "@/components/app/Weather";
import { Burst } from "@/components/app/whimsy";
import {
  EmptyState,
  Modal,
  inputCls,
  Page,
  PageHeader,
  Tag,
  money,
  pillButton,
} from "@/components/app/ui";
import { getCity, getPlace } from "@/data/registry";
import { estimateBudget, total } from "@/lib/budget";
import { addDays, formatRange, fmtTime, fmtDuration, weekday, formatShort } from "@/lib/dates";
import { useCityPlaces, useTripWeather } from "@/lib/hooks";
import { daySpan, isIndoor, layoutDay, replanDay } from "@/lib/itinerary";
import { removeDay } from "@/lib/remove-day";
import { useApp } from "@/lib/store";
import type { Activity, Place, Trip } from "@/lib/types";
import { cn } from "@/lib/utils";

import { seo } from "@/lib/seo";

export const Route = createFileRoute("/trip/$id/itinerary")({
  validateSearch: (search: Record<string, unknown>): { day?: number } =>
    typeof search["day"] === "number" && Number.isSafeInteger(search["day"]) && search["day"] >= 0
      ? { day: search["day"] }
      : {},
  head: () => seo("Itinerary", "Your day-by-day travel plan."),
  component: Itinerary,
});

function Itinerary() {
  const { id } = Route.useParams();
  const { savePlaces, state, getTrip, updateTrip, notify, today } = useApp();
  const trip = getTrip(id);
  const { day: initialDay } = Route.useSearch();
  const [selectedDay, setDayIdx] = useState(initialDay ?? 0);
  const navigate = Route.useNavigate();
  const [removingDate, setRemovingDate] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<Activity | null>(null);
  const [adding, setAdding] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");
  const city = getCity(trip?.cityId);
  const venues = useVenues(adding && city ? placeQuery : "", city);

  const [burst, setBurst] = useState(0);
  const { places: cityPlaces } = useCityPlaces(trip?.cityId, trip);
  const { weather } = useTripWeather(trip);
  if (!trip)
    return (
      <Page>
        <PageHeader title="Trip not found" />
      </Page>
    );

  const dayIdx = Math.min(selectedDay, Math.max(0, trip.days.length - 1));
  const day = trip.days[dayIdx];
  const preview =
    removingDate && removingDate === day?.date && trip.days.length > 1
      ? removeDay(trip, removingDate, getPlace)
      : null;
  const displaced =
    preview?.unscheduled.filter(
      (u) => !trip.unscheduled.some((old) => old.placeId === u.placeId),
    ) ?? [];
  const confirmRemoval = () => {
    if (!preview || !removingDate) return;
    updateTrip(id, (t) => removeDay(t, removingDate, getPlace));
    setDayIdx(Math.min(dayIdx, preview.days.length - 1));
    setRemovingDate(null);
    toast.success(`Day ${dayIdx + 1} removed from the plan`);
  };
  const startHour = day?.startHour ?? trip.startHour;
  const dayWeather = day ? weather[day.date] : undefined;
  const priorityIds = new Set(
    trip.places
      .filter((p) => p.priority || p.source === "must" || p.source === "bucket")
      .map((p) => p.placeId),
  );
  const estTotal = total(estimateBudget(trip));
  const over = trip.budget > 0 && estTotal > trip.budget;
  const scheduled = new Set(trip.days.flatMap((d) => d.activities.map((a) => a.placeId)));
  const alreadyPlanned = (place: Place) =>
    [...scheduled].some(
      (id) => id && sameStop(id, place.id, (key) => (key === place.id ? place : getPlace(key))),
    );
  const addable = cityPlaces.filter(
    (p) => !alreadyPlanned(p) && (!day || placeFitsDay(p, day.date)),
  );
  const outdoorToday =
    day?.activities.filter(
      (a) =>
        a.status === "pending" &&
        a.kind === "place" &&
        getPlace(a.placeId) &&
        !isIndoor(getPlace(a.placeId)!),
    ) ?? [];

  const relayout = (acts: Activity[], hour = startHour) =>
    layoutDay(acts, getPlace, hour * 60, trip.transport).activities;
  const setDay = (fn: (acts: Activity[]) => Activity[], hour?: number) => {
    updateTrip(id, (t) => ({
      ...t,
      days: t.days.map((d, i) =>
        i === dayIdx
          ? {
              ...d,
              ...(hour !== undefined ? { startHour: hour } : {}),
              activities: layoutDay(
                fn(d.activities),
                getPlace,
                (hour ?? d.startHour ?? t.startHour) * 60,
                t.transport,
              ).activities,
            }
          : d,
      ),
    }));
  };
  const addStop = (p: Place, anyDay = false) => {
    if (alreadyPlanned(p)) {
      toast.info("Already on your itinerary");
      return;
    }
    savePlaces([p]);
    const insert = (t: Trip) =>
      addStops(
        t,
        [{ place: p, source: "swipe" }],
        getPlace,
        anyDay ? { today } : { date: day!.date },
      );
    const slot = placement(insert(trip), p.id);
    updateTrip(id, insert);
    if (slot) toast.success(`${p.name} · ${slot}`);
    else toast.info("No open slot. Saved under Not in the plan.");
    setAdding(false);
  };
  const listed = city
    ? venues.hits.map((v) => asPlace(v, city.id)).filter((p) => !alreadyPlanned(p))
    : [];
  const options = placeQuery.trim()
    ? [
        ...new Map(
          [...listed, ...addable.filter((p) => matchesPlace(p, placeQuery))].map((p) => [p.id, p]),
        ).values(),
      ]
    : [...addable].sort((a, b) =>
        dayWeather?.rainy ? Number(isIndoor(b)) - Number(isIndoor(a)) : 0,
      );
  const move = (a: Activity, dir: -1 | 1) =>
    setDay((acts) => {
      const arr = [...acts];
      const i = arr.findIndex((x) => x.id === a.id);
      const j = i + dir;
      if (j < 0 || j >= arr.length || arr[j]?.status !== "pending") return acts;
      [arr[i], arr[j]] = [arr[j]!, arr[i]!];
      return arr;
    });
  const remove = (a: Activity) => {
    setDay((acts) => acts.filter((x) => x.id !== a.id));
    if (a.placeId)
      updateTrip(id, (t) => ({
        ...t,
        unscheduled: [
          ...t.unscheduled.filter((u) => u.placeId !== a.placeId),
          { placeId: a.placeId!, reason: "You removed this from the plan." },
        ],
      }));
  };
  /** Rainy day: trade outdoor stops with indoor ones from a drier day, or swap in nearby indoor places. */
  const rainProof = () => {
    if (!day) return;
    const dryIdx = trip.days.findIndex(
      (d, i) =>
        i !== dayIdx &&
        !weather[d.date]?.rainy &&
        d.activities.some(
          (a) => a.status === "pending" && getPlace(a.placeId) && isIndoor(getPlace(a.placeId)!),
        ),
    );
    if (dryIdx >= 0) {
      const dry = trip.days[dryIdx]!;
      const indoorThere = dry.activities.filter(
        (a) => a.status === "pending" && getPlace(a.placeId) && isIndoor(getPlace(a.placeId)!),
      );
      const n = Math.min(indoorThere.length, outdoorToday.length);
      const give = outdoorToday.slice(0, n);
      const take = indoorThere.slice(0, n);
      updateTrip(id, (t) => ({
        ...t,
        days: t.days.map((d, i) =>
          i === dayIdx
            ? {
                ...d,
                activities: relayout([...d.activities.filter((a) => !give.includes(a)), ...take]),
              }
            : i === dryIdx
              ? {
                  ...d,
                  activities: relayout(
                    [...d.activities.filter((a) => !take.includes(a)), ...give],
                    d.startHour ?? t.startHour,
                  ),
                }
              : d,
        ),
      }));
      toast.success(
        `Swapped ${n} outdoor stop${n > 1 ? "s" : ""} with Day ${dryIdx + 1}, which looks drier`,
      );
      if (n >= outdoorToday.length) return;
    }
    const res = replanDay(
      trip.days[dayIdx]!,
      { type: "rain", candidates: addable.map((p) => p.id) },
      {
        lookup: getPlace,
        mode: trip.transport,
        nowMin: startHour * 60,
        startHour,
        priorityIds,
      },
    );
    updateTrip(id, (t) => ({ ...t, days: t.days.map((d, i) => (i === dayIdx ? res.day : d)) }));
    res.notes.forEach((n) => toast(n));
  };
  const addDay = () => {
    updateTrip(id, (t) => {
      const endDate = addDays(t.endDate, 1);
      return { ...t, endDate, days: [...t.days, { date: endDate, activities: [] }] };
    });
    setDayIdx(trip.days.length);
    toast.success("Added an empty day. Choose a place below to add it.");
  };
  const savedNote = editing?.placeId ? (trip.placeNotes?.[editing.placeId] ?? "") : "";
  const customPrice = price.trim() === "" ? undefined : Number(price);
  const validPrice =
    customPrice === undefined ||
    (/^(?:[0-9]+(?:[.][0-9]{0,2})?|[.][0-9]{1,2})$/.test(price.trim()) &&
      Number.isSafeInteger(Math.round(customPrice * 100)));
  const priceChanged = customPrice !== editing?.costOverride;
  const noteChanged = note.trim() !== savedNote;
  const saveNote = () => {
    const key = editing?.placeId;
    if (!key || note.trim() === savedNote) return;
    updateTrip(id, (t) => {
      const placeNotes = { ...t.placeNotes };
      if (note.trim()) placeNotes[key] = note.trim();
      else delete placeNotes[key];
      return { ...t, placeNotes };
    });
  };
  const confirm = () => {
    updateTrip(id, (t) => ({ ...t, status: "planned", confirmed: true, step: 10 }));
    notify({
      title: `${trip.name} is confirmed`,
      body: "We'll remind you before you leave.",
      kind: "reminder",
      link: `/trip/${id}/itinerary`,
    });
    setBurst((b) => b + 1);
    toast.success("Trip confirmed! Bon voyage");
  };

  return (
    <Page>
      <PageHeader
        title={trip.name || city?.name || "Itinerary"}
        subtitle={`${city?.name}, ${city?.country}`}
        back={false}
      />
      {city?.image && (
        <div className="travel-hero relative mb-4 h-20 overflow-hidden rounded-3xl sm:h-40">
          <img
            src={city.image}
            alt={city.name}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <p className="absolute bottom-3 left-4 text-sm font-bold text-white">
            {trip.startDate ? formatRange(trip.startDate, trip.endDate) : "Dates not set"}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!city?.image && (
          <Tag tone="blush">
            <CalendarHeart className="size-3.5" />
            {trip.startDate ? formatRange(trip.startDate, trip.endDate) : "No dates"}
          </Tag>
        )}
        <span className="text-sm font-bold text-muted-foreground">
          {trip.days.length} {trip.days.length === 1 ? "day" : "days"}
        </span>
        {trip.confirmed ? (
          <Tag tone="mint">
            <CheckCircle2 className="size-3.5" /> Confirmed
          </Tag>
        ) : (
          <Tag tone="sand">Draft itinerary</Tag>
        )}
        <p className="ml-auto flex items-center gap-1 text-xs font-bold text-muted-foreground">
          <Check className="size-3.5" /> Saved automatically
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link
          to="/trip/$id/budget"
          params={{ id }}
          className={cn(
            "flex min-w-0 items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2.5 hover:bg-secondary",
            over && "border-primary/30",
          )}
        >
          <Wallet className="size-4 shrink-0 text-sea-strong" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold">Budget</span>
            <span className="block text-xs text-muted-foreground">
              {money(estTotal, trip.currency)} est. of {money(trip.budget, trip.currency)}
            </span>
            {over && (
              <span className="block text-xs font-bold text-primary">
                {money(estTotal - trip.budget, trip.currency)} over budget
              </span>
            )}
          </span>
          <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
        </Link>
        <Link
          to="/trip/$id/group"
          params={{ id }}
          className="flex min-w-0 items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2.5 hover:bg-secondary"
        >
          <Users className="size-4 shrink-0 text-sea-strong" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold">
              {trip.group ? "Group planning" : "Invite friends"}
            </span>
            <span className="block text-xs text-muted-foreground">
              {trip.travelers} {trip.travelers === 1 ? "traveler" : "travelers"}
              {trip.group?.shared ? ` · ${trip.group.members.length} joined` : ""}
            </span>
          </span>
          <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
        </Link>
      </div>
      {trip.days.length > 0 && !(trip.confirmed && trip.status === "planned") && (
        <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary-soft p-4">
          <Burst trigger={burst} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">Ready to make it official?</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Review your days below. You can still edit after confirming.
            </p>
          </div>
          <button onClick={confirm} className={pillButton({ size: "sm" })}>
            <CheckCircle2 className="size-4" /> Confirm Trip
          </button>
        </div>
      )}

      {!trip.days.length ? (
        <div className="mt-6">
          <EmptyState
            icon={<CalendarHeart className="h-6 w-6" />}
            title="No itinerary yet"
            body="Review your places and generate a plan."
          >
            <Link to="/trip/$id/review" params={{ id }} className={pillButton()}>
              Review places
            </Link>
          </EmptyState>
        </div>
      ) : (
        <>
          <h2 className="mt-7 text-xl font-semibold">Your daily itinerary</h2>
          <div
            className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-2"
            role="tablist"
          >
            {trip.days.map((d, i) => (
              <button
                key={d.date}
                role="tab"
                aria-selected={i === dayIdx}
                onClick={() => {
                  setDayIdx(i);
                  void navigate({ search: { day: i }, replace: true, resetScroll: false });
                }}
                className={cn(
                  "tap shrink-0 rounded-2xl px-4 py-2 text-left",
                  i === dayIdx ? "bg-foreground text-background shadow-soft" : "bg-card",
                )}
              >
                <span className="flex items-center gap-1.5 text-sm font-extrabold">
                  Day {i + 1} {weather[d.date] && <WeatherChip w={weather[d.date]!} compact />}
                </span>
                <span className="block text-[11px] opacity-80">
                  {weekday(d.date)}, {formatShort(d.date)}
                </span>
              </button>
            ))}
          </div>
          {day && (
            <div className="mt-4">
              <DayMap day={day} index={dayIdx} tripId={id} transport={trip.transport} />
              {dayWeather && (
                <div
                  className={cn(
                    "mb-3 flex flex-wrap items-center gap-3 rounded-3xl p-3 text-sm",
                    dayWeather.rainy ? "bg-sea-soft" : "bg-butter/60",
                  )}
                >
                  <WeatherChip w={dayWeather} />
                  <span className="flex-1 font-semibold">
                    {dayWeather.summary},{" "}
                    {temperatureRange(
                      dayWeather.min,
                      dayWeather.max,
                      state.settings.temperatureUnit,
                    )}
                    {dayWeather.maxWindMph != null && ` · Wind up to ${dayWeather.maxWindMph} mph`}
                    {dayWeather.rainChance != null
                      ? ` · ${dayWeather.rainChance}% chance of rain`
                      : ""}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({dayWeather.source === "forecast" ? "forecast" : "typical for this date"})
                    </span>
                  </span>
                  {dayWeather.rainy && outdoorToday.length > 0 && (
                    <button
                      onClick={rainProof}
                      className={pillButton({ variant: "sea", size: "xs" })}
                    >
                      <Umbrella className="h-3.5 w-3.5" />
                      Rain-proof this day
                    </button>
                  )}
                </div>
              )}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-muted-foreground">
                  {
                    day.activities.filter((a) => a.kind === "place" && a.status !== "skipped")
                      .length
                  }{" "}
                  stops · {fmtDuration(daySpan(day.activities))}
                  <span className="hidden font-semibold lg:inline"> · drag stops to reorder</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <label className="flex h-8 items-center gap-1 text-xs font-bold">
                    Start time
                    <select
                      className="h-8 rounded-full border bg-card px-2"
                      value={startHour}
                      onChange={(e) => setDay((acts) => acts, Number(e.target.value))}
                    >
                      {Array.from({ length: 48 }, (_, i) => i / 2).map((hour) => (
                        <option key={hour} value={hour}>
                          {fmtTime(hour * 60)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={() => {
                      setPlaceQuery("");
                      setAdding(true);
                    }}
                    className={pillButton({ variant: "soft", size: "sm" })}
                    aria-label="Add"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add a place
                  </button>
                  {trip.days.length > 1 && (
                    <button
                      onClick={() => setRemovingDate(day.date)}
                      className={pillButton({
                        variant: "outline",
                        size: "xs",
                        className: "text-destructive",
                      })}
                    >
                      <Trash2 className="size-3.5" /> Remove Day {dayIdx + 1}
                    </button>
                  )}
                </div>
              </div>
              {day.activities.length ? (
                <Timeline
                  currency={trip.currency}
                  activities={day.activities}
                  startMin={startHour * 60}
                  mode={trip.transport}
                  priorityIds={priorityIds}
                  editable
                  placeNotes={trip.placeNotes}
                  {...(trip.status === "planned"
                    ? {
                        photoAction: (a: Activity) =>
                          hasPhoto(trip, a) ? (
                            <Link
                              to="/memories"
                              className="mr-auto flex items-center gap-1 px-2 py-1 text-xs font-bold text-primary-strong"
                            >
                              <CheckCircle2 className="size-4" />
                              Photo saved
                            </Link>
                          ) : (
                            <Link
                              to="/trip/$id/checkin"
                              params={{ id }}
                              search={{ day: dayIdx, activity: a.id, from: "itinerary" }}
                              className={pillButton({
                                size: "xs",
                                variant: "soft",
                                className: "mr-auto",
                              })}
                              aria-label={`Add photo for ${getPlace(a.placeId)?.name}`}
                            >
                              <Camera className="size-4" />
                              {day.date > today ? "Add test photo" : "Add photo"}
                            </Link>
                          ),
                      }
                    : {})}
                  onEdit={(activity) => {
                    setNote(activity.placeId ? (trip.placeNotes?.[activity.placeId] ?? "") : "");
                    setPrice(activity.costOverride?.toString() ?? "");
                    setEditing(activity);
                  }}
                  onRemove={remove}
                  onMove={move}
                  onReorder={(from, to) =>
                    setDay((acts) => {
                      const arr = [...acts];
                      const i = arr.findIndex((x) => x.id === from);
                      const j = arr.findIndex((x) => x.id === to);
                      if (i < 0 || j < 0) return acts;
                      const [item] = arr.splice(i, 1);
                      arr.splice(j, 0, item!);
                      return arr;
                    })
                  }
                  date={day.date}
                  rainy={!!dayWeather?.rainy}
                />
              ) : (
                <p className="rounded-3xl bg-card p-6 text-center text-sm text-muted-foreground">
                  A free day! Add something or enjoy wandering.
                </p>
              )}
            </div>
          )}
          {trip.unscheduled.length > 0 && (
            <div className="mt-6 rounded-3xl bg-peach/70 p-4">
              <p className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 text-primary-strong" />
                Not in the plan ({trip.unscheduled.length})
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {trip.unscheduled.map((u) => {
                  const place = getPlace(u.placeId);
                  const slot = place && bestSlot(trip, place, getPlace, { today });
                  const manual =
                    u.reason.startsWith("You removed") || u.reason.startsWith("Removed with");
                  const reason = manual || !place ? u.reason : slot ? "" : slotReason(place);
                  return (
                    <li
                      key={u.placeId}
                      className="flex flex-wrap items-center justify-between gap-2 py-1"
                    >
                      <span>
                        <b>{place?.name ?? "Unknown place"}</b> {reason}
                      </span>
                      {place && slot && (
                        <button
                          className={pillButton({ size: "xs", variant: "outline" })}
                          onClick={() => addStop(place, true)}
                        >
                          Add to Day {slot.index + 1} at {fmtTime(slot.slot.start)}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={addDay} className={pillButton({ variant: "dark", size: "xs" })}>
                  <Plus className="h-3.5 w-3.5" />
                  Add an empty day
                </button>
                <button
                  onClick={() => updateTrip(id, (t) => ({ ...t, unscheduled: [] }))}
                  className={pillButton({ variant: "outline", size: "xs" })}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {preview && removingDate && (
        <Modal
          open
          onClose={() => setRemovingDate(null)}
          title={`Remove Day ${dayIdx + 1} · ${formatShort(removingDate)}?`}
        >
          <div className="space-y-3 text-sm">
            <p>
              Your trip will be{" "}
              <strong>
                {preview.days.length === 1
                  ? formatShort(preview.startDate)
                  : formatRange(preview.startDate, preview.endDate)}
              </strong>
              .
              {dayIdx > 0 &&
                dayIdx < trip.days.length - 1 &&
                " Later days will move one date earlier."}
            </p>
            {displaced.length > 0 && (
              <div>
                <p>
                  These stops will be saved under <strong>Not in the plan</strong>, including any
                  events that no longer fit their dates.
                </p>
                <ul className="mt-2 list-inside list-disc">
                  {displaced.map((u) => (
                    <li key={u.placeId}>{getPlace(u.placeId)?.name ?? u.placeId}</li>
                  ))}
                </ul>
              </div>
            )}
            {trip.photos.some((p) => p.day === dayIdx) && (
              <p>
                Photos from this day will stay in your scrapbook under Day{" "}
                {Math.min(dayIdx + 1, preview.days.length)}.
              </p>
            )}
            <p>
              New trip estimate{" "}
              <strong>{money(total(estimateBudget(preview)), trip.currency)}</strong>. Your budget
              and logged expenses stay the same.
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                autoFocus
                onClick={() => setRemovingDate(null)}
                className={pillButton({ variant: "outline" })}
              >
                Keep day
              </button>
              <button onClick={confirmRemoval} className={pillButton({ variant: "danger" })}>
                Remove day
              </button>
            </div>
          </div>
        </Modal>
      )}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`Edit ${getPlace(editing?.placeId)?.name ?? editing?.label ?? "activity"}`}
      >
        {editing && (
          <div className="space-y-4">
            {editing.placeId && (
              <div className="space-y-2 rounded-2xl bg-secondary p-3">
                <label className="block text-sm font-bold" htmlFor="visit-price">
                  Price per person ({trip.currency})
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="visit-price"
                    inputMode="decimal"
                    className={cn(inputCls, "min-w-32 flex-1")}
                    placeholder={
                      money(getPlace(editing.placeId)?.cost ?? 0, trip.currency) + " estimate"
                    }
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    aria-invalid={!validPrice}
                    aria-describedby="price-hint"
                  />
                  <button
                    type="button"
                    className={pillButton({ size: "sm", variant: "outline" })}
                    onClick={() => setPrice("0")}
                  >
                    Free
                  </button>
                  {price && (
                    <button
                      type="button"
                      className={pillButton({ size: "sm", variant: "outline" })}
                      onClick={() => setPrice("")}
                    >
                      Use estimate
                    </button>
                  )}
                </div>
                <p
                  id="price-hint"
                  className={cn(
                    "text-xs",
                    validPrice ? "text-muted-foreground" : "text-destructive",
                  )}
                >
                  {validPrice
                    ? "Applies to everyone for this visit only. Leave blank to use the estimate."
                    : "Enter 0 or a positive price with up to two decimal places."}
                </p>
                <label className="block pt-2 text-sm font-bold" htmlFor="place-note">
                  Note for this place
                </label>
                <textarea
                  id="place-note"
                  className={cn(inputCls, "min-h-24 resize-y py-3")}
                  placeholder="Lunch here. Try the house special. Bring a jacket."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={1000}
                  aria-describedby="place-note-hint"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span id="place-note-hint" className="text-xs text-muted-foreground">
                    Only you can see this note.
                  </span>
                  <button
                    type="button"
                    className={pillButton({ size: "sm" })}
                    disabled={!validPrice || (!priceChanged && !noteChanged)}
                    onClick={() => {
                      saveNote();
                      if (priceChanged)
                        updateTrip(id, (t) => ({
                          ...t,
                          days: t.days.map((d, i) =>
                            i !== dayIdx
                              ? d
                              : {
                                  ...d,
                                  activities: d.activities.map((a) =>
                                    a.id === editing.id ? { ...a, costOverride: customPrice } : a,
                                  ),
                                },
                          ),
                        }));
                      setEditing(null);
                      toast.success(
                        priceChanged
                          ? "Visit updated"
                          : note.trim()
                            ? "Note saved"
                            : "Note removed",
                      );
                    }}
                  >
                    {priceChanged
                      ? noteChanged
                        ? "Save changes"
                        : "Save price"
                      : savedNote && !note.trim()
                        ? "Remove note"
                        : "Save note"}
                  </button>
                </div>
              </div>
            )}
            <p className="text-sm font-bold">How long do you want here?</p>
            <div className="flex flex-wrap gap-2">
              {[30, 45, 60, 90, 120, 150, 180, 240].map((m) => (
                <button
                  key={m}
                  disabled={!validPrice}
                  onClick={() => {
                    saveNote();
                    setDay((acts) =>
                      acts.map((a) =>
                        a.id === editing.id ? { ...a, duration: m, costOverride: customPrice } : a,
                      ),
                    );
                    setEditing(null);
                  }}
                  className={cn(
                    "tap rounded-full border px-4 py-2 text-sm font-bold",
                    editing.duration === m
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-card",
                  )}
                >
                  {fmtDuration(m)}
                </button>
              ))}
            </div>
            {trip.days.length > 1 && editing.kind === "place" && (
              <>
                <p className="text-sm font-bold">Move to another day</p>
                <div className="flex flex-wrap gap-2">
                  {trip.days.map(
                    (d, i) =>
                      i !== dayIdx && (
                        <button
                          key={d.date}
                          disabled={!validPrice}
                          onClick={() => {
                            saveNote();
                            const act = { ...editing, costOverride: customPrice };
                            updateTrip(id, (t) => ({
                              ...t,
                              days: t.days.map((dd, di) => {
                                if (di === dayIdx)
                                  return {
                                    ...dd,
                                    activities: layoutDay(
                                      dd.activities.filter((a) => a.id !== act.id),
                                      getPlace,
                                      (dd.startHour ?? t.startHour) * 60,
                                      t.transport,
                                    ).activities,
                                  };
                                if (di === i)
                                  return {
                                    ...dd,
                                    activities: layoutDay(
                                      [...dd.activities, { ...act, status: "pending" }],
                                      getPlace,
                                      (dd.startHour ?? t.startHour) * 60,
                                      t.transport,
                                    ).activities,
                                  };
                                return dd;
                              }),
                            }));
                            setEditing(null);
                          }}
                          className={pillButton({ variant: "outline", size: "sm" })}
                        >
                          Day {i + 1}
                          {weather[d.date]?.rainy ? " (rain)" : ""}
                        </button>
                      ),
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      <Modal open={adding} onClose={() => setAdding(false)} title={`Add to Day ${dayIdx + 1}`}>
        <p className="mb-3 text-sm text-muted-foreground">
          We’ll check travel time and opening hours. Your existing stops keep their times and order.
        </p>
        <div className="space-y-2">
          <button
            onClick={() => {
              setDay((acts) => [
                ...acts,
                {
                  id: `meal-x${Date.now() % 10000}`,
                  kind: "meal",
                  placeId: null,
                  label: "Café break",
                  start: 0,
                  duration: 45,
                  travelMin: 0,
                  status: "pending",
                },
              ]);
              setAdding(false);
            }}
            className={pillButton({ variant: "soft", className: "w-full" })}
          >
            + Meal or café break
          </button>
          {dayWeather?.rainy && (
            <p className="flex items-center gap-1.5 px-1 text-xs font-bold text-sea-strong">
              <CloudRain className="h-3.5 w-3.5" />
              Rain expected: indoor picks first
            </p>
          )}
          <input
            aria-label="Search places to add"
            className={inputCls}
            placeholder="Search landmarks, streets, shops or cafés…"
            value={placeQuery}
            onChange={(e) => setPlaceQuery(e.target.value)}
          />
          {day && city && nearNYC(city) && (
            <PopupBoard city={city} start={day.date} end={day.date} onAdd={addStop} />
          )}
          {city && day && <FilmingBoard trip={trip} dayIndex={dayIdx} onAdd={addStop} />}
          <VenueStatus search={venues} />
          {city && (
            <AddByAddress
              key={placeQuery}
              query={placeQuery}
              city={city}
              action={`Add to Day ${dayIdx + 1}`}
              onChoose={(v) => addStop(asPlace(v, city.id))}
            />
          )}
          {placeQuery.trim() && !options.length && !venues.loading && !venues.failed && (
            <p role="status" className="text-sm">
              No new stops found. Try the name and neighborhood or add by address.
            </p>
          )}
          {options.slice(0, 40).map((p) => (
            <PlaceRow
              key={p.id}
              place={p}
              badge={
                <span>
                  {p.category}
                  {isIndoor(p) ? " · indoors" : ""}
                </span>
              }
              right={
                <button
                  type="button"
                  aria-label={`Add ${p.name}`}
                  onClick={() => addStop(p)}
                  className={pillButton({ size: "icon" })}
                >
                  <Plus className="size-4" />
                </button>
              }
            />
          ))}
        </div>
      </Modal>
    </Page>
  );
}
