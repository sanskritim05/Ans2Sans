import type { Activity, Photo, Trip } from "./types";

export function hasPhoto(trip: Pick<Trip, "photos">, activity: Activity) {
  return trip.photos.some(
    (p) => p.activityId === activity.id && p.placeId === activity.placeId && !!p.src,
  );
}

export function missingPhotos(trip: Trip, today: string) {
  if (trip.status !== "planned") return [];
  return trip.days.flatMap((d, day) =>
    d.date > today
      ? []
      : d.activities.flatMap((a) =>
          a.kind === "place" && a.placeId && !hasPhoto(trip, a) ? [{ day, activity: a }] : [],
        ),
  );
}

export function recordVisit(trip: Trip, photo: Photo): Trip {
  const day = trip.days[photo.day];
  const stop = day?.activities.find(
    (a) => a.id === photo.activityId && a.placeId === photo.placeId && a.kind === "place",
  );
  if (!stop || !photo.src || hasPhoto(trip, stop)) return trip;
  return {
    ...trip,
    photos: [...trip.photos, photo],
    days: trip.days.map((d, i) =>
      i === photo.day
        ? {
            ...d,
            activities: d.activities.map((a) =>
              a.id === stop.id ? { ...a, status: "done" as const } : a,
            ),
          }
        : d,
    ),
  };
}
