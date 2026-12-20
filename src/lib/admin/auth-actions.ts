"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { and, count, eq, gt } from "drizzle-orm";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { db, schema } from "@/db";
import { site } from "@/lib/site";
import { decrypt, encrypt } from "@/lib/storage";
import { DUMMY_HASH, hashPassword, passwordProblem, verifyPassword } from "./password";
import { clientInfo, createSession, destroySession } from "./session";
import { newTotpSecret, totpUri, verifyTotp } from "./totp";

export type FormState = { error?: string; email?: string } | undefined;

const WINDOW_MS = 15 * 60_000;
const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 20;

const norm = (email: unknown) => String(email ?? "").trim().toLowerCase().slice(0, 200);

/** Anmeldung mit E-Mail, Passwort und 6-stelligem Code aus der Bestätigungs-App. */
export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const email = norm(form.get("email"));
  const password = String(form.get("password") ?? "");
  const code = String(form.get("code") ?? "");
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
  let step: number | null = null;
  if (user && pwOk && !user.disabled) {
    step = verifyTotp(decrypt(Buffer.from(user.totpSecretEnc, "base64")).toString(), code, user.totpLastStep);
  }
  const ok = !!user && pwOk && !user.disabled && step != null;
  await db.insert(schema.adminLoginAttempts).values({ email, ip, success: ok });
  if (!ok) return { error: "Anmeldung fehlgeschlagen. Bitte E-Mail, Passwort und Code prüfen.", email };

  await db.update(schema.adminUsers).set({ totpLastStep: step, lastLoginAt: new Date() }).where(eq(schema.adminUsers.id, user.id));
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

export type SetupState =
  | { step: "start"; error?: string }
  | { step: "code"; error?: string; secret: string; qr: string; email: string; name: string; token: string; passwordHash: string }
  | { step: "fertig" };

export async function setupAccount(prev: SetupState, form: FormData): Promise<SetupState> {
  const token = String(form.get("token") ?? "");
  if (!setupTokenOk(token)) return { step: "start", error: "Der Einrichtungs-Code stimmt nicht (oder ADMIN_SETUP_TOKEN ist nicht gesetzt)." };

  if (prev.step !== "code") {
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
    const secret = newTotpSecret();
    const qr = await QRCode.toDataURL(totpUri(secret, email, site.name), { margin: 1, width: 220 });
    // Das Passwort wird schon hier nur noch als Hash weitergegeben.
    return { step: "code", secret, qr, email, name, token, passwordHash: await hashPassword(password) };
  }

  // Schritt 2: Code aus der App bestätigen, dann Zugang anlegen.
  const step = verifyTotp(prev.secret, String(form.get("code") ?? ""));
  if (step == null) return { ...prev, error: "Der Code passt nicht. Bitte den aktuellen Code aus der App eingeben." };
  if (!prev.passwordHash?.startsWith("scrypt$")) return { step: "start", error: "Bitte von vorn beginnen." };
  try {
    await db.insert(schema.adminUsers).values({
      email: norm(prev.email),
      name: prev.name.slice(0, 100),
      passwordHash: prev.passwordHash,
      totpSecretEnc: encrypt(Buffer.from(prev.secret)).toString("base64"),
      totpLastStep: step,
    });
  } catch {
    return { step: "start", error: "Der Zugang konnte nicht angelegt werden (gibt es die E-Mail schon?)." };
  }
  return { step: "fertig" };
}
