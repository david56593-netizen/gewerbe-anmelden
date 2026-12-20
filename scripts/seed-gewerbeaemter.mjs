// Spielt das Verzeichnis der Gewerbeämter (data/gewerbeaemter/*.csv) in die Datenbank ein.
//
//   node scripts/seed-gewerbeaemter.mjs          nur wenn dieser Datenstand noch nicht eingespielt ist
//   node scripts/seed-gewerbeaemter.mjs --force  immer
//
// Von Hand geprüfte Einträge (geprueft = true) und manuelle Zuständigkeiten bleiben unverändert.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "gewerbeaemter");
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.warn("⚠ Keine DATABASE_URL gesetzt: Gewerbeamt-Verzeichnis nicht eingespielt.");
  process.exit(0);
}

/** Kleiner CSV-Leser (RFC 4180: Anführungszeichen, Kommas und Zeilenumbrüche in Feldern). */
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0]);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] === "" ? null : r[i]])));
}

const load = (f) => parseCsv(readFileSync(join(DIR, f), "utf8"));
const meta = JSON.parse(readFileSync(join(DIR, "stand.json"), "utf8"));
const force = process.argv.includes("--force");

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

async function chunks(rows, size, fn) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

try {
  const done = await sql`select 1 from verzeichnis_importe where stand = ${meta.stand} limit 1`;
  if (done.length && !force) {
    console.log(`Gewerbeamt-Verzeichnis Stand ${meta.stand} ist schon eingespielt.`);
    process.exit(0);
  }
  const gemeinden = load("gemeinden.csv");
  const aemter = load("gewerbeaemter.csv");
  const zust = load("zustaendigkeiten.csv");
  const plz = load("plz_orte.csv");
  const int = (v) => (v == null ? null : Number(v));

  await sql.begin(async (tx) => {
    await chunks(gemeinden, 1000, (rows) => tx`
      insert into gemeinden ${tx(rows.map((r) => ({
        ags: r.ags, ars: r.ars, name: r.name, land: r.land, kreis: r.kreis, verband_name: r.verband_name,
        verband_typ: r.verband_typ, einwohner: int(r.einwohner), plz_verwaltung: r.plz_verwaltung, stand: r.stand,
      })))}
      on conflict (ags) do update set ars = excluded.ars, name = excluded.name, land = excluded.land, kreis = excluded.kreis,
        verband_name = excluded.verband_name, verband_typ = excluded.verband_typ, einwohner = excluded.einwohner,
        plz_verwaltung = excluded.plz_verwaltung, stand = excluded.stand`);

    const cols = ["quelle_id", "name", "traeger", "strasse", "plz", "ort", "post_postfach", "post_strasse", "post_plz", "post_ort",
      "email", "fax", "telefon", "website", "kontaktformular", "kanal", "anzahl_gemeinden", "quelle", "quelle_url", "quelle_kanal", "stand"];
    await chunks(aemter, 500, (rows) => tx`
      insert into gewerbeaemter ${tx(rows.map((r) => ({ ...Object.fromEntries(cols.map((c) => [c, r[c]])), anzahl_gemeinden: int(r.anzahl_gemeinden) ?? 0 })), cols)}
      on conflict (quelle_id) do update set
        ${tx(Object.fromEntries(cols.filter((c) => c !== "quelle_id").map((c) => [c, tx`excluded.${tx(c)}`])))},
        updated_at = now()
      where gewerbeaemter.geprueft = false`);

    const ids = new Map((await tx`select id, quelle_id from gewerbeaemter`).map((r) => [r.quelle_id, r.id]));
    await tx`delete from gewerbeamt_zustaendigkeiten where herkunft <> 'manuell'`;
    const zrows = zust
      .filter((r) => ids.has(r.quelle_id))
      .map((r) => ({ ags: r.ags, gewerbeamt_id: ids.get(r.quelle_id), rang: int(r.rang), bezirk: r.bezirk, herkunft: r.herkunft, stand: r.stand }));
    await chunks(zrows, 1000, (rows) => tx`insert into gewerbeamt_zustaendigkeiten ${tx(rows)} on conflict do nothing`);

    // Stellen, die im neuen Datenstand fehlen, entfernen (außer von Hand geprüfte oder manuell zugeordnete).
    await tx`
      delete from gewerbeaemter a
      where a.geprueft = false
        and not (a.quelle_id = any(${aemter.map((r) => r.quelle_id)}))
        and not exists (select 1 from gewerbeamt_zustaendigkeiten z where z.gewerbeamt_id = a.id and z.herkunft = 'manuell')`;

    await tx`delete from plz_orte`;
    await chunks(plz, 1000, (rows) => tx`
      insert into plz_orte ${tx(rows.map((r) => ({ plz: r.plz, ort: r.ort, ags: r.ags, bezirk: r.bezirk ?? "", strassen: int(r.strassen) ?? 0 })))}
      on conflict do nothing`);

    await tx`insert into verzeichnis_importe ${tx({ stand: meta.stand, zeilen: gemeinden.length + aemter.length + zrows.length + plz.length })}`;
  });
  console.log(`✓ Gewerbeamt-Verzeichnis Stand ${meta.stand}: ${gemeinden.length} Gemeinden, ${aemter.length} Stellen, ${zust.length} Zuständigkeiten, ${plz.length} PLZ/Ort-Zeilen.`);
} finally {
  await sql.end();
}
