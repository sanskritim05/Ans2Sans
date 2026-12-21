import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import {
  CakeSlice,
  Coffee,
  Cookie,
  Heart,
  LocateFixed,
  MapPin,
  Martini,
  Navigation,
  Utensils,
} from "lucide-react";
import { Chip, ChipGroup, Page, inputCls, pillButton } from "@/components/app/ui";
import { useCitySearch } from "@/lib/hooks";
import { useVenueChoice } from "@/lib/use-venue-choice";
import { getCity } from "@/data/registry";
import { distanceKm } from "@/lib/itinerary";
import { fmtMiles } from "@/lib/units";
import { seo } from "@/lib/seo";
import {
  cravings,
  describeFood,
  foodMatches,
  mapFood,
  vibes,
  type Center,
  type Craving,
  type Vibe,
} from "@/services/food";
import { asPlace, nearbyNYC, type Venue } from "@/services/place-search";

export const Route = createFileRoute("/food")({
  head: () => seo("Food nearby", "Discover nearby cafés, meals, drinks and desserts."),
  component: Food,
});

const icons = { Drinks: Martini, Coffee, Snack: Cookie, Meal: Utensils, Dessert: CakeSlice };

function Food() {
  const { app, choose, busy } = useVenueChoice();
  const [center, setCenter] = useState<Center | null>(null);
  const [query, setQuery] = useState("");
  const cities = useCitySearch(query);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  const [choice, setChoice] = useState<Craving | null>(null);
  const [wanted, setWanted] = useState<Vibe[]>([]);
  const [radius, setRadius] = useState(1);
  const [limit, setLimit] = useState(8);
  const destinations = [...new Set(app.state.trips.map((t) => t.cityId))].flatMap(
    (id) => getCity(id) ?? [],
  );
  function select(location: Center | null) {
    request.current++;
    setCenter(location);
    setQuery("");
    setLocating(false);
    setError("");
    setLimit(8);
  }
  function locate() {
    const ticket = ++request.current;
    const failed = () => {
      if (ticket !== request.current) return;
      setLocating(false);
      setError("We couldn’t get your location. Search for a city or choose a trip below.");
    };
    if (!navigator.geolocation) return failed();
    setError("");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (ticket !== request.current) return;
        select({
          lat: Number(coords.latitude.toFixed(3)),
          lng: Number(coords.longitude.toFixed(3)),
          city: "",
        });
      },
      failed,
      { timeout: 10000, maximumAge: 60000 },
    );
  }
  const inNYC = !!center && distanceKm(center, { lat: 40.71427, lng: -74.00597 }) < 45;
  const options = { staleTime: 600000, gcTime: 600000, retry: false, refetchOnWindowFocus: false };
  const osm = useQuery({
    ...options,
    queryKey: ["food-map", center, radius],
    enabled: !!center,
    queryFn: ({ signal }) => mapFood(center!, signal, radius),
  });
  const nyc = useQuery({
    ...options,
    queryKey: ["food-nyc", center, radius],
    enabled: inNYC,
    queryFn: async ({ signal }) =>
      (await nearbyNYC(center!.lat, center!.lng, signal, radius)).map((v) => describeFood(v)),
  });
  const backup = useQuery({
    ...options,
    queryKey: ["food-tiles", center],
    enabled: !!center && osm.isError && (!inNYC || nyc.isError || nyc.data?.length === 0),
    queryFn: async ({ signal }) =>
      (await import("@/services/food-tiles")).tileFood(center!, signal),
  });
  const results = useMemo(
    () =>
      center
        ? foodMatches(
            [...(osm.data ?? backup.data ?? []), ...(inNYC ? (nyc.data ?? []) : [])],
            center,
            choice,
            wanted,
            radius,
          )
        : [],
    [osm.data, backup.data, nyc.data, inNYC, center, choice, wanted, radius],
  );
  const loading = osm.isFetching || nyc.isFetching || backup.isFetching;
  const failed = osm.isError && !results.length;
  function save(v: Venue) {
    if (app.isSaved(v.id)) {
      app.toggleSave(v.id, "restaurant");
      return;
    }
    if (v.city) {
      void choose(v, true);
      return;
    }
    const nearby = destinations
      .filter((c) => distanceKm(c, v) < 15)
      .sort((a, b) => distanceKm(a, v) - distanceKm(b, v))[0];
    app.savePlaces([app.state.places[v.id] ?? asPlace(v, nearby?.id ?? "")]);
    app.toggleSave(v.id, "restaurant");
  }
  return (
    <Page wide>
      <h1 className="text-4xl font-semibold tracking-tight">Food nearby</h1>
      <p className="font-script text-xl text-muted-foreground">Where should we eat?</p>
      <section className="mt-5 space-y-5 rounded-3xl bg-card p-4 shadow-soft sm:p-6">
        <fieldset>
          <legend className="mb-3 text-lg font-bold">What are you craving?</legend>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
            {cravings.map((item) => {
              const Icon = icons[item];
              return (
                <button
                  key={item}
                  aria-pressed={choice === item}
                  onClick={() => {
                    setChoice(choice === item ? null : item);
                    setLimit(8);
                  }}
                  className="tap flex flex-col items-center gap-2 rounded-2xl bg-secondary py-4 text-[11px] font-bold hover:bg-primary-soft aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:text-sm"
                >
                  <Icon className="size-6" strokeWidth={1.7} />
                  {item}
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-lg font-bold">What’s the vibe?</legend>
          <div className="flex flex-wrap gap-2">
            <Chip
              selected={!wanted.length}
              onClick={() => {
                setWanted([]);
                setLimit(8);
              }}
            >
              Any vibe
            </Chip>
            <ChipGroup
              options={vibes}
              value={wanted}
              onChange={(v) => {
                setWanted(v);
                setLimit(8);
              }}
            />
          </div>
        </fieldset>
        {center ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <button
              onClick={() => select(null)}
              className="flex items-center gap-2 text-sm font-bold text-primary-strong"
            >
              <MapPin className="size-4" />
              {center.city ? center.city + " center" : "My location"} ·{" "}
              <span className="underline">Change</span>
            </button>
            <select
              aria-label="Search radius"
              className="rounded-full bg-secondary px-4 py-2 text-sm font-bold"
              value={radius}
              onChange={(e) => {
                setRadius(+e.target.value);
                setLimit(8);
              }}
            >
              {[0.5, 1, 2].map((r) => (
                <option key={r} value={r}>
                  Within {r} mi
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="space-y-3 border-t pt-4">
            <h2 className="text-lg font-bold">Where should we look?</h2>
            <div className="flex flex-wrap items-center gap-3">
              <button className={pillButton()} onClick={locate} disabled={locating}>
                <LocateFixed className="size-4" />
                {locating ? "Locating…" : "Use my location"}
              </button>
              <input
                className={inputCls + " min-w-0 flex-1 basis-52"}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  request.current++;
                  setLocating(false);
                  setError("");
                }}
                aria-label="Search for a city"
                placeholder="Or search for a city"
              />
            </div>
            {error && (
              <p role="alert" className="text-sm">
                {error}
              </p>
            )}
            {query.trim().length >= 2 ? (
              <div className="divide-y">
                {cities.isFetching ? (
                  <p role="status">Finding cities…</p>
                ) : cities.isError ? (
                  <button onClick={cities.retry}>Retry city search</button>
                ) : !cities.data?.length ? (
                  <p>No cities found. Try another spelling.</p>
                ) : (
                  cities.data.map((c) => (
                    <button
                      key={c.geoId}
                      className="block w-full py-3 text-left text-sm hover:text-primary-strong"
                      onClick={() => select({ city: c.name, lat: c.lat, lng: c.lng })}
                    >
                      {[c.name, c.region, c.country].filter(Boolean).join(", ")}
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {destinations.slice(0, 5).map((c) => (
                  <Chip
                    key={c.id}
                    selected={false}
                    onClick={() => select({ city: c.name, lat: c.lat, lng: c.lng })}
                  >
                    {c.name}
                  </Chip>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Nearby searches share an approximate point with map providers. Your current location
              isn’t saved to your profile.
            </p>
          </div>
        )}
      </section>
      {center && (
        <section className="mt-6" aria-label="Nearby suggestions">
          <h2 className="text-2xl font-semibold">{choice ? choice + " picks" : "Places nearby"}</h2>
          <div role="status" className="my-2 text-sm text-muted-foreground">
            {loading && !results.length
              ? "Finding nearby places…"
              : results.length
                ? wanted.length
                  ? results[0]!.matches.length
                    ? "Best vibe matches first. Vibes are estimates based on listings."
                    : "No listed vibe matches. Showing the closest options instead."
                  : "Closest first · Straight-line distances"
                : failed
                  ? "Some listings couldn’t load. Try again or check Maps."
                  : "No matches here. Try a larger radius or another craving."}
            {failed && !loading && (
              <button
                className="ml-2 font-bold underline"
                onClick={() => {
                  if (osm.isError) void osm.refetch();
                  if (backup.isError) void backup.refetch();
                  if (inNYC && nyc.isError) void nyc.refetch();
                }}
              >
                Retry listings
              </button>
            )}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {results.slice(0, limit).map(({ venue: v, km, matches }) => (
              <li key={v.id} className="flex flex-col rounded-3xl bg-card p-5 shadow-soft">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-sea-strong">
                      {fmtMiles(km)} · {v.kind}
                    </p>
                    <h3 className="mt-1 text-xl font-semibold">{v.name}</h3>
                  </div>
                  <button
                    className={pillButton({ variant: "soft", size: "icon" }) + " shrink-0"}
                    disabled={!!busy}
                    onClick={() => save(v)}
                    aria-pressed={app.isSaved(v.id)}
                    aria-label={`${app.isSaved(v.id) ? "Unsave" : "Save"} ${v.name}`}
                  >
                    <Heart className={"size-5 " + (app.isSaved(v.id) ? "fill-current" : "")} />
                  </button>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{v.address}</p>
                <div className="my-2 flex flex-wrap gap-1">
                  {matches.map((m) => (
                    <span key={m} className="rounded-full bg-butter px-2 py-1 text-xs font-bold">
                      {m}
                    </span>
                  ))}
                </div>
                <a
                  className={pillButton({ variant: "outline", size: "sm" }) + " mt-auto self-start"}
                  href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Navigation className="size-4" />
                  Directions
                </a>
              </li>
            ))}
          </ul>
          {results.length > limit && (
            <button
              className={pillButton({ variant: "soft" }) + " mt-4"}
              onClick={() => setLimit(limit + 8)}
            >
              Show more places
            </button>
          )}
          <div className="mt-5 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground">
            <p>
              <a className="underline" href="https://www.openstreetmap.org/copyright">
                © OpenStreetMap contributors
              </a>
              {backup.data && !osm.data && (
                <>
                  {" "}
                  ·{" "}
                  <a className="underline" href="https://openfreemap.org/">
                    OpenFreeMap
                  </a>{" "}
                  ·{" "}
                  <a className="underline" href="https://openmaptiles.org/">
                    © OpenMapTiles
                  </a>{" "}
                  · Partial area coverage
                </>
              )}
              {inNYC && (
                <>
                  {" "}
                  ·{" "}
                  <a className="underline" href="https://data.cityofnewyork.us/d/43nn-pn8j">
                    NYC Open Data
                  </a>
                </>
              )}
            </p>
            <a
              className="font-bold underline"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps/search/${encodeURIComponent(choice === "Meal" || !choice ? "restaurants" : choice === "Drinks" ? "bars" : choice)}/@${center.lat},${center.lng},15z`}
            >
              Search this area in Google Maps
            </a>
          </div>
        </section>
      )}
    </Page>
  );
}
