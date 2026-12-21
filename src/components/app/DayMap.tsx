import { fmtMiles } from "@/lib/units";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Expand, Map as MapIcon, Navigation } from "lucide-react";
import { dayStops } from "@/lib/day-stops";
import { fmtTime, fmtDuration } from "@/lib/dates";
import { useRoute } from "@/lib/hooks";
import type { Day, Mode } from "@/lib/types";
import { routeService } from "@/services";
import { MapView } from "./MapView";
import { modeIcon, modeLabel } from "./Timeline";
import { Chip, pillButton, inputCls } from "./ui";

type Props = { day: Day; index: number; tripId: string; transport: Mode };

export function DayMap(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mb-3 overflow-hidden rounded-2xl border bg-card shadow-soft">
      <button
        type="button"
        className="flex w-full items-center gap-3 p-4 text-left font-bold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MapIcon className="size-5 text-primary" />
        <span className="flex-1">Day {props.index + 1} map &amp; directions</span>
        <ChevronDown className={open ? "size-5 rotate-180" : "size-5"} />
      </button>
      {open && <DayRoute key={props.day.date} {...props} />}
    </section>
  );
}

function DayRoute({ day, index, tripId, transport }: Props) {
  const [mode, setMode] = useState(transport);
  const [selected, setSelected] = useState<string | null>(null);
  const stops = dayStops(day);
  const { data, isFetching } = useRoute(
    stops.map((s) => s.place),
    mode,
  );
  const target =
    stops.find((s) => s.place.id === selected) ??
    stops.find((s) => s.status === "pending") ??
    stops[0];
  if (!target)
    return (
      <p className="px-4 pb-4 text-sm text-muted-foreground">
        Add a place to this day to see its route. Breaks without an address and skipped stops stay
        off the map.
      </p>
    );
  const estimated = mode === "transit" || data?.source === "estimate";
  return (
    <div className="space-y-3 px-3 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(["walk", "transit", "drive"] as const).map((m) => {
            const Icon = modeIcon[m];
            return (
              <Chip key={m} selected={mode === m} onClick={() => setMode(m)}>
                <span className="flex items-center gap-1 capitalize">
                  <Icon className="size-4" />
                  {modeLabel[m]}
                </span>
              </Chip>
            );
          })}
        </div>
        <Link
          to="/trip/$id/map"
          params={{ id: tripId }}
          search={{ day: index, mode, ...(selected ? { stop: target.place.id } : {}) }}
          className="flex items-center gap-1 p-2 text-sm font-bold text-primary"
        >
          <Expand className="size-4" />
          Full map
        </Link>
      </div>
      <MapView
        className="h-[36vh] min-h-64 max-h-96"
        stops={stops}
        route={estimated ? null : (data?.coords ?? null)}
        selectedId={target.place.id}
        onSelect={setSelected}
      />
      <p className="text-xs text-muted-foreground" role="status">
        {stops.length} {stops.length === 1 ? "stop" : "stops"}
        {isFetching
          ? " · Loading route…"
          : data?.legs.length
            ? ` · ${fmtDuration(data.legs.reduce((sum, l) => sum + l.minutes, 0))} between stops · ${fmtMiles(data.legs.reduce((sum, l) => sum + l.km, 0))}${estimated ? " (estimated, dashed line)" : ""}`
            : ""}{" "}
        · Tap a pin or choose a destination.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Navigation destination"
          className={inputCls + " min-w-0 flex-1 basis-56"}
          value={target.place.id}
          onChange={(e) => setSelected(e.target.value)}
        >
          {stops.map((s) => (
            <option key={s.act.id} value={s.place.id}>
              {s.n}. {s.place.name} · Arrive {fmtTime(s.act.start)}
              {s.status === "done" ? " · Visited" : ""}
            </option>
          ))}
        </select>
        <a
          className={pillButton({ className: "w-full sm:w-auto" })}
          aria-label={`Navigate to ${target.place.name} in Google Maps`}
          href={routeService.directionsUrl(target.place, mode)}
          target="_blank"
          rel="noreferrer"
        >
          <Navigation className="size-4" />
          Navigate in Google Maps
        </a>
      </div>
    </div>
  );
}
