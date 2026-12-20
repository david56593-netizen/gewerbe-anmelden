import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

// Aufbau wie beim Grundbuchportal: Zeiträume in Berliner Zeit, Verlauf je Stunde/Tag/Monat.
export const ZEITRAEUME = [
  { id: "heute", label: "Heute" },
  { id: "gestern", label: "Gestern" },
  { id: "woche", label: "Letzte 7 Tage" },
  { id: "monat", label: "Dieser Monat" },
  { id: "30tage", label: "Letzte 30 Tage" },
  { id: "alle", label: "Gesamt" },
] as const;
export type Zeitraum = (typeof ZEITRAEUME)[number]["id"];

const TZ = "Europe/Berlin";

function range(z: Zeitraum) {
  const today = sql`(date_trunc('day', now() at time zone ${TZ}) at time zone ${TZ})`;
  const now = sql`now() + interval '1 minute'`;
  switch (z) {
    case "heute":
      return { from: today, to: now, unit: "hour" as const };
    case "gestern":
      return { from: sql`(${today} - interval '1 day')`, to: today, unit: "hour" as const };
    case "woche":
      return { from: sql`(${today} - interval '6 days')`, to: now, unit: "day" as const };
    case "monat":
      return { from: sql`(date_trunc('month', now() at time zone ${TZ}) at time zone ${TZ})`, to: now, unit: "day" as const };
    case "30tage":
      return { from: sql`(${today} - interval '29 days')`, to: now, unit: "day" as const };
    default:
      return { from: sql`(select coalesce(min(created_at), now()) from orders)`, to: now, unit: "month" as const };
  }
}

export const METHOD_LABEL: Record<string, string> = {
  karte: "Karte",
  sepa: "SEPA-Lastschrift",
  paypal: "PayPal",
  ueberweisung: "Überweisung",
  sonstige: "Sonstige",
};

const rows = async <T,>(q: ReturnType<typeof sql>) => (await db.execute(q)) as unknown as T[];

/** Zahlungsart eines bezahlten Auftrags: letzte erfolgreiche Zahlung, sonst „sonstige“ (z. B. von Hand als bezahlt markiert). */
const METHOD = sql`coalesce((select p.method from payments p where p.order_id = o.id and p.status = 'bezahlt' order by p.paid_at desc nulls last limit 1), 'sonstige')`;

export async function dashboardStats(z: Zeitraum) {
  const { from, to, unit } = range(z);
  const step = sql.raw(`'1 ${unit}'`);
  const unitRaw = sql.raw(`'${unit}'`);

  const [orders] = await rows<{ gueltig: number; offen: number; erledigt: number; unbezahlt: number }>(sql`
    select count(*) filter (where status <> 'storniert')::int gueltig,
      count(*) filter (where status in ('eingegangen','bezahlt','rueckfrage'))::int offen,
      count(*) filter (where status in ('eingereicht','bestaetigt','abgeschlossen'))::int erledigt,
      count(*) filter (where paid_at is null and status not in ('storniert','abgelehnt'))::int unbezahlt
    from orders where created_at >= ${from} and created_at < ${to}`);

  const [kunden] = await rows<{ kunden: number; neu: number; firmen: number }>(sql`
    with r as (select lower(trim(email)) e, legal_form from orders where created_at >= ${from} and created_at < ${to})
    select count(distinct e)::int kunden,
      (select count(*)::int from (select lower(trim(email)) e, min(created_at) first from orders group by 1) f
        where f.first >= ${from} and f.first < ${to}) neu,
      count(distinct e) filter (where legal_form <> 'einzel')::int firmen
    from r`);

  const zahlungen = await rows<{ method: string; n: number; cents: number }>(sql`
    select ${METHOD} method, count(*)::int n, coalesce(sum(o.price_cents), 0)::int cents
    from orders o where o.paid_at >= ${from} and o.paid_at < ${to} and o.status <> 'storniert'
    group by 1 order by 3 desc`);

  const [einreichung] = await rows<{ email: number; fax: number; post: number }>(sql`
    select count(*) filter (where submission_channel = 'email')::int email,
      count(*) filter (where submission_channel = 'fax')::int fax,
      count(*) filter (where submission_channel = 'post')::int post
    from orders where submitted_at >= ${from} and submitted_at < ${to}`);

  const verlauf = await rows<{ t: string; auftraege: number; umsatz: number }>(sql`
    with b as (
      select generate_series(date_trunc(${unitRaw}, ${from} at time zone ${TZ}), date_trunc(${unitRaw}, (${to} - interval '1 minute') at time zone ${TZ}), ${step}::interval) t
    )
    select to_char(b.t, 'YYYY-MM-DD"T"HH24:MI') t,
      (select count(*)::int from orders o where o.status <> 'storniert' and date_trunc(${unitRaw}, o.created_at at time zone ${TZ}) = b.t) auftraege,
      (select coalesce(sum(o.price_cents), 0)::int from orders o where o.status <> 'storniert' and o.paid_at is not null and date_trunc(${unitRaw}, o.paid_at at time zone ${TZ}) = b.t) umsatz
    from b order by b.t`);

  const amtsverteilung = await rows<{ name: string; n: number }>(sql`
    select coalesce(nullif(authority_name, ''), 'Noch nicht eingereicht') name, count(*)::int n
    from orders where created_at >= ${from} and created_at < ${to} and status <> 'storniert'
    group by 1 order by 2 desc limit 6`);

  const umsatz = zahlungen.reduce((a, b) => a + b.cents, 0);
  return { orders, kunden, zahlungen, umsatz, einreichung, verlauf, unit, amtsverteilung };
}
