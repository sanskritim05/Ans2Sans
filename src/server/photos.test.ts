import { expect, it, vi } from "vitest";
import { readPhoto, storePhoto } from "./photos";
const db = vi.hoisted(() => new Map<string, unknown>());
const viewer = vi.hoisted(() => ({ id: "owner" }));
vi.mock("./auth", () => ({
  currentUser: async () => (viewer.id ? viewer : null),
  requireUser: async () => viewer,
}));
vi.mock("./db", () => ({
  get: async (c: string, k: string) => db.get(c + k),
  put: async (c: string, k: string, v: unknown) => db.set(c + k, v),
}));

it("rejects empty uploads and restricts photo reads to the owner and their shared trip", async () => {
  await expect(storePhoto({ tripId: "trip", src: "" })).rejects.toThrow();
  const bytes = Buffer.from([255, 216, 255, ...new Array(60).fill(0), 255, 217]);
  const src = await storePhoto({
    tripId: "trip",
    src: "data:image/jpeg;base64," + bytes.toString("base64"),
  });
  const id = src.split("/").at(-1)!;
  const photo = await readPhoto(id);
  expect(photo.headers.get("content-type")).toBe("image/jpeg");
  expect(Buffer.from(await photo.arrayBuffer())).toEqual(bytes);
  viewer.id = "";
  expect((await readPhoto(id)).status).toBe(404);
  viewer.id = "member";
  expect((await readPhoto(id)).status).toBe(404);
  const trip = {
    id: "trip",
    photos: [{ src }],
    group: { shared: true, inviteCode: "CODE", members: [{ id: "member" }] },
  };
  db.set("stateowner", { state: { trips: [trip] } });
  db.set("groupsCODE", { trip });
  expect((await readPhoto(id)).status).toBe(200);
  viewer.id = "stranger";
  expect((await readPhoto(id)).status).toBe(404);
});

it("serves transparent scrapbook PNGs to the uploader and rejects truncated data", async () => {
  viewer.id = "owner";
  const data =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const src = "data:image/png;base64," + data;
  await expect(storePhoto({ tripId: "trip", src: src.slice(0, -10) })).rejects.toThrow();
  const path = await storePhoto({ tripId: "trip", src });
  const id = path.split("/").at(-1)!;
  const response = await readPhoto(id);
  expect(response.headers.get("content-type")).toBe("image/png");
  expect(Buffer.from(await response.arrayBuffer()).toString("base64")).toBe(data);
  viewer.id = "member";
  expect((await readPhoto(id)).status).toBe(404);
});
