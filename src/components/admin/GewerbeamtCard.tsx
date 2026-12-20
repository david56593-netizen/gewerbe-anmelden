import Link from "next/link";
import type { Gewerbeamt } from "@/db/schema";
import { KANAL_LABEL } from "@/lib/admin/gewerbeamt";

const KANAL_TONE: Record<string, string> = {
  email: "bg-green-100 text-green-900",
  fax: "bg-sky-100 text-sky-900",
  post: "bg-amber-100 text-amber-900",
  unbekannt: "bg-red-100 text-red-800",
};

export function KanalBadge({ kanal }: { kanal: string }) {
  return <span className={`rounded-sm px-2 py-0.5 text-xs font-semibold ${KANAL_TONE[kanal] ?? "bg-slate-100"}`}>{KANAL_LABEL[kanal] ?? kanal}</span>;
}

export const HERKUNFT: Record<string, string> = {
  pvog: "Behördenverzeichnis (Gewerbeanzeige)",
  abgeleitet_verband: "Abgeleitet über den Gemeindeverband",
  ersatz_gemeindeverwaltung: "Ersatz: allgemeine Gemeindeverwaltung",
  alternative_gemeindeverwaltung: "Alternative: allgemeine Gemeindeverwaltung (Gewerbestelle hat keine E-Mail)",
  ersatz_osm: "Ersatz: Rathaus aus OpenStreetMap",
  ersatz_gemeindeverzeichnis: "Ersatz: nur Verwaltungssitz bekannt",
  manuell: "Von Hand zugeordnet",
};

export const anschrift = (a: Gewerbeamt) =>
  a.postPostfach
    ? `Postfach ${a.postPostfach}\n${[a.postPlz, a.postOrt].filter(Boolean).join(" ")}`
    : [a.strasse, [a.plz, a.ort].filter(Boolean).join(" ")].filter(Boolean).join("\n");

/** Kontaktwege eines Gewerbeamts, kompakt (für Auftrag und Verzeichnis). */
export function GewerbeamtCard({ a, herkunft, extra }: { a: Gewerbeamt; herkunft?: string; extra?: React.ReactNode }) {
  const adr = anschrift(a);
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Link href={`/admin/gewerbeaemter/${a.id}`} className="font-semibold text-brand-700 underline">
          {a.name}
        </Link>
        <KanalBadge kanal={a.kanal} />
      </div>
      {herkunft && herkunft !== "pvog" && <p className="rounded-sm bg-amber-50 px-2 py-1 text-xs text-amber-900">{HERKUNFT[herkunft] ?? herkunft}</p>}
      {a.notiz && <p className="rounded-sm bg-slate-100 px-2 py-1 text-xs text-slate-700">{a.notiz}</p>}
      {a.traeger && !a.name.includes(a.traeger.split(",")[0]) && <p className="text-slate-600">{a.traeger}</p>}
      <dl className="grid grid-cols-[70px_1fr] gap-x-3 gap-y-1">
        {a.email && (<><dt className="text-slate-500">E-Mail</dt><dd className="break-all"><a className="underline" href={`mailto:${a.email}`}>{a.email}</a></dd></>)}
        {a.fax && (<><dt className="text-slate-500">Fax</dt><dd>{a.fax}</dd></>)}
        {adr && (<><dt className="text-slate-500">Post</dt><dd className="whitespace-pre-line">{adr}</dd></>)}
        {a.telefon && (<><dt className="text-slate-500">Telefon</dt><dd>{a.telefon}</dd></>)}
      </dl>
      <p className="text-xs text-slate-500">
        {a.geprueft ? "Von Hand geprüft" : `Quelle: ${a.quelle.split(",")[0]}`} · Stand {a.stand}
      </p>
      {extra}
    </div>
  );
}
