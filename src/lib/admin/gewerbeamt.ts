import "server-only";
import { and, asc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Gewerbeamt } from "@/db/schema";
import { likeTerm } from "@/components/admin/ui";

export const KANAL_LABEL: Record<string, string> = { email: "E-Mail", fax: "Fax", post: "Post", unbekannt: "unbekannt" };

/** Ortsnamen vergleichbar machen: „Frankfurt am Main“ = „frankfurtammain“, „Müllheim“ = „muellheim“. */
export function normOrt(s: string | null | undefined) {
  return (s ?? "")
    .toLowerCase()
    .split(",")[0]
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

export type Kandidat = {
  ags: string;
  gemeinde: string;
  land: string;
  bezirk: string | null;
  /** Anteil der Straßen dieser PLZ, die in der Gemeinde liegen (0–1). */
  anteil: number;
  ortPasst: boolean;
  aemter: (Gewerbeamt & { rang: number; herkunft: string })[];
};

export type Treffer = {
  /** eindeutig: genau eine Gemeinde (und ein Amt); wahrscheinlich: Ort passt, aber PLZ geteilt; mehrdeutig: bitte prüfen. */
  sicherheit: "eindeutig" | "wahrscheinlich" | "mehrdeutig" | "keiner";
  kandidaten: Kandidat[];
};

/**
 * Zuständiges Gewerbeamt zur Betriebsstätte (PLZ und Ort) finden.
 * Grundlage: PLZ/Ort → Gemeinde (OpenStreetMap), Gemeinde → zuständige Stelle (PVOG).
 */
export async function findGewerbeamt(plz: string, ort: string): Promise<Treffer> {
  plz = plz.trim();
  const o = normOrt(ort);
  let rows = /^\d{5}$/.test(plz)
    ? await db.select().from(schema.plzOrte).where(eq(schema.plzOrte.plz, plz))
    : [];
  // Ohne PLZ-Treffer: über den Ortsnamen bzw. die PLZ des Verwaltungssitzes suchen.
  if (!rows.length && (o || plz)) {
    const g = await db
      .select({ ags: schema.gemeinden.ags, name: schema.gemeinden.name, plz: schema.gemeinden.plzVerwaltung })
      .from(schema.gemeinden)
      .where(or(plz ? eq(schema.gemeinden.plzVerwaltung, plz) : undefined, ort.trim() ? ilike(schema.gemeinden.name, `${likeTerm(ort.trim()).slice(1)}`) : undefined))
      .limit(10);
    rows = g.map((x) => ({ plz: x.plz ?? "", ort: x.name, ags: x.ags, bezirk: "", strassen: 1 }));
  }
  if (!rows.length) return { sicherheit: "keiner", kandidaten: [] };

  const total = rows.reduce((a, r) => a + Math.max(r.strassen, 1), 0);
  const byKey = new Map<string, { ags: string; bezirk: string; n: number; ortPasst: boolean }>();
  for (const r of rows) {
    const k = `${r.ags}|${r.bezirk}`;
    const e = byKey.get(k) ?? { ags: r.ags, bezirk: r.bezirk, n: 0, ortPasst: false };
    e.n += Math.max(r.strassen, 1);
    const ro = normOrt(r.ort);
    if (o && (ro === o || ro.startsWith(o) || o.startsWith(ro))) e.ortPasst = true;
    byKey.set(k, e);
  }
  let list = [...byKey.values()];
  if (list.some((x) => x.ortPasst)) list = list.filter((x) => x.ortPasst);
  list.sort((a, b) => b.n - a.n);
  list = list.slice(0, 6);

  const agsList = [...new Set(list.map((x) => x.ags))];
  const [gem, zust] = await Promise.all([
    db.select().from(schema.gemeinden).where(inArray(schema.gemeinden.ags, agsList)),
    db
      .select({ z: schema.gewerbeamtZustaendigkeiten, a: schema.gewerbeaemter })
      .from(schema.gewerbeamtZustaendigkeiten)
      .innerJoin(schema.gewerbeaemter, eq(schema.gewerbeaemter.id, schema.gewerbeamtZustaendigkeiten.gewerbeamtId))
      .where(inArray(schema.gewerbeamtZustaendigkeiten.ags, agsList))
      .orderBy(asc(schema.gewerbeamtZustaendigkeiten.rang)),
  ]);
  const gmap = new Map(gem.map((g) => [g.ags, g]));

  const kandidaten: Kandidat[] = list.map((x) => {
    const g = gmap.get(x.ags);
    let z = zust.filter((r) => r.z.ags === x.ags);
    if (x.bezirk) {
      const zb = z.filter((r) => r.z.bezirk === x.bezirk);
      if (zb.length) z = zb;
    } else if (z.some((r) => r.z.bezirk)) {
      z = []; // Berlin/Hamburg ohne Bezirk: unten als mehrdeutig markiert
    }
    return {
      ags: x.ags,
      gemeinde: g?.name ?? x.ags,
      land: g?.land ?? "",
      bezirk: x.bezirk || null,
      anteil: x.n / total,
      ortPasst: x.ortPasst,
      aemter: z.map((r) => ({ ...r.a, rang: r.z.rang, herkunft: r.z.herkunft })),
    };
  });

  const ersteAemter = kandidaten[0]?.aemter.filter((a) => a.rang === 1) ?? [];
  const alleErsten = new Set(kandidaten.map((k) => k.aemter.find((a) => a.rang === 1)?.id ?? -1));
  let sicherheit: Treffer["sicherheit"];
  if (kandidaten.length === 1 && ersteAemter.length === 1) sicherheit = "eindeutig";
  // Mehrere Gemeinden, aber alle mit derselben Stelle (z. B. gemeinsames Amt oder Verbandsgemeinde)
  else if (alleErsten.size === 1 && !alleErsten.has(-1)) sicherheit = "eindeutig";
  else if (kandidaten[0]?.ortPasst && kandidaten.filter((k) => k.ortPasst).length === 1 && ersteAemter.length === 1) sicherheit = "wahrscheinlich";
  else sicherheit = "mehrdeutig";
  return { sicherheit, kandidaten };
}

/** Verzeichnis durchsuchen (Name, Ort, PLZ, E-Mail) für die Verwaltungsseite. */
export async function searchGewerbeaemter(q: string, filter: string, seite: number, pageSize = 50) {
  const where = [];
  for (const w of q.trim().split(/\s+/).filter(Boolean).slice(0, 5)) {
    const t = likeTerm(w);
    where.push(
      or(
        ilike(schema.gewerbeaemter.name, t),
        ilike(schema.gewerbeaemter.traeger, t),
        ilike(schema.gewerbeaemter.ort, t),
        ilike(schema.gewerbeaemter.plz, t),
        ilike(schema.gewerbeaemter.email, t),
        sql`exists (select 1 from gewerbeamt_zustaendigkeiten z join gemeinden g on g.ags = z.ags
                    where z.gewerbeamt_id = ${schema.gewerbeaemter.id} and g.name ilike ${t})`,
      ),
    );
  }
  if (["email", "fax", "post", "unbekannt"].includes(filter)) where.push(eq(schema.gewerbeaemter.kanal, filter));
  if (filter === "ohne_email") where.push(sql`${schema.gewerbeaemter.email} is null`);
  if (filter === "geprueft") where.push(eq(schema.gewerbeaemter.geprueft, true));
  const cond = where.length ? and(...where) : undefined;
  const [rows, [{ n }]] = await Promise.all([
    db
      .select()
      .from(schema.gewerbeaemter)
      .where(cond)
      .orderBy(sql`${schema.gewerbeaemter.anzahlGemeinden} desc`, asc(schema.gewerbeaemter.name))
      .limit(pageSize)
      .offset((seite - 1) * pageSize),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.gewerbeaemter).where(cond),
  ]);
  return { rows, total: n };
}

export async function gewerbeamtDetail(id: number) {
  const [a] = await db.select().from(schema.gewerbeaemter).where(eq(schema.gewerbeaemter.id, id));
  if (!a) return null;
  const gem = await db
    .select({ ags: schema.gemeinden.ags, name: schema.gemeinden.name, land: schema.gemeinden.land, bezirk: schema.gewerbeamtZustaendigkeiten.bezirk, rang: schema.gewerbeamtZustaendigkeiten.rang, herkunft: schema.gewerbeamtZustaendigkeiten.herkunft })
    .from(schema.gewerbeamtZustaendigkeiten)
    .innerJoin(schema.gemeinden, eq(schema.gemeinden.ags, schema.gewerbeamtZustaendigkeiten.ags))
    .where(eq(schema.gewerbeamtZustaendigkeiten.gewerbeamtId, id))
    .orderBy(asc(schema.gemeinden.name));
  return { amt: a, gemeinden: gem };
}

export async function verzeichnisStand() {
  const [r] = await db.select().from(schema.verzeichnisImporte).orderBy(sql`${schema.verzeichnisImporte.id} desc`).limit(1);
  const k = await db
    .select({ kanal: schema.gewerbeaemter.kanal, n: sql<number>`count(*)::int` })
    .from(schema.gewerbeaemter)
    .groupBy(schema.gewerbeaemter.kanal);
  return { import: r ?? null, kanaele: Object.fromEntries(k.map((x) => [x.kanal, x.n])) as Record<string, number> };
}
