import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { OrderTable } from "@/components/admin/OrderTable";
import { Chip, PageHeader, Pager } from "@/components/admin/ui";
import { PAGE_SIZE, STATUS, dashboardCounts, listOrders } from "@/lib/admin/data";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Aufträge" };

export default function Page(props: PageProps<"/admin/auftraege">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Aufträge werden geladen …</p>}>
      <Orders {...props} />
    </Suspense>
  );
}

async function Orders({ searchParams }: PageProps<"/admin/auftraege">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const filter = { q: one(sp.q), status: one(sp.status), merkmal: one(sp.merkmal), seite: Number(one(sp.seite)) || 1 };
  const [counts, { rows, total, page }] = await Promise.all([dashboardCounts(), listOrders(filter)]);
  const link = (patch: Partial<typeof filter>) => {
    const p = new URLSearchParams();
    const next = { ...filter, seite: 1, ...patch };
    for (const [k, v] of Object.entries(next)) if (v && !(k === "seite" && v === 1)) p.set(k, String(v));
    const s = p.toString();
    return s ? `/admin/auftraege?${s}` : "/admin/auftraege";
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Aufträge" subtitle={`${total} Aufträge${filter.status || filter.merkmal || filter.q ? " (gefiltert)" : ""}`} />

      <div className="flex flex-wrap gap-2">
        <Chip href={link({ status: "", merkmal: "" })} active={!filter.status && !filter.merkmal} label="Alle" />
        <Chip href={link({ status: "offen", merkmal: "" })} active={filter.status === "offen"} label="Neu und offen" n={counts.neu + counts.rueckfrage} tone="amber" />
        <Chip href={link({ status: "eingereicht", merkmal: "" })} active={filter.status === "eingereicht"} label="Beim Gewerbeamt" n={counts.beimAmt} />
        <Chip href={link({ status: "", merkmal: "zahlung_offen" })} active={filter.merkmal === "zahlung_offen"} label="Zahlung offen" n={counts.zahlungOffen} />
        <Chip href={link({ status: "abgeschlossen", merkmal: "" })} active={filter.status === "abgeschlossen"} label="Abgeschlossen" />
      </div>

      <form className="card flex flex-wrap items-end gap-3 !p-4" action="/admin/auftraege">
        <div className="min-w-56 flex-1">
          <label className="label" htmlFor="q">Suche</label>
          <input id="q" name="q" defaultValue={filter.q} placeholder="Auftragsnummer, Name, E-Mail, Ort, Tätigkeit" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={filter.status} className="input">
            <option value="">Alle</option>
            <option value="offen">Neu und offen</option>
            {STATUS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="merkmal">Nur</label>
          <select id="merkmal" name="merkmal" defaultValue={filter.merkmal} className="input">
            <option value="">Alle</option>
            <option value="zahlung_offen">Zahlung offen</option>
            <option value="mit_ausweis">Mit Ausweiskopie</option>
          </select>
        </div>
        <button className="btn-primary !py-2.5">Filtern</button>
        {(filter.q || filter.status || filter.merkmal) && (
          <Link href="/admin/auftraege" className="py-2.5 text-sm text-brand-500 underline">Zurücksetzen</Link>
        )}
      </form>

      <OrderTable rows={rows} />
      <Pager page={page} total={total} size={PAGE_SIZE} href={(p) => link({ seite: p })} />
    </div>
  );
}
