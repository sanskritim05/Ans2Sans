import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Camera,
  Map,
  Sparkles,
  Users,
  Compass,
  Wallet,
  Plane,
  Globe2,
} from "lucide-react";
import { Brand } from "@/components/app/Brand";
import { FlightTrail } from "@/components/app/FlightTrail";
import { pillButton } from "@/components/app/ui";
import { emptyState, useApp } from "@/lib/store";
import { seo } from "@/lib/seo";
import hero from "@/assets/hero.jpg";
import welcome from "@/assets/welcome.jpg";

export const Route = createFileRoute("/welcome")({
  validateSearch: (s: Record<string, unknown>): { next?: string } =>
    typeof s["next"] === "string" && s["next"].startsWith("/") && !s["next"].startsWith("//")
      ? { next: s["next"] }
      : {},
  head: () =>
    seo(
      "Welcome",
      "Plan trips, travel together, and turn your adventures into a digital scrapbook.",
    ),
  component: Welcome,
});

const features = [
  {
    Icon: Compass,
    title: "Discover your kind of trip",
    detail: "Find destinations, local favorites and hidden gems based on what you love.",
    color: "bg-sea-soft text-sea-strong",
  },
  {
    Icon: Map,
    title: "A plan that fits your day",
    detail: "Build a day-by-day itinerary around opening hours, travel time and weather.",
    color: "bg-primary-soft text-primary",
  },
  {
    Icon: Users,
    title: "Better together",
    detail: "Invite friends, vote on places and keep everyone on the same itinerary.",
    color: "bg-lilac text-primary",
  },
  {
    Icon: Camera,
    title: "Keep the memories",
    detail: "Check in with photos and unlock a personal digital scrapbook after your trip.",
    color: "bg-peach text-foreground",
  },
];

function Welcome() {
  const { next } = Route.useSearch();
  const { setState } = useApp();
  const navigate = useNavigate();
  const redirect = next ? { next } : {};
  const guest = () => {
    setState((s) =>
      s.user?.id === "local"
        ? s
        : s.user
          ? s
          : {
              ...emptyState(),
              user: { id: "local", name: "Traveler", email: "", avatar: null },
              onboarded: true,
            },
    );
    void navigate({ to: "/" });
  };

  return (
    <main className="min-h-svh overflow-hidden bg-background px-5 sm:px-10">
      <header className="mx-auto flex max-w-[86rem] items-center justify-between gap-3 py-5 sm:py-7">
        <Link to="/welcome" aria-label="Ans2Sans home">
          <Brand />
        </Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <a
            href="#how-it-works"
            className="hidden px-3 text-sm font-bold text-muted-foreground hover:text-primary sm:block"
          >
            How it works
          </a>
          <Link
            to="/auth"
            search={{ mode: "login", ...redirect }}
            className={pillButton({ variant: "outline", size: "md" })}
          >
            Log in
          </Link>
        </div>
      </header>
      <section className="page-enter mx-auto grid max-w-[86rem] items-stretch gap-5 pt-3 lg:grid-cols-[1.02fr_1fr] lg:gap-12 lg:pt-8">
        <div className="relative flex flex-col justify-center py-8 sm:py-12 lg:py-16">
          <div className="mb-5 flex items-center gap-2 text-sm font-bold text-sea-strong">
            <Globe2 className="size-4" /> Your personal travel planner
          </div>
          <h1 className="max-w-[13ch] text-[clamp(3.1rem,7vw,6.5rem)] font-medium leading-[.99] tracking-[-.055em] text-foreground">
            Go places.
            <br />
            <em className="text-primary">Make memories.</em>
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            From the first place you save to the last photo you take, make every part of your trip
            yours.
          </p>
          {next?.startsWith("/join/") && (
            <p className="mt-5 rounded-2xl bg-sea-soft p-4 text-sm font-bold">
              You’re invited to a group trip. Create an account or log in to join.
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/auth"
              search={{ mode: "signup", ...redirect }}
              className={pillButton({ size: "lg" }) + " group"}
            >
              Start for free{" "}
              <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
            </Link>
            {!next?.startsWith("/join/") && (
              <button onClick={guest} className={pillButton({ variant: "outline", size: "lg" })}>
                Try as guest
              </button>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Free to start. No account needed for guest planning.
          </p>
          <FlightTrail className="absolute bottom-1 right-1 hidden h-24 w-44 text-sea/40 xl:block" />
        </div>
        <div className="travel-hero relative min-h-[300px] overflow-hidden rounded-[2rem] sm:min-h-[440px] lg:min-h-[550px]">
          <img
            src={hero}
            alt="Hot air balloons above a valley at sunrise"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-6 text-white sm:p-9">
            <div>
              <p className="mb-1 flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
                <Plane className="size-4" /> The world is waiting
              </p>
              <p className="font-display text-3xl leading-tight sm:text-4xl">
                Your next chapter
                <br />
                starts here.
              </p>
            </div>
            <div className="hidden w-[110px] rotate-6 rounded-md bg-white p-2 pb-6 shadow-lift sm:block">
              <img
                src={welcome}
                alt="A hiker looking at the mountains"
                className="aspect-square w-full rounded-sm object-cover"
              />
              <p className="mt-2 text-center font-script text-lg leading-none text-primary">
                let's go!
              </p>
            </div>
          </div>
        </div>
      </section>
      <section id="how-it-works" className="mx-auto max-w-[86rem] py-12 sm:py-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              One app for the whole journey.
            </h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Dream it, plan it, live it, remember it.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {features.map(({ Icon, title, detail, color }) => (
            <article key={title} className="journal-card group rounded-3xl p-5">
              <div className={`mb-4 inline-grid size-12 place-items-center rounded-2xl ${color}`}>
                <Icon className="size-6" strokeWidth={1.7} />
              </div>
              <h3 className="font-sans text-lg font-bold leading-tight">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{detail}</p>
            </article>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-3 border-t pt-6 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <Wallet className="size-4" /> Budget estimates
          </span>
          <span className="flex items-center gap-2">
            <Globe2 className="size-4" /> Worldwide destinations
          </span>
          <span className="flex items-center gap-2">
            <Sparkles className="size-4" /> Personalized recommendations
          </span>
        </div>
      </section>
      <footer className="mx-auto flex max-w-[86rem] flex-wrap justify-between gap-3 border-t py-5 text-xs text-muted-foreground">
        <span>Ans2Sans · Your travel companion</span>
        <span>Plan with curiosity. Travel with confidence.</span>
      </footer>
    </main>
  );
}
