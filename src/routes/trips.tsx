import { createFileRoute, Link } from "@tanstack/react-router";
import { Plane, Search, Luggage } from "lucide-react";
import { useState } from "react";
import { getCity } from "@/data/registry";
import { TripCard } from "@/components/app/cards";
import { EmptyState, Page, PageHeader, pillButton, inputCls, Chip } from "@/components/app/ui";
import { useApp } from "@/lib/store";
import { tripPhase } from "@/lib/trip-status";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/trips")({
  head: () => seo("My Trips", "All your trips."),
  component: Trips,
});

function Trips() {
  const { state, today, deleteTrip, duplicateTrip } = useApp();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "upcoming" | "draft" | "past">("all");
  const matching = state.trips.filter((t) => {
    const city = getCity(t.cityId);
    return (
      (filter === "all" || tripPhase(t, today) === filter) &&
      [t.name, city?.name, city?.country]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  const groups = (["active", "upcoming", "draft", "past"] as const).map((p) => ({
    p,
    list: matching.filter((t) => tripPhase(t, today) === p),
  }));
  const label = {
    active: "Active Trips",
    upcoming: "Upcoming Trips",
    draft: "Draft Trips",
    past: "Past Trips",
  };
  return (
    <Page wide>
      <PageHeader
        title="My Trips"
        back={false}
        action={
          <Link to="/create-trip" className={pillButton({ size: "sm" })}>
            New trip
          </Link>
        }
      />
      {state.trips.length > 0 && (
        <div className="mb-7 space-y-3">
          <div className="relative">
            <Search className="absolute left-4 top-3.5 size-5 text-muted-foreground" />
            <input
              aria-label="Search my trips"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your trips..."
              className={inputCls + " pl-12"}
            />
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {(["all", "active", "upcoming", "draft", "past"] as const).map((p) => (
              <Chip key={p} selected={p === filter} onClick={() => setFilter(p)}>
                {p === "all" ? "All trips" : label[p].replace(" Trips", "")}
              </Chip>
            ))}
          </div>
          {!matching.length && (
            <p
              role="status"
              className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground"
            >
              No trips match your search.
            </p>
          )}
        </div>
      )}
      {!state.trips.length && (
        <EmptyState
          icon={<Plane className="h-6 w-6" />}
          title="No trips yet!"
          body="Pick a destination and we'll help you plan every day of it."
        >
          <Link to="/create-trip" className={pillButton()}>
            Plan my first trip
          </Link>
        </EmptyState>
      )}
      {groups.map(
        ({ p, list }) =>
          list.length > 0 && (
            <section key={p} className="mb-8">
              <h2 className="mb-3 text-xl font-semibold">{label[p]}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {list.map((t) => (
                  <TripCard
                    key={t.id}
                    trip={t}
                    actions={
                      <div className="flex flex-wrap gap-1">
                        <Link
                          to="/trip/$id/prepare"
                          params={{ id: t.id }}
                          className={pillButton({ variant: "ghost", size: "xs" })}
                        >
                          <Luggage className="size-3.5" /> Prepare
                        </Link>
                        <button
                          className={pillButton({ variant: "ghost", size: "xs" })}
                          onClick={() => duplicateTrip(t.id)}
                        >
                          Duplicate
                        </button>
                        <button
                          className={pillButton({ variant: "ghost", size: "xs" })}
                          onClick={() => window.confirm(`Delete ${t.name}?`) && deleteTrip(t.id)}
                        >
                          Delete
                        </button>
                      </div>
                    }
                  />
                ))}
              </div>
            </section>
          ),
      )}
    </Page>
  );
}
