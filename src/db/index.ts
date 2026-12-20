import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

const client =
  globalForDb.pg ?? postgres(process.env.DATABASE_URL ?? "postgres://localhost/grundbuch", {
    max: 5,
    prepare: false, // nötig hinter einem Connection-Pooler (z. B. Neon/PgBouncer)
  });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export { schema };
