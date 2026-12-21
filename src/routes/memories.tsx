import { missingPhotos, testPhotos } from "@/lib/checkins";
import { Camera } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { TripLink } from "@/components/app/cards";
import { Page, PageHeader, pillButton } from "@/components/app/ui";
import { getCity, getPlace } from "@/data/registry";
import { formatRange } from "@/lib/dates";
import { useApp } from "@/lib/store";
import { isCapsuleUnlocked, isScrapbookReleased } from "@/lib/trip-status";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/memories")({
  head: () => seo("Memories", "Time capsules and scrapbooks."),
  component: Memories,
});

function Memories() {
  const { state, today, updateTrip } = useApp();
  const trips = state.trips.filter((t) => t.status === "planned");
  return (
    <Page wide>
      <PageHeader title="Memories" back={false} subtitle="Time capsules & scrapbooks" />
      {!trips.length && (
        <p className="rounded-3xl bg-card p-8 text-center text-muted-foreground">
          Memories from your trips will live here. Check in with photos as you explore!
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {trips.map((t) => {
          const c = getCity(t.cityId);
          const open = isCapsuleUnlocked(t, today);
          const book = isScrapbookReleased(t, today) && t.photos.length > 0;
          const missing = missingPhotos(t);
          const tests = testPhotos(t, today);
          const upcoming = t.startDate > today;
          const count = upcoming ? tests.length : t.photos.length;
          return (
            <article key={t.id} className="overflow-hidden rounded-3xl bg-card shadow-soft">
              <img
                src={tests[0]?.src || (open && t.photos[0]?.src) || c?.image}
                alt=""
                className="h-40 w-full object-cover"
              />
              <div className="p-4">
                <h3 className="text-xl font-semibold">{t.name}</h3>
                <p className="text-xs font-bold text-muted-foreground">
                  {formatRange(t.startDate, t.endDate)} · {count} {upcoming ? "test " : ""}
                  {count === 1 ? "photo" : "photos"} ·{" "}
                  {tests.length
                    ? "Private preview available"
                    : upcoming
                      ? "Try a test photo"
                      : !t.photos.length
                        ? "Add your first photo"
                        : book
                          ? "Scrapbook ready"
                          : open
                            ? "Capsule unlocked"
                            : "Capsule locked"}
                  {t.group ? " · Group" : ""}
                </p>
                {!!missing.length && (
                  <details className="mt-3 rounded-2xl bg-secondary p-3">
                    <summary className="cursor-pointer text-sm font-bold">
                      {upcoming ? "Add test photos" : "Add visit photos"} ({missing.length})
                    </summary>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t.endDate > today
                        ? "Photos for future days are private tests. Each leaves the preview on its scheduled day."
                        : "Choose a place you visited. Your photo marks it visited and goes into the scrapbook."}
                    </p>
                    <ul className="mt-2 divide-y">
                      {missing.map(({ activity, day }) => (
                        <li key={activity.id}>
                          <Link
                            className="flex items-center gap-2 py-3 text-sm font-bold text-primary-strong"
                            to="/trip/$id/checkin"
                            params={{ id: t.id }}
                            search={{ day, activity: activity.id, from: "memories" }}
                          >
                            <Camera className="size-4 shrink-0" />
                            Day {day + 1} · {getPlace(activity.placeId)?.name ?? "Add photo"}
                            {t.days[day]!.date > today &&
                              (tests.some((p) => p.activityId === activity.id)
                                ? " (replace test photo)"
                                : " (test)")}{" "}
                            {activity.status === "skipped" ? " (skipped)" : ""}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {!!t.testPhotos?.length && (
                    <>
                      {tests.length > 0 && (
                        <TripLink trip={t} view="scrapbook" className={pillButton({ size: "sm" })}>
                          Preview scrapbook
                        </TripLink>
                      )}
                      <button
                        className={pillButton({ size: "sm", variant: "outline" })}
                        onClick={() => {
                          if (window.confirm("Clear this trip’s test photos and preview edits?"))
                            updateTrip(t.id, (trip) => ({
                              ...trip,
                              testPhotos: [],
                              testScrapbook: null,
                            }));
                        }}
                      >
                        Clear preview
                      </button>
                    </>
                  )}
                  {!upcoming && (
                    <TripLink trip={t} view="capsule" className={pillButton({ size: "sm" })}>
                      View Memories
                    </TripLink>
                  )}
                  {book && (
                    <TripLink
                      trip={t}
                      view="scrapbook"
                      className={pillButton({ size: "sm", variant: "soft" })}
                    >
                      Scrapbook
                    </TripLink>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </Page>
  );
}
