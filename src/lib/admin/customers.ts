import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { likeTerm } from "@/components/admin/ui";

/**
 * Wie beim Grundbuchportal: Kunden gibt es nicht als eigene Tabelle. Ein Kunde sind alle Aufträge mit derselben
 * E-Mail-Adresse (Groß-/Kleinschreibung und Leerzeichen egal).
 */
export const CUSTOMER_KEY = sql`lower(trim(o.email))`;
export const CUSTOMER_PAGE_SIZE = 50;

function matchOrder(q: string): SQL | undefined {
  const words = q.split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return undefined;
  const parts = words.map((w) => {
    const like = likeTerm(w);
    const digits = w.replace(/\D/g, "");
    return sql`(
      m.email ilike ${like} or m.first_name ilike ${like} or m.last_name ilike ${like} or m.company ilike ${like}
      or m.business_postal_code ilike ${like} or m.business_city ilike ${like} or m.activity ilike ${like}
      or m.order_number ilike ${like} or m.phone ilike ${like}
      ${digits.length >= 4 ? sql`or regexp_replace(coalesce(m.phone, ''), '\\D', '', 'g') like ${`%${digits}%`}` : sql``}
      or exists (select 1 from invoices mi where mi.order_id = m.id and mi.number ilike ${like})
    )`;
  });
  return sql.join(parts, sql` and `);
}

export type CustomerRow = {
  key: string;
  email: string;
  name: string;
  company: string | null;
  phone: string | null;
  city: string;
  auftraege: number;
  rechnungen: number;
  bezahlt_cents: number;
  letzter: Date;
};

export async function listCustomers(q: string, page: number) {
  const match = matchOrder(q);
  const where = match ? sql`where ${CUSTOMER_KEY} in (select lower(trim(m.email)) from orders m where ${match})` : sql``;
  const [rows, [{ n }]] = await Promise.all([
    db.execute(sql`
      select ${CUSTOMER_KEY} as key,
        (array_agg(o.email order by o.created_at desc))[1] as email,
        (array_agg(o.first_name || ' ' || o.last_name order by o.created_at desc))[1] as name,
        (array_agg(o.company order by o.created_at desc))[1] as company,
        (array_agg(o.phone order by o.created_at desc))[1] as phone,
        (array_agg(o.business_postal_code || ' ' || o.business_city order by o.created_at desc))[1] as city,
        count(*)::int as auftraege,
        count(i.id)::int as rechnungen,
        coalesce(sum(o.price_cents) filter (where o.paid_at is not null), 0)::int as bezahlt_cents,
        max(o.created_at) as letzter
      from orders o left join invoices i on i.order_id = o.id
      ${where}
      group by 1 order by max(o.created_at) desc
      limit ${CUSTOMER_PAGE_SIZE} offset ${(page - 1) * CUSTOMER_PAGE_SIZE}`) as unknown as Promise<CustomerRow[]>,
    db.execute(sql`select count(distinct ${CUSTOMER_KEY})::int as n from orders o ${where}`) as unknown as Promise<{ n: number }[]>,
  ]);
  return { rows, total: n };
}

export type CustomerOrder = {
  id: string;
  order_number: string;
  status: string;
  created_at: Date;
  legal_form: string;
  kind: string;
  activity: string;
  business_postal_code: string;
  business_city: string;
  price_cents: number;
  paid_at: Date | null;
  first_name: string;
  last_name: string;
  company: string | null;
  email: string;
  phone: string | null;
  invoice_id: number | null;
  invoice_number: string | null;
  invoice_date: Date | null;
};

export async function customerOrders(key: string) {
  return (await db.execute(sql`
    select o.id, o.order_number, o.status, o.created_at, o.legal_form, o.kind, o.activity, o.business_postal_code, o.business_city,
      o.price_cents, o.paid_at, o.first_name, o.last_name, o.company, o.email, o.phone,
      i.id as invoice_id, i.number as invoice_number, i.issued_at as invoice_date
    from orders o left join invoices i on i.order_id = o.id
    where ${CUSTOMER_KEY} = ${key.trim().toLowerCase()}
    order by o.created_at desc`)) as unknown as CustomerOrder[];
}

export const customerHref = (email: string) => `/admin/kunden/${encodeURIComponent(email.trim().toLowerCase())}`;
