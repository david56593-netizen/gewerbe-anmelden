"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { and, count, eq, gt } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { DUMMY_HASH, hashPassword, passwordProblem, verifyPassword } from "./password";
import { clientInfo, createSession, destroySession } from "./session";

export type FormState = { error?: string; email?: string } | undefined;

const WINDOW_MS = 15 * 60_000;
const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 20;

/** Testzugang aus scripts/seed-test-admin.mjs: nur in Vorschau-Deployments und lokal nutzbar. */
const TEST_ADMIN_EMAIL = "test@gewerbe-anmelden.online";

const norm = (email: unknown) => String(email ?? "").trim().toLowerCase().slice(0, 200);

/** Anmeldung mit E-Mail und Passwort. */
export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const email = norm(form.get("email"));
  const password = String(form.get("password") ?? "");
  const { ip } = await clientInfo();

  // Bremse gegen Durchprobieren: zu viele Fehlversuche in 15 Minuten sperren vorübergehend.
  const since = new Date(Date.now() - WINDOW_MS);
  const [byEmail] = await db
    .select({ n: count() })
    .from(schema.adminLoginAttempts)
    .where(and(eq(schema.adminLoginAttempts.email, email), eq(schema.adminLoginAttempts.success, false), gt(schema.adminLoginAttempts.createdAt, since)));
  const [byIp] = ip
    ? await db
        .select({ n: count() })
        .from(schema.adminLoginAttempts)
        .where(and(eq(schema.adminLoginAttempts.ip, ip), eq(schema.adminLoginAttempts.success, false), gt(schema.adminLoginAttempts.createdAt, since)))
    : [{ n: 0 }];
  if (byEmail.n >= MAX_FAILS_PER_EMAIL || byIp.n >= MAX_FAILS_PER_IP) {
    return { error: "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.", email };
  }

  const [user] = await db.select().from(schema.adminUsers).where(eq(schema.adminUsers.email, email));
  const pwOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  const testBlocked = email === TEST_ADMIN_EMAIL && process.env.VERCEL_ENV === "production";
  const ok = !!user && pwOk && !user.disabled && !testBlocked;
  await db.insert(schema.adminLoginAttempts).values({ email, ip, success: ok });
  if (!ok) return { error: "Anmeldung fehlgeschlagen. Bitte E-Mail und Passwort prüfen.", email };

  await db.update(schema.adminUsers).set({ lastLoginAt: new Date() }).where(eq(schema.adminUsers.id, user.id));
  await createSession(user.id);
  redirect("/admin");
}

export async function logout() {
  await destroySession();
  redirect("/admin/anmelden");
}

/* ------------------------------------------------------------------ */
/* Ersteinrichtung eines Zugangs (nur mit ADMIN_SETUP_TOKEN)          */
/* ------------------------------------------------------------------ */

function setupTokenOk(given: string) {
  const expected = process.env.ADMIN_SETUP_TOKEN;
  if (!expected || expected.length < 12) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export type SetupState = { step: "start"; error?: string } | { step: "fertig" };

export async function setupAccount(_prev: SetupState, form: FormData): Promise<SetupState> {
  const token = String(form.get("token") ?? "");
  if (!setupTokenOk(token)) return { step: "start", error: "Der Einrichtungs-Code stimmt nicht (oder ADMIN_SETUP_TOKEN ist nicht gesetzt)." };

  const email = norm(form.get("email"));
  const name = String(form.get("name") ?? "").trim().slice(0, 100);
  const password = String(form.get("password") ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { step: "start", error: "Bitte eine gültige E-Mail-Adresse eingeben." };
  if (!name) return { step: "start", error: "Bitte einen Namen eingeben." };
  const problem = passwordProblem(password);
  if (problem) return { step: "start", error: problem };
  if (password !== String(form.get("password2") ?? "")) return { step: "start", error: "Die beiden Passwörter sind nicht gleich." };
  const [exists] = await db.select({ id: schema.adminUsers.id }).from(schema.adminUsers).where(eq(schema.adminUsers.email, email));
  if (exists) return { step: "start", error: "Für diese E-Mail gibt es schon einen Zugang." };
  try {
    // Ohne Bestätigungs-App: das Feld für das App-Geheimnis bleibt leer.
    await db.insert(schema.adminUsers).values({ email, name, passwordHash: await hashPassword(password), totpSecretEnc: "" });
  } catch {
    return { step: "start", error: "Der Zugang konnte nicht angelegt werden (gibt es die E-Mail schon?)." };
  }
  return { step: "fertig" };
}
