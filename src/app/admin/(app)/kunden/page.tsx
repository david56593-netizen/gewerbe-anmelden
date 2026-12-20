import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader, Pager, SearchBar, pageParam } from "@/components/admin/ui";
import { CUSTOMER_PAGE_SIZE, customerHref, listCustomers } from "@/lib/admin/customers";
import { requireAdmin } from "@/lib/admin/session";
import { formatEuro } from "@/lib/admin/data";

export const metadata: Metadata = { title: "Kunden" };

export default function Page(props: PageProps<"/admin/kunden">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Kunden werden geladen …</p>}>
      <Kunden {...props} />
    </Suspense>
  );
}

async function Kunden({ searchParams }: PageProps<"/admin/kunden">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() ?? "";
  const page = pageParam(sp.seite);
  const { rows, total } = await listCustomers(q, page);
  const href = (p: number) => `/admin/kunden?${new URLSearchParams({ ...(q ? { q } : {}), seite: String(p) })}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kunden"
        subtitle={`${total.toLocaleString("de-DE")} ${total === 1 ? "Kunde" : "Kunden"}${q ? ` für „${q}“` : ""}. Ein Kunde sind alle Aufträge mit derselben E-Mail-Adresse.`}
      />
      <SearchBar action="/admin/kunden" q={q} placeholder="Name, Firma, E-Mail, Telefon, Ort, Auftrags- oder Rechnungsnummer" />
      <div className="overflow-x-auto rounded-sm border border-line bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Kunde</th>
              <th className="px-4 py-3">Kontakt</th>
              <th className="px-4 py-3">Betriebsort</th>
              <th className="px-4 py-3 text-right">Aufträge</th>
              <th className="px-4 py-3 text-right">Rechnungen</th>
              <th className="px-4 py-3 text-right">Bezahlt</th>
              <th className="px-4 py-3">Letzte Bestellung</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="relative border-b border-line last:border-0 hover:bg-brand-50">
                <td className="px-4 py-3">
                  <Link href={customerHref(r.key)} className="font-semibold text-brand-600 after:absolute after:inset-0">{r.name}</Link>
                  {r.company && <div className="text-xs text-slate-500">{r.company}</div>}
                </td>
                <td className="px-4 py-3">
                  <div>{r.email}</div>
                  {r.phone && <div className="text-xs text-slate-500">{r.phone}</div>}
                </td>
                <td className="px-4 py-3 text-slate-600">{r.city}</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.auftraege}</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.rechnungen}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatEuro(r.bezahlt_cents)}</td>
                <td className="px-4 py-3 text-slate-600">{new Date(r.letzter).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Keine Kunden gefunden.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={total} size={CUSTOMER_PAGE_SIZE} href={href} />
    </div>
  );
}
