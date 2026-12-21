import { fmtMiles } from "@/lib/units";
import { useVenueChoice } from "@/lib/use-venue-choice";
import { AddByAddress } from "./AddByAddress";
import { useState } from "react";
import { Heart, MapPin } from "lucide-react";
import type { Place } from "@/lib/types";
import type { useVenues } from "@/lib/use-venues";
import { pillButton } from "./ui";

export function VenueStatus({ search }: { search: ReturnType<typeof useVenues> }) {
  return (
    <div className="my-2 text-xs text-muted-foreground">
      {search.toggleScope && (
        <div className="flex flex-wrap items-center gap-x-3">
          <span>
            {search.worldwide
              ? "Worldwide results · Check travel distance before adding."
              : `Within ${fmtMiles(30)} of your trip city`}
          </span>
          <button
            type="button"
            className="py-2 font-bold text-primary-strong underline"
            onClick={search.toggleScope}
          >
            {search.worldwide ? "Search nearby" : "Search worldwide"}
          </button>
        </div>
      )}
      {search.loading && <p role="status">Searching places…</p>}
      {search.failed && !search.loading && (
        <p role="alert">
          Some place listings are unavailable.{" "}
          <button className="font-bold underline" onClick={search.retry}>
            Retry place search
          </button>
        </p>
      )}
      {!!search.hits.length && (
        <p>
          Listings from{" "}
          <a
            className="underline"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap contributors,
          </a>{" "}
          <a
            className="underline"
            href="https://geosearch.planninglabs.nyc/attribution"
            target="_blank"
            rel="noreferrer"
          >
            NYC GeoSearch
          </a>{" "}
          and{" "}
          <a
            className="underline"
            href="https://data.cityofnewyork.us/d/43nn-pn8j"
            target="_blank"
            rel="noreferrer"
          >
            NYC Open Data
          </a>
          . Hours and costs are estimates.
        </p>
      )}
    </div>
  );
}

export function VenueResults({
  search,
  onPick,
  initialAddress,
  initialCategory,
}: {
  search: ReturnType<typeof useVenues>;
  initialAddress?: string | undefined;
  initialCategory?: string | undefined;
  onPick?: (place: Place) => void;
}) {
  const [expandedQuery, setExpandedQuery] = useState("");
  const { choose, busy, app } = useVenueChoice(onPick);
  return (
    <>
      <AddByAddress
        key={search.text}
        query={search.text}
        initialAddress={initialAddress}
        initialCategory={initialCategory}
        busy={busy !== null}
        onChoose={(v) => void choose(v, !onPick)}
        action={onPick ? "Use for this trip" : "Save to bucket list"}
      />
      {search.text.length >= 3 && (
        <section className="mt-5">
          <h2 className="text-xl font-semibold">Places and businesses</h2>
          <VenueStatus search={search} />
          <ul className="grid gap-3 sm:grid-cols-2">
            {search.hits.slice(0, expandedQuery === search.text ? undefined : 12).map((v) => (
              <li key={v.id} className="rounded-2xl bg-card p-4 shadow-soft">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-sans font-bold">{v.name}</h3>
                    <p className="text-xs font-bold text-sea">
                      {v.category === "Shopping" ? "Store" : v.category} · {v.kind}
                    </p>
                    <p className="text-sm text-muted-foreground">{v.address}</p>
                  </div>
                  {!onPick && (
                    <button
                      disabled={!!busy}
                      aria-label={`${app.isSaved(v.id) ? "Unsave" : "Save"} ${v.name}`}
                      aria-pressed={app.isSaved(v.id)}
                      onClick={() => void choose(v, true)}
                      className="tap rounded-full bg-secondary p-3 text-primary"
                    >
                      <Heart className={app.isSaved(v.id) ? "size-4 fill-current" : "size-4"} />
                    </button>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <button
                    disabled={!!busy}
                    className={pillButton({ size: "sm" })}
                    onClick={() => void choose(v, false)}
                  >
                    {busy === v.id ? "Loading…" : onPick ? "Use for this trip" : "Plan a trip here"}
                  </button>
                  <a
                    className="inline-flex items-center gap-1 text-xs font-bold text-sea underline"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://www.openstreetmap.org/?mlat=${v.lat}&mlon=${v.lng}#map=18/${v.lat}/${v.lng}`}
                  >
                    <MapPin className="size-3" />
                    View map
                  </a>
                </div>
              </li>
            ))}
          </ul>
          {search.hits.length > 12 && expandedQuery !== search.text && (
            <button
              className={pillButton({ variant: "ghost" })}
              onClick={() => setExpandedQuery(search.text)}
            >
              Show all {search.hits.length} results
            </button>
          )}
        </section>
      )}
    </>
  );
}
