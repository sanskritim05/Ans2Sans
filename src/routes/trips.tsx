import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Plane,
  Search,
  Luggage,
  Users,
  MoreHorizontal,
  Copy,
  Trash2,
  ListFilter,
} from "lucide-react";
import { useState } from "react";
import { getCity } from "@/data/registry";
import { TripCard } from "@/components/app/cards";
import {
  EmptyState,
  Page,
  PageHeader,
  pillButton,
  inputCls,
  Chip,
  Modal,
} from "@/components/app/ui";
import { useApp } from "@/lib/store";
import { tripPhase } from "@/lib/trip-status";
import type { Trip } from "@/lib/types";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/trips")({
  validateSearch: (s: Record<string, unknown>): { join?: boolean } =>
    s["join"] === true || s["join"] === "true" ? { join: true } : {},
  head: () => seo("My Trips", "All your trips."),
  component: Trips,
});

function Trips() {
  const { state, today, deleteTrip, duplicateTrip } = useApp();
  const { join } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [tools, setTools] = useState<Trip | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const closeJoin = () => {
    setCode("");
    setError("");
    void navigate({ search: {}, replace: true });
  };
  const openInvite = () => {
    const invite = parseInviteCode(code);
    if (!invite) {
      setError("Enter the invite code or paste a complete trip invite link.");
      return;
    }
    void navigate({ to: "/join/$code", params: { code: invite } });
  };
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
        subtitle="Your plans, all in one place."
        action={
          state.trips.length > 0 ? (
            <Link to="/create-trip" className={pillButton({ size: "sm" })}>
              New trip
            </Link>
          ) : undefined
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <button
          onClick={() => void navigate({ search: { join: true } })}
          className={pillButton({ variant: "outline", size: "sm" })}
        >
          <Users className="size-4" /> Join a trip
        </button>
        {state.trips.length > 0 && (
          <button
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
            className={pillButton({
              variant: filtersOpen || filter !== "all" || query ? "soft" : "ghost",
              size: "sm",
            })}
          >
            <ListFilter className="size-4" /> {filtersOpen ? "Hide filters" : "Search & filter"}
            {!filtersOpen && (filter !== "all" || query) ? " · On" : ""}
          </button>
        )}
      </div>
      {state.trips.length > 0 && filtersOpen && (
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
                      <button
                        aria-label={`More actions for ${t.name || "trip"}`}
                        aria-haspopup="dialog"
                        onClick={() => setTools(t)}
                        className="grid size-11 place-items-center rounded-full border text-muted-foreground hover:bg-secondary"
                      >
                        <MoreHorizontal className="size-5" />
                      </button>
                    }
                  />
                ))}
              </div>
            </section>
          ),
      )}
      {state.trips.length > 0 && !filtersOpen && !matching.length && (
        <p className="rounded-2xl border bg-card p-5 text-sm">
          No matching trips.{" "}
          <button
            className="font-bold text-primary underline"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      <Modal open={!!join} onClose={closeJoin} title="Join a friend's trip">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            openInvite();
          }}
        >
          <p className="text-sm text-muted-foreground">
            Ask your friend for their invite code or the link they shared.
          </p>
          <label className="block space-y-1 text-sm font-bold">
            Invite code or link
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError("");
              }}
              placeholder="e.g. PARIS-ABCD"
              className={inputCls}
              autoCapitalize="characters"
              autoComplete="off"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={!code.trim()}
            className={pillButton({ className: "w-full" })}
          >
            Open invitation
          </button>
        </form>
      </Modal>
      <Modal open={!!tools} onClose={() => setTools(null)} title={tools?.name || "Trip actions"}>
        {tools && (
          <div className="space-y-2">
            <Link
              to="/trip/$id/prepare"
              params={{ id: tools.id }}
              onClick={() => setTools(null)}
              className="flex min-h-12 items-center gap-3 rounded-xl bg-secondary px-4 font-bold"
            >
              <Luggage className="size-4" /> Prepare for trip
            </Link>
            <button
              className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-secondary px-4 text-left font-bold"
              onClick={() => {
                duplicateTrip(tools.id);
                setTools(null);
              }}
            >
              <Copy className="size-4" /> Duplicate trip
            </button>
            <button
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-left font-bold text-destructive hover:bg-secondary"
              onClick={() => {
                if (window.confirm(`Delete ${tools.name || "this trip"}?`)) {
                  deleteTrip(tools.id);
                  setTools(null);
                }
              }}
            >
              <Trash2 className="size-4" /> Delete trip
            </button>
          </div>
        )}
      </Modal>
    </Page>
  );
}

function parseInviteCode(value: string): string | null {
  let code = value.trim();
  if (/^https?:\/\//i.test(code)) {
    try {
      const url = new URL(code);
      const match = url.pathname.match(/^\/join\/([^/]+)\/?$/);
      if (!match) return null;
      code = decodeURIComponent(match[1]!);
    } catch {
      return null;
    }
  }
  code = code.toUpperCase();
  return /^[A-Z0-9]{1,30}(?:-[A-Z0-9]{1,30})?$/.test(code) ? code : null;
}
