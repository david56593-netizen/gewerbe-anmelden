import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { GewerbeamtForm } from "@/components/admin/GewerbeamtForm";
import { HERKUNFT, KanalBadge } from "@/components/admin/GewerbeamtCard";
import { Panel, fmtDateTime } from "@/components/admin/ui";
import { gewerbeamtDetail } from "@/lib/admin/gewerbeamt";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Gewerbeamt" };

export default function Page(props: PageProps<"/admin/gewerbeaemter/[id]">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Wird geladen …</p>}>
      <Detail {...props} />
    </Suspense>
  );
}

async function Detail({ params }: PageProps<"/admin/gewerbeaemter/[id]">) {
  await connection();
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const d = await gewerbeamtDetail(id);
  if (!d) notFound();
  const { amt: a, gemeinden } = d;
  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/gewerbeaemter" className="text-sm text-brand-500 underline">← Alle Gewerbeämter</Link>
        <h1 className="mt-1 text-2xl font-bold text-brand-700">{a.name}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <KanalBadge kanal={a.kanal} />
          {a.traeger && <span>{a.traeger}</span>}
          <span>· zuständig für {gemeinden.length} {gemeinden.length === 1 ? "Gemeinde" : "Gemeinden"}</span>
        </p>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Panel title="Kontaktdaten">
          <GewerbeamtForm a={a} />
        </Panel>
        <div className="space-y-5">
          <Panel title="Herkunft">
            <dl className="space-y-2 text-sm">
              <div><dt className="text-slate-500">Quelle</dt><dd>{a.quelle}</dd></div>
              {a.quelleUrl && (
                <div><dt className="text-slate-500">Datensatz</dt><dd className="break-all"><a href={a.quelleUrl} target="_blank" rel="noopener noreferrer" className="underline">{a.quelleId}</a></dd></div>
              )}
              <div><dt className="text-slate-500">E-Mail/Fax aus</dt><dd>{a.quelleKanal ?? "–"}</dd></div>
              <div><dt className="text-slate-500">Abgerufen am</dt><dd>{a.stand}</dd></div>
              {a.geprueft && (
                <div><dt className="text-slate-500">Geprüft</dt><dd>{a.geaendertVon ?? "–"}, {fmtDateTime(a.updatedAt)}</dd></div>
              )}
              {a.website && <div><dt className="text-slate-500">Webseite</dt><dd className="break-all"><a href={a.website} target="_blank" rel="noopener noreferrer" className="underline">{a.website}</a></dd></div>}
              {a.kontaktformular && <div><dt className="text-slate-500">Kontaktformular</dt><dd className="break-all"><a href={a.kontaktformular} target="_blank" rel="noopener noreferrer" className="underline">{a.kontaktformular}</a></dd></div>}
            </dl>
          </Panel>
          <Panel title="Zuständig für">
            <ul className="max-h-96 space-y-1 overflow-y-auto text-sm">
              {gemeinden.map((g) => (
                <li key={g.ags + (g.bezirk ?? "")}>
                  {g.name}{g.bezirk ? ` (Bezirk ${g.bezirk})` : ""} <span className="text-xs text-slate-500">· {g.ags}{g.rang > 1 ? ` · Rang ${g.rang}` : ""} · {HERKUNFT[g.herkunft] ?? g.herkunft}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
