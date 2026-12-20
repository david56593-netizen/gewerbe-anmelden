import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/admin/ui";
import { byMonth, dailyUmsatz, kennzahlen, type UmsatzRow } from "@/lib/admin/umsatz";
import { requireAdmin } from "@/lib/admin/session";
import { formatEuro } from "@/lib/admin/data";
import { vatActive } from "@/lib/site";

export const metadata: Metadata = { title: "Umsätze" };

const ZEITRAUM = [
  { id: "1", label: "Dieser und letzter Monat" },
  { id: "3", label: "Letzte 3 Monate" },
  { id: "6", label: "Letzte 6 Monate" },
  { id: "12", label: "Letzte 12 Monate" },
];
const ANZEIGE = [
  { id: "tage", label: "Monate und Tage" },
  { id: "monate", label: "Nur Monate" },
];
const WEEKDAY = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONTH = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export default function Page(props: PageProps<"/admin/umsaetze">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Umsätze werden geladen …</p>}>
      <Umsaetze {...props} />
    </Suspense>
  );
}

/** Heutiges Datum in deutscher Zeit als YYYY-MM-DD. */
const todayBerlin = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());

async function Umsaetze({ searchParams }: PageProps<"/admin/umsaetze">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const zeitraum = ZEITRAUM.find((z) => z.id === one(sp.zeitraum))?.id ?? "1";
  const anzeige = ANZEIGE.find((a) => a.id === one(sp.anzeige))?.id ?? "tage";

  const to = todayBerlin();
  const [y, m] = to.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1 - Number(zeitraum), 1));
  const from = start.toISOString().slice(0, 10);
  const months = byMonth(await dailyUmsatz(from, to));

  return (
    <div className="space-y-5">
      <PageHeader title="Umsätze" subtitle={`${fmtDay(from)} – ${fmtDay(to)} · Bestellungen und Umsatz am Bestelltag`} />

      <div className="flex flex-wrap items-end justify-between gap-4 rounded-sm border border-line bg-white p-4 shadow-sm">
        <form action="/admin/umsaetze" className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="zeitraum">Zeitraum</label>
            <select id="zeitraum" name="zeitraum" defaultValue={zeitraum} className="input !py-2">
              {ZEITRAUM.map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="anzeige">Anzeige</label>
            <select id="anzeige" name="anzeige" defaultValue={anzeige} className="input !py-2">
              {ANZEIGE.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </div>
          <button className="btn-primary !px-5 !py-2">Anzeigen</button>
        </form>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-brand-500/20 bg-brand-100" /> Monat</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-sky-200 bg-sky-50" /> Samstag</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-emerald-200 bg-emerald-50" /> Sonntag</span>
      </div>

      <div className="max-h-[75vh] overflow-auto rounded-sm border border-line bg-white shadow-sm">
        <table className="w-full whitespace-nowrap text-right text-[13px] tabular-nums">
          <thead className="sticky top-0 z-10 bg-slate-800 text-xs text-white">
            <tr>
              <Th left>Datum</Th>
              <Th left>Tag / Monat</Th>
              <Th>Aufträge<br />#</Th>
              <Th>Aufträge<br />€</Th>
              <Th>Bezahlt<br />#</Th>
              <Th>Bezahlt<br />€</Th>
              <Th>Quote<br />%</Th>
              <Th>Storniert<br />#</Th>
              {vatActive && <Th>Umsatz&shy;steuer<br />€</Th>}
              {vatActive && <Th>Netto<br />€</Th>}
            </tr>
          </thead>
          <tbody>
            {months.map(({ sum, days }) => (
              <MonthBlock key={sum.day} sum={sum} days={anzeige === "tage" ? days : []} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        Aufträge und Umsatz zählen am Bestelltag. „Bezahlt“ heißt: Der Auftrag dieses Tages ist inzwischen bezahlt (für die Zahlungsquote).
        Stornierte Aufträge sind nicht mitgezählt.{vatActive && " Netto = bezahlter Betrag ohne Umsatzsteuer."}
      </p>    </div>
  );
}

function MonthBlock({ sum, days }: { sum: UmsatzRow; days: UmsatzRow[] }) {
  const [y, m] = sum.day.split("-").map(Number);
  return (
    <>
      <Line r={sum} first={sum.day} second={`${MONTH[m - 1]} ${y}`} cls="bg-brand-100 font-semibold text-brand-700 border-y border-brand-500/20" />
      {days.map((d) => {
        const wd = new Date(d.day + "T12:00:00Z").getUTCDay();
        const cls = wd === 6 ? "bg-sky-50" : wd === 0 ? "bg-emerald-50" : "bg-white";
        return <Line key={d.day} r={d} first={fmtDay(d.day)} second={WEEKDAY[wd]} cls={`${cls} border-b border-line hover:bg-amber-50`} />;
      })}
    </>
  );
}

function Line({ r, first, second, cls }: { r: UmsatzRow; first: string; second: string; cls: string }) {
  const k = kennzahlen(r);
  const e = (c: number) => (c ? formatEuro(c) : <span className="text-slate-300">0,00 €</span>);
  const n = (v: number) => (v ? v : <span className="text-slate-300">0</span>);
  return (
    <tr className={cls}>
      <td className="px-2 py-1.5 text-left">{first}</td>
      <td className="px-2 py-1.5 text-left">{second}</td>
      <td className="px-2 py-1.5 font-semibold">{n(r.total_n)}</td>
      <td className="px-2 py-1.5 font-semibold">{e(r.total_cents)}</td>
      <td className="px-2 py-1.5">{n(r.paid_n)}</td>
      <td className="px-2 py-1.5">{e(r.paid_cents)}</td>
      <td className="px-2 py-1.5">{k.quote ?? <span className="text-slate-300">–</span>}</td>
      <td className="px-2 py-1.5">{n(r.storniert_n)}</td>
      {vatActive && <td className="px-2 py-1.5">{e(k.vatCents)}</td>}
      {vatActive && <td className="px-2 py-1.5 font-semibold">{e(k.paidNet)}</td>}
    </tr>
  );
}

function Th({ children, left }: { children: React.ReactNode; left?: boolean }) {
  return <th className={`px-2 py-2 align-bottom font-semibold leading-tight ${left ? "text-left" : "text-right"}`}>{children}</th>;
}

const fmtDay = (d: string) => d.split("-").reverse().join(".");
