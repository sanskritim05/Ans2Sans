import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Clapperboard, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { allCities, getCity, getPlace } from "@/data/registry";
import { formatShort } from "@/lib/dates";
import { useOpenCity } from "@/lib/hooks";
import { distanceKm } from "@/lib/itinerary";
import { useApp } from "@/lib/store";
import { tripPhase } from "@/lib/trip-status";
import type { Place, Trip } from "@/lib/types";
import { searchCities } from "@/services/geo";
import { normalizeName } from "@/services/place-search";
import { findFilmingLocations } from "@/services/live";
import {
  addFilmSpot,
  featuredLocations,
  featuredShows,
  filmMatch,
  nearFilmCity,
  scheduledFilmDay,
} from "@/services/filming";
import { FilmCard } from "./cards";
import { Modal, inputCls, pillButton } from "./ui";

type Context = { trip?: Trip; dayIndex?: number; onAdd?: (p: Place) => void };

export function FilmingBoard(props: Context) {
  const [show, setShow] = useState(false);
  return (
    <section className="my-4 rounded-2xl border bg-card shadow-soft">
      <button
        type="button"
        aria-expanded={show}
        onClick={() => setShow(!show)}
        className="flex w-full items-center gap-3 rounded-2xl bg-lilac p-4 text-left"
      >
        <Clapperboard className="size-6 shrink-0" />
        <span className="flex-1">
          <span className="block font-display text-xl font-semibold">
            Movie &amp; TV filming locations
          </span>
          <span className="text-sm">Find a scene and add the real place to your trip.</span>
        </span>
        <span className="text-sm font-bold">{show ? "Hide" : "Browse"}</span>
      </button>
      {show && (
        <div className="p-4">
          <FilmingSearch {...props} />
        </div>
      )}
    </section>
  );
}

const pendingCity = (p: Place) =>
  p.cityId.startsWith("pending:") ? p.cityId.slice(8).split("|") : null;
const cityName = (p: Place) => pendingCity(p)?.[0] ?? getCity(p.cityId)?.name ?? "";
const matchesTrip = (p: Place, trip: Trip) => {
  const city = getCity(trip.cityId);
  return !!city && nearFilmCity(p, city);
};

export function FilmingSearch({ trip, dayIndex, onAdd }: Context) {
  const app = useApp();
  const navigate = useNavigate();
  const { open } = useOpenCity();
  const city = getCity(trip?.cityId);
  const [input, setInput] = useState("");
  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState<Place | null>(null);
  const [busy, setBusy] = useState(false);
  const query = normalizeName(title);
  const saved = Object.values(app.state.places).filter((p) => p.film);
  const live = useQuery({
    queryKey: ["filming", query, city?.id],
    enabled: !!app.ai && !!query,
    queryFn: async () => {
      const result = await findFilmingLocations(
        title,
        city ? `${city.name}, ${city.country}` : undefined,
      );
      if (!result) throw new Error("Search unavailable");
      return result;
    },
    staleTime: 3600000,
    retry: false,
  });
  const results: Place[] = [];
  for (const p of [
    ...saved.filter((p) => !query || normalizeName(p.film!.title).includes(query)),
    ...featuredLocations(title),
    ...(live.data?.places ?? []),
  ]) {
    if (city && !nearFilmCity(p, city)) continue;
    if (
      !results.some(
        (other) =>
          filmMatch(p, other) && normalizeName(p.film!.title) === normalizeName(other.film!.title),
      )
    )
      results.push(p);
  }
  const search = (name: string) => {
    setInput(name);
    setTitle(name.trim());
  };
  const eligible = adding
    ? app.state.trips.filter((t) => matchesTrip(adding, t) && tripPhase(t, app.today) !== "past")
    : [];
  const resolveCity = async (p: Place) => {
    const name = cityName(p);
    const known =
      getCity(p.cityId) ??
      allCities()
        .filter((c) => nearFilmCity(p, c))
        .sort(
          (a, b) =>
            Number(b.name === name) - Number(a.name === name) ||
            distanceKm(a, p) - distanceKm(b, p),
        )[0];
    if (known) return known.id;
    const hit = (await searchCities(name))
      .filter((c) => distanceKm(c, p) < 50)
      .sort((a, b) => distanceKm(a, p) - distanceKm(b, p))[0];
    if (!hit) throw new Error("City unavailable");
    return open(hit);
  };
  const saveOrPlan = async (places: Place[], save = false) => {
    setBusy(true);
    try {
      const p = places[0]!;
      const cityId = await resolveCity(p);
      app.savePlaces(places.map((item) => ({ ...item, cityId })));
      if (save) {
        if (!app.isSaved(p.id)) app.toggleSave(p.id, "attraction");
        toast.success("Saved to bucket list");
        setAdding(null);
      } else
        void navigate({
          to: "/create-trip",
          search: {
            city: cityId,
            places: places.map((x) => x.id).join(","),
            name: `${p.film!.title} in ${cityName(p)}`,
            theme: "film",
          },
        });
    } catch {
      toast.error("Couldn’t load this destination. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const alreadyAdded = (t: Trip, p: Place) =>
    scheduledFilmDay(t, p) >= 0 ||
    ((!t.days.length || (t.id === trip?.id && dayIndex === undefined)) &&
      t.places.some((x) => {
        const other = getPlace(x.placeId);
        return x.placeId === p.id || (!!other && filmMatch(p, other));
      }));
  const add = (p: Place, t: Trip, i?: number) => {
    if (alreadyAdded(t, p)) return;
    const spot = { ...p, cityId: t.cityId };
    if (t.id === trip?.id && onAdd) {
      onAdd(spot);
      setAdding(null);
      return;
    }
    const date = i === undefined ? undefined : t.days[i]?.date;
    const result = addFilmSpot(t, spot, date);
    app.savePlaces([spot]);
    app.updateTrip(t.id, (tr) => addFilmSpot(tr, spot, date));
    setAdding(null);
    if (date && scheduledFilmDay(result, spot) < 0) {
      toast.info("No open slot. Saved under Not in the plan.");
      return;
    }
    toast.success(
      i === undefined ? `Added ${p.name} to must-visits` : `Added ${p.name} to Day ${i + 1}`,
    );
  };
  const themes = new Map<string, Place[]>();
  if (query && !trip)
    for (const p of results) {
      const key = `${p.film!.title} in ${cityName(p)}`;
      const group = themes.get(key) ?? [];
      group.push(p);
      themes.set(key, group);
    }
  return (
    <>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(input);
          if (query === normalizeName(input) && app.ai && live.isError) void live.refetch();
        }}
      >
        <input
          type="search"
          maxLength={120}
          className={inputCls + " min-w-0 flex-1"}
          aria-label="Search movies and shows"
          placeholder="Enter a show or movie title"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (e.target.value.trim() !== title) setTitle("");
          }}
        />
        <button
          type="submit"
          className={pillButton({ size: "sm" })}
          disabled={!normalizeName(input)}
        >
          <Search className="size-4" />
          Find
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          ...new Set([
            ...featuredShows(city),
            ...saved.filter((p) => !city || nearFilmCity(p, city)).map((p) => p.film!.title),
          ]),
        ]
          .slice(0, 6)
          .map((name) => (
            <button
              key={name}
              className={pillButton({ size: "xs", variant: "outline" })}
              onClick={() => search(name)}
            >
              {name}
            </button>
          ))}
      </div>
      {city && (
        <p className="mt-2 text-xs text-muted-foreground">
          Showing locations near {city.name}.{" "}
          <Link to="/explore/filming" className="underline">
            Search worldwide
          </Link>
        </p>
      )}
      {live.isFetching && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" />
          Looking for filming locations…
        </p>
      )}
      {query && !live.isFetching && !results.length && (
        <p role="status" className="mt-3 text-sm">
          No matching locations for “{title}”{city ? ` near ${city.name}` : ""}. Try another title.
        </p>
      )}
      {query && (live.isError || !app.ai) && (
        <p className="mt-2 text-xs text-muted-foreground">
          Live search is unavailable. Showing saved and featured locations only.{" "}
          {live.isError && (
            <button className="underline" onClick={() => void live.refetch()}>
              Retry
            </button>
          )}
        </p>
      )}
      {!!results.length && (
        <>
          <h3 className="mt-4 text-lg font-semibold">
            {query ? live.data?.title || title : "Your saved spots"}
          </h3>
          {results.some((p) => p.source === "ai") && (
            <p className="text-xs text-muted-foreground">
              AI suggestions can be inaccurate. Check the location and public access before
              visiting.
            </p>
          )}
          <div className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
            {results.map((p) => (
              <FilmCard
                key={p.id}
                place={p}
                cityLabel={cityName(p)}
                onAdd={() => (trip ? add(p, trip, dayIndex) : setAdding(p))}
                added={!!trip && alreadyAdded(trip, p)}
                action={
                  !trip
                    ? "Add to trip"
                    : dayIndex === undefined
                      ? "Add to must-visits"
                      : `Add to Day ${dayIndex + 1}`
                }
              />
            ))}
          </div>
          {[...themes]
            .filter(([, items]) => items.length > 1)
            .map(([name, items]) => (
              <button
                key={name}
                disabled={busy}
                className={pillButton({ variant: "soft", size: "sm", className: "mt-3" })}
                onClick={() => void saveOrPlan(items)}
              >
                Plan a trip · {name}
              </button>
            ))}
        </>
      )}
      {adding && (
        <Modal open title={`Add ${adding.name}`} onClose={() => setAdding(null)}>
          <div className="space-y-4">
            {eligible.map((t) => (
              <section key={t.id}>
                <h3 className="mb-2 font-bold">{t.name || getCity(t.cityId)?.name}</h3>
                {alreadyAdded(t, adding) ? (
                  <p className="text-sm">
                    Already added
                    {scheduledFilmDay(t, adding) >= 0
                      ? ` to Day ${scheduledFilmDay(t, adding) + 1}`
                      : ""}
                  </p>
                ) : t.days.length ? (
                  <div className="flex flex-wrap gap-2">
                    {t.days.map((d, i) => (
                      <button
                        key={d.date}
                        className={pillButton({ size: "sm" })}
                        onClick={() => add(adding, t, i)}
                      >
                        Day {i + 1} · {formatShort(d.date)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button className={pillButton({ size: "sm" })} onClick={() => add(adding, t)}>
                    Add to must-visits
                  </button>
                )}
              </section>
            ))}
            {!eligible.length && (
              <p className="text-sm">No upcoming trips near {cityName(adding)}.</p>
            )}
            <div className="grid gap-2">
              <button
                className={pillButton({ variant: "outline" })}
                disabled={busy || app.isSaved(adding.id)}
                onClick={() => void saveOrPlan([adding], true)}
              >
                {app.isSaved(adding.id) ? "Saved to bucket list" : "Save to bucket list"}
              </button>
              <button
                className={pillButton()}
                disabled={busy}
                onClick={() => void saveOrPlan([adding])}
              >
                {busy ? "Loading…" : `Start a trip to ${cityName(adding)}`}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
