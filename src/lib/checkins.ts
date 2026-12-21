import type { Activity, Photo, Trip } from "./types";

export function hasPhoto(trip: Pick<Trip, "photos">, activity: Activity) {
  return trip.photos.some(
    (p) => p.activityId === activity.id && p.placeId === activity.placeId && !!p.src,
  );
}

export function missingPhotos(trip: Trip) {
  if (trip.status !== "planned") return [];
  return trip.days.flatMap((d, day) =>
    d.activities.flatMap((a) =>
      a.kind === "place" && a.placeId && !hasPhoto(trip, a) ? [{ day, activity: a }] : [],
    ),
  );
}

export function testPhotos(trip: Trip, today: string) {
  return (trip.testPhotos ?? []).filter((photo) => {
    const day = trip.days[photo.day];
    return (
      day &&
      day.date > today &&
      day.activities.some((a) => a.id === photo.activityId && a.placeId === photo.placeId)
    );
  });
}

export function recordTestPhoto(trip: Trip, photo: Photo): Trip {
  const photos = trip.testPhotos ?? [];
  const existing = photos.find((p) => p.activityId === photo.activityId);
  return {
    ...trip,
    testPhotos: existing
      ? photos.map((p) => (p === existing ? { ...photo, id: p.id } : p))
      : [...photos, photo],
  };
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
