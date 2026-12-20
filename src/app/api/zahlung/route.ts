import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { LEGAL_FORMS } from "@/lib/order-input";
import { orderByToken } from "@/lib/orders";
import { PAYMENT_METHODS, methodsOffered } from "@/lib/payment";
import { stripe } from "@/lib/stripe";

/** Zahlungsart gewählt: Stripe Checkout starten oder Überweisung vermerken. Wie beim Grundbuchportal. */
const input = z.object({ token: z.string().min(10).max(100), method: z.enum(PAYMENT_METHODS.map((m) => m.id) as [string, ...string[]]) });

const STRIPE_TYPES: Record<string, "card" | "sepa_debit" | "paypal"> = { karte: "card", sepa: "sepa_debit", paypal: "paypal" };

export async function POST(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Ungültige Anfrage" }, { status: 400 });
  const { token, method } = parsed.data;
  if (!methodsOffered().some((m) => m.id === method)) return Response.json({ error: "Diese Zahlungsart ist nicht verfügbar." }, { status: 400 });

  const order = await orderByToken(token);
  if (!order) return Response.json({ error: "Auftrag nicht gefunden" }, { status: 404 });
  if (order.paidAt) return Response.json({ error: "Dieser Auftrag ist bereits bezahlt." }, { status: 409 });
  if (order.status === "storniert" || order.status === "abgelehnt") return Response.json({ error: "Dieser Auftrag ist storniert." }, { status: 409 });

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;
  const thanks = `${site}/bestellung/danke?t=${token}`;

  // Überweisung: kein Stripe nötig, Zahlung bleibt offen bis zum Geldeingang.
  if (method === "ueberweisung") {
    await db.delete(schema.payments).where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, "offen")));
    await db.insert(schema.payments).values({ orderId: order.id, provider: "ueberweisung", method, amountCents: order.priceCents });
    await db.insert(schema.orderEvents).values({ orderId: order.id, type: "zahlungsart", note: "Kunde zahlt per Überweisung" });
    return Response.json({ redirectUrl: `${thanks}&zahlung=ueberweisung` });
  }

  // Entwicklung ohne Stripe-Schlüssel
  if (!stripe) return Response.json({ redirectUrl: `${thanks}&test=1` });

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    locale: "de",
    // Nur die gewählte Zahlungsart anbieten (muss im Stripe-Dashboard aktiviert sein)
    allowed_payment_method_types: [STRIPE_TYPES[method]],
    customer_email: order.email,
    client_reference_id: order.id,
    metadata: { orderId: order.id, orderNumber: order.orderNumber },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: order.priceCents,
          product_data: { name: `Gewerbeanmeldung ${LEGAL_FORMS[order.legalForm]?.label ?? ""} – Servicegebühr (${order.orderNumber})`.replace("  ", " ") },
        },
      },
    ],
    success_url: thanks,
    cancel_url: `${site}/auftrag/${token}/bezahlen?abgebrochen=1`,
  });

  await db.insert(schema.payments).values({ orderId: order.id, checkoutSessionId: session.id, method, amountCents: order.priceCents });
  return Response.json({ redirectUrl: session.url });
}
