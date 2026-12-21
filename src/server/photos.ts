import { randomUUID } from "node:crypto";
import type { AppState } from "@/lib/types";
import type { GroupDoc } from "@/lib/group";
import { currentUser, requireUser } from "./auth";
import * as db from "./db";

type StoredPhoto = { ownerId: string; tripId: string; jpeg: string };
const collection = "trip-photos";

export async function storePhoto({ src, tripId }: { src: string; tripId: string }) {
  const user = await requireUser();
  if (
    typeof tripId !== "string" ||
    !tripId ||
    typeof src !== "string" ||
    src.length > 3000000 ||
    !src.startsWith("data:image/jpeg;base64,/9j/")
  )
    throw Error("Invalid photo");
  const jpeg = src.slice("data:image/jpeg;base64,".length);
  const bytes = Buffer.from(jpeg, "base64");
  if (bytes.length < 32 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217)
    throw Error("Incomplete photo");
  const id = randomUUID();
  await db.put<StoredPhoto>(collection, id, { ownerId: user.id, tripId, jpeg });
  return `/api/photos/${id}`;
}

export async function readPhoto(id: string) {
  const user = await currentUser();
  const missing = () =>
    new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!user || !/^[a-f0-9-]{36}$/.test(id)) return missing();
  const photo = await db.get<StoredPhoto>(collection, id);
  if (!photo) return missing();
  if (photo.ownerId !== user.id) {
    // Only follow shares from the uploader's own saved trip.
    const owner = await db.get<{ state: AppState }>("state", photo.ownerId);
    const trip = owner?.state.trips.find((t) => t.id === photo.tripId);
    const src = `/api/photos/${id}`;
    if (!trip?.group?.shared || !trip.photos.some((p) => p.src === src)) return missing();
    const doc = await db.get<GroupDoc>("groups", trip.group.inviteCode);
    if (
      doc?.trip.id !== photo.tripId ||
      !doc.trip.group?.members.some((m) => m.id === user.id) ||
      !doc.trip.photos.some((p) => p.src === src)
    )
      return missing();
  }
  return new Response(new Uint8Array(Buffer.from(photo.jpeg, "base64")), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
