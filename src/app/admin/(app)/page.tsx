import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { OrderTable } from "@/components/admin/OrderTable";
import { PageHeader, Panel } from "@/components/admin/ui";
import { STATUS, dashboardCounts, recentOrders } from "@/lib/admin/data";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Dashboard" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-slate-500">Wird geladen …</p>}>
      <Dashboard />
    </Suspense>
  );
}

function Tile({ href, label, n, tone }: { href: string; label: string; n: number; tone?: string }) {
  return (
    <Link href={href} className="rounded-sm border border-line bg-white p-5 shadow-sm transition hover:border-brand-500">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${tone ?? "text-brand-700"}`}>{n.toLocaleString("de-DE")}</p>
    </Link>
  );
}

async function Dashboard() {
  await connection();
  const admin = await requireAdmin();
  const [c, recent] = await Promise.all([dashboardCounts(), recentOrders(10)]);
  return (
    <div className="space-y-6">
      <PageHeader title={`Hallo ${admin.name}`} subtitle="Übersicht über alle Gewerbeanmeldungen" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile href="/admin/auftraege?status=offen" label="Neu und offen" n={c.neu + c.rueckfrage} tone={c.neu + c.rueckfrage ? "text-cta" : undefined} />
        <Tile href="/admin/auftraege?status=eingereicht" label="Beim Gewerbeamt" n={c.beimAmt} />
        <Tile href="/admin/auftraege?merkmal=zahlung_offen" label="Zahlung offen" n={c.zahlungOffen} />
        <Tile href="/admin/auftraege" label="Aufträge gesamt" n={c.total} />
      </div>
      <Panel title="Nach Status">
        <div className="flex flex-wrap gap-2">
          {STATUS.map((s) => (
            <Link key={s.id} href={`/admin/auftraege?status=${s.id}`} className={`rounded-sm px-3 py-1.5 text-sm font-semibold ${s.tone}`}>
              {s.label}: {c.by[s.id] ?? 0}
            </Link>
          ))}
        </div>
      </Panel>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-800">Neueste Aufträge</h2>
          <Link href="/admin/auftraege" className="text-sm text-brand-500 underline">Alle ansehen</Link>
        </div>
        <OrderTable rows={recent} />
      </div>
    </div>
  );
}
