import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BarChart } from "@/components/admin/Charts";
import { PageHeader, Panel } from "@/components/admin/ui";
import { CHANNEL_LABEL, dashboardCounts, formatEuro, recentOrders, statusInfo } from "@/lib/admin/data";
import { requireAdmin } from "@/lib/admin/session";
import { METHOD_LABEL, ZEITRAEUME, dashboardStats, type Zeitraum } from "@/lib/admin/stats";
import { site, vatActive } from "@/lib/site";

export const metadata: Metadata = { title: "Dashboard" };

export default function Page(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Dashboard wird geladen …</p>}>
      <Dashboard {...props} />
    </Suspense>
  );
}

const BRAND = "#1f4e79";
const ORANGE = "#c2410c";
const METHOD_COLOR: Record<string, string> = { karte: "#257de0", sepa: "#00a07f", paypal: "#6a4ce2", ueberweisung: "#d28e05", sonstige: "#94a3b8" };

async function Dashboard({ searchParams }: PageProps<"/admin">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const raw = Array.isArray(sp.zeitraum) ? sp.zeitraum[0] : sp.zeitraum;
  const z: Zeitraum = ZEITRAEUME.some((x) => x.id === raw) ? (raw as Zeitraum) : "30tage";
  const zLabel = ZEITRAEUME.find((x) => x.id === z)!.label;

  const [s, todo, latest] = await Promise.all([dashboardStats(z), dashboardCounts(), recentOrders(7)]);
  const payTotal = s.zahlungen.reduce((a, b) => a + b.cents, 0);
  const payCount = s.zahlungen.reduce((a, b) => a + b.n, 0);
  const netto = vatActive ? Math.round(s.umsatz / (1 + site.invoice.vatRatePercent / 100)) : s.umsatz;

  const tick = (t: string) => {
    const [d, time] = t.split("T");
    const [y, m, day] = d.split("-");
    if (s.unit === "hour") return time.slice(0, 2) + " Uhr";
    if (s.unit === "day") return `${day}.${m}.`;
    return `${m}/${y.slice(2)}`;
  };
  const longLabel = (t: string) => {
    const [d, time] = t.split("T");
    const [y, m, day] = d.split("-");
    if (s.unit === "hour") return `${day}.${m}.${y}, ${time.slice(0, 2)}–${String(Number(time.slice(0, 2)) + 1).padStart(2, "0")} Uhr`;
    if (s.unit === "day") return `${day}.${m}.${y}`;
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  };
  const ordersSeries = s.verlauf.map((v) => ({ label: longLabel(v.t), tick: tick(v.t), value: v.auftraege, display: `${v.auftraege} ${v.auftraege === 1 ? "Auftrag" : "Aufträge"}` }));
  const revenueSeries = s.verlauf.map((v) => ({ label: longLabel(v.t), tick: tick(v.t), value: v.umsatz / 100, display: formatEuro(v.umsatz) }));
  const maxAmt = Math.max(1, ...s.amtsverteilung.map((a) => a.n));

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle={`Überblick: ${zLabel}`}>
        <div className="flex flex-wrap gap-1 rounded-sm border border-line bg-white p-1 shadow-sm">
          {ZEITRAEUME.map((x) => (
            <Link
              key={x.id}
              href={x.id === "30tage" ? "/admin" : `/admin?zeitraum=${x.id}`}
              className={`rounded-sm px-3 py-1.5 text-sm transition ${x.id === z ? "bg-brand-500 font-semibold text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {x.label}
            </Link>
          ))}
        </div>
      </PageHeader>

      {/* Kennzahlen */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon="📄" title="Aufträge" value={String(s.orders.gueltig)} hint={`${s.orders.unbezahlt} davon noch nicht bezahlt`}>
          <Mini items={[["Noch einzureichen", s.orders.offen, s.orders.offen ? "text-amber-700" : ""], ["Beim Amt / fertig", s.orders.erledigt, "text-green-700"]]} />
        </Kpi>
        <Kpi icon="👤" title="Kunden" value={String(s.kunden.kunden)} hint="verschiedene Besteller">
          <Mini items={[["Neukunden", s.kunden.neu, ""], ["Firmen", s.kunden.firmen, ""]]} />
        </Kpi>
        <Kpi icon="💳" title="Zahlungen" value={formatEuro(payTotal)} hint={`${payCount} Zahlungen eingegangen`}>
          {payTotal > 0 ? (
            <>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-100">
                {s.zahlungen.map((p) => (
                  <div key={p.method} style={{ width: `${(p.cents / payTotal) * 100}%`, background: METHOD_COLOR[p.method] ?? "#94a3b8" }} className="border-r-2 border-white last:border-0" title={METHOD_LABEL[p.method]} />
                ))}
              </div>
              <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                {s.zahlungen.map((p) => (
                  <li key={p.method} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: METHOD_COLOR[p.method] ?? "#94a3b8" }} />
                    <span className="flex-1">{METHOD_LABEL[p.method] ?? p.method} · {p.n}×</span>
                    <span className="tabular-nums">{formatEuro(p.cents)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Keine Zahlungen in diesem Zeitraum.</p>
          )}
        </Kpi>
        <Kpi icon="€" title="Umsatz" value={formatEuro(s.umsatz)} hint="bezahlte Aufträge">
          {vatActive && <Mini items={[["Netto", formatEuro(netto), "text-green-700"], ["Umsatzsteuer", formatEuro(s.umsatz - netto), ""]]} />}
        </Kpi>
      </div>

      {/* Zu erledigen */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Todo href="/admin/auftraege?status=offen" n={todo.neu} label="Neu und offen" text="Antrag prüfen und beim zuständigen Gewerbeamt einreichen" tone="amber" />
        <Todo href="/admin/auftraege?status=rueckfrage" n={todo.rueckfrage} label="Rückfrage" text="Das Amt oder der Kunde muss etwas nachreichen" tone="red" />
      </div>

      {/* Verlauf */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={<>Aufträge <span className="font-normal text-slate-500">· {zLabel}</span></>}>
          <BarChart data={ordersSeries} color={BRAND} ariaLabel="Bezahlte Aufträge im Zeitverlauf" />
        </Panel>
        <Panel title={<>Umsatz <span className="font-normal text-slate-500">· {zLabel}</span></>}>
          <BarChart data={revenueSeries} color={ORANGE} ariaLabel="Umsatz im Zeitverlauf" />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Beim Gewerbeamt eingereicht">
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat n={s.einreichung.email} label={`per ${CHANNEL_LABEL.email}`} color="text-green-700" />
            <Stat n={s.einreichung.fax} label={`per ${CHANNEL_LABEL.fax}`} color="text-blue-700" />
            <Stat n={s.einreichung.post} label={`per ${CHANNEL_LABEL.post}`} color="text-slate-700" />
          </div>
          <Link href="/admin/auftraege?status=eingereicht" className="mt-4 inline-block text-sm text-brand-500 underline">Beim Amt offene Aufträge</Link>
        </Panel>
        <Panel title="Häufigste Gewerbeämter" className="xl:col-span-2">
          {s.amtsverteilung.length ? (
            <ul className="space-y-2">
              {s.amtsverteilung.map((a) => (
                <li key={a.name} className="grid grid-cols-[minmax(0,14rem)_1fr_2rem] items-center gap-3 text-sm">
                  <span className={`truncate ${a.name === "Noch nicht eingereicht" ? "font-semibold text-amber-700" : ""}`} title={a.name}>{a.name}</span>
                  <span className="h-2.5 rounded-full bg-slate-100">
                    <span className="block h-2.5 rounded-full bg-brand-500" style={{ width: `${(a.n / maxAmt) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-slate-600">{a.n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Keine Aufträge in diesem Zeitraum.</p>
          )}
        </Panel>
      </div>

      <Panel title="Neueste Aufträge" action={<Link href="/admin/auftraege" className="text-sm text-brand-500 underline">Alle ansehen</Link>}>
        <div className="-m-5 overflow-x-auto">
          <table className="w-full text-sm">
            <tbody>
              {latest.map((o) => {
                const st = statusInfo(o.status);
                return (
                  <tr key={o.id} className="relative border-b border-line last:border-0 hover:bg-brand-50">
                    <td className="whitespace-nowrap px-5 py-3">
                      <Link href={`/admin/auftrag/${o.id}`} className="font-mono text-[13px] font-semibold text-brand-500 after:absolute after:inset-0">{o.orderNumber}</Link>
                    </td>
                    <td className="px-5 py-3 font-semibold">{o.firstName} {o.lastName}</td>
                    <td className="px-5 py-3 text-slate-600">{o.businessPostalCode} {o.businessCity}</td>
                    <td className="px-5 py-3"><span className={`whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold ${st.tone}`}>{st.label}</span></td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-500">{new Date(o.createdAt).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" })}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatEuro(o.priceCents)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function Kpi({ icon, title, value, hint, children }: { icon: string; title: string; value: string; hint: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-sm border border-line bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-sm bg-brand-50 text-lg text-brand-500" aria-hidden>{icon}</span>
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{title}</p>
          <p className="text-2xl font-bold tabular-nums text-brand-700">{value}</p>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function Mini({ items }: { items: [string, number | string, string][] }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
      {items.map(([label, v, color]) => (
        <div key={label}>
          <p className="text-xs text-slate-500">{label}</p>
          <p className={`font-semibold tabular-nums ${color}`}>{v}</p>
        </div>
      ))}
    </div>
  );
}

function Todo({ href, n, label, text, tone }: { href: string; n: number; label: string; text: string; tone: "amber" | "red" | "slate" }) {
  const bar = n === 0 ? "bg-green-500" : tone === "red" ? "bg-red-600" : tone === "amber" ? "bg-amber-500" : "bg-slate-400";
  return (
    <Link href={href} className="group relative overflow-hidden rounded-sm border border-line bg-white p-4 pl-5 shadow-sm transition hover:border-brand-500">
      <span className={`absolute inset-y-0 left-0 w-1.5 ${bar}`} />
      <div className="flex items-baseline gap-2">
        <span className={`text-2xl font-bold tabular-nums ${n === 0 ? "text-slate-400" : tone === "red" ? "text-red-700" : "text-slate-800"}`}>{n}</span>
        <span className="font-semibold text-slate-800">{label}</span>
      </div>
      <p className="mt-0.5 text-xs text-slate-500">{n === 0 ? "Alles erledigt" : text}</p>
    </Link>
  );
}

function Stat({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <div className="rounded-sm bg-slate-50 py-3">
      <p className={`text-2xl font-bold tabular-nums ${color}`}>{n}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
