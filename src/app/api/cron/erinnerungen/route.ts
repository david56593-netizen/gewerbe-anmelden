import { and, gt, isNull, lt, notInArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { cronAuthorized } from "@/lib/cron/auth";
import { pruefeLaufende } from "@/lib/einreichen";
import { ERINNERUNGEN } from "@/lib/mail/customer";
import { alreadySent, sendReminder } from "@/lib/order-mail";

const DAY = 86_400_000;

/**
 * Täglicher Lauf (Vercel Cron, siehe vercel.json): Zahlungserinnerungen für unbezahlte Aufträge.
 * Tag 2 Erinnerung, Tag 5 zweite Erinnerung (ERINNERUNGEN in src/lib/mail/customer.ts). Jede Stufe einmal;
 * hat der Lauf Tage verpasst, geht nur die höchste fällige Stufe raus. Stornierte/abgelehnte Aufträge bleiben außen vor.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response("Nicht erlaubt", { status: 401 });
  const now = Date.now();
  // Nebenbei: Faxe ans Gewerbeamt, deren Ergebnis noch aussteht, beim Anbieter abfragen.
  await pruefeLaufende().catch((err) => console.error("Fax-Status", err));
  const result: Record<string, number> = Object.fromEntries(ERINNERUNGEN.map((e) => [e.kind, 0]));

  const candidates = await db
    .select({ id: schema.orders.id, createdAt: schema.orders.createdAt })
    .from(schema.orders)
    .where(
      and(
        isNull(schema.orders.paidAt),
        notInArray(schema.orders.status, ["storniert", "abgelehnt"]),
        lt(schema.orders.createdAt, new Date(now - ERINNERUNGEN[0].tag * DAY)),
        gt(schema.orders.createdAt, new Date(now - 30 * DAY)),
      ),
    )
    .limit(200);

  for (const o of candidates) {
    const age = (now - +o.createdAt) / DAY;
    const due = [...ERINNERUNGEN].reverse().find((e) => age >= e.tag);
    if (!due) continue;
    let done = false;
    for (const e of ERINNERUNGEN.slice(ERINNERUNGEN.indexOf(due))) if (await alreadySent(o.id, e.kind)) done = true;
    if (done) continue;
    const r = await sendReminder(o.id, due.kind);
    if (r?.status === "gesendet") result[due.kind]++;
  }
  return Response.json(result);
}
