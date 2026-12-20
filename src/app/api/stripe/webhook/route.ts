import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db, schema } from "@/db";
import { markPaid } from "@/lib/orders";
import { stripe } from "@/lib/stripe";

/**
 * Stripe meldet Zahlungseingänge. Im Stripe-Dashboard Endpoint https://<domain>/api/stripe/webhook anlegen mit
 * checkout.session.completed, checkout.session.async_payment_succeeded und checkout.session.async_payment_failed.
 * Die beiden async-Events braucht die SEPA-Lastschrift (beim Grundbuchportal fehlen sie noch).
 */
export async function POST(request: Request) {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return new Response("Stripe nicht konfiguriert", { status: 501 });
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, request.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return new Response("Ungültige Signatur", { status: 400 });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    const orderId = session.metadata?.orderId;
    if (orderId && session.payment_status === "paid") {
      await db
        .update(schema.payments)
        .set({ status: "bezahlt", paidAt: new Date(), paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null })
        .where(eq(schema.payments.checkoutSessionId, session.id));
      await markPaid(orderId, "Zahlung über Stripe eingegangen", null);
    }
  }
  if (event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object;
    await db.update(schema.payments).set({ status: "fehlgeschlagen" }).where(eq(schema.payments.checkoutSessionId, session.id));
    const orderId = session.metadata?.orderId;
    if (orderId) await db.insert(schema.orderEvents).values({ orderId, type: "zahlung_fehlgeschlagen", note: "Lastschrift fehlgeschlagen" });
  }
  return Response.json({ received: true });
}
