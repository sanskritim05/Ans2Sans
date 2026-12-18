import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef } from "react";
import { ArrowRight, Camera, Map, Sparkles, X } from "lucide-react";
import { Logo } from "@/components/app/Logo";
import { pillButton } from "@/components/app/ui";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/welcome")({
  validateSearch: (s: Record<string, unknown>): { next?: string } =>
    typeof s["next"] === "string" && s["next"].startsWith("/") ? { next: s["next"] } : {},
  head: () =>
    seo(
      "Welcome",
      "Go places. Make memories. Plan trips, follow your itinerary and get a digital scrapbook.",
    ),
  component: Welcome,
});

function Welcome() {
  const { next } = Route.useSearch();
  const guide = useRef<HTMLDialogElement>(null);
  const redirect = next ? { next } : {};
  return (
    <main className="travel-gradient flex min-h-svh flex-col px-5 sm:px-12">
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
          <path strokeDasharray="4 6" d="M4 47C37 4 91 20 77 41C61 65 37 22 78 29S111 63 141 27" />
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
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <Link
            to="/auth"
            search={{ mode: "signup", ...redirect }}
            className={pillButton({ size: "lg" }) + " group"}
          >
            Start for free{" "}
            <ArrowRight className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
          </Link>
          <button
            onClick={() => guide.current?.showModal()}
            className="tap py-3 font-bold underline decoration-sea/50 underline-offset-4 hover:text-primary"
          >
            How it works
          </button>
        </div>
        {next?.startsWith("/join/") && (
          <p className="mt-4 rounded-2xl bg-sea-soft px-4 py-3 text-sm font-bold">
            You've been invited to a group trip! Sign in to join.
          </p>
        )}
      </section>
      <dialog
        ref={guide}
        aria-labelledby="guide-title"
        className="m-auto w-[min(92vw,29rem)] rounded-3xl bg-card p-7 text-foreground shadow-lift backdrop:bg-overlay/40"
      >
        <div className="flex items-center justify-between">
          <h2 id="guide-title" className="text-3xl font-medium">
            How it works
          </h2>
          <button
            aria-label="Close"
            className="tap rounded-full p-2 hover:bg-secondary"
            onClick={() => guide.current?.close()}
          >
            <X className="size-5" />
          </button>
        </div>
        <ol className="my-7 space-y-5">
          {[
            {
              Icon: Sparkles,
              label: "Pick your favorites",
              detail: "Choose a destination and swipe through places that match your interests.",
              tone: "bg-primary-soft text-primary",
            },
            {
              Icon: Map,
              label: "Build your itinerary",
              detail: "Adjust each day’s route with maps, weather forecasts and cost estimates.",
              tone: "bg-sea-soft text-sea",
            },
            {
              Icon: Camera,
              label: "Collect memories",
              detail:
                "Check in with photos along the way. Your scrapbook opens the day after you get home.",
              tone: "bg-peach",
            },
          ].map(({ Icon, label, detail, tone }) => (
            <li key={label} className="flex gap-4">
              <span className={"h-fit rounded-xl p-3 " + tone}>
                <Icon className="size-5" />
              </span>
              <div>
                <strong>{label}</strong>
                <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link
          to="/auth"
          search={{ mode: "signup", ...redirect }}
          className={pillButton() + " w-full"}
        >
          Start for free <ArrowRight className="size-4" />
        </Link>
      </dialog>
    </main>
  );
}
