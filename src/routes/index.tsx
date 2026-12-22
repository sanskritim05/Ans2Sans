import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarHeart,
  Compass,
  Heart,
  MapPin,
  Navigation,
  Plane,
  Sparkles,
  X,
  Search,
  BookHeart,
  Utensils,
  CalendarDays,
  Luggage,
} from "lucide-react";
import { FutureTrips } from "@/components/app/FutureTrips";
import { Brand } from "@/components/app/Brand";
import { FlightTrail } from "@/components/app/FlightTrail";
import hero from "@/assets/hero.jpg";
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { NotificationBell } from "@/components/app/NotificationBell";
import { Avatar } from "@/components/app/Nav";
import { TripCard, TripLink } from "@/components/app/cards";
import { EmptyState, Page, ProgressBar, SectionHeading, pillButton } from "@/components/app/ui";
import { getCity, getPlace } from "@/data/registry";
import { daysUntil, formatRange, fmtTime, tripLength } from "@/lib/dates";
import { tripDayIndex, tripPhase, tripProgress } from "@/lib/trip-status";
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
  const { state, today, removeBucket } = useApp();
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const trips = state.trips;
  const active = trips.find((t) => tripPhase(t, today) === "active");
  const upcoming = trips
    .filter((t) => tripPhase(t, today) === "upcoming")
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const upcomingCity = getCity(upcoming?.cityId);
  const drafts = trips.filter((t) => t.status === "draft");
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

      <section className="travel-hero relative grid overflow-hidden rounded-[2rem] bg-sea-strong text-white shadow-lift md:grid-cols-[1.1fr_1fr]">
        <div className="relative z-10 p-7 sm:p-10 lg:p-12">
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white/80">
            <Compass className="size-4" /> Discover somewhere new
          </p>
          <h2 className="text-[clamp(2.7rem,5.1vw,4.8rem)] font-medium leading-[1.05] tracking-tight">
            Where to <em className="text-[#f9dcb5]">next?</em>
          </h2>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/90 sm:text-base">
            Dream up a getaway and make a plan that fits your pace, interests, and budget.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void navigate({ to: "/explore", search: query.trim() ? { q: query.trim() } : {} });
            }}
            className="mt-6 flex max-w-md items-center gap-2 rounded-2xl bg-card p-1.5 text-foreground"
          >
            <Search className="ml-2 size-5 shrink-0 text-muted-foreground" />
            <input
              aria-label="Search destinations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search destinations..."
              className="min-w-0 flex-1 bg-transparent px-1 text-base outline-none"
            />
            <button
              aria-label="Search"
              className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-primary text-white"
            >
              <ArrowRight className="size-5" />
            </button>
          </form>
          <Link
            to="/create-trip"
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/45 px-5 text-sm font-bold transition hover:bg-white/15"
          >
            <Plane className="size-4" /> Plan a new trip
          </Link>
          <FlightTrail className="absolute bottom-3 right-3 hidden h-20 w-32 text-white/35 xl:block" />
        </div>
        <div className="relative min-h-[180px] overflow-hidden md:min-h-full">
          <img
            src={hero}
            alt="Balloons floating across a sunrise sky"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent md:bg-gradient-to-r md:from-sea-strong/50 md:to-transparent" />
          <span className="absolute bottom-4 right-4 rounded-xl bg-white/90 px-3 py-2 text-xs font-bold text-foreground shadow-soft">
            <MapPin className="mr-1 inline size-3" /> A world of possibilities
          </span>
        </div>
      </section>

      <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            {
              to: "/trips",
              title: "My trips",
              value: trips.length ? trips.length + " saved trips" : "All your plans",
              Icon: CalendarDays,
              tone: "bg-sea-soft text-sea-strong",
            },
            {
              to: "/bucket-list",
              title: "Bucket list",
              value: state.bucket.length
                ? state.bucket.length + " saved places"
                : "Save your favorites",
              Icon: Heart,
              tone: "bg-primary-soft text-primary",
            },
            {
              to: "/food",
              title: "Food & cafés",
              value: "Find local favorites",
              Icon: Utensils,
              tone: "bg-peach text-foreground",
            },
            {
              to: "/memories",
              title: "Memories",
              value: "Your travel journal",
              Icon: BookHeart,
              tone: "bg-lilac text-primary",
            },
          ] as const
        ).map(({ to, title, value, Icon, tone }) => (
          <Link key={to} to={to} className="journal-card tap flex min-w-0 flex-col rounded-2xl p-4">
            <span className={`mb-3 grid size-10 place-items-center rounded-xl ${tone}`}>
              <Icon className="size-5" />
            </span>
            <span className="font-bold">{title}</span>
            <span className="mt-1 text-xs text-muted-foreground">{value}</span>
          </Link>
        ))}
      </section>

      {active && <ActiveCard tripId={active.id} />}

      {upcoming && (
        <section className="mt-10">
          <SectionHeading title="Your Next Adventure" icon={<Plane className="h-5 w-5" />} />
          <article className="overflow-hidden rounded-3xl bg-card shadow-soft">
            <div className="relative h-52 sm:h-64">
              <img
                src={upcomingCity?.image}
                alt={upcomingCity?.name}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <div className="photo-fade absolute inset-0" />
              <span className="absolute left-4 top-4 rounded-full bg-on-photo/90 px-3 py-1 text-xs font-bold text-primary-strong">
                Upcoming
              </span>
              <div className="absolute bottom-4 left-4 text-on-photo">
                <h3 className="text-3xl font-semibold">
                  {upcomingCity?.name}, {upcomingCity?.country}
                </h3>
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <CalendarHeart className="h-4 w-4" />
                  {formatRange(upcoming.startDate, upcoming.endDate)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 p-4">
              <div className="flex flex-1 gap-3">
                <Stat
                  n={daysUntil(upcoming.startDate, today)}
                  label="days to go"
                  tone="bg-sea-soft"
                />
                <Stat
                  n={tripLength(upcoming.startDate, upcoming.endDate)}
                  label="day trip"
                  tone="bg-primary-soft"
                />
              </div>
              <Link
                to="/trip/$id/prepare"
                params={{ id: upcoming.id }}
                className={pillButton({ variant: "outline" })}
              >
                <Luggage className="size-4" /> Prepare
              </Link>
              <TripLink trip={upcoming} view="itinerary" className={pillButton()}>
                View itinerary <ArrowRight className="h-4 w-4" />
              </TripLink>
            </div>
          </article>
        </section>
      )}

      {drafts.length > 0 && (
        <section className="mt-10">
          <SectionHeading title="Pick Up Where You Left Off" />
          <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4">
            {drafts.map((t) => (
              <div key={t.id} className="w-72 shrink-0 snap-start">
                <TripCard trip={t} />
              </div>
            ))}
          </div>
        </section>
      )}

      <FutureTrips title="Trip inspiration" subtitle="Discover your next destination" />
      {!state.trips.length && (
        <section className="mt-6 rounded-3xl border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-bold">Places to start exploring</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {["Paris", "Kyoto", "New York", "Rome", "Singapore", "Barcelona"].map((city) => (
              <Link
                key={city}
                to="/explore"
                search={{ q: city }}
                className="flex items-center gap-2 rounded-full border bg-background px-4 py-2.5 text-sm font-bold hover:border-primary hover:text-primary"
              >
                <MapPin className="size-4 text-sea" />
                {city}
                <ArrowRight className="size-3.5" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <SectionHeading
          title="Your Bucket List"
          icon={<Heart className="h-5 w-5 fill-sea" />}
          action={
            <Link
              to="/bucket-list"
              className="text-sm font-bold text-primary-strong hover:underline"
            >
              See All
            </Link>
          }
        />
        {state.bucket.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {state.bucket.slice(0, 4).map((b) => {
              const place = getPlace(b.refId);
              const city = place ? getCity(place.cityId) : getCity(b.refId);
              return (
                <li
                  key={b.id}
                  className="flex items-center gap-3 rounded-3xl bg-card p-2.5 pr-3 shadow-soft"
                >
                  <img
                    src={place?.image ?? city?.image}
                    alt=""
                    className="h-16 w-16 rounded-2xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-bold">
                      <Heart className="h-3.5 w-3.5 shrink-0 fill-sea text-sea" />
                      {place?.name ?? city?.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {city ? `${city.name}, ${city.country}` : ""}
                    </p>
                    {city && (
                      <Link
                        to="/create-trip"
                        search={{ city: city.id }}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-primary-strong hover:underline"
                      >
                        <Plane className="h-3 w-3" /> Plan a Trip
                      </Link>
                    )}
                  </div>
                  <button
                    aria-label="Remove from bucket list"
                    onClick={() => removeBucket(b.id)}
                    className="tap flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-sea"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={<Heart className="h-6 w-6" />}
            title="Your list is empty"
            body="Tap the heart on places you love to save them here."
          >
            <Link to="/explore" className={pillButton({ variant: "soft" })}>
              <Compass className="h-4 w-4" />
              Explore places
            </Link>
          </EmptyState>
        )}
      </section>
    </Page>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: string }) {
  return (
    <div className={`rounded-2xl px-4 py-2 text-center ${tone}`}>
      <p className="font-display text-2xl font-semibold">{n}</p>
      <p className="whitespace-nowrap text-[11px] font-bold">{label}</p>
    </div>
  );
}

function ActiveCard({ tripId }: { tripId: string }) {
  const { getTrip, today } = useApp();
  const trip = getTrip(tripId);
  if (!trip) return null;
  const city = getCity(trip.cityId);
  const di = tripDayIndex(trip, today);
  const prog = tripProgress(trip);
  const next = trip.days[di]?.activities.find((a) => a.status === "pending" && a.kind === "place");
  return (
    <section className="mt-6">
      <article className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-foreground to-sea-strong p-5 text-background shadow-lift">
        <img
          src={city?.image}
          alt=""
          aria-hidden
          className="absolute -right-10 -top-10 h-48 w-48 rotate-6 rounded-3xl object-cover opacity-30"
        />
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-butter">
          <Sparkles className="h-3.5 w-3.5" />
          Live now
        </p>
        <h3 className="mt-1 text-2xl font-semibold">Your Adventure Is in Progress!</h3>
        <p className="mt-1 flex items-center gap-1 text-sm font-semibold">
          <MapPin className="h-4 w-4" />
          {city?.name}, {city?.country} · Day {di + 1} of {trip.days.length}
        </p>
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs font-bold">
            <span>
              {prog.done} of {prog.total} places visited
            </span>
            <span>{prog.pct}%</span>
          </div>
          <ProgressBar value={prog.pct} tone="light" />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-sm">
            <Navigation className="h-4 w-4" />
            Next:{" "}
            <b>
              {next
                ? `${getPlace(next.placeId)?.name} · ${fmtTime(next.start)}`
                : "All done for today!"}
            </b>
          </p>
          <TripLink
            trip={trip}
            view="active"
            className={pillButton({ variant: "glass", size: "sm" })}
          >
            Continue Exploring <ArrowRight className="h-4 w-4" />
          </TripLink>
        </div>
      </article>
    </section>
  );
}
