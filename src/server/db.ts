/** Server-only PostgreSQL adapter for Ans2Sans. */
import postgres from "postgres";

// Vite embeds the public Supabase root certificate in the server build.
declare const __SUPABASE_ROOT_CA__: string;

let client: ReturnType<typeof postgres> | undefined;

function database() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("Set DATABASE_URL on the server before using the database.");
  return (client ??= postgres(url, {
    prepare: false,
    max: 2,
    ssl: { ca: __SUPABASE_ROOT_CA__, rejectUnauthorized: true },
    connect_timeout: 10,
    idle_timeout: 20,
  }));
}

export async function get<T>(collection: string, id: string): Promise<T | null> {
  const sql = database();
  const [row] = await sql<{ payload: T }[]>`
    select payload from ans2sans.documents where collection=${collection} and id=${id}
  `;
  return row?.payload ?? null;
}

// Serialize writers across server instances, even before a document exists.
async function locked<T>(
  collection: string,
  id: string,
  fn: (tx: postgres.TransactionSql) => Promise<T>,
): Promise<T> {
  const sql = database();
  const key = JSON.stringify([collection, id]);
  const result = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    return { value: await fn(tx) };
  });
  return result.value;
}

export async function update<T>(
  collection: string,
  id: string,
  fn: (current: T | null) => T | Promise<T>,
): Promise<T> {
  return locked(collection, id, async (tx) => {
    const [row] = await tx<{ payload: T }[]>`
      select payload from ans2sans.documents where collection=${collection} and id=${id}
    `;
    const out = await fn(row?.payload ?? null);
    await tx`
      insert into ans2sans.documents (collection, id, payload)
      values (${collection}, ${id}, ${JSON.stringify(out)}::text::jsonb)
      on conflict (collection, id) do update set payload=excluded.payload
    `;
    return out;
  });
}

export function put<T>(collection: string, id: string, data: T) {
  return update<T>(collection, id, () => data);
}

export async function remove(collection: string, id: string) {
  await locked(collection, id, async (tx) => {
    await tx`delete from ans2sans.documents where collection=${collection} and id=${id}`;
  });
}
