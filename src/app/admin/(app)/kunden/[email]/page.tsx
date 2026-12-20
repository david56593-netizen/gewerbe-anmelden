import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/admin/ui";
import { customerOrders } from "@/lib/admin/customers";
import { formatEuro, statusInfo } from "@/lib/admin/data";
import { requireAdmin } from "@/lib/admin/session";
import { KIND_LABEL, LEGAL_FORMS } from "@/lib/order-input";

export const metadata: Metadata = { title: "Kunde" };

export default function Page(props: PageProps<"/admin/kunden/[email]">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Kunde wird geladen …</p>}>
      <Kunde {...props} />
    </Suspense>
  );
}

const date = (d: Date) => new Date(d).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });

async function Kunde({ params }: PageProps<"/admin/kunden/[email]">) {
  await connection();
  await requireAdmin();
  const key = decodeURIComponent((await params).email);
  const orders = await customerOrders(key);
  if (!orders.length) notFound();
  const c = orders[0]; // neueste Angaben
  const paid = orders.reduce((s, o) => s + (o.paid_at ? o.price_cents : 0), 0);
  const invoices = orders.filter((o) => o.invoice_id != null);
  // Ältere Aufträge mit anderem Namen oder anderer Anschrift sichtbar machen.
  const variants = [...new Set(orders.map((o) => `${o.first_name} ${o.last_name}${o.company ? `, ${o.company}` : ""}`))];

  return (
    <div className="space-y-5">
      <Link href="/admin/kunden" className="text-sm text-brand-500 underline">← Alle Kunden</Link>
      <PageHeader title={`${c.first_name} ${c.last_name}`} subtitle={c.company ?? undefined} />

      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <section className="card text-sm">
          <h2 className="legend">Kontakt</h2>
          <div><a className="text-brand-500 underline" href={`mailto:${c.email}`}>{c.email}</a></div>
          <div className="text-slate-600">{c.phone ?? "kein Telefon"}</div>
          <div className="mt-2 text-slate-600">Betrieb in {c.business_postal_code} {c.business_city}</div>
        </section>
        <Tile label="Aufträge" value={String(orders.length)} />
        <Tile label="Rechnungen" value={String(invoices.length)} />
        <Tile label="Bezahlt insgesamt" value={formatEuro(paid)} />
      </div>

      {variants.length > 1 && (
        <p className="rounded-sm border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Unter dieser E-Mail-Adresse wurde mit verschiedenen Angaben bestellt: {variants.join(" | ")}
        </p>
      )}

      <div className="overflow-x-auto rounded-sm border border-line bg-white shadow-sm">
        <div className="border-b border-line px-4 py-3 font-semibold text-slate-800">Aufträge und Rechnungen</div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Auftrag</th>
              <th className="px-4 py-3">Betrieb</th>
              <th className="px-4 py-3">Anmeldung</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Betrag</th>
              <th className="px-4 py-3">Rechnung</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const s = statusInfo(o.status);
              return (
                <tr key={o.id} className="relative border-b border-line align-top last:border-0 hover:bg-brand-50">
                  <td className="px-4 py-3">
                    <Link href={`/admin/auftrag/${o.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-500 after:absolute after:inset-0">{o.order_number}</Link>
                    <div className="text-xs text-slate-500">{date(o.created_at)}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{o.business_postal_code} {o.business_city}<div className="text-xs text-slate-500">{o.activity}</div></td>
                  <td className="px-4 py-3 text-slate-600">{KIND_LABEL[o.kind] ?? o.kind}<div className="text-xs text-slate-500">{LEGAL_FORMS[o.legal_form]?.label ?? o.legal_form}</div></td>
                  <td className="px-4 py-3"><span className={`whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold ${s.tone}`}>{s.label}</span></td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatEuro(o.price_cents)}
                    {!o.paid_at && <div className="text-xs text-amber-700">nicht bezahlt</div>}
                  </td>
                  <td className="px-4 py-3">
                    {o.invoice_id ? (
                      <a href={`/admin/rechnung/${o.invoice_id}`} target="_blank" rel="noreferrer" className="relative z-10 whitespace-nowrap text-brand-500 underline">
                        {o.invoice_number}
                      </a>
                    ) : (
                      <span className="text-slate-400">–</span>
                    )}
                    {o.invoice_date && <div className="text-xs text-slate-500">{date(o.invoice_date)}</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <section className="card text-sm">
      <div className="text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-brand-700 tabular-nums">{value}</div>
    </section>
  );
}
