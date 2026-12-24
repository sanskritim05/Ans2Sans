import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  CalendarPlus,
  ClipboardList,
  Download,
  Luggage,
  Plus,
  Trash2,
  ArrowRight,
  ShieldCheck,
  CircleCheckBig,
} from "lucide-react";
import { getCity, getPlace } from "@/data/registry";
import { useApp } from "@/lib/store";
import {
  defaultPreparation,
  PREP_GROUPS,
  preparationProgress,
  type PrepGroup,
  type PrepItem,
} from "@/lib/preparation";
import { downloadFile, exportName, itineraryCalendar, itineraryText } from "@/lib/trip-export";
import { Card, Page, PageHeader, ProgressBar, pillButton, inputCls } from "@/components/app/ui";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/trip/$id/prepare")({
  head: () => seo("Trip preparation", "Your private packing list and downloadable travel plan."),
  component: Prepare,
});

function Prepare() {
  const { id } = Route.useParams();
  const { getTrip, updateTrip, uid } = useApp();
  const trip = getTrip(id);
  const [name, setName] = useState("");
  const [group, setGroup] = useState<PrepGroup>("Packing");
  const [hideDone, setHideDone] = useState(false);
  if (!trip)
    return (
      <Page>
        <PageHeader title="Trip not found" backTo="/trips" />
      </Page>
    );
  const city = getCity(trip.cityId);
  const destination = city ? `${city.name}, ${city.country}` : trip.name;
  const items = trip.preparation ?? defaultPreparation();
  const progress = preparationProgress(items);
  const update = (fn: (items: PrepItem[]) => PrepItem[]) =>
    updateTrip(id, (t) => ({ ...t, preparation: fn(t.preparation ?? defaultPreparation()) }));
  const add = () => {
    const label = name.trim();
    if (!label) return;
    update((items) => [...items, { id: uid("prep"), label, group, done: false }]);
    setName("");
  };

  return (
    <Page wide>
      <PageHeader title="Prepare for your trip" subtitle={destination} back={false} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,.52fr)]">
        <div>
          <section className="rounded-3xl bg-sea-strong p-6 text-white sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-white/80">Trip readiness</p>
                <h2 className="mt-1 text-4xl font-bold">{progress.percent}% complete</h2>
              </div>
              <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/15">
                {progress.percent === 100 ? (
                  <CircleCheckBig className="size-8 unlock-pop" />
                ) : (
                  <Luggage className="size-8 flight-plane" />
                )}
              </span>
            </div>
            <div className="mt-5">
              <ProgressBar value={progress.percent} tone="light" />
            </div>
            <p className="mt-2 text-sm text-white/85">
              {progress.done} of {progress.total} tasks checked off
            </p>
          </section>
          <div className="mt-6 flex items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">Your checklist</h2>
            <button
              type="button"
              aria-pressed={hideDone}
              onClick={() => setHideDone((v) => !v)}
              className={pillButton({ variant: hideDone ? "soft" : "outline", size: "sm" })}
            >
              {hideDone ? "Show all" : "Hide completed"}
            </button>
          </div>
          <form
            className="journal-card mt-3 rounded-2xl p-3"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex">
              <input
                aria-label="New checklist item"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder="Add a task..."
                className={inputCls + " col-span-2 min-w-0 flex-1"}
              />
              <select
                aria-label="Task category"
                value={group}
                onChange={(e) => setGroup(e.target.value as PrepGroup)}
                className={inputCls + " min-w-0 sm:!w-auto sm:flex-none"}
              >
                {PREP_GROUPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
              <button type="submit" disabled={!name.trim()} className={pillButton({ size: "md" })}>
                <Plus className="size-4" /> Add
              </button>
            </div>
          </form>
          {PREP_GROUPS.map((category) => {
            const list = items.filter((i) => i.group === category);
            const shown = hideDone ? list.filter((i) => !i.done) : list;
            return (
              <Card className="mt-4" key={category}>
                <div className="mb-3 flex justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-xl font-bold">
                    <ClipboardList className="size-5 text-sea" />
                    {category}
                  </h3>
                  <span className="text-xs font-bold text-muted-foreground">
                    {list.filter((i) => i.done).length}/{list.length}
                  </span>
                </div>
                {!shown.length && (
                  <p className="py-4 text-sm text-muted-foreground">
                    {list.length ? "Everything is checked off!" : "Add a task to this category."}
                  </p>
                )}
                {shown.map((item) => (
                  <div
                    key={item.id}
                    className="flex min-h-12 items-center gap-2 border-t py-1.5 first:border-t-0"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                      <input
                        type="checkbox"
                        className="size-6 shrink-0 cursor-pointer accent-sea"
                        checked={item.done}
                        onChange={() =>
                          update((list) =>
                            list.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)),
                          )
                        }
                      />
                      <span
                        className={
                          item.done
                            ? "text-sm text-muted-foreground line-through"
                            : "text-sm font-medium"
                        }
                      >
                        {item.label}
                      </span>
                    </label>
                    <button
                      aria-label={`Remove ${item.label}`}
                      onClick={() => update((list) => list.filter((i) => i.id !== item.id))}
                      className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-primary-soft hover:text-primary"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </Card>
            );
          })}
        </div>
        <aside className="space-y-4">
          <Card>
            <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
              <Download className="size-6" />
            </div>
            <h2 className="text-2xl font-bold">Take your plan with you</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Save a text copy of your itinerary before you leave, or add each day to your calendar.
              No connection is needed to read the downloaded copy.
            </p>
            <button
              disabled={!trip.days.length}
              onClick={() =>
                downloadFile(
                  itineraryText(trip, destination, getPlace),
                  exportName(trip) + ".txt",
                  "text/plain;charset=utf-8",
                )
              }
              className={pillButton({ className: "mt-5 w-full" })}
            >
              <Download className="size-4" /> Download itinerary
            </button>
            <button
              disabled={!trip.days.length}
              onClick={() =>
                downloadFile(
                  itineraryCalendar(trip, destination, getPlace),
                  exportName(trip) + ".ics",
                  "text/calendar;charset=utf-8",
                )
              }
              className={pillButton({ variant: "outline", className: "mt-2 w-full" })}
            >
              <CalendarPlus className="size-4" /> Export to calendar
            </button>
            <p className="mt-3 text-xs text-muted-foreground">
              {trip.days.length
                ? "Calendar files include an all-day event per day, with stop times in the description. Re-export after itinerary changes."
                : "Generate an itinerary before exporting."}
            </p>
            {!trip.days.length && (
              <Link
                to="/trip/$id/review"
                params={{ id }}
                className="mt-3 inline-flex items-center gap-1 font-bold text-primary"
              >
                Review your plan <ArrowRight className="size-4" />
              </Link>
            )}
          </Card>
          <Card className="flex gap-3">
            <ShieldCheck className="size-6 shrink-0 text-sea" />
            <div>
              <p className="font-bold">Just for you</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Your checklist stays private, even on a shared group trip. Signed-in travelers can
                access it across devices.
              </p>
            </div>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
