import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";

/** Abmeldung spätestens nach 12 Stunden und nach 2 Stunden ohne Aktivität. */
const MAX_AGE_MS = 12 * 3600_000;
const IDLE_MS = 2 * 3600_000;

const secure = process.env.NODE_ENV === "production";
// "__Host-" sorgt dafür, dass der Browser das Cookie nur über HTTPS und nur für genau diese Domain annimmt.
export const COOKIE = secure ? "__Host-ga_admin" : "ga_admin";

export type Admin = { id: number; email: string; name: string };


const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function clientInfo() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const { ip, userAgent } = await clientInfo();
  const expiresAt = new Date(Date.now() + MAX_AGE_MS);
  // Abgelaufene Sitzungen bei der Gelegenheit aufräumen.
  await db.delete(schema.adminSessions).where(lt(schema.adminSessions.expiresAt, new Date()));
  await db.insert(schema.adminSessions).values({ id: sha256(token), userId, expiresAt, ip, userAgent });
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure, sameSite: "strict", path: "/", expires: expiresAt });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(schema.adminSessions).where(eq(schema.adminSessions.id, sha256(token)));
  jar.delete(COOKIE);
}

/** Angemeldeter Mitarbeiter oder null. Fragt jedes Mal die Datenbank, damit Sitzungen sofort widerrufbar sind. */
export async function getAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const id = sha256(token);
  const [row] = await db
    .select({
      expiresAt: schema.adminSessions.expiresAt,
      lastSeenAt: schema.adminSessions.lastSeenAt,
      userId: schema.adminUsers.id,
      email: schema.adminUsers.email,
      name: schema.adminUsers.name,
      disabled: schema.adminUsers.disabled,
    })
    .from(schema.adminSessions)
    .innerJoin(schema.adminUsers, eq(schema.adminUsers.id, schema.adminSessions.userId))
    .where(eq(schema.adminSessions.id, id));
  if (!row) return null;
  const now = Date.now();
  if (row.disabled || row.expiresAt.getTime() < now || row.lastSeenAt.getTime() + IDLE_MS < now) {
    await db.delete(schema.adminSessions).where(eq(schema.adminSessions.id, id));
    return null;
  }
  if (now - row.lastSeenAt.getTime() > 60_000) {
    await db.update(schema.adminSessions).set({ lastSeenAt: new Date() }).where(eq(schema.adminSessions.id, id));
  }
  return { id: row.userId, email: row.email, name: row.name };
}

/** Für Seiten und Server-Aktionen: ohne gültige Anmeldung weiter zur Login-Seite. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/anmelden");
  return admin;
}
