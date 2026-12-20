import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { desc, eq, sql } from "drizzle-orm";
import { PageHeader } from "@/components/admin/ui";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/admin/session";
import { formatEuro } from "@/lib/admin/data";
import { vatActive } from "@/lib/site";

export const metadata: Metadata = { title: "Rechnungen" };

export default function Page(props: PageProps<"/admin/rechnungen">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Rechnungen werden geladen …</p>}>
      <Rechnungen {...props} />
    </Suspense>
  );
}

async function Rechnungen({ searchParams }: PageProps<"/admin/rechnungen">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const jahr = Number(Array.isArray(sp.jahr) ? sp.jahr[0] : sp.jahr) || new Date().getFullYear();
  const rows = await db
    .select({ inv: schema.invoices, orderNumber: schema.orders.orderNumber })
    .from(schema.invoices)
    .innerJoin(schema.orders, eq(schema.orders.id, schema.invoices.orderId))
    .where(sql`extract(year from ${schema.invoices.issuedAt} at time zone 'Europe/Berlin') = ${jahr}`)
    .orderBy(desc(schema.invoices.id))
    .limit(500);
  const sum = (k: "netCents" | "vatCents" | "totalCents") => rows.reduce((a, r) => a + r.inv[k], 0);
  // Alte Rechnungen mit ausgewiesener USt bleiben so sichtbar, wie sie ausgestellt wurden.
  const showVat = vatActive || rows.some((r) => r.inv.vatCents > 0);
  const fmt = (d: Date) => d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });

  return (
    <div className="space-y-5">
      <PageHeader title="Rechnungen" subtitle={`${jahr}: ${rows.length} Rechnungen · fortlaufend nummeriert, automatisch beim Zahlungseingang`}>
        <div className="flex gap-2 text-sm">
          <Link href={`/admin/rechnungen?jahr=${jahr - 1}`} className="rounded-sm border border-line bg-white px-3 py-2">← {jahr - 1}</Link>
          <Link href={`/admin/rechnungen?jahr=${jahr + 1}`} className="rounded-sm border border-line bg-white px-3 py-2">{jahr + 1} →</Link>
        </div>
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-3">
        {(showVat
          ? [
              ["Netto (Leistung)", formatEuro(sum("netCents"))],
              ["Umsatzsteuer", formatEuro(sum("vatCents"))],
              ["Gesamt", formatEuro(sum("totalCents"))],
            ]
          : [
              ["Rechnungen", String(rows.length)],
              ["Gesamt", formatEuro(sum("totalCents"))],
            ]
        ).map(([k, v]) => (
          <div key={k} className="rounded-sm border border-line bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">{k}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-brand-700">{v}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-sm border border-line bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Nummer</th>
              <th className="px-4 py-3">Datum</th>
              <th className="px-4 py-3">Kunde</th>
              <th className="px-4 py-3">Auftrag</th>
              {showVat && <th className="px-4 py-3 text-right">Netto</th>}
              {showVat && <th className="px-4 py-3 text-right">USt</th>}
              <th className="px-4 py-3 text-right">Betrag</th>
              <th className="px-4 py-3">E-Mail</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ inv, orderNumber }) => (
              <tr key={inv.id} className="border-b border-line last:border-0 hover:bg-brand-50">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] font-semibold">{inv.number}</td>
                <td className="px-4 py-3 text-slate-600">{fmt(inv.issuedAt)}</td>
                <td className="px-4 py-3">
                  {inv.customer.name}
                  {inv.customer.company && <div className="text-xs text-slate-500">{inv.customer.company}</div>}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/admin/auftrag/${inv.orderId}`} className="font-mono text-[13px] text-brand-500 underline">{orderNumber}</Link>
                </td>
                {showVat && <td className="px-4 py-3 text-right tabular-nums">{formatEuro(inv.netCents)}</td>}
                {showVat && <td className="px-4 py-3 text-right tabular-nums">{formatEuro(inv.vatCents)}</td>}
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatEuro(inv.totalCents)}</td>
                <td className="px-4 py-3 text-slate-600">{inv.emailedAt ? "gesendet" : "–"}</td>
                <td className="px-4 py-3">
                  <a href={`/admin/rechnung/${inv.id}`} target="_blank" rel="noreferrer" className="whitespace-nowrap text-brand-500 underline">PDF</a>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={9} className="px-4 py-10 text-center text-slate-500">Keine Rechnungen in {jahr}.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
