import { HiddenGemList } from "@/components/app/HiddenGemList";
import { FilmingBoard } from "@/components/app/FilmingBoard";
import { PopupBoard } from "@/components/app/PopupBoard";
import { matchesPlace } from "@/services/place-search";
import { VenueResults } from "@/components/app/VenueResults";
import { useVenues } from "@/lib/use-venues";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Gem, Globe2, Heart, Loader2, MapPin, Search } from "lucide-react";
import { useCitySearch, useOpenCity, useRegistry } from "@/lib/hooks";
import { DestinationCard, PlaceRow, SaveHeart } from "@/components/app/cards";
import { Chip, Page, SectionHeading, pillButton, inputCls } from "@/components/app/ui";
import { allCities, getCity } from "@/data/registry";
import { FutureTrips } from "@/components/app/FutureTrips";
import { useApp } from "@/lib/store";
import type { Interest } from "@/lib/types";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/explore")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { q?: string; address?: string; category?: string; popups?: boolean } => ({
    ...(s["popups"] === true || s["popups"] === "true" ? { popups: true } : {}),
    ...(typeof s["q"] === "string" ? { q: s["q"].slice(0, 120) } : {}),
    ...(typeof s["address"] === "string" ? { address: s["address"].slice(0, 200) } : {}),
    ...(typeof s["category"] === "string" ? { category: s["category"] } : {}),
  }),
  head: () => seo("Explore", "Discover destinations, hidden gems and famous filming locations."),
  component: Explore,
});

const CATS: Interest[] = [
  "Nature",
  "Food",
  "Adventure",
  "History",
  "Art",
  "Beaches",
  "Shopping",
  "Nightlife",
];

function Explore() {
  const initial = Route.useSearch();
  const [q, setQ] = useState(initial.q ?? "");
  const [cat, setCat] = useState<Interest | null>(null);
  useEffect(() => setQ(initial.q ?? ""), [initial.q]);
  const query = q.trim().toLowerCase();
  const app = useApp();
  useRegistry();
  const navigate = useNavigate();
  const world = useCitySearch(q);
  const search = useVenues(q);
  const venues =
    cat === "Shopping"
      ? { ...search, hits: search.hits.filter((v) => v.category === "Shopping") }
      : search;
  const { open, busy } = useOpenCity();
  const cities = allCities();
  const places = Object.values(app.state.places);
  const filteredCities = cities.filter(
    (c) =>
      (!cat || c.tags.includes(cat)) &&
      (!query || `${c.name} ${c.country} ${c.region}`.toLowerCase().includes(query)),
  );
  const filteredPlaces = query
    ? places
        .filter(
          (p) =>
            !venues.hits.some((v) => v.id === p.id) &&
            (cat !== "Shopping" || p.category === "Shopping") &&
            matchesPlace(p, q),
        )
        .slice(0, 8)
    : [];
  const worldResults = (world.data ?? []).filter(
    (g) =>
      !cities.some((c) => c.name.toLowerCase() === g.name.toLowerCase() && c.country === g.country),
  );
  const gems = places.filter((p) => p.tags.includes("Hidden gems"));

  return (
    <Page wide>
      <div className="rounded-[2rem] bg-sea-strong p-6 text-white sm:p-8">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Explore the world</h1>
        <p className="mt-2 text-sm text-white/85">
          Find destinations, hidden gems, places to eat and things to do.
        </p>
        <div className="relative mt-5 max-w-3xl text-foreground">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search cities, stores, cafés and landmarks…"
            aria-label="Search destinations"
            className={`${inputCls} pl-12`}
          />
        </div>
      </div>
      {!query && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-bold text-muted-foreground">Start with a city:</span>
          {["Paris", "Kyoto", "New York", "Barcelona", "Singapore", "Rome"].map((city) => (
            <button
              key={city}
              onClick={() => {
                setQ(city);
                setCat(null);
              }}
              className="rounded-full border bg-card px-3 py-2 text-xs font-bold hover:border-primary hover:text-primary"
            >
              {city}
            </button>
          ))}
        </div>
      )}
      <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1">
        <Chip selected={!cat} onClick={() => setCat(null)}>
          All
        </Chip>
        {CATS.map((c) => (
          <Chip key={c} selected={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {c}
          </Chip>
        ))}
      </div>

      {(initial.popups || /^(?:nyc |new york )?pop[ -]?ups?$/.test(query)) && (
        <PopupBoard key={query} initialOpen />
      )}
      <VenueResults
        search={venues}
        initialAddress={q === initial.q ? initial.address : undefined}
        initialCategory={initial.category}
      />
      {query.length === 1 && (
        <p role="status" className="mt-4 text-sm">
          Type at least 2 characters to search worldwide.
        </p>
      )}
      {query.length >= 2 && !world.isFetching && world.isError && (
        <p role="alert" className="mt-4 text-sm">
          City search is unavailable.{" "}
          <button className="font-bold text-primary underline" onClick={world.retry}>
            Try again
          </button>
        </p>
      )}
      {query.length >= 2 &&
        !world.isFetching &&
        !world.isError &&
        !venues.loading &&
        !venues.failed &&
        !venues.hits.length &&
        !worldResults.length &&
        !filteredCities.length &&
        !filteredPlaces.length && (
          <p role="status" className="mt-4 text-sm">
            No matches for “{q}”. Try a different spelling or include the city
            {cat ? " or clear the category filter" : ""}.
          </p>
        )}
      {query.length >= 2 && (world.isFetching || worldResults.length > 0) && (
        <section className="mt-6">
          <SectionHeading title="Anywhere in the world" icon={<Globe2 className="h-5 w-5" />} />
          {world.isFetching && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching the globe…
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {worldResults.map((g) => (
              <button
                key={g.geoId}
                disabled={busy !== null}
                onClick={async () => {
                  const cid = await open(g).catch(() => null);
                  if (!cid) {
                    toast.error("Couldn’t load this city. Select it again to retry.");
                    return;
                  }
                  void navigate({ to: "/destination/$id", params: { id: cid } });
                }}
                className="tap flex items-center gap-3 rounded-3xl bg-card p-3 text-left shadow-soft"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-sea-soft text-sea-strong">
                  {busy === g.geoId ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <MapPin className="h-5 w-5" />
                  )}
                </span>
                <span className="flex-1">
                  <span className="block font-bold">{g.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {[g.region, g.country].filter(Boolean).join(", ")}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {filteredPlaces.length > 0 && (
        <section className="mt-6">
          <SectionHeading title="Places" />
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredPlaces.map((p) => (
              <PlaceRow
                key={p.id}
                place={p}
                badge={<span>{getCity(p.cityId)?.name}</span>}
                right={
                  <SaveHeart
                    refId={p.id}
                    kind={p.category === "Food" ? "restaurant" : "attraction"}
                    className="bg-secondary"
                  />
                }
              />
            ))}
          </div>
        </section>
      )}

      {!query && (
        <FutureTrips
          focus={cat}
          title={cat ? `${cat} getaways` : "Ideas for you"}
          subtitle={
            cat
              ? `Places that shine for ${cat.toLowerCase()}`
              : "Picked from your interests and past trips"
          }
        />
      )}

      {filteredCities.length > 0 && (
        <section className="mt-8">
          <SectionHeading
            title={query ? "Matching destinations" : "Recently explored"}
            action={
              <Link
                to="/bucket-list"
                className="flex items-center gap-1 text-sm font-bold text-primary-strong"
              >
                <Heart className="h-4 w-4" />
                Bucket list
              </Link>
            }
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCities.map((c) => (
              <div key={c.id} className="space-y-2">
                <DestinationCard city={c} wide />
                <Link
                  to="/create-trip"
                  search={{ city: c.id }}
                  className={pillButton({ variant: "soft", size: "sm", className: "w-full" })}
                >
                  Plan a Trip Here
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {!query && !cat && (
        <section className="mt-8">
          <SectionHeading title="More ways to explore" />
          {!initial.popups && <PopupBoard />}
          <FilmingBoard />
        </section>
      )}
      {!query && gems.length > 0 && (
        <section className="mt-10">
          <SectionHeading
            title="Hidden gems"
            icon={<Gem className="h-5 w-5" />}
            subtitle="Quieter spots from cities you've explored"
          />
          <HiddenGemList places={gems.slice(0, 6)} />
          {gems.length > 6 && (
            <div className="mt-4 flex justify-center">
              <Link
                to="/explore/hidden-gems"
                className={pillButton({ variant: "outline", size: "sm" })}
              >
                View more <ArrowRight className="size-4" />
              </Link>
            </div>
          )}
        </section>
      )}
    </Page>
  );
}
