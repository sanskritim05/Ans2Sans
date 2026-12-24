import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Camera, Map, Users, Compass } from "lucide-react";
import { Logo } from "@/components/app/Logo";
import { pillButton } from "@/components/app/ui";
import { emptyState, useApp } from "@/lib/store";
import { seo } from "@/lib/seo";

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
    <main>
      <div className="travel-gradient flex min-h-svh flex-col px-5 sm:px-12">
        <header className="mx-auto flex w-full max-w-7xl items-center justify-between py-6 sm:py-8">
          <Logo />
          <Link
            to="/auth"
            search={{ mode: "login", ...redirect }}
            className="tap rounded-full border border-foreground/40 px-6 py-2.5 text-sm font-bold hover:bg-card/50"
          >
            Log in
          </Link>
        </header>
        <section className="page-enter mx-auto flex flex-1 flex-col items-center justify-center pb-20 pt-6 text-center">
          <svg
            aria-hidden
            viewBox="0 0 180 64"
            className="mb-5 w-36 text-sea sm:w-44"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              strokeDasharray="4 6"
              d="M4 47C37 4 91 20 77 41C61 65 37 22 78 29S111 63 141 27"
            />
            <path fill="currentColor" d="M129 16 174 4 151 40 148 23Z" />
            <path stroke="floralwhite" d="m148 23 21-16" />
          </svg>
          <h1 className="text-[clamp(2.35rem,10.7vw,6.75rem)] font-medium leading-[1.03] tracking-[-0.055em] text-sea-strong">
            Go places.
            <br />
            <em className="text-primary">Make memories.</em>
          </h1>
          <p className="mt-6 max-w-md text-balance text-base leading-relaxed sm:text-lg">
            Plan a trip around what you love and turn your travel photos into a digital scrapbook.
          </p>

          {next?.startsWith("/join/") && (
            <p className="mt-4 rounded-2xl bg-sea-soft px-4 py-3 text-sm font-bold">
              You’re invited to a group trip. Create an account or log in to join.
            </p>
          )}
          <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/auth"
              search={{ mode: "signup", ...redirect }}
              className={pillButton({ size: "lg", className: "group w-full max-w-xs sm:w-auto" })}
            >
              Start for free
              <ArrowRight className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
            </Link>
            {!next?.startsWith("/join/") && (
              <button
                onClick={guest}
                className={pillButton({
                  variant: "outline",
                  size: "lg",
                  className: "w-full max-w-xs sm:w-auto",
                })}
              >
                Try as guest
              </button>
            )}
          </div>
          <a
            href="#how-it-works"
            className="tap mt-3 py-3 font-bold underline decoration-sea/50 underline-offset-4 hover:text-primary"
          >
            How it works
          </a>
        </section>
      </div>
      <section
        id="how-it-works"
        tabIndex={-1}
        className="flex min-h-dvh flex-col justify-center bg-background px-5 py-12 sm:px-10 sm:py-16"
      >
        <div className="mx-auto w-full max-w-[86rem]">
          <div className="mb-7">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              One app for the whole journey.
            </h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Dream it, plan it, live it, remember it.
            </p>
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
        </div>
      </section>
    </main>
  );
}
