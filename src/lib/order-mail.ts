import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendMail, type MailResult } from "@/lib/admin/mail";
import { bestellbestaetigung, eingereicht, erinnerung, zahlungErhalten, type ErinnerungKind, type MailOrder } from "@/lib/mail/customer";
import type { RenderedMail } from "@/lib/mail/layout";
import { decrypt } from "@/lib/storage";

type Order = typeof schema.orders.$inferSelect;

/**
 * Versand der Kunden-Mails (wie beim Grundbuchportal). Die Texte stehen in src/lib/mail/customer.ts.
 * Jede Mail landet im Auftragsverlauf als „<art>_gesendet“ oder „<art>_fehlgeschlagen“.
 */
async function load(orderId: string) {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  return o ?? null;
}

function mailOrder(o: Order): MailOrder | null {
  if (!o.accessTokenEnc) return null;
  return { ...o, token: decrypt(o.accessTokenEnc).toString("utf8") };
}

async function deliver(order: Order, kind: string, mail: RenderedMail): Promise<MailResult> {
  const r = await sendMail({ to: order.email, subject: mail.subject, text: mail.text, html: mail.html });
  await db.insert(schema.orderEvents).values({
    orderId: order.id,
    type: r.status === "gesendet" ? `${kind}_gesendet` : `${kind}_fehlgeschlagen`,
    note: `E-Mail „${mail.subject}“ an ${order.email}${r.provider === "test" ? " (Testmodus, nicht verschickt)" : ""}${r.error ? ` – ${r.error}` : ""}`,
  });
  return r;
}

/** Wurde diese Mail für den Auftrag schon erfolgreich verschickt? (Jede Art nur einmal.) */
export async function alreadySent(orderId: string, kind: string) {
  const [row] = await db
    .select({ id: schema.orderEvents.id })
    .from(schema.orderEvents)
    .where(and(eq(schema.orderEvents.orderId, orderId), eq(schema.orderEvents.type, `${kind}_gesendet`)))
    .limit(1);
  return !!row;
}

async function once(orderId: string, kind: string, build: (o: Order, m: MailOrder) => RenderedMail) {
  const o = await load(orderId);
  const m = o && mailOrder(o);
  if (!o || !m || (await alreadySent(o.id, kind))) return null;
  return deliver(o, kind, build(o, m));
}

/** Direkt nach der Bestellung: Bestätigung mit Zahlungslink. */
export const sendOrderConfirmation = (orderId: string) => once(orderId, "bestaetigung", (_o, m) => bestellbestaetigung(m));

/** Nach Zahlungseingang (Stripe oder von Hand). */
export const sendPaymentReceived = (orderId: string) => once(orderId, "zahlung_mail", (o, m) => zahlungErhalten(m, !!o.submittedAt));

/** Beim Gewerbeamt eingereicht (einmal je Auftrag; bei offener Zahlung mit Bezahl-Kasten). */
export const sendSubmitted = (orderId: string) => once(orderId, "eingereicht_mail", (o, m) => eingereicht(m, !!o.paidAt));

/** Zahlungserinnerung (täglicher Job). */
export const sendReminder = (orderId: string, kind: ErinnerungKind) => once(orderId, kind, (_o, m) => erinnerung(m, kind));
