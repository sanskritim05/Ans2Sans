import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { BookHeart, Cloud, CloudOff, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { TripLink } from "@/components/app/cards";
import { getCity } from "@/data/registry";
import { formatRange } from "@/lib/dates";
import { isScrapbookReleased } from "@/lib/trip-status";
import { logOutFn, updateProfileFn } from "@/server/fns";
import { InstallApp } from "@/components/app/InstallApp";
import { Avatar } from "@/components/app/Nav";
import { PrefsEditor } from "@/components/app/PrefsEditor";
import { Card, Field, Page, PageHeader, Toggle, inputCls, pillButton } from "@/components/app/ui";
import { useApp, emptyState } from "@/lib/store";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/profile")({
  head: () => seo("Profile", "Your info, preferences and settings."),
  component: Profile,
});

function Profile() {
  const { state, setState, today, ai, aiModel, online } = useApp();
  const books = state.trips.filter(
    (t) => t.status === "planned" && t.startDate && isScrapbookReleased(t, today),
  );
  const navigate = useNavigate();
  const u = state.user;
  const guest = u?.id === "local";
  const s = state.settings;
  const setS = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) =>
    setState((x) => ({ ...x, settings: { ...x.settings, [k]: v } }));
  return (
    <Page>
      <PageHeader title="Profile" back={false} />
      <Card className="flex items-center gap-4">
        <Avatar name={u?.name ?? "T"} src={u?.avatar ?? null} size="lg" />
        <div className="flex-1 space-y-2">
          <Field label="Name">
            <input
              className={inputCls}
              value={u?.name ?? ""}
              onChange={(e) =>
                setState((x) => ({ ...x, user: x.user && { ...x.user, name: e.target.value } }))
              }
              onBlur={(e) =>
                !guest &&
                void updateProfileFn({ data: { name: e.target.value } }).catch(() => undefined)
              }
            />
          </Field>
          <p className="text-sm text-muted-foreground">{u?.email}</p>
          <p className="flex flex-wrap gap-3 text-xs font-bold text-muted-foreground">
            <span className="flex items-center gap-1">
              {online ? (
                <Cloud className="h-3.5 w-3.5 text-sea" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" />
              )}
              {guest
                ? "Guest · saved on this device"
                : online
                  ? "Connected to your account"
                  : "Offline, saved on this device"}
            </span>
            <span className="flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {ai ? `AI planning on · ${aiModel ?? "Groq"}` : "Open-data planning (AI off)"}
            </span>
          </p>
        </div>
      </Card>
      {guest && (
        <Card className="mt-4">
          <h2 className="text-xl font-bold">Make your trips yours, everywhere.</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a new account to keep your guest trips and sync across devices. You'll also be
            able to invite friends.
          </p>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className={pillButton({ className: "mt-4" })}
          >
            Create a free account
          </Link>
          <p className="mt-3 text-xs text-muted-foreground">
            Signing in to an existing account does not merge guest trips.
          </p>
        </Card>
      )}
      <InstallApp />
      <Card className="mt-4">
        <fieldset>
          <legend className="font-bold">Temperature unit</legend>
          <p className="mt-1 text-sm text-muted-foreground">
            Applies to current weather, forecasts and seasonal estimates.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1">
            {(["C", "F"] as const).map((unit) => (
              <label key={unit} className="cursor-pointer">
                <input
                  type="radio"
                  className="peer sr-only"
                  name="temperature"
                  value={unit}
                  checked={s.temperatureUnit === unit}
                  onChange={() => setS("temperatureUnit", unit)}
                />
                <span className="flex min-h-11 items-center justify-center rounded-xl text-sm font-bold transition-colors peer-checked:bg-sea peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2">
                  {unit === "C" ? "Celsius (°C)" : "Fahrenheit (°F)"}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </Card>
      <Card className="mt-4 space-y-3">
        <p className="font-bold">Notifications & privacy</p>
        {(
          [
            ["notifReminders", "Trip reminders"],
            ["notifPlanning", "Planning updates"],
            ["notifMemories", "Scrapbook & memories"],
            ["privateProfile", "Private profile"],
            ["shareLocation", "Allow location"],
          ] as const
        ).map(([k, l]) => (
          <div key={k} className="flex items-center justify-between">
            <span>{l}</span>
            <Toggle checked={s[k]} onChange={(v) => setS(k, v)} label={l} />
          </div>
        ))}
      </Card>
      <section className="mt-6">
        <h2 className="mb-3 flex items-center gap-2 text-2xl font-semibold">
          <BookHeart className="h-5 w-5 text-primary" />
          My scrapbooks
        </h2>
        {books.length ? (
          <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 pb-3">
            {books.map((t) => (
              <TripLink key={t.id} trip={t} view="scrapbook" className="tap block w-44 shrink-0">
                <div className="polaroid -rotate-2">
                  <img
                    src={t.photos[0]?.src ?? getCity(t.cityId)?.image}
                    alt=""
                    className="aspect-square w-full rounded-sm object-cover"
                  />
                  <p className="mt-2 truncate text-center font-script text-lg">
                    {t.scrapbook?.title ?? t.name}
                  </p>
                  <p className="text-center text-[10px] font-bold text-muted-foreground">
                    {formatRange(t.startDate, t.endDate)}
                  </p>
                </div>
              </TripLink>
            ))}
          </div>
        ) : (
          <p className="rounded-3xl bg-card p-5 text-sm text-muted-foreground">
            Your scrapbooks appear here the day after each trip ends.
          </p>
        )}
      </section>

      <h2 className="mb-3 mt-8 text-2xl font-semibold">Travel preferences</h2>
      <PrefsEditor value={state.prefs} onChange={(p) => setState((x) => ({ ...x, prefs: p }))} />
      <button
        className={pillButton({ variant: "danger", size: "lg", className: "mt-8 w-full" })}
        onClick={async () => {
          if (guest && !window.confirm("Exit guest mode and delete locally saved guest trips?"))
            return;
          if (!guest) await logOutFn().catch(() => undefined);
          try {
            localStorage.removeItem("ans2sans:v3");
          } catch {
            /* ignore */
          }
          setState(() => emptyState());
          toast("Logged out. See you soon!");
          void navigate({ to: "/welcome" });
        }}
      >
        {guest ? "Exit guest mode" : "Log out"}
      </button>
    </Page>
  );
}
