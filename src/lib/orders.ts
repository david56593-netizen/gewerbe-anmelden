import "server-only";
import { createHash } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { createInvoice } from "@/lib/invoice";
import { sendPaymentReceived } from "@/lib/order-mail";

export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Auftrag zum geheimen Kundenlink. Der Link selbst wird nicht gespeichert, nur sein SHA-256. */
export async function orderByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.accessTokenHash, tokenHash(token)));
  return o ?? null;
}

/**
 * Zahlung am Auftrag vermerken (Stripe-Webhook oder „Zahlung erhalten“ in der Verwaltung).
 * Mehrfacher Aufruf schadet nicht: Nur die erste Zahlung zählt.
 */
export async function markPaid(orderId: string, note: string, actor: string | null) {
  const res = await db
    .update(schema.orders)
    .set({ paidAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.orders.id, orderId), isNull(schema.orders.paidAt)))
    .returning({ status: schema.orders.status });
  if (!res.length) return false;
  if (res[0].status === "eingegangen") {
    await db.update(schema.orders).set({ status: "bezahlt" }).where(eq(schema.orders.id, orderId));
  }
  await db.insert(schema.orderEvents).values({ orderId, type: "bezahlt", note, actor });
  await createInvoice(orderId).catch((err) => console.error("Rechnung anlegen", err));
  await sendPaymentReceived(orderId).catch((err) => console.error("Mail Zahlung erhalten", err));
  return true;
}
