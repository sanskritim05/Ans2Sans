import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Compass, Plane, Users } from "lucide-react";
import { Brand } from "@/components/app/Brand";
import { FlightTrail } from "@/components/app/FlightTrail";
import hero from "@/assets/hero.jpg";
import { NotificationBell } from "@/components/app/NotificationBell";
import { Avatar } from "@/components/app/Nav";
import { TripCard } from "@/components/app/cards";
import { Page, pillButton } from "@/components/app/ui";
import { tripPhase } from "@/lib/trip-status";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ans2Sans · Where to next?" },
      {
        name: "description",
        content: "Plan trips, follow your itinerary and collect memories in a digital scrapbook.",
      },
      { property: "og:title", content: "Ans2Sans · Where to next?" },
      { property: "og:description", content: "Your cozy AI trip planner & travel journal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const { state, today } = useApp();
  const trips = state.trips;
  const active = trips.find((t) => tripPhase(t, today) === "active");
  const draft = trips
    .filter((t) => tripPhase(t, today) === "draft")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const upcoming = trips
    .filter((t) => tripPhase(t, today) === "upcoming")
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const current = active ?? draft ?? upcoming;
  const first = state.user?.name.split(" ")[0] ?? "traveler";

  return (
    <Page wide>
      <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4">
        <Link to="/" aria-label="Ans2Sans home" className="lg:hidden">
          <Brand />
        </Link>
        <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-2">
          <NotificationBell />
          <Link to="/profile" aria-label="Profile">
            <Avatar name={state.user?.name ?? "T"} src={state.user?.avatar ?? null} />
          </Link>
        </div>
        <div className="col-span-2 lg:col-span-1 lg:col-start-1 lg:row-start-1">
          <p className="text-sm font-bold text-sea-strong">Welcome, {first}.</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
            Your next adventure
          </h1>
        </div>
      </header>

      {current ? (
        <section className="grid items-start gap-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">
                {active
                  ? "You're on a trip!"
                  : draft
                    ? "Pick up where you left off"
                    : "Your upcoming trip"}
              </h2>
              <Link to="/trips" className="shrink-0 text-sm font-bold text-primary">
                All trips
              </Link>
            </div>
            <TripCard trip={current} />
          </div>
          <div className="rounded-3xl border bg-card p-5 md:mt-10">
            <h2 className="text-xl font-semibold">Planning another getaway?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Start a separate plan whenever you're ready.
            </p>
            <Link
              to="/create-trip"
              className={pillButton({ variant: "outline", className: "mt-4" })}
            >
              <Plane className="size-4" /> Plan a new trip
            </Link>
          </div>
        </section>
      ) : (
        <section className="travel-hero relative grid overflow-hidden rounded-[2rem] bg-sea-strong text-white shadow-lift md:grid-cols-[1.1fr_1fr]">
          <div className="relative z-10 p-5 sm:p-10 lg:p-12">
            <h2 className="text-[clamp(2.7rem,5.1vw,4.8rem)] font-medium leading-[1.05] tracking-tight">
              Where to <em className="text-[#f9dcb5]">next?</em>
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/90 sm:text-base">
              Choose a destination and we'll help you build a trip around your dates, interests and
              budget.
            </p>
            <Link
              to="/create-trip"
              className="tap mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-sea-strong shadow-soft hover:bg-white/90"
            >
              <Plane className="size-4" /> Plan a new trip <ArrowRight className="size-4" />
            </Link>
            <FlightTrail className="pointer-events-none absolute bottom-2 right-2 hidden h-16 w-28 text-white/35 xl:block" />
          </div>
          <div className="relative min-h-[106px] sm:min-h-[146px] overflow-hidden md:min-h-full">
            <img
              src={hero}
              alt="Balloons floating across a sunrise sky"
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/15 to-transparent md:bg-gradient-to-r md:from-sea-strong/35 md:to-transparent" />
          </div>
        </section>
      )}

      <section className="mt-5 grid gap-3 sm:grid-cols-2">
        <Link
          to="/explore"
          className="journal-card tap flex items-center gap-3 rounded-2xl p-4 sm:p-5"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sea-soft text-sea-strong">
            <Compass className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Explore destinations</span>
            <span className="block text-sm text-muted-foreground">Find ideas before you plan.</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
        <Link
          to="/trips"
          search={{ join: true }}
          className="journal-card tap flex items-center gap-3 rounded-2xl p-4 sm:p-5"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            <Users className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Join a friend's trip</span>
            <span className="block text-sm text-muted-foreground">Use an invite code or link.</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      </section>
    </Page>
  );
}
