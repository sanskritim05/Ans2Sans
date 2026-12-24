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
import { useCityPlaces } from "@/lib/hooks";
import { placeFitsTripDates, trendFitsTrip, trendBadge } from "@/lib/web-trends";
import { useApp } from "@/lib/store";
import type { Category, Place } from "@/lib/types";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/trip/$id/must-visit")({
  head: () => seo("Must-visit places", "Add the places you already know you want to see."),
  component: MustVisit,
});

const FILTERS: { k: string; label: string; match: (p: Place) => boolean }[] = [
  { k: "all", label: "Everything", match: () => true },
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
    ai,
  } = useCityPlaces(trip?.cityId, trip, { enrich: true });
  const venues = useVenues(city ? q : "", city);
  const selectedIds = new Set(trip?.places.map((p) => p.placeId) ?? []);
  const f = FILTERS.find((x) => x.k === filter)!;
  const lower = normalizeName(placeQuery(q));
  const inDates = (p: Place) => !trip || placeFitsTripDates(p, trip);
  const local = all.filter(
    (p) =>
      inDates(p) &&
      matchesPlace(p, q) &&
      (q || !trip?.interests.includes("Trendy") || !trendFitsTrip(p.webTrend, trip)),
  );
  const listed = city ? venues.hits.map((v) => asPlace(v, city.id)) : [];
  const unique = new Map(
    [...local, ...listed].filter((p) => !selectedIds.has(p.id) && f.match(p)).map((p) => [p.id, p]),
  );
  const deduped = [...unique.values()].filter(
    (p, i, list) =>
      list.findIndex(
        (other) =>
          normalizeName(other.name) === normalizeName(p.name) &&
          Math.abs(other.lat - p.lat) < 0.003 &&
          Math.abs(other.lng - p.lng) < 0.003,
      ) === i,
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
  const bucketHere = state.bucket
    .map((b) => getPlace(b.refId))
    .filter(
      (p): p is Place => !!p && inDates(p) && p.cityId === trip.cityId && !selectedIds.has(p.id),
    );
  const add = (p: Place, source: "must" | "bucket") => {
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
            Nothing selected yet. Search for a place you want to visit, or skip if you're open to
            suggestions.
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
                      <Tag tone="blush" className="py-0.5">
                        Must-Visit
                      </Tag>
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

      {trip.interests.includes("Trendy") && !q && (
        <section className="mt-8">
          <SectionHeading
            title="Trending for your trip"
            subtitle={
              checkingTrends
                ? "Finding seasonal must-sees, cafés and recent traveler favorites…"
                : "Recent source-backed recommendations and events during your dates"
            }
          />
          {!checkingTrends && trendMessage && (
            <div className="mb-4 rounded-2xl border bg-card p-3 text-sm text-muted-foreground">
              <p>{trendMessage}</p>
              {ai && (
                <button className="mt-2 font-semibold text-primary underline" onClick={retryTrends}>
                  Check again
                </button>
              )}
            </div>
          )}
          <div className="space-y-3">
            {!checkingTrends &&
              !all.some(
                (p) => !selectedIds.has(p.id) && inDates(p) && trendFitsTrip(p.webTrend, trip),
              ) && (
                <p className="text-sm text-muted-foreground">
                  No verified matches for your dates yet. Explore nearby visitor places below; these
                  are not labeled as trends.
                </p>
              )}
            {(["seasonal", "now"] as const).map((signal) => {
              const matches = all.filter(
                (p) =>
                  !selectedIds.has(p.id) &&
                  inDates(p) &&
                  trendFitsTrip(p.webTrend, trip) &&
                  p.webTrend?.signal === signal,
              );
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
                        badge={<Tag tone="mint">{trendBadge(p.webTrend)}</Tag>}
                        right={<AddBtn onClick={() => add(p, "must")} name={p.name} />}
                      />
                      <p className="px-2 text-xs text-muted-foreground">
                        {p.webTrend!.signal === "seasonal" && (
                          <span className="font-semibold">
                            {p.webTrend!.activeFrom} to {p.webTrend!.activeThrough} ·{" "}
                          </span>
                        )}
                        {p.webTrend!.reason}{" "}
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
        </section>
      )}

      <section className="mt-8">
        <SectionHeading
          title={q ? "Search results" : `Explore ${city?.name ?? "this city"}`}
          subtitle={
            q
              ? `Near ${city?.name ?? "your destination"}`
              : loading
                ? "Finding mapped visitor places…"
                : `${results.length} places · general discovery, not trend rankings`
          }
        />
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
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search landmarks, neighborhoods, shops or cafés…"
            aria-label="Search places"
            className={`${inputCls} pl-12`}
          />
          {(venues.loading || loading) && (
            <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-primary" />
          )}
        </div>
        <div className="no-scrollbar -mx-5 mb-3 flex gap-2 overflow-x-auto px-5 pb-1">
          {FILTERS.map((x) => (
            <Chip key={x.k} selected={filter === x.k} onClick={() => setFilter(x.k)}>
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
          {results.slice(0, 60).map((p) => (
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
          {!loading && !venues.loading && !venues.failed && !results.length && (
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
