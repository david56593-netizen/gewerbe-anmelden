import "server-only";
import { and, count, desc, eq, gt, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import type { OrderStatus } from "@/db/schema";
import type { Antrag } from "@/lib/order-input";
import { decrypt } from "@/lib/storage";
import { likeTerm } from "@/components/admin/ui";

export const STATUS: { id: OrderStatus; label: string; tone: string }[] = [
  { id: "eingegangen", label: "Eingegangen", tone: "bg-amber-100 text-amber-900" },
  { id: "bezahlt", label: "Bezahlt", tone: "bg-sky-100 text-sky-900" },
  { id: "eingereicht", label: "Beim Gewerbeamt", tone: "bg-indigo-100 text-indigo-900" },
  { id: "rueckfrage", label: "Rückfrage", tone: "bg-orange-100 text-orange-900" },
  { id: "bestaetigt", label: "Gewerbeschein da", tone: "bg-teal-100 text-teal-900" },
  { id: "abgeschlossen", label: "Abgeschlossen", tone: "bg-green-100 text-green-900" },
  { id: "abgelehnt", label: "Abgelehnt", tone: "bg-red-100 text-red-800" },
  { id: "storniert", label: "Storniert", tone: "bg-slate-200 text-slate-700" },
];
export const statusInfo = (s: string) => STATUS.find((x) => x.id === s) ?? { id: s, label: s, tone: "bg-slate-100" };
export const isStatus = (s: string): s is OrderStatus => STATUS.some((x) => x.id === s);
/** Status, nach denen die Löschfristen laufen. */
export const CLOSED: OrderStatus[] = ["abgeschlossen", "abgelehnt", "storniert"];
/** Offene Arbeit: alles, was noch nicht beim Amt oder fertig ist. */
const TODO: OrderStatus[] = ["eingegangen", "bezahlt", "rueckfrage"];

export const CHANNEL_LABEL: Record<string, string> = { email: "E-Mail", fax: "Fax", post: "Post" };

export const PAYMENT_LABEL: Record<string, string> = { karte: "Kreditkarte", paypal: "PayPal", sepa: "Lastschrift", ueberweisung: "Überweisung" };
export const PAYMENT_STATUS: Record<string, string> = { offen: "offen", bezahlt: "bezahlt", fehlgeschlagen: "fehlgeschlagen" };

export const PAGE_SIZE = 50;

export async function dashboardCounts() {
  const rows = await db.select({ status: schema.orders.status, n: count() }).from(schema.orders).groupBy(schema.orders.status);
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<OrderStatus, number>>;
  const [{ unpaid }] = await db
    .select({ unpaid: count() })
    .from(schema.orders)
    .where(and(isNull(schema.orders.paidAt), sql`${schema.orders.status} not in ('storniert', 'abgelehnt')`));
  return {
    by,
    total: rows.reduce((a, r) => a + r.n, 0),
    neu: (by.eingegangen ?? 0) + (by.bezahlt ?? 0),
    rueckfrage: by.rueckfrage ?? 0,
    beimAmt: by.eingereicht ?? 0,
    zahlungOffen: unpaid,
  };
}
export type Counts = Awaited<ReturnType<typeof dashboardCounts>>;

export async function listOrders(f: { q: string; status: string; merkmal: string; seite: number }) {
  const where: SQL[] = [];
  if (f.status === "offen") where.push(inArray(schema.orders.status, TODO));
  else if (isStatus(f.status)) where.push(eq(schema.orders.status, f.status));
  if (f.merkmal === "zahlung_offen") where.push(isNull(schema.orders.paidAt), sql`${schema.orders.status} not in ('storniert', 'abgelehnt')`);
  if (f.merkmal === "mit_ausweis") where.push(eq(schema.orders.idStatus, "hochgeladen"));
  for (const w of f.q.trim().split(/\s+/).filter(Boolean).slice(0, 5)) {
    const t = likeTerm(w);
    where.push(
      or(
        ilike(schema.orders.orderNumber, t),
        ilike(schema.orders.firstName, t),
        ilike(schema.orders.lastName, t),
        ilike(schema.orders.company, t),
        ilike(schema.orders.email, t),
        ilike(schema.orders.businessCity, t),
        ilike(schema.orders.businessPostalCode, t),
        ilike(schema.orders.activity, t),
      )!,
    );
  }
  const cond = where.length ? and(...where) : undefined;
  const page = Math.max(1, f.seite);
  const [rows, [{ n }]] = await Promise.all([
    db
      .select({
        id: schema.orders.id,
        orderNumber: schema.orders.orderNumber,
        status: schema.orders.status,
        firstName: schema.orders.firstName,
        lastName: schema.orders.lastName,
        company: schema.orders.company,
        legalForm: schema.orders.legalForm,
        businessPostalCode: schema.orders.businessPostalCode,
        businessCity: schema.orders.businessCity,
        activity: schema.orders.activity,
        priceCents: schema.orders.priceCents,
        paidAt: schema.orders.paidAt,
        idStatus: schema.orders.idStatus,
        authorityName: schema.orders.authorityName,
        createdAt: schema.orders.createdAt,
      })
      .from(schema.orders)
      .where(cond)
      .orderBy(desc(schema.orders.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(schema.orders).where(cond),
  ]);
  return { rows, total: n, page };
}

export async function recentOrders(limit = 8) {
  return (await listOrders({ q: "", status: "", merkmal: "", seite: 1 })).rows.slice(0, limit);
}

export async function orderDetail(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, id));
  if (!order) return null;
  const [uploads, events, payments, [invoice]] = await Promise.all([
    db
      .select({
        id: schema.uploads.id,
        kind: schema.uploads.kind,
        mimeType: schema.uploads.mimeType,
        sizeBytes: schema.uploads.sizeBytes,
        createdAt: schema.uploads.createdAt,
        deletedAt: schema.uploads.deletedAt,
      })
      .from(schema.uploads)
      .where(eq(schema.uploads.orderId, id)),
    db.select().from(schema.orderEvents).where(eq(schema.orderEvents.orderId, id)).orderBy(desc(schema.orderEvents.createdAt)),
    db.select().from(schema.payments).where(eq(schema.payments.orderId, id)).orderBy(desc(schema.payments.createdAt)),
    db.select({ id: schema.invoices.id, number: schema.invoices.number }).from(schema.invoices).where(eq(schema.invoices.orderId, id)),
  ]);
  return { order, uploads, events, payments, invoice };
}

/** Entschlüsselte Antragsdaten oder null, wenn sie nach Ablauf der Frist gelöscht wurden. */
export function antragOf(o: { dataEnc: Buffer | null }): Antrag | null {
  if (!o.dataEnc) return null;
  return JSON.parse(decrypt(o.dataEnc).toString("utf8")) as Antrag;
}

export const formatEuro = (cents: number) =>
  (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

/** Festhalten, wer wann personenbezogene Daten angesehen hat (höchstens einmal pro halbe Stunde, Person und Art). */
export async function logView(orderId: string, actor: string, note: string) {
  const [recent] = await db
    .select({ id: schema.orderEvents.id })
    .from(schema.orderEvents)
    .where(
      and(
        eq(schema.orderEvents.orderId, orderId),
        eq(schema.orderEvents.type, "angesehen"),
        eq(schema.orderEvents.actor, actor),
        eq(schema.orderEvents.note, note),
        gt(schema.orderEvents.createdAt, new Date(Date.now() - 30 * 60_000)),
      ),
    )
    .limit(1);
  if (!recent) await db.insert(schema.orderEvents).values({ orderId, type: "angesehen", note, actor });
}
