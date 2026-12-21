"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { einreichen, pruefeLaufende, wartenAufVersand } from "@/lib/einreichen";
import { db, schema } from "@/db";
import type { OrderStatus } from "@/db/schema";
import { CHANNEL_LABEL, CLOSED, isStatus, statusInfo } from "./data";
import { markPaid } from "@/lib/orders";
import { sendSubmitted } from "@/lib/order-mail";
import { requireAdmin } from "./session";

export type ActionState = { ok?: string; error?: string } | undefined;

const uuidOk = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
const text = (v: FormDataEntryValue | null, max = 2000) => String(v ?? "").trim().slice(0, max);

async function log(orderId: string, type: string, note: string | null, actor: string) {
  await db.insert(schema.orderEvents).values({ orderId, type, note, actor });
}

/** Status setzen, mit optionalem Kommentar für den Verlauf. */
export async function setStatus(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = text(form.get("id"), 40);
  const status = text(form.get("status"), 30);
  const comment = text(form.get("comment"));
  if (!uuidOk(id) || !isStatus(status)) return { error: "Ungültige Eingabe." };

  const patch: Partial<typeof schema.orders.$inferInsert> = { status: status as OrderStatus, updatedAt: new Date() };
  if (CLOSED.includes(status as OrderStatus)) patch.closedAt = new Date();
  else patch.closedAt = null;
  if (status === "bezahlt") patch.paidAt = new Date();
  await db.update(schema.orders).set(patch).where(eq(schema.orders.id, id));
  await log(id, "status", `Status: ${statusInfo(status).label}${comment ? ` – ${comment}` : ""}`, admin.email);
  revalidatePath(`/admin/auftrag/${id}`);
  return { ok: "Status gespeichert." };
}

/** Beim Gewerbeamt eingereicht: Amt und Weg (E-Mail, Fax, Post) festhalten. */
export async function markSubmitted(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = text(form.get("id"), 40);
  const authority = text(form.get("authority"), 300);
  const channel = text(form.get("channel"), 10);
  const comment = text(form.get("comment"));
  if (!uuidOk(id)) return { error: "Ungültige Eingabe." };
  if (!authority) return { error: "Bitte das Gewerbeamt angeben." };
  if (!CHANNEL_LABEL[channel]) return { error: "Bitte den Weg auswählen." };
  await db
    .update(schema.orders)
    .set({ status: "eingereicht", authorityName: authority, submissionChannel: channel, submittedAt: new Date(), closedAt: null, updatedAt: new Date() })
    .where(eq(schema.orders.id, id));
  await log(id, "eingereicht", `Eingereicht bei ${authority} per ${CHANNEL_LABEL[channel]}${comment ? ` – ${comment}` : ""}`, admin.email);
  // Kunde bekommt einmal Bescheid (bei späteren Korrekturen von Amt oder Weg nicht noch einmal).
  if (form.get("notify") === "on") await sendSubmitted(id).catch((err) => console.error("Mail eingereicht", err));
  revalidatePath(`/admin/auftrag/${id}`);
  return { ok: "Als eingereicht gespeichert." };
}

/** Zahlung von Hand bestätigen (z. B. Überweisung), solange Stripe noch nicht angebunden ist. */
export async function confirmPayment(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = text(form.get("id"), 40);
  if (!uuidOk(id)) return { error: "Ungültige Eingabe." };
  await db
    .update(schema.payments)
    .set({ status: "bezahlt", paidAt: new Date() })
    .where(and(eq(schema.payments.orderId, id), eq(schema.payments.status, "offen"), eq(schema.payments.provider, "ueberweisung")));
  await markPaid(id, "Zahlung von Hand bestätigt", admin.email);
  revalidatePath(`/admin/auftrag/${id}`);
  return { ok: "Zahlung bestätigt." };
}

export async function saveNote(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = text(form.get("id"), 40);
  const note = text(form.get("note"), 5000);
  if (!uuidOk(id)) return { error: "Ungültige Eingabe." };
  await db.update(schema.orders).set({ internalNote: note || null, updatedAt: new Date() }).where(eq(schema.orders.id, id));
  await log(id, "notiz", "Interne Notiz geändert", admin.email);
  revalidatePath(`/admin/auftrag/${id}`);
  return { ok: "Notiz gespeichert." };
}

/** Ausweiskopie sofort löschen (z. B. sobald das Amt den Antrag angenommen hat). */
export async function deleteIdNow(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = text(form.get("id"), 40);
  if (!uuidOk(id)) return { error: "Ungültige Eingabe." };
  const res = await db
    .update(schema.uploads)
    .set({ encryptedData: null, deletedAt: new Date() })
    .where(and(eq(schema.uploads.orderId, id), eq(schema.uploads.kind, "ausweis"), isNotNull(schema.uploads.encryptedData)))
    .returning({ id: schema.uploads.id });
  if (!res.length) return { error: "Kein Ausweis gespeichert." };
  await db.update(schema.orders).set({ idStatus: "geloescht", updatedAt: new Date() }).where(eq(schema.orders.id, id));
  await log(id, "ausweis_geloescht", "Ausweiskopie gelöscht", admin.email);
  revalidatePath(`/admin/auftrag/${id}`);
  return { ok: "Ausweiskopie gelöscht." };
}

/** Jetzt automatisch einreichen (Fax → E-Mail → Post), optional bei einem von Hand gewählten Amt. */
export async function submitAutomatically(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = text(form.get("id"), 40);
  const amtId = Number(text(form.get("amtId"), 12)) || undefined;
  if (!uuidOk(id)) return { error: "Ungültige Eingabe." };
  const r = await einreichen(id, { amtId, actor: admin.email });
  if (r.stand === "laeuft") after(() => wartenAufVersand(id).catch((err) => console.error("Fax-Status", err)));
  revalidatePath(`/admin/auftrag/${id}`);
  if (r.stand === "eingereicht") return { ok: r.text };
  if (r.stand === "laeuft") return { ok: `${r.text}. Das Ergebnis erscheint hier in ein bis zwei Minuten.` };
  return { error: r.text };
}

/** Stand eines laufenden Faxes beim Anbieter abfragen. */
export async function checkDispatch(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = text(form.get("id"), 40);
  if (!uuidOk(id)) return { error: "Ungültige Eingabe." };
  await pruefeLaufende(id);
  revalidatePath(`/admin/auftrag/${id}`);
  return { ok: "Stand abgefragt." };
}
