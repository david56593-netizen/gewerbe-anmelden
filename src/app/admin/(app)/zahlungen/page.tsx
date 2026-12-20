import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { Chip, PageHeader, fmtDateTime } from "@/components/admin/ui";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/admin/session";
import { METHOD_LABEL } from "@/lib/admin/stats";
import { formatEuro } from "@/lib/admin/data";

export const metadata: Metadata = { title: "Zahlungen" };

export default function Page(props: PageProps<"/admin/zahlungen">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Zahlungen werden geladen …</p>}>
      <Zahlungen {...props} />
    </Suspense>
  );
}

const STATUS_TONE: Record<string, string> = {
  bezahlt: "bg-green-100 text-green-900",
  offen: "bg-amber-100 text-amber-900",
  fehlgeschlagen: "bg-red-100 text-red-800",
  erstattet: "bg-slate-200 text-slate-700",
};

async function Zahlungen({ searchParams }: PageProps<"/admin/zahlungen">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const art = (Array.isArray(sp.art) ? sp.art[0] : sp.art) ?? "";
  const rows = await db
    .select({
      id: schema.payments.id,
      method: schema.payments.method,
      provider: schema.payments.provider,
      status: schema.payments.status,
      amount: schema.payments.amountCents,
      createdAt: schema.payments.createdAt,
      paidAt: schema.payments.paidAt,
      orderId: schema.orders.id,
      orderNumber: schema.orders.orderNumber,
      firstName: schema.orders.firstName,
      lastName: schema.orders.lastName,
    })
    .from(schema.payments)
    .innerJoin(schema.orders, eq(schema.orders.id, schema.payments.orderId))
    .where(art ? eq(schema.payments.method, art) : undefined)
    .orderBy(desc(schema.payments.createdAt))
    .limit(300);
  const sum = rows.filter((r) => r.status === "bezahlt").reduce((a, r) => a + r.amount, 0);

  return (
    <div className="space-y-5">
      <PageHeader title="Zahlungen" subtitle={`${rows.length} Zahlungen · ${formatEuro(sum)} eingegangen`} />
      <div className="flex flex-wrap gap-2">
        <Chip href="/admin/zahlungen" active={!art} label="Alle" />
        {Object.entries(METHOD_LABEL).filter(([k]) => k !== "sonstige").map(([k, label]) => (
          <Chip key={k} href={`/admin/zahlungen?art=${k}`} active={art === k} label={label} />
        ))}
      </div>
      <div className="overflow-x-auto rounded-sm border border-line bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Datum</th>
              <th className="px-4 py-3">Auftrag</th>
              <th className="px-4 py-3">Kunde</th>
              <th className="px-4 py-3">Zahlungsart</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Betrag</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="relative border-b border-line last:border-0 hover:bg-brand-50">
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{fmtDateTime(r.paidAt ?? r.createdAt)}</td>
                <td className="px-4 py-3">
                  <Link href={`/admin/auftrag/${r.orderId}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-500 after:absolute after:inset-0">{r.orderNumber}</Link>
                </td>
                <td className="px-4 py-3">{r.firstName} {r.lastName}</td>
                <td className="px-4 py-3">{METHOD_LABEL[r.method ?? ""] ?? r.method ?? r.provider}</td>
                <td className="px-4 py-3"><span className={`rounded-sm px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[r.status] ?? "bg-slate-100"}`}>{r.status}</span></td>
                <td className="px-4 py-3 text-right tabular-nums">{formatEuro(r.amount)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Keine Zahlungen.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
