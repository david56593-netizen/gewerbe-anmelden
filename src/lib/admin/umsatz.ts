import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { site, vatActive } from "@/lib/site";

export type UmsatzRow = {
  day: string; // YYYY-MM-DD bzw. YYYY-MM bei Monatszeilen
  total_n: number;
  total_cents: number;
  paid_n: number;
  paid_cents: number;
  storniert_n: number;
};

const NUM_KEYS = ["total_n", "total_cents", "paid_n", "paid_cents", "storniert_n"] as const;

/** Tageswerte nach deutscher Zeit, neueste zuerst. Gezählt wird am Bestelltag (wie beim Grundbuchportal). */
export async function dailyUmsatz(from: string, to: string): Promise<UmsatzRow[]> {
  return (await db.execute(sql`
    with days as (select d::date as day from generate_series(${from}::date, ${to}::date, interval '1 day') d),
    agg as (
      select (created_at at time zone 'Europe/Berlin')::date as day,
        count(*) filter (where status <> 'storniert') total_n,
        coalesce(sum(price_cents) filter (where status <> 'storniert'), 0) total_cents,
        count(*) filter (where paid_at is not null and status <> 'storniert') paid_n,
        coalesce(sum(price_cents) filter (where paid_at is not null and status <> 'storniert'), 0) paid_cents,
        count(*) filter (where status = 'storniert') storniert_n
      from orders
      where created_at >= (${from}::date)::timestamp at time zone 'Europe/Berlin'
        and created_at < (${to}::date + 1)::timestamp at time zone 'Europe/Berlin'
      group by 1
    )
    select to_char(days.day, 'YYYY-MM-DD') as day,
      ${sql.raw(NUM_KEYS.map((k) => `coalesce(agg.${k}, 0)::int as ${k}`).join(", "))}
    from days left join agg on agg.day = days.day
    order by days.day desc`)) as unknown as UmsatzRow[];
}

export function byMonth(days: UmsatzRow[]) {
  const months = new Map<string, { sum: UmsatzRow; days: UmsatzRow[] }>();
  for (const d of days) {
    const key = d.day.slice(0, 7);
    let m = months.get(key);
    if (!m) months.set(key, (m = { sum: { ...Object.fromEntries(NUM_KEYS.map((k) => [k, 0])), day: key } as UmsatzRow, days: [] }));
    for (const k of NUM_KEYS) m.sum[k] += d[k];
    m.days.push(d);
  }
  return [...months.values()];
}

export function kennzahlen(r: UmsatzRow) {
  const vat = vatActive ? site.invoice.vatRatePercent : 0;
  const paidNet = Math.round(r.paid_cents / (1 + vat / 100));
  return { paidNet, vatCents: r.paid_cents - paidNet, quote: r.total_n ? Math.round((r.paid_n / r.total_n) * 100) : null };
}
