import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { InvoiceItem } from "@/db/schema";
import { KIND_LABEL, LEGAL_FORMS, type Antrag } from "@/lib/order-input";
import { PAYMENT_LABEL } from "@/lib/admin/data";
import { site, vatActive } from "@/lib/site";
import { decrypt } from "@/lib/storage";

const dateDe = (d: Date) => d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });

export function invoiceTotals(items: InvoiceItem[]) {
  let net = 0;
  let vat = 0;
  for (const i of items) {
    const n = Math.round(i.grossCents / (1 + i.vatRate / 100));
    net += n;
    vat += i.grossCents - n;
  }
  return { netCents: net, vatCents: vat, totalCents: net + vat };
}

/**
 * Rechnung zum Auftrag anlegen (einmal je Auftrag), bei Zahlungseingang.
 * Empfänger: Firma bzw. Name mit Wohnanschrift (bei Firmen die Betriebsstätte), wie im Antrag angegeben.
 */
export async function createInvoice(orderId: string, at = new Date()) {
  const [existing] = await db.select().from(schema.invoices).where(eq(schema.invoices.orderId, orderId));
  if (existing) return { invoice: existing, created: false };
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!order) throw new Error("Auftrag nicht gefunden");
  const d: Partial<Antrag> = order.dataEnc ? JSON.parse(decrypt(order.dataEnc).toString("utf8")) : {};
  const firma = order.legalForm !== "einzel";
  const p = firma && !d.same ? "b" : "w";
  const g = (k: string) => ((d as Record<string, unknown>)[`${p}_${k}`] as string | undefined) ?? "";

  const payments = await db.select().from(schema.payments).where(eq(schema.payments.orderId, orderId));
  const paid = payments.find((x) => x.status === "bezahlt");
  const vat = vatActive ? site.invoice.vatRatePercent : 0;
  const items: InvoiceItem[] = [
    {
      text: `Antragsservice Gewerbeanmeldung (${KIND_LABEL[order.kind] ?? order.kind}, ${LEGAL_FORMS[order.legalForm]?.label ?? order.legalForm}) für den Betrieb in ${order.businessPostalCode} ${order.businessCity}`,
      grossCents: order.priceCents,
      vatRate: vat,
    },
  ];
  const paymentNote = order.paidAt
    ? `Bereits bezahlt am ${dateDe(order.paidAt)}${paid?.method ? ` per ${PAYMENT_LABEL[paid.method] ?? paid.method}` : ""}. Vielen Dank.`
    : `Bitte zahlen Sie den Betrag unter Angabe der Auftragsnummer ${order.orderNumber}.`;

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(schema.invoices)
      .values({
        number: `vorläufig-${crypto.randomUUID()}`,
        orderId,
        issuedAt: at,
        serviceDate: order.paidAt ?? at,
        customer: {
          name: `${order.firstName} ${order.lastName}`,
          company: firma ? order.company : null,
          street: [g("str"), g("nr")].filter(Boolean).join(" "),
          postalCode: g("plz"),
          city: g("ort"),
          email: order.email,
        },
        items,
        ...invoiceTotals(items),
        paymentNote,
      })
      .returning();
    const number = `RE-${at.getFullYear()}-${String(row.id).padStart(5, "0")}`;
    const [invoice] = await tx.update(schema.invoices).set({ number }).where(eq(schema.invoices.id, row.id)).returning();
    await tx.insert(schema.orderEvents).values({ orderId, type: "rechnung_erstellt", note: `Rechnung ${number} erstellt` });
    return { invoice, created: true };
  });
}
