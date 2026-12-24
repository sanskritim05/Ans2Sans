import { TRIP_PLANNING_STEPS } from "@/lib/trip-status";
import { FilmingBoard } from "@/components/app/FilmingBoard";
import { PopupBoard } from "@/components/app/PopupBoard";
import { toast } from "sonner";
import { AddByAddress } from "@/components/app/AddByAddress";
import { VenueStatus } from "@/components/app/VenueResults";
import { useVenues } from "@/lib/use-venues";
import { asPlace, normalizeName, matchesPlace, nearNYC, placeQuery } from "@/services/place-search";
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Gem, Heart, Loader2, Plus, Search, Star, X } from "lucide-react";
import { PlaceRow, PriorityStar } from "@/components/app/cards";
import {
  Chip,
  Page,
  PageHeader,
  SectionHeading,
  Steps,
  Tag,
  inputCls,
  pillButton,
} from "@/components/app/ui";
import { getCity, getPlace } from "@/data/registry";
import { seasonalHighlights, guideMentions } from "@/lib/trip-highlights";
import { recommend } from "@/lib/recommend";
import { useCityPlaces } from "@/lib/hooks";
import { distinctPlaces } from "@/lib/place-identity";
import { placeFitsTripDates, trendFitsTrip } from "@/lib/web-trends";
import { useApp } from "@/lib/store";
import type { Category, Place } from "@/lib/types";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/trip/$id/must-visit")({
  head: () => seo("Must-visit places", "Add the places you already know you want to see."),
  component: MustVisit,
});

const FILTERS: { k: string; label: string; match: (p: Place) => boolean }[] = [
  {
    k: "sights",
    label: "Landmarks",
    match: (p) => p.category === "Landmark" || p.category === "Neighborhood",
  },
  { k: "stores", label: "Stores", match: (p) => p.category === "Shopping" },
  { k: "food", label: "Food & drink", match: (p) => p.category === "Food" },
  { k: "culture", label: "Museums", match: (p) => p.category === "Museum" },
  {
    k: "outdoors",
    label: "Outdoors",
    match: (p) => (["Nature", "Beach", "Adventure"] as Category[]).includes(p.category),
  },
  {
    k: "fun",
    label: "Activities",
    match: (p) =>
      p.category === "Entertainment" || p.category === "Shopping" || p.category === "Adventure",
  },
  { k: "gems", label: "Hidden gems", match: (p) => p.tags.includes("Hidden gems") },
];

function MustVisit() {
  const { id } = Route.useParams();
  const { getTrip, updateTrip, state, savePlaces } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(8);
  const [filter, setFilter] = useState("all");
  const trip = getTrip(id);
  const city = getCity(trip?.cityId);
  const {
    places: all,
    loading,
    checkingTrends,
    trendMessage,
    retryTrends,
    failed,
    retryPlaces,
    canRetryTrends,
    trendsPaused,
    trendGuides,
  } = useCityPlaces(trip?.cityId, trip, { enrich: true });
  const venues = useVenues(city ? q : "", city);
  const selectedIds = new Set(trip?.places.map((p) => p.placeId) ?? []);
  const activeFilter = FILTERS.find((x) => x.k === filter);
  const lower = normalizeName(placeQuery(q));
  const inDates = (p: Place) => !trip || placeFitsTripDates(p, trip);
  const local = all.filter(
    (p) =>
      inDates(p) &&
      matchesPlace(p, q) &&
      (q || !trip?.interests.includes("Trendy") || !trendFitsTrip(p.webTrend, trip)),
  );
  const listed = city ? venues.hits.map((v) => asPlace(v, city.id)) : [];
  const selected = [...selectedIds].map((id) => getPlace(id)).filter((p): p is Place => !!p);
  const bucketHere = q
    ? []
    : distinctPlaces(
        state.bucket
          .map((b) => getPlace(b.refId))
          .filter((p): p is Place => !!p && inDates(p) && p.cityId === trip?.cityId),
        selected,
      );
  const excluded = [...selected, ...bucketHere];
  const deduped = distinctPlaces(
    [...local, ...listed].filter(
      (p) =>
        !selectedIds.has(p.id) &&
        (!activeFilter || activeFilter.match(p)) &&
        (!!q || normalizeName(p.name) !== normalizeName(city?.name ?? "")),
    ),
    excluded,
  );
  const results = deduped.sort(
    (a, b) => Number(normalizeName(b.name) === lower) - Number(normalizeName(a.name) === lower),
  );

  if (!trip)
    return (
      <Page>
        <PageHeader title="Trip not found" />
      </Page>
    );
  const showTrends = trip.interests.includes("Trendy") && !q;
  const live = showTrends ? all.filter((p) => inDates(p) && trendFitsTrip(p.webTrend, trip)) : [];
  const highlights =
    showTrends && city
      ? seasonalHighlights(city, trip).filter(
          (p) =>
            !live.some((other) =>
              other.webTrend?.sources.some((source) => source.url === p.webTrend?.sources[0]?.url),
            ),
        )
      : [];
  const trends = distinctPlaces([...live, ...highlights], excluded);
  const hasTrends = trends.length > 0;
  const candidates = distinctPlaces(results, trends);
  const mentions = showTrends && city ? guideMentions(city, candidates, trendGuides) : [];
  const picks =
    showTrends && !hasTrends && !mentions.length && filter === "all"
      ? recommend(trip, new Set(state.bucket.map((b) => b.refId)), state.taste, candidates).slice(
          0,
          3,
        )
      : [];
  const featured = new Set([...mentions, ...picks].map(({ place }) => place.id));
  const explore = candidates.filter((p) => !featured.has(p.id));
  const usedLinks = new Set([
    ...mentions.map((m) => m.guide.url),
    ...trends.flatMap((p) => p.webTrend?.sources.map((s) => s.url) ?? []),
  ]);
  const moreGuides = trendGuides.filter((g) => !usedLinks.has(g.url));
  const add = (p: Place, source: "must" | "bucket") => {
    if (!distinctPlaces([p], selected).length) {
      toast.info("Already on your list");
      return;
    }
    savePlaces([p]);
    setQ("");
    updateTrip(id, (t) => ({
      ...t,
      places: [...t.places, { placeId: p.id, source, priority: false }],
    }));
  };
  const remove = (placeId: string) =>
    updateTrip(id, (t) => ({ ...t, places: t.places.filter((p) => p.placeId !== placeId) }));
  const toggleP = (placeId: string) =>
    updateTrip(id, (t) => ({
      ...t,
      places: t.places.map((p) => (p.placeId === placeId ? { ...p, priority: !p.priority } : p)),
    }));
  const go = () => {
    updateTrip(id, (t) => ({ ...t, step: Math.max(t.step, 8) }));
    void navigate({ to: "/trip/$id/swipe", params: { id } });
  };
  const scheduled = new Set(trip.days.flatMap((day) => day.activities.map((a) => a.placeId)));
  const must = trip.places.filter((p) => p.source === "must" || p.source === "bucket");

  return (
    <Page>
      <PageHeader
        title="What's on your must-visit list?"
        subtitle={`${city?.name ?? ""} · these get top priority in your plan`}
      />
      <Steps current={7} total={TRIP_PLANNING_STEPS.length} labels={TRIP_PLANNING_STEPS} />

      <section className="mt-6">
        <SectionHeading title={`Selected (${must.length})`} />
        {must.length === 0 ? (
          <p className="rounded-2xl border bg-card p-3 text-sm text-muted-foreground">
            Tap + to add a stop, or skip ahead for suggestions.
          </p>
        ) : (
          <div className="space-y-3">
            {must.map((tp) => {
              const p = getPlace(tp.placeId);
              if (!p) return null;
              return (
                <PlaceRow
                  key={p.id}
                  place={p}
                  badge={
                    <>
                      {tp.priority && (
                        <Tag tone="butter" className="py-0.5">
                          High priority
                        </Tag>
                      )}
                    </>
                  }
                  right={
                    scheduled.has(p.id) ? (
                      <Tag tone="mint">Scheduled</Tag>
                    ) : (
                      <div className="flex gap-1">
                        <PriorityStar on={tp.priority} onClick={() => toggleP(p.id)} />
                        <button
                          aria-label={`Remove ${p.name}`}
                          onClick={() => remove(p.id)}
                          className="tap flex h-9 w-9 items-center justify-center rounded-full bg-secondary"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    )
                  }
                />
              );
            })}
          </div>
        )}
      </section>

      {bucketHere.length > 0 && (
        <section className="mt-8 rounded-3xl bg-primary-soft/60 p-4">
          <SectionHeading
            title="From your bucket list"
            subtitle={`You saved these for ${city?.name}. Include them?`}
            icon={<Heart className="h-5 w-5 fill-primary" />}
          />
          <div className="space-y-3">
            {bucketHere.map((p) => (
              <PlaceRow
                key={p.id}
                place={p}
                right={<AddBtn onClick={() => add(p, "bucket")} name={p.name} />}
              />
            ))}
          </div>
        </section>
      )}

      {showTrends && (
        <section className="mt-8">
          <SectionHeading
            title="Trending for your trip"
            subtitle={
              hasTrends
                ? undefined
                : checkingTrends
                  ? "Checking local guides and events…"
                  : mentions.length
                    ? "Places mentioned in local guides"
                    : trendMessage && !trendsPaused
                      ? undefined
                      : "No verified trends for these dates yet."
            }
          />
          {mentions.length > 0 && (
            <div className="mb-5 space-y-3">
              {mentions.map(({ place, guide }) => (
                <div key={place.id}>
                  <PlaceRow
                    place={place}
                    right={<AddBtn onClick={() => add(place, "must")} name={place.name} />}
                  />
                  <a
                    className="text-xs text-primary underline"
                    href={guide.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {guide.title} ↗
                  </a>
                </div>
              ))}
            </div>
          )}
          {!checkingTrends &&
            trendMessage &&
            (!hasTrends || canRetryTrends) &&
            (!trendsPaused || (!trendGuides.length && !picks.length)) && (
              <div className="mb-4 rounded-2xl border bg-card p-3 text-sm text-muted-foreground">
                <p>{trendMessage}</p>
                {canRetryTrends && (
                  <button
                    className="mt-2 font-semibold text-primary underline"
                    onClick={retryTrends}
                  >
                    Check again
                  </button>
                )}
              </div>
            )}
          <div className="space-y-3">
            {(["seasonal", "now"] as const).map((signal) => {
              const matches = trends.filter((p) => p.webTrend?.signal === signal);
              if (!matches.length) return null;
              return (
                <div key={signal} className="space-y-3">
                  <h3 className="font-display text-xl font-semibold">
                    {signal === "seasonal" ? "Happening during your dates" : "Recently recommended"}
                  </h3>
                  {matches.map((p) => (
                    <div key={p.id} className="space-y-1">
                      <PlaceRow
                        place={p}
                        right={<AddBtn onClick={() => add(p, "must")} name={p.name} />}
                      />
                      <p className="px-2 text-xs text-muted-foreground">
                        {p.webTrend!.signal === "seasonal" && (
                          <span className="font-semibold">
                            {p.webTrend!.activeFrom} to {p.webTrend!.activeThrough} ·{" "}
                          </span>
                        )}
                        {(p.address || p.description !== p.webTrend!.reason) && p.webTrend!.reason}{" "}
                        {p.webTrend!.sources.map((source) => (
                          <a
                            key={source.url}
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mr-2 underline"
                          >
                            {source.title}
                            {source.publishedDate ? ` (${source.publishedDate})` : ""}
                          </a>
                        ))}
                      </p>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          {moreGuides.length > 0 && (
            <details className="my-5" open={!hasTrends && !mentions.length}>
              <summary className="cursor-pointer font-semibold">
                Local guides &amp; event calendars
              </summary>

              {moreGuides.map((guide) => (
                <a
                  key={guide.url}
                  href={guide.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block border-b py-2 text-sm text-primary hover:underline"
                >
                  {guide.title} ↗{" "}
                  <span className="block text-xs text-muted-foreground">{guide.domain}</span>
                </a>
              ))}
            </details>
          )}
        </section>
      )}

      {picks.length > 0 && (
        <div className="mt-6 space-y-3">
          <h3 className="font-semibold">Suggested places based on your trip preferences</h3>
          {picks.map(({ place }) => (
            <PlaceRow
              key={place.id}
              place={place}
              right={<AddBtn onClick={() => add(place, "must")} name={place.name} />}
            />
          ))}
        </div>
      )}
      <section className="mt-8">
        <SectionHeading
          title={q ? "Search results" : `Explore ${city?.name ?? "this city"}`}
          subtitle={
            q
              ? `Near ${city?.name ?? "your destination"}`
              : loading
                ? "Finding mapped visitor places…"
                : `${explore.length} places`
          }
        />
        <div className="relative my-5">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(8);
              setFilter("all");
            }}
            placeholder="Search landmarks, neighborhoods, shops or cafés…"
            aria-label="Search places"
            className={`${inputCls} pl-12`}
          />
          {q ? (
            <button
              aria-label="Clear search"
              onClick={() => {
                setQ("");
                setLimit(8);
                setFilter("all");
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            (venues.loading || loading) && (
              <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-primary" />
            )
          )}
        </div>
        {failed && (
          <div className="mb-3 rounded-2xl border bg-card p-3 text-sm text-muted-foreground">
            Map discovery is temporarily unavailable. You can still search for individual places by
            name.
            <button className="ml-2 font-semibold text-primary underline" onClick={retryPlaces}>
              Retry
            </button>
          </div>
        )}
        {!q && (
          <p className="mb-3 text-xs text-muted-foreground">
            Visit times, costs and opening hours are planning estimates unless listed otherwise.
            Check the venue before your trip.
          </p>
        )}
        <div className="no-scrollbar -mx-5 mb-3 flex gap-2 overflow-x-auto px-5 pb-1">
          {FILTERS.map((x) => (
            <Chip
              key={x.k}
              selected={filter === x.k}
              onClick={() => {
                setFilter(filter === x.k ? "all" : x.k);
                setLimit(8);
              }}
            >
              {x.label}
            </Chip>
          ))}
        </div>
        <VenueStatus search={venues} />
        {city && (
          <AddByAddress
            key={q}
            query={q}
            city={city}
            action="Add to must-visits"
            onChoose={(v) => {
              if (selectedIds.has(v.id)) {
                toast.info("Already on your must-visit list");
                return;
              }
              add(asPlace(v, city.id), "must");
              toast.success(`Added ${v.name} to your must-visits`);
            }}
          />
        )}
        <div className="space-y-3">
          {loading &&
            !all.length &&
            Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-3xl bg-card/70" />
            ))}
          {explore.slice(0, limit).map((p) => (
            <PlaceRow
              key={p.id}
              place={p}
              badge={
                <>
                  <span>{p.category}</span>
                  {p.discovery && (
                    <a
                      href={p.discovery.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      Map/source
                    </a>
                  )}
                  {p.tags.includes("Hidden gems") && (
                    <span className="flex items-center gap-0.5 text-sea-strong">
                      <Gem className="h-3 w-3" />
                      gem
                    </span>
                  )}
                  {p.diet?.length ? (
                    <span className="text-primary-strong">{p.diet.slice(0, 2).join(" · ")}</span>
                  ) : null}
                </>
              }
              right={<AddBtn onClick={() => add(p, "must")} name={p.name} />}
            />
          ))}
          {explore.length > limit && (
            <button
              className="w-full rounded-full border py-3 font-semibold text-primary"
              onClick={() => setLimit((n) => n + 12)}
            >
              Show more places
            </button>
          )}
          {(q || filter !== "all") &&
            !loading &&
            !venues.loading &&
            !venues.failed &&
            !results.length && (
              <p className="rounded-3xl bg-card p-5 text-center text-sm text-muted-foreground">
                Nothing matches yet. Try another word (e.g. “ramen”, “rooftop”, “castle”).
              </p>
            )}
        </div>
      </section>

      <section className="mt-6">
        <SectionHeading title="More ways to find places" />
        {city && nearNYC(city) && (
          <PopupBoard
            city={city}
            start={trip.startDate}
            end={trip.endDate}
            onAdd={(p) => {
              if (selectedIds.has(p.id)) {
                toast.info("Already selected");
                return;
              }
              add(p, "must");
              toast.success(`Added ${p.name}`);
            }}
          />
        )}
        {city && <FilmingBoard trip={trip} onAdd={(p) => add(p, "must")} />}
      </section>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-3xl gap-3">
          <button onClick={go} className={pillButton({ size: "lg", className: "flex-1" })}>
            {must.length ? "Continue to recommendations" : "Skip to recommendations"}
          </button>
        </div>
      </div>
      <div className="h-24" />
    </Page>
  );
}

function AddBtn({ onClick, name }: { onClick: () => void; name: string }) {
  return (
    <button
      aria-label={`Add ${name}`}
      onClick={onClick}
      className="tap wiggle flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
    >
      <Plus className="h-5 w-5" />
    </button>
  );
}
