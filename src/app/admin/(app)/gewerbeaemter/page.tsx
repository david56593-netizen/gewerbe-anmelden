import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { GewerbeamtCard, KanalBadge } from "@/components/admin/GewerbeamtCard";
import { Chip, PageHeader, Pager, Panel, fmtDateTime } from "@/components/admin/ui";
import { findGewerbeamt, searchGewerbeaemter, verzeichnisStand } from "@/lib/admin/gewerbeamt";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Gewerbeämter" };
const SIZE = 50;

export default function Page(props: PageProps<"/admin/gewerbeaemter">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Verzeichnis wird geladen …</p>}>
      <Verzeichnis {...props} />
    </Suspense>
  );
}

const SICHERHEIT: Record<string, string> = {
  eindeutig: "Eindeutig zugeordnet.",
  wahrscheinlich: "Wahrscheinlich: Die PLZ gehört zu mehreren Gemeinden, der Ort passt zu dieser.",
  mehrdeutig: "Nicht eindeutig: Bitte anhand der Straße prüfen, welche Gemeinde zuständig ist.",
  keiner: "Keine Gemeinde zu dieser PLZ und diesem Ort gefunden.",
};

async function Verzeichnis({ searchParams }: PageProps<"/admin/gewerbeaemter">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const f = { q: one(sp.q), filter: one(sp.filter), plz: one(sp.plz), ort: one(sp.ort), seite: Number(one(sp.seite)) || 1 };
  const [stand, { rows, total }, treffer] = await Promise.all([
    verzeichnisStand(),
    searchGewerbeaemter(f.q, f.filter, f.seite, SIZE),
    f.plz || f.ort ? findGewerbeamt(f.plz, f.ort) : Promise.resolve(null),
  ]);
  const link = (patch: Partial<typeof f>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, seite: 1, ...patch })) if (v && !(k === "seite" && v === 1)) p.set(k, String(v));
    const s = p.toString();
    return s ? `/admin/gewerbeaemter?${s}` : "/admin/gewerbeaemter";
  };
  const k = stand.kanaele;
  const sum = Object.values(k).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gewerbeämter"
        subtitle={stand.import ? `${sum.toLocaleString("de-DE")} Stellen · Datenstand ${stand.import.stand} · eingespielt ${fmtDateTime(stand.import.importedAt)}` : "Noch nicht eingespielt (npm run db:seed-gewerbeaemter)"}
      />

      <Panel title="Zuständiges Amt finden">
        <form action="/admin/gewerbeaemter" className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="plz">PLZ der Betriebsstätte</label>
            <input id="plz" name="plz" defaultValue={f.plz} inputMode="numeric" maxLength={5} className="input w-28" />
          </div>
          <div className="min-w-48 flex-1">
            <label className="label" htmlFor="ort">Ort</label>
            <input id="ort" name="ort" defaultValue={f.ort} className="input" />
          </div>
          <button className="btn-primary !py-2.5">Suchen</button>
        </form>
        {treffer && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-slate-600">{SICHERHEIT[treffer.sicherheit]}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {treffer.kandidaten.map((c) => (
                <div key={c.ags + (c.bezirk ?? "")} className="rounded-sm border border-line p-4">
                  <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">
                    {c.gemeinde}{c.bezirk ? `, Bezirk ${c.bezirk}` : ""} · {c.land} · {Math.round(c.anteil * 100)} % der Straßen
                  </p>
                  {c.aemter.length ? (
                    <div className="space-y-4">
                      {c.aemter.slice(0, 3).map((a) => <GewerbeamtCard key={a.id} a={a} herkunft={a.herkunft} />)}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600">Für Berlin und Hamburg bitte den Bezirk über die Straße bestimmen.</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Chip href={link({ filter: "" })} active={!f.filter} label="Alle" n={sum} />
        <Chip href={link({ filter: "email" })} active={f.filter === "email"} label="Per E-Mail" n={k.email} />
        <Chip href={link({ filter: "fax" })} active={f.filter === "fax"} label="Nur Fax" n={k.fax} />
        <Chip href={link({ filter: "post" })} active={f.filter === "post"} label="Nur Post" n={k.post} tone="amber" />
        <Chip href={link({ filter: "unbekannt" })} active={f.filter === "unbekannt"} label="Anschrift fehlt" n={k.unbekannt} tone="red" />
        <Chip href={link({ filter: "geprueft" })} active={f.filter === "geprueft"} label="Von Hand geprüft" />
      </div>

      <form className="card flex flex-wrap items-end gap-3 !p-4" action="/admin/gewerbeaemter">
        {f.filter && <input type="hidden" name="filter" value={f.filter} />}
        <div className="min-w-56 flex-1">
          <label className="label" htmlFor="q">Im Verzeichnis suchen</label>
          <input id="q" name="q" defaultValue={f.q} placeholder="Gemeinde, Amt, Ort, PLZ oder E-Mail" className="input" />
        </div>
        <button className="btn-primary !py-2.5">Suchen</button>
      </form>

      <div className="overflow-x-auto rounded-sm border border-line bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Stelle</th>
              <th className="px-4 py-3">Ort</th>
              <th className="px-4 py-3">Weg</th>
              <th className="px-4 py-3">E-Mail / Fax</th>
              <th className="px-4 py-3 text-right">Gemeinden</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-b border-line last:border-0 hover:bg-slate-50">
                <td className="px-4 py-2.5">
                  <Link href={`/admin/gewerbeaemter/${a.id}`} className="font-medium text-brand-700 underline">{a.name}</Link>
                  {a.traeger && <div className="text-xs text-slate-500">{a.traeger}</div>}
                </td>
                <td className="px-4 py-2.5">{[a.plz, a.ort].filter(Boolean).join(" ")}</td>
                <td className="px-4 py-2.5"><KanalBadge kanal={a.kanal} /></td>
                <td className="px-4 py-2.5 break-all">{a.email ?? a.fax ?? "–"}</td>
                <td className="px-4 py-2.5 text-right">{a.anzahlGemeinden}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">Keine Einträge.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={f.seite} total={total} size={SIZE} href={(p) => link({ seite: p })} />
    </div>
  );
}
