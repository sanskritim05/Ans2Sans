// Run from the project root with node --env-file=.env import-local.mjs [--apply].
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";
const root = process.env.DATA_DIR || ".data";
const folders = await readdir(root);
const rows = [];
for (const collection of ["users", "user-index", "state", "groups", "popup-waits"]) {
  if (!folders.includes(collection)) continue;
  const dir = join(root, collection);
  for (const file of await readdir(dir)) {
    if (!file.endsWith(".json")) continue;
    const payload = JSON.parse(await readFile(join(dir, file), "utf8"));
    const id = collection === "users" ? payload.email?.trim().toLowerCase() : file.slice(0, -5);
    if (!id) throw new Error("Missing document ID in " + collection);
    rows.push({ collection, id, payload });
  }
  console.log(collection, rows.filter((r) => r.collection === collection).length);
}
if (!rows.length) throw new Error("No local records found. Check DATA_DIR.");
if (!process.argv.includes("--apply")) {
  console.log("Dry run only. Sessions excluded. Add --apply to import into an empty database.");
} else {
  if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  const sql = postgres(process.env.DATABASE_URL, {
    prepare: false,
    max: 1,
    ssl: {
      ca: await readFile(new URL("./supabase/prod-ca-2021.crt", import.meta.url), "utf8"),
      rejectUnauthorized: true,
    },
    connect_timeout: 10,
  });
  try {
    await sql.begin(async (tx) => {
      await tx`lock table ans2sans.documents in share row exclusive mode`;
      const existing = await tx`select 1 from ans2sans.documents limit 1`;
      if (existing.length) throw new Error("Import cancelled. Destination is not empty.");
      for (const { collection, id, payload } of rows) {
        await tx`insert into ans2sans.documents(collection,id,payload) values (${collection},${id},${JSON.stringify(payload)}::text::jsonb)`;
      }
    });
    console.log("Imported", rows.length, "documents. Sign in again on the new site.");
  } finally {
    await sql.end();
  }
}
