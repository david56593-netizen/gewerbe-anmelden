import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Gewerbeamt, Order, Versand } from "@/db/schema";
import { antragOf } from "@/lib/admin/data";
import { findGewerbeamt } from "@/lib/admin/gewerbeamt";
import { isEmail } from "@/lib/admin/mail";
import { buildGewA1 } from "@/lib/gewa1-pdf";
import { KIND_LABEL, type Antrag } from "@/lib/order-input";
import { sendSubmitted } from "@/lib/order-mail";
import { site, supportEmail } from "@/lib/site";
import { decrypt, encrypt } from "@/lib/storage";
import { apiConfigured, type Kanal, faxE164, sendeSendung, sendungsStatus, type SendungsStand } from "@/lib/versand/api";
import { amtAnschrift, anschreiben, paket, protokollPdf } from "@/lib/versand/dokumente";

/**
 * Antrag automatisch beim zuständigen Gewerbeamt einreichen, direkt nach der Bestellung und unabhängig von der
 * Zahlung (so von David gewünscht). Reihenfolge: zuerst Fax, wenn eine Nummer da ist; klappt das nicht, per E-Mail;
 * als letzter Ausweg per Post. Versendet wird über die eigene Versand-API (src/lib/versand/api.ts,
 * docs/versand-api.md). Jeder Versuch landet mit Versandprotokoll (PDF) in der Tabelle „versand“ und ist in der
 * Verwaltung beim Auftrag abrufbar.
 *
 * Automatisch nur, wenn das zuständige Amt eindeutig ist. Sonst, oder wenn kein Weg klappt, bleibt der Auftrag offen
 * und erscheint in der Verwaltung zum Einreichen von Hand (Verlauf: „Bitte von Hand einreichen“).
 *
 * Schalter AMT_VERSAND (in Vercel):
 *   an    – Sendungen gehen über die Versand-API wirklich an die Gewerbeämter.
 *   test  – Sendungen gehen mit test: true an die API (falls angeschlossen, sonst nur simuliert). Der Auftrag wird
 *           trotzdem als eingereicht markiert, damit man den ganzen Ablauf sehen kann.
 *   aus   – kein automatischer Versand nach der Bestellung. Der Knopf in der Verwaltung sendet dann echt.
 * Ohne Angabe: in der Vorschau „test“, auf der Live-Seite „aus“.
 */
export type AmtVersand = "an" | "test" | "aus";
export const KANAL_REIHENFOLGE: Kanal[] = ["fax", "email", "post"];
export const VERSAND_KANAL_LABEL: Record<string, string> = { fax: "Fax", email: "E-Mail", post: "Post" };

export function amtVersand(): AmtVersand {
  const v = (process.env.AMT_VERSAND || "").trim().toLowerCase();
  if (v === "an" || v === "test" || v === "aus") return v;
  return process.env.VERCEL_ENV === "production" ? "aus" : "test";
}

const OPEN = ["eingegangen", "bezahlt"] as const;
const isOpen = (o: Order) => (OPEN as readonly string[]).includes(o.status);

export type Ergebnis = { stand: "eingereicht" | "laeuft" | "von_hand" | "nichts"; text: string };

const fmt = (d: Date) =>
  d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Berlin" });
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

async function log(orderId: string, type: string, note: string, actor: string | null) {
  await db.insert(schema.orderEvents).values({ orderId, type, note, actor });
}

export function amtName(a: Pick<Gewerbeamt, "name" | "traeger">) {
  return [a.name, a.traeger && !a.name.includes(a.traeger.split(",")[0]) ? a.traeger : null].filter(Boolean).join(", ");
}

/** Welche Wege es für dieses Amt gibt, in der gewünschten Reihenfolge, mit Grund, falls ein Weg ausfällt. */
export function wegeFuer(a: Gewerbeamt, modus: AmtVersand) {
  const ohneApi = modus === "an" && !apiConfigured() ? "Versand-API nicht angeschlossen" : null;
  const fax = faxE164(a.fax);
  const mail = a.email && isEmail(a.email) ? a.email : null;
  const anschrift = amtAnschrift(a);
  return [
    { kanal: "fax" as const, empfaenger: fax, grund: !fax ? "keine Faxnummer" : ohneApi },
    { kanal: "email" as const, empfaenger: mail, grund: !mail ? "keine E-Mail-Adresse" : ohneApi },
    { kanal: "post" as const, empfaenger: anschrift?.join(", ") ?? null, grund: !anschrift ? "keine Postanschrift" : ohneApi },
  ];
}

/** Zuständiges Amt, wenn es eindeutig ist; sonst der Grund, warum nicht. */
async function amtFuer(plz: string, ort: string): Promise<{ amt: Gewerbeamt } | { reason: string }> {
  const t = await findGewerbeamt(plz, ort);
  if (t.sicherheit === "keiner") return { reason: `für ${plz} ${ort} ist im Verzeichnis kein Gewerbeamt hinterlegt` };
  if (t.sicherheit !== "eindeutig") return { reason: `das zuständige Gewerbeamt für ${plz} ${ort} ist nicht eindeutig` };
  const amt = t.kandidaten[0]?.aemter.find((a) => a.rang === 1);
  if (!amt) return { reason: `für ${plz} ${ort} ist kein Gewerbeamt hinterlegt` };
  return { amt };
}

/* ------------------------------------------------------------------ */
/* Unterlagen                                                          */
/* ------------------------------------------------------------------ */

type Unterlagen = { o: Order; d: Antrag; gewa1: Uint8Array; ausweis: { data: Buffer; mime: string } | null; person: string; betrieb: string; art: string };

async function unterlagen(o: Order): Promise<Unterlagen | null> {
  const d = antragOf(o);
  if (!d) return null;
  const gewa1 = await buildGewA1(o.id, d);
  const [u] = await db.select().from(schema.uploads).where(and(eq(schema.uploads.orderId, o.id), eq(schema.uploads.kind, "ausweis")));
  const ausweis = u?.encryptedData ? { data: decrypt(u.encryptedData), mime: u.mimeType } : null;
  return {
    o,
    d,
    gewa1,
    ausweis,
    person: [d.vn, d.nn].filter(Boolean).join(" "),
    betrieb: [o.company, `${o.businessPostalCode} ${o.businessCity}`].filter(Boolean).join(", "),
    art: KIND_LABEL[o.kind] ?? o.kind,
  };
}

const betreff = (u: Unterlagen) => `Gewerbeanzeige (GewA 1): ${u.person}, ${u.betrieb}`;

function begleittext(u: Unterlagen) {
  return [
    "Sehr geehrte Damen und Herren,",
    "",
    `im Auftrag von ${u.person} übersenden wir Ihnen die unterschriebene Gewerbeanzeige (Anmeldung, ${u.art}) für den Betrieb in ${u.betrieb}.`,
    "",
    "Anlagen:",
    "- Gewerbeanzeige GewA 1, ausgefüllt und vom Gewerbetreibenden unterschrieben",
    ...(u.ausweis ? ["- Kopie des Ausweisdokuments"] : []),
    "",
    `Bitte senden Sie die Empfangsbestätigung (Gewerbeschein) und Ihren Gebührenbescheid direkt an ${u.person}. Anschrift, Telefon und E-Mail stehen in der Gewerbeanzeige.${u.ausweis ? "" : " Falls Sie einen Identitätsnachweis benötigen, wenden Sie sich bitte direkt an den Gewerbetreibenden."}`,
    "",
    `Bei Fragen zur Übermittlung erreichen Sie uns unter ${supportEmail()} (Vorgang ${u.o.orderNumber}).`,
    "",
    "Mit freundlichen Grüßen",
    site.company,
    `${site.name} – privater Antragsservice, keine Behörde`,
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Ein Versuch je Weg                                                  */
/* ------------------------------------------------------------------ */

type Versuch = { ok: true; laeuft?: boolean } | { ok: false; fehler: string };

/** Versuch anlegen. Der eindeutige Index lässt nur einen laufenden oder erfolgreichen Versuch je Auftrag zu. */
async function anlegen(v: typeof schema.versand.$inferInsert): Promise<Versand | null> {
  try {
    const [row] = await db.insert(schema.versand).values(v).returning();
    return row;
  } catch {
    return null;
  }
}

async function setze(id: string, patch: Partial<typeof schema.versand.$inferInsert>) {
  await db
    .update(schema.versand)
    .set({ ...patch, updatedAt: new Date(), ...(patch.status && patch.status !== "laeuft" ? { abgeschlossenAt: new Date() } : {}) })
    .where(eq(schema.versand.id, id));
}

/** Eigenes Protokoll aus der Antwort der API, falls sie kein PDF mitliefert (oder beim simulierten Versand). */
async function eigenesProtokoll(v: Versand, u: Unterlagen, p: { seiten?: number; bytes?: Uint8Array }, st: SendungsStand | null) {
  return protokollPdf(`Versandprotokoll ${VERSAND_KANAL_LABEL[v.kanal]}${v.test ? " (Testlauf)" : ""}`, [
    ["Zeitpunkt", fmt(new Date())],
    ["Auftrag", u.o.orderNumber],
    ["Empfänger", `${v.amtName}, ${v.kanal === "fax" ? `Fax ${v.empfaenger}` : v.empfaenger}`],
    ["Betreff", betreff(u)],
    ...(p.seiten ? ([["Seiten", String(p.seiten)]] as [string, string][]) : []),
    ...(p.bytes ? ([["SHA-256 des Dokuments", sha(p.bytes)]] as [string, string][]) : []),
    ...(st ? ([["Vorgang bei der Versand-API", st.id]] as [string, string][]) : []),
    ...Object.entries(st?.details ?? {}).map(([k, x]): [string, string] => [k, String(x)]),
    ["Ergebnis", st ? (st.status === "gesendet" ? "Gesendet" : st.status === "fehlgeschlagen" ? `Fehlgeschlagen: ${st.fehler ?? ""}` : "Angenommen") : "Simuliert, nicht verschickt (Versand-API noch nicht angeschlossen)"],
  ]);
}

/** Ein Versuch über die Versand-API (oder simuliert, solange sie nicht angeschlossen ist). */
async function perApi(v: Versand, u: Unterlagen, amt: Gewerbeamt, modus: AmtVersand): Promise<Versuch> {
  const kanal = v.kanal as Kanal;
  let dokumente: { name: string; mime: string; inhaltBase64: string }[];
  let p: { seiten?: number; bytes?: Uint8Array } = {};
  if (kanal === "email") {
    const ext = u.ausweis?.mime === "application/pdf" ? "pdf" : u.ausweis?.mime === "image/png" ? "png" : "jpg";
    dokumente = [
      { name: `GewA1-${u.o.orderNumber}.pdf`, mime: "application/pdf", inhaltBase64: Buffer.from(u.gewa1).toString("base64") },
      ...(u.ausweis ? [{ name: `Ausweis-${u.o.orderNumber}.${ext}`, mime: u.ausweis.mime, inhaltBase64: u.ausweis.data.toString("base64") }] : []),
    ];
    p = { bytes: u.gewa1 };
  } else {
    const cover = await anschreiben({ anschrift: amtAnschrift(amt) ?? [amtName(amt)], betreff: betreff(u), text: begleittext(u), kanal, faxAn: kanal === "fax" ? v.empfaenger : undefined });
    const pk = await paket({ cover, gewa1: u.gewa1, ausweis: u.ausweis });
    p = pk;
    dokumente = [{ name: `Gewerbeanzeige-${u.o.orderNumber}.pdf`, mime: "application/pdf", inhaltBase64: Buffer.from(pk.bytes).toString("base64") }];
  }

  if (!apiConfigured()) {
    // Noch keine API angeschlossen: nur im Testmodus erlaubt (wegeFuer sperrt den echten Versand).
    await setze(v.id, { status: "gesendet", anbieter: "test", seiten: p.seiten ?? null, protokollEnc: encrypt(await eigenesProtokoll(v, u, p, null)) });
    return { ok: true };
  }

  const name = amtName(amt);
  let st: SendungsStand;
  try {
    st = await sendeSendung({
      kanal,
      referenz: `${u.o.orderNumber}/${kanal}/${v.id}`,
      test: modus !== "an",
      empfaenger: {
        name,
        ...(kanal === "fax" ? { fax: v.empfaenger } : {}),
        ...(kanal === "email" ? { email: v.empfaenger } : {}),
        ...(kanal === "post" ? { anschrift: (amtAnschrift(amt) ?? []).filter((l) => !name.includes(l)) } : {}),
      },
      absender: { name: site.company, email: supportEmail() },
      betreff: betreff(u),
      text: begleittext(u),
      dokumente,
      ...(kanal === "post" ? { einschreiben: process.env.VERSAND_EINSCHREIBEN !== "nein" } : {}),
    });
  } catch (err) {
    return { ok: false, fehler: (err as Error).message.slice(0, 300) };
  }
  await setze(v.id, { anbieter: "api", externeId: st.id, seiten: p.seiten ?? null });
  return speichereStand(v, u, p, st);
}

/** Antwort der API übernehmen: gesendet → Protokoll speichern; angenommen → läuft; fehlgeschlagen → Fehler. */
async function speichereStand(v: Versand, u: Unterlagen | null, p: { seiten?: number; bytes?: Uint8Array }, st: SendungsStand): Promise<Versuch> {
  if (st.status === "angenommen") return { ok: true, laeuft: true };
  const protokoll = st.protokollBase64 ? Buffer.from(st.protokollBase64, "base64") : u ? await eigenesProtokoll(v, u, p, st) : null;
  if (st.status === "gesendet") {
    await setze(v.id, { status: "gesendet", ...(protokoll ? { protokollEnc: encrypt(protokoll) } : {}) });
    return { ok: true };
  }
  if (protokoll) await setze(v.id, { protokollEnc: encrypt(protokoll) });
  return { ok: false, fehler: st.fehler ?? "Versand fehlgeschlagen" };
}

/* ------------------------------------------------------------------ */
/* Ablauf                                                              */
/* ------------------------------------------------------------------ */

/** Nach erfolgreichem Versand: Auftrag als eingereicht markieren und den Kunden informieren. */
async function abschliessen(v: Versand) {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, v.orderId));
  if (!o) return;
  if (isOpen(o)) {
    await db
      .update(schema.orders)
      .set({ status: "eingereicht", authorityName: v.amtName, submissionChannel: v.kanal, submittedAt: new Date(), closedAt: null, updatedAt: new Date() })
      .where(eq(schema.orders.id, o.id));
  }
  const empf = v.kanal === "post" ? "" : ` (${v.empfaenger})`;
  const testNote = v.test ? (v.anbieter === "test" ? " – Testmodus, nicht verschickt" : " – Testmodus, nicht ans Amt") : "";
  await log(o.id, "eingereicht", `${v.actor ? "" : "Automatisch "}per ${VERSAND_KANAL_LABEL[v.kanal]} bei ${v.amtName}${empf} eingereicht, Versandprotokoll liegt vor${testNote}`, v.actor);
  await sendSubmitted(o.id).catch((err) => console.error("Mail eingereicht", err));
}

/**
 * Nächsten Weg versuchen (Fax → E-Mail → Post), bis einer klappt oder ein Fax läuft.
 * Wege, die schon gescheitert sind, werden übersprungen.
 */
async function weiter(orderId: string, amt: Gewerbeamt, actor: string | null): Promise<Ergebnis> {
  // „aus“ schaltet nur den automatischen Start ab; von Hand ausgelöst wird echt gesendet.
  const m = amtVersand();
  const modus: AmtVersand = m === "aus" ? "an" : m;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!o || !isOpen(o)) return { stand: "nichts", text: "Auftrag ist nicht mehr offen" };
  const bisher = await db.select().from(schema.versand).where(eq(schema.versand.orderId, orderId));
  if (bisher.some((v) => v.status === "laeuft")) return { stand: "laeuft", text: "Ein Versand läuft bereits" };
  if (bisher.some((v) => v.status === "gesendet")) return { stand: "eingereicht", text: "Schon versendet" };
  const gescheitert = new Set(bisher.filter((v) => v.status === "fehlgeschlagen").map((v) => v.kanal));

  const u = await unterlagen(o);
  if (!u) {
    await log(orderId, "von_hand_einreichen", "Bitte von Hand einreichen: Antragsdaten fehlen", actor);
    return { stand: "von_hand", text: "Antragsdaten fehlen" };
  }

  const gruende: string[] = [];
  for (const w of wegeFuer(amt, modus)) {
    if (gescheitert.has(w.kanal)) {
      gruende.push(`${VERSAND_KANAL_LABEL[w.kanal]} fehlgeschlagen`);
      continue;
    }
    if (w.grund || !w.empfaenger) {
      gruende.push(`${VERSAND_KANAL_LABEL[w.kanal]}: ${w.grund}`);
      continue;
    }
    const v = await anlegen({
      orderId,
      kanal: w.kanal,
      gewerbeamtId: amt.id,
      amtName: amtName(amt),
      empfaenger: w.empfaenger,
      anbieter: "test",
      test: modus !== "an",
      actor,
    });
    if (!v) return { stand: "laeuft", text: "Ein Versand läuft bereits" };

    let r: Versuch;
    try {
      r = await perApi(v, u, amt, modus);
    } catch (err) {
      r = { ok: false, fehler: (err as Error).message.slice(0, 300) };
    }
    if (r.ok && r.laeuft) {
      await log(orderId, "versand_laeuft", `${VERSAND_KANAL_LABEL[w.kanal]} an ${v.amtName} (${v.empfaenger}) ist unterwegs`, actor);
      return { stand: "laeuft", text: `${VERSAND_KANAL_LABEL[w.kanal]} an ${v.amtName} ist unterwegs` };
    }
    if (r.ok) {
      const [fresh] = await db.select().from(schema.versand).where(eq(schema.versand.id, v.id));
      await abschliessen(fresh);
      return { stand: "eingereicht", text: `Per ${VERSAND_KANAL_LABEL[w.kanal]} bei ${v.amtName} eingereicht` };
    }
    await setze(v.id, { status: "fehlgeschlagen", fehler: r.fehler });
    await log(orderId, "versand_fehlgeschlagen", `${VERSAND_KANAL_LABEL[w.kanal]} an ${v.amtName} fehlgeschlagen: ${r.fehler}`, actor);
    gruende.push(`${VERSAND_KANAL_LABEL[w.kanal]} fehlgeschlagen`);
  }
  await log(orderId, "von_hand_einreichen", `Bitte von Hand einreichen (${amtName(amt)}): ${gruende.join("; ")}`, actor);
  return { stand: "von_hand", text: `Kein Weg hat geklappt: ${gruende.join("; ")}` };
}

/**
 * Einstieg nach der Bestellung (actor leer) oder aus der Verwaltung (actor = Mitarbeiter, optional mit gewähltem Amt).
 */
export async function einreichen(orderId: string, opts: { amtId?: number; actor?: string } = {}): Promise<Ergebnis> {
  const actor = opts.actor ?? null;
  if (amtVersand() === "aus" && !actor) {
    await log(orderId, "von_hand_einreichen", "Bitte von Hand einreichen: automatischer Versand ans Gewerbeamt ist ausgeschaltet", null);
    return { stand: "von_hand", text: "Automatischer Versand ist ausgeschaltet" };
  }
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!o) return { stand: "nichts", text: "Auftrag nicht gefunden" };
  if (o.submittedAt || !isOpen(o)) return { stand: "nichts", text: "Auftrag ist schon eingereicht oder nicht mehr offen" };

  let amt: Gewerbeamt;
  if (opts.amtId) {
    const [a] = await db.select().from(schema.gewerbeaemter).where(eq(schema.gewerbeaemter.id, opts.amtId));
    if (!a) return { stand: "nichts", text: "Gewerbeamt nicht gefunden" };
    amt = a;
  } else {
    const r = await amtFuer(o.businessPostalCode, o.businessCity);
    if ("reason" in r) {
      await log(orderId, "von_hand_einreichen", `Bitte von Hand einreichen: ${r.reason}`, actor);
      return { stand: "von_hand", text: r.reason };
    }
    amt = r.amt;
  }
  return weiter(orderId, amt, actor);
}

/** Laufende Sendung bei der API abfragen. Fertig → Protokoll speichern; gescheitert → nächsten Weg versuchen. */
export async function pruefeSendung(v: Versand): Promise<Ergebnis> {
  if (v.status !== "laeuft" || !v.externeId || !apiConfigured()) return { stand: "nichts", text: "" };
  let st: SendungsStand;
  try {
    st = await sendungsStatus(v.externeId);
  } catch (err) {
    return { stand: "laeuft", text: `Stand nicht abrufbar: ${(err as Error).message}` };
  }
  if (st.status === "angenommen") return { stand: "laeuft", text: `${VERSAND_KANAL_LABEL[v.kanal]} ist unterwegs` };
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, v.orderId));
  const u = o ? await unterlagen(o).catch(() => null) : null;
  const r = await speichereStand(v, u, { seiten: v.seiten ?? undefined }, st);
  if (r.ok) {
    const [fresh] = await db.select().from(schema.versand).where(eq(schema.versand.id, v.id));
    await abschliessen(fresh);
    return { stand: "eingereicht", text: `${VERSAND_KANAL_LABEL[v.kanal]} gesendet` };
  }
  await setze(v.id, { status: "fehlgeschlagen", fehler: "fehler" in r ? r.fehler : "fehlgeschlagen" });
  await log(v.orderId, "versand_fehlgeschlagen", `${VERSAND_KANAL_LABEL[v.kanal]} an ${v.amtName} (${v.empfaenger}) fehlgeschlagen, nächster Weg wird versucht`, null);
  const [amt] = v.gewerbeamtId ? await db.select().from(schema.gewerbeaemter).where(eq(schema.gewerbeaemter.id, v.gewerbeamtId)) : [];
  if (!amt) return { stand: "von_hand", text: "Gewerbeamt nicht mehr im Verzeichnis" };
  return weiter(v.orderId, amt, v.actor);
}

/** Nach der Bestellung: Stand einer laufenden Sendung bis zu ~4 Minuten lang abfragen (Funktion läuft höchstens 5 Minuten). */
export async function wartenAufVersand(orderId: string, bisMs = 240_000) {
  const ende = Date.now() + bisMs;
  while (Date.now() < ende) {
    await new Promise((r) => setTimeout(r, 20_000));
    const [v] = await db
      .select()
      .from(schema.versand)
      .where(and(eq(schema.versand.orderId, orderId), eq(schema.versand.status, "laeuft")))
      .limit(1);
    if (!v) return;
    const r = await pruefeSendung(v);
    // „laeuft“: dieselbe oder schon die nächste Sendung (nach einem Fehlschlag) ist unterwegs, also weiter abfragen.
    if (r.stand !== "laeuft") return;
  }
}

/** Alle laufenden Sendungen prüfen (täglicher Job und Verwaltung). Ohne Ergebnis nach 24 Stunden gelten sie als gescheitert. */
export async function pruefeLaufende(orderId?: string) {
  const rows = await db
    .select()
    .from(schema.versand)
    .where(and(eq(schema.versand.status, "laeuft"), ...(orderId ? [eq(schema.versand.orderId, orderId)] : [])))
    .orderBy(desc(schema.versand.createdAt))
    .limit(50);
  for (const v of rows) {
    const r = await pruefeSendung(v);
    if (r.stand === "laeuft" && v.createdAt < new Date(Date.now() - 86400_000)) {
      await setze(v.id, { status: "fehlgeschlagen", fehler: "Kein Ergebnis nach 24 Stunden" });
      const [amt] = v.gewerbeamtId ? await db.select().from(schema.gewerbeaemter).where(eq(schema.gewerbeaemter.id, v.gewerbeamtId)) : [];
      if (amt) await weiter(v.orderId, amt, v.actor);
    }
  }
}

/** Versandversuche eines Auftrags für die Verwaltung (ohne Protokoll-Inhalt). */
export async function versandListe(orderId: string) {
  return db
    .select({
      id: schema.versand.id,
      kanal: schema.versand.kanal,
      status: schema.versand.status,
      amtName: schema.versand.amtName,
      empfaenger: schema.versand.empfaenger,
      anbieter: schema.versand.anbieter,
      test: schema.versand.test,
      externeId: schema.versand.externeId,
      seiten: schema.versand.seiten,
      fehler: schema.versand.fehler,
      createdAt: schema.versand.createdAt,
      abgeschlossenAt: schema.versand.abgeschlossenAt,
      hatProtokoll: sql<boolean>`${schema.versand.protokollEnc} is not null`,
    })
    .from(schema.versand)
    .where(eq(schema.versand.orderId, orderId))
    .orderBy(desc(schema.versand.createdAt));
}

