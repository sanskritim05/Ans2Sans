import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, ExternalLink, RefreshCw, Store } from "lucide-react";
import { toast } from "sonner";
import { fmtTime, formatShort } from "@/lib/dates";
import type { City, Place } from "@/lib/types";
import { asPlace, normalizeName, type Venue } from "@/services/place-search";
import {
  announcedPopups,
  lineTracker,
  newYorkTime,
  permittedPopups,
  waitLabel,
  type Popup,
} from "@/services/popups";
import { getPopupWaitsFn, reportPopupWaitFn } from "@/server/fns";
import { AddByAddress } from "./AddByAddress";
import { useVenueChoice } from "@/lib/use-venue-choice";
import { inputCls, pillButton } from "./ui";

type BoardProps = {
  city?: City;
  start?: string;
  end?: string;
  onAdd?: (place: Place) => void;
  initialOpen?: boolean;
};

export function PopupBoard({ initialOpen = false, ...props }: BoardProps) {
  const [show, setShow] = useState(initialOpen);
  return (
    <section className="my-4 rounded-2xl border bg-card shadow-soft">
      <button
        type="button"
        aria-expanded={show}
        onClick={() => setShow(!show)}
        className="flex w-full items-center gap-3 rounded-2xl bg-sea-soft p-4 text-left text-sea-strong"
      >
        <Store className="size-6 shrink-0" />
        <span className="flex-1">
          <span className="block font-display text-xl font-semibold">NYC pop-ups & waits</span>
          <span className="text-sm">Find limited-time events and check the line.</span>
        </span>
        <span className="text-sm font-bold">{show ? "Hide" : "Browse"}</span>
      </button>
      {show && <PopupList {...props} />}
    </section>
  );
}

function PopupList({ city, start, end, onAdd }: BoardProps) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const ny = newYorkTime(now);
  const [chosen, setChosen] = useState("");
  const date = chosen || (start && (start > ny.date || (end && end < ny.date)) ? start : ny.date);
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const { choose, busy } = useVenueChoice();
  const client = useQueryClient();
  const today = date === ny.date;
  const events = useQuery({
    queryKey: ["nyc-popups", date],
    queryFn: ({ signal }) => permittedPopups(date, signal),
    staleTime: 900000,
    retry: 1,
  });
  const waits = useQuery({
    queryKey: ["popup-waits"],
    queryFn: () => getPopupWaitsFn(),
    enabled: today,
    refetchInterval: 60000,
    retry: 1,
  });
  const report = useMutation({
    mutationFn: (data: { id: string; minutes: number }) => reportPopupWaitFn({ data }),
    onSuccess: (data) => {
      client.setQueryData(["popup-waits"], data);
      setNow(Date.now());
      setReporting(null);
      toast.success("Wait shared with Ans2Sans travelers");
    },
    onError: () => toast.error("Couldn’t share this wait. Try again."),
  });
  const results = [...announcedPopups(date), ...(events.data ?? [])].filter((p) =>
    normalizeName(p.name + " " + p.address).includes(normalizeName(filter)),
  );
  const add = async (p: Popup, v: Venue) => {
    const venue = { ...v, id: "popup-" + p.id + "-" + date, eventDate: date, hours: p.hours };
    if (city && onAdd) onAdd(asPlace(venue, city.id));
    else if (!(await choose(venue, true))) return;
    setAdding(null);
  };
  return (
    <div className="space-y-4 p-4">
      <a
        href={lineTracker}
        target="_blank"
        rel="noreferrer"
        className="flex items-center justify-between gap-3 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"
      >
        Check live lines on What Is This Line For? <ExternalLink className="size-4 shrink-0" />
      </a>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-sm font-bold">
          New York date
          <input
            type="date"
            className={inputCls + " mt-1"}
            min={start || ny.date}
            max={end || undefined}
            value={date}
            onChange={(e) => {
              if (e.target.validity.valid) {
                setChosen(e.target.value);
                setAdding(null);
                setReporting(null);
              }
            }}
          />
        </label>
        <button
          className={pillButton({ variant: "outline", size: "icon" })}
          aria-label="Refresh events and waits"
          disabled={events.isFetching || waits.isFetching}
          onClick={() => {
            setNow(Date.now());
            void events.refetch();
            if (today) void waits.refetch();
          }}
        >
          <RefreshCw className="size-4" />
        </button>
      </div>
      <input
        className={inputCls}
        aria-label="Filter pop-ups"
        placeholder="Search events or addresses"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        Event announcements and{" "}
        <a
          href="https://data.cityofnewyork.us/d/tvpp-9vvx"
          className="underline"
          target="_blank"
          rel="noreferrer"
        >
          NYC Open Data
        </a>{" "}
        permits. Permit dates can include setup. Check hours before you go.{" "}
        {today
          ? "Waits below come from Ans2Sans travelers in the last hour."
          : "Wait reports are available on the day of the event."}
      </p>
      {events.isFetching && (
        <p role="status" className="text-sm">
          Checking city permits…
        </p>
      )}
      {events.isError && (
        <p role="alert" className="text-sm">
          City listings unavailable.{" "}
          <button className="underline" onClick={() => void events.refetch()}>
            Retry
          </button>
        </p>
      )}
      {!events.isFetching && !events.isError && !results.length && (
        <p className="text-sm">
          No matching listings for {formatShort(date)}. Try another date or check the live tracker
          above.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {results.map((p) => {
          const id = p.id + "-" + date;
          const active = today && (!p.hours || (ny.hour >= p.hours[0] && ny.hour < p.hours[1]));
          return (
            <article key={id} className="rounded-xl border p-4">
              <p className="text-xs font-bold text-sea">
                {formatShort(date)} ·{" "}
                {p.hours
                  ? `${fmtTime(p.hours[0] * 60)} – ${fmtTime(p.hours[1] * 60)} ET`
                  : "City permit · verify hours"}
              </p>
              <h3 className="mt-1 text-lg font-semibold">{p.name}</h3>
              <p className="my-1 text-sm text-muted-foreground">{p.address}</p>
              <div className="flex flex-wrap gap-4 text-xs font-bold text-primary underline">
                <a href={p.source} target="_blank" rel="noreferrer">
                  {p.hours ? "Event details" : "Permit source"}
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Directions
                </a>
              </div>
              {today && (
                <p className="mt-3 flex items-center gap-2 text-sm font-bold">
                  <Clock className="size-4" />
                  {!active
                    ? "Outside event hours"
                    : waits.isLoading
                      ? "Checking waits…"
                      : waits.isError
                        ? "Wait reports unavailable"
                        : waitLabel(waits.data?.[id], now)}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {date >= ny.date && (!today || !p.hours || ny.hour < p.hours[1]) && (
                  <button
                    className={pillButton({ size: "sm" })}
                    onClick={() => setAdding(adding === id ? null : id)}
                  >
                    {adding === id ? "Cancel" : onAdd ? "Add to trip" : "Save pop-up"}
                  </button>
                )}
                {active && (
                  <button
                    className={pillButton({ variant: "outline", size: "sm" })}
                    onClick={() => setReporting(reporting === id ? null : id)}
                  >
                    {reporting === id ? "Cancel report" : "Report wait"}
                  </button>
                )}
              </div>
              {reporting === id && active && (
                <form
                  className="mt-3 space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    report.mutate({
                      id,
                      minutes: Number(new FormData(e.currentTarget).get("minutes")),
                    });
                  }}
                >
                  <label className="block text-sm">
                    Your current wait in minutes (0 for no line)
                    <input
                      className={inputCls}
                      type="number"
                      name="minutes"
                      required
                      min={0}
                      max={360}
                      step={1}
                    />
                  </label>
                  <button disabled={report.isPending} className={pillButton({ size: "sm" })}>
                    Share with travelers
                  </button>
                </form>
              )}
              {adding === id && (
                <AddByAddress
                  key={id}
                  query={p.name}
                  city={city}
                  initialAddress={p.address}
                  initialCategory="Shopping"
                  busy={!!busy}
                  action={onAdd ? "Add to trip" : "Save to bucket list"}
                  onChoose={(v) => void add(p, v)}
                />
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
