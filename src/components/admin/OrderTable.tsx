import Link from "next/link";
import { formatEuro, statusInfo } from "@/lib/admin/data";
import { LEGAL_FORMS } from "@/lib/order-input";
import { fmtDateTime } from "./ui";

type Row = {
  id: string;
  orderNumber: string;
  status: string;
  firstName: string;
  lastName: string;
  company: string | null;
  legalForm: string;
  businessPostalCode: string;
  businessCity: string;
  activity: string;
  priceCents: number;
  paidAt: Date | null;
  idStatus: string;
  authorityName: string | null;
  createdAt: Date;
};

/** Auftragsliste für Dashboard und „Alle Aufträge“. */
export function OrderTable({ rows }: { rows: Row[] }) {
  if (!rows.length) return <p className="rounded-sm border border-line bg-white p-6 text-slate-500">Keine Aufträge gefunden.</p>;
  return (
    <div className="overflow-x-auto rounded-sm border border-line bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Auftrag</th>
            <th className="px-4 py-3">Kunde</th>
            <th className="px-4 py-3">Betrieb</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Betrag</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => {
            const st = statusInfo(o.status);
            return (
              <tr key={o.id} className="relative border-b border-line last:border-0 hover:bg-brand-50">
                <td className="px-4 py-3 align-top">
                  <Link href={`/admin/auftrag/${o.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-500 after:absolute after:inset-0">
                    {o.orderNumber}
                  </Link>
                  <div className="text-xs text-slate-500">{fmtDateTime(o.createdAt)}</div>
                </td>
                <td className="px-4 py-3 align-top">
                  <div className="font-semibold">{o.firstName} {o.lastName}</div>
                  <div className="text-xs text-slate-500">{o.company || LEGAL_FORMS[o.legalForm]?.label}</div>
                </td>
                <td className="max-w-80 px-4 py-3 align-top">
                  <div>{o.businessPostalCode} {o.businessCity}</div>
                  <div className="line-clamp-1 text-xs text-slate-500">{o.activity}</div>
                </td>
                <td className="px-4 py-3 align-top">
                  <span className={`whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold ${st.tone}`}>{st.label}</span>
                  {o.authorityName && <div className="mt-1 text-xs text-slate-500">{o.authorityName}</div>}
                </td>
                <td className="px-4 py-3 text-right align-top">
                  <div className="font-semibold">{formatEuro(o.priceCents)}</div>
                  <div className={`text-xs ${o.paidAt ? "text-green-700" : "text-amber-700"}`}>{o.paidAt ? "bezahlt" : "offen"}</div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
