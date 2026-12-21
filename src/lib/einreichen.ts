import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Gewerbeamt, Order, Versand } from "@/db/schema";
import { antragOf } from "@/lib/admin/data";
import { findGewerbeamt } from "@/lib/admin/gewerbeamt";
import { isEmail, mailConfigured, sendMail } from "@/lib/admin/mail";
import { buildGewA1 } from "@/lib/gewa1-pdf";
import { KIND_LABEL, type Antrag } from "@/lib/order-input";
import { sendSubmitted } from "@/lib/order-mail";
import { site, supportEmail } from "@/lib/site";
import { decrypt, encrypt } from "@/lib/storage";
import { faxConfigured, faxE164, faxReport, faxStatus, postConfigured, sendFax, sendLetter } from "@/lib/versand/anbieter";
import { amtAnschrift, anschreiben, paket, protokollPdf } from "@/lib/versand/dokumente";

/**
 * Antrag automatisch beim zuständigen Gewerbeamt einreichen, direkt nach der Bestellung und unabhängig von der
 * Zahlung (so von David gewünscht). Reihenfolge: zuerst Fax, wenn eine Nummer da ist; klappt das nicht, per E-Mail;
 * als letzter Ausweg per Post. Jeder Versuch landet mit Versandprotokoll (PDF) in der Tabelle „versand“ und ist in
 * der Verwaltung beim Auftrag abrufbar.
 *
 * Automatisch nur, wenn das zuständige Amt eindeutig ist. Sonst, oder wenn kein Weg klappt, bleibt der Auftrag offen
 * und erscheint in der Verwaltung zum Einreichen von Hand (Verlauf: „Bitte von Hand einreichen“).
 *
 * Schalter AMT_VERSAND (in Vercel):
 *   an    – Fax, E-Mail und Brief gehen wirklich an die Gewerbeämter.
 *   test  – nichts geht an ein Amt. Fax an AMT_TESTFAX, E-Mail an AMT_TESTADRESSE (jeweils nur wenn gesetzt,
 *           sonst nur simuliert), Brief nur in die LetterXpress-Postbox. Der Auftrag wird trotzdem als eingereicht
 *           markiert, damit man den ganzen Ablauf sehen kann.
 *   aus   – kein automatischer Versand nach der Bestellung. Der Knopf in der Verwaltung sendet dann echt.
 * Ohne Angabe: in der Vorschau „test“, auf der Live-Seite „aus“.
 */
export type AmtVersand = "an" | "test" | "aus";
export type Kanal = "fax" | "email" | "post";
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
  const live = modus === "an";
  const fax = faxE164(a.fax);
  const anschrift = amtAnschrift(a);
  return [
    { kanal: "fax" as const, empfaenger: fax, grund: !fax ? "keine Faxnummer" : live && !faxConfigured() ? "Fax-Dienst (sipgate) nicht eingerichtet" : null },
    {
      kanal: "email" as const,
      empfaenger: a.email && isEmail(a.email) ? a.email : null,
      grund: !(a.email && isEmail(a.email)) ? "keine E-Mail-Adresse" : live && !mailConfigured() ? "Mailversand (SMTP) nicht eingerichtet" : null,
    },
    { kanal: "post" as const, empfaenger: anschrift?.join(", ") ?? null, grund: !anschrift ? "keine Postanschrift" : live && !postConfigured() ? "Briefdienst (LetterXpress) nicht eingerichtet" : null },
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

async function perFax(v: Versand, u: Unterlagen, amt: Gewerbeamt, modus: AmtVersand): Promise<Versuch> {
  const testFax = faxE164(process.env.AMT_TESTFAX);
  const ziel = modus === "an" ? v.empfaenger : testFax;
  const cover = await anschreiben({ anschrift: amtAnschrift(amt) ?? [amtName(amt)], betreff: betreff(u), text: begleittext(u), kanal: "fax", faxAn: v.empfaenger });
  const p = await paket({ cover, gewa1: u.gewa1, ausweis: u.ausweis });
  if (!ziel || !faxConfigured()) {
    // Testlauf ohne Faxdienst: nur simulieren.
    const protokoll = await protokollPdf("Versandprotokoll Fax (Testlauf)", [
      ["Zeitpunkt", fmt(new Date())],
      ["Auftrag", u.o.orderNumber],
      ["Empfänger", `${amtName(amt)}, Fax ${v.empfaenger}`],
      ["Seiten", String(p.seiten)],
      ["SHA-256 des Dokuments", sha(p.bytes)],
      ["Ergebnis", "Simuliert, nicht verschickt (Testmodus)"],
    ]);
    await setze(v.id, { status: "gesendet", anbieter: "test", seiten: p.seiten, protokollEnc: encrypt(protokoll) });
    return { ok: true };
  }
  await setze(v.id, { anbieter: "sipgate", seiten: p.seiten });
  try {
    const session = await sendFax(ziel, p.bytes, `GewA1-${u.o.orderNumber}.pdf`);
    await setze(v.id, { anbieter: "sipgate", externeId: session, seiten: p.seiten });
    return { ok: true, laeuft: true };
  } catch (err) {
    return { ok: false, fehler: (err as Error).message.slice(0, 300) };
  }
}

async function perEmail(v: Versand, u: Unterlagen, modus: AmtVersand): Promise<Versuch> {
  const testTo = process.env.AMT_TESTADRESSE?.trim();
  const ziel = modus === "an" ? v.empfaenger : testTo && isEmail(testTo) ? testTo : null;
  const ext = u.ausweis?.mime === "application/pdf" ? "pdf" : u.ausweis?.mime === "image/png" ? "png" : "jpg";
  const attachments = [
    { filename: `GewA1-${u.o.orderNumber}.pdf`, content: Buffer.from(u.gewa1), contentType: "application/pdf" },
    ...(u.ausweis ? [{ filename: `Ausweis-${u.o.orderNumber}.${ext}`, content: u.ausweis.data, contentType: u.ausweis.mime }] : []),
  ];
  const subject = modus === "an" ? betreff(u) : `[TEST, nicht ans Amt: ${v.empfaenger}] ${betreff(u)}`;
  const r = ziel
    ? await sendMail({ to: ziel, subject, text: begleittext(u), attachments, replyTo: supportEmail() })
    : ({ status: "gesendet", provider: "test" } as const);
  if (r.status !== "gesendet") return { ok: false, fehler: r.error ?? "Versand fehlgeschlagen" };
  const simuliert = r.provider === "test";
  const protokoll = await protokollPdf(`Versandprotokoll E-Mail${modus === "an" ? "" : " (Testlauf)"}`, [
    ["Zeitpunkt", fmt(new Date())],
    ["Auftrag", u.o.orderNumber],
    ["Von", process.env.MAIL_FROM || "(Testmodus)"],
    ["An", `${v.amtName} <${v.empfaenger}>${ziel && ziel !== v.empfaenger ? ` – im Testmodus stattdessen an ${ziel}` : ""}`],
    ["Betreff", subject],
    ...attachments.map((a): [string, string] => ["Anhang", `${a.filename} (${Math.round(a.content.length / 1024)} KB, SHA-256 ${sha(a.content)})`]),
    ["Message-ID", "ref" in r && r.ref ? r.ref : "–"],
    ["Antwort Mailserver", "response" in r && r.response ? r.response : simuliert ? "Simuliert, nicht verschickt (Testmodus)" : "–"],
  ], "Die Antwort des Mailservers bestätigt die Annahme zur Zustellung. Eine Lesebestätigung des Amts ist damit nicht verbunden. Unzustellbarkeitsnachrichten gehen an die Antwortadresse.");
  await setze(v.id, { status: "gesendet", anbieter: simuliert ? "test" : "smtp", externeId: "ref" in r ? (r.ref ?? null) : null, protokollEnc: encrypt(protokoll) });
  return { ok: true };
}

async function perPost(v: Versand, u: Unterlagen, amt: Gewerbeamt, modus: AmtVersand): Promise<Versuch> {
  const cover = await anschreiben({ anschrift: amtAnschrift(amt)!, betreff: betreff(u), text: begleittext(u), kanal: "post" });
  const p = await paket({ cover, gewa1: u.gewa1, ausweis: u.ausweis });
  const test = modus !== "an";
  if (!postConfigured()) {
    const protokoll = await protokollPdf("Versandprotokoll Brief (Testlauf)", [
      ["Zeitpunkt", fmt(new Date())],
      ["Auftrag", u.o.orderNumber],
      ["Empfänger", v.empfaenger],
      ["Seiten", String(p.seiten)],
      ["SHA-256 des Dokuments", sha(p.bytes)],
      ["Ergebnis", "Simuliert, nicht verschickt (Testmodus)"],
    ]);
    await setze(v.id, { status: "gesendet", anbieter: "test", seiten: p.seiten, protokollEnc: encrypt(protokoll) });
    return { ok: true };
  }
  try {
    const job = await sendLetter(p.bytes, `${u.o.orderNumber} Gewerbeanzeige`, test);
    const protokoll = await protokollPdf(`Versandprotokoll Brief${test ? " (Testlauf)" : ""}`, [
      ["Zeitpunkt", fmt(new Date())],
      ["Auftrag", u.o.orderNumber],
      ["Empfänger", v.empfaenger],
      ["Dienst", "LetterXpress (Druck, Kuvertierung, Einlieferung bei der Deutschen Post)"],
      ["Druckauftrag", job.id],
      ["Versandart", job.einschreiben === "r1" ? "Einschreiben Einwurf" : job.einschreiben === "r2" ? "Einschreiben" : "Standardbrief"],
      ["Seiten", String(p.seiten)],
      ["SHA-256 des Dokuments", sha(p.bytes)],
      ["Status beim Dienst", test ? `${job.status} (Testmodus: nur in der Postbox, nicht gedruckt)` : job.status],
    ], "Die Sendungsnummer des Einschreibens erscheint bei LetterXpress, sobald der Brief eingeliefert ist.");
    await setze(v.id, { status: "gesendet", anbieter: "letterxpress", externeId: job.id, seiten: p.seiten, protokollEnc: encrypt(protokoll) });
    return { ok: true };
  } catch (err) {
    return { ok: false, fehler: (err as Error).message.slice(0, 300) };
  }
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
      r = w.kanal === "fax" ? await perFax(v, u, amt, modus) : w.kanal === "email" ? await perEmail(v, u, modus) : await perPost(v, u, amt, modus);
    } catch (err) {
      r = { ok: false, fehler: (err as Error).message.slice(0, 300) };
    }
    if (r.ok && r.laeuft) {
      await log(orderId, "versand_laeuft", `Fax an ${v.amtName} (${v.empfaenger}) wird gesendet`, actor);
      return { stand: "laeuft", text: `Fax an ${v.amtName} wird gesendet` };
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

/** Laufendes Fax beim Anbieter abfragen. Fertig → Protokoll speichern; gescheitert → nächsten Weg versuchen. */
export async function pruefeFax(v: Versand): Promise<Ergebnis> {
  if (v.status !== "laeuft" || v.kanal !== "fax" || !v.externeId) return { stand: "nichts", text: "" };
  let st;
  try {
    st = await faxStatus(v.externeId);
  } catch (err) {
    return { stand: "laeuft", text: `Status nicht abrufbar: ${(err as Error).message}` };
  }
  if (st.status === "SENT") {
    const bericht = st.reportUrl ? await faxReport(st.reportUrl) : null;
    const protokoll =
      bericht ??
      (await protokollPdf(`Versandprotokoll Fax${v.test ? " (Testlauf)" : ""}`, [
        ["Zeitpunkt", fmt(new Date())],
        ["Empfänger", `${v.amtName}, Fax ${v.empfaenger}`],
        ["Dienst", "sipgate"],
        ["Vorgangsnummer", v.externeId],
        ["Seiten", String(st.pageCount ?? v.seiten ?? "–")],
        ["Ergebnis", "Fax erfolgreich übertragen (Status SENT)"],
      ]));
    await setze(v.id, { status: "gesendet", seiten: st.pageCount ?? v.seiten, protokollEnc: encrypt(protokoll) });
    const [fresh] = await db.select().from(schema.versand).where(eq(schema.versand.id, v.id));
    await abschliessen(fresh);
    return { stand: "eingereicht", text: "Fax übertragen" };
  }
  if (st.status === "FAILED") {
    const bericht = st.reportUrl ? await faxReport(st.reportUrl) : null;
    await setze(v.id, { status: "fehlgeschlagen", fehler: "Fax nicht übertragen (Status FAILED)", ...(bericht ? { protokollEnc: encrypt(bericht) } : {}) });
    await log(v.orderId, "versand_fehlgeschlagen", `Fax an ${v.amtName} (${v.empfaenger}) nicht übertragen, nächster Weg wird versucht`, null);
    const [amt] = v.gewerbeamtId ? await db.select().from(schema.gewerbeaemter).where(eq(schema.gewerbeaemter.id, v.gewerbeamtId)) : [];
    if (!amt) return { stand: "von_hand", text: "Gewerbeamt nicht mehr im Verzeichnis" };
    return weiter(v.orderId, amt, v.actor);
  }
  return { stand: "laeuft", text: `Fax-Status: ${st.status}` };
}

/** Nach der Bestellung: Fax-Status bis zu ~4 Minuten lang abfragen (Funktion läuft höchstens 5 Minuten). */
export async function wartenAufFax(orderId: string, bisMs = 240_000) {
  const ende = Date.now() + bisMs;
  while (Date.now() < ende) {
    await new Promise((r) => setTimeout(r, 20_000));
    const [v] = await db
      .select()
      .from(schema.versand)
      .where(and(eq(schema.versand.orderId, orderId), eq(schema.versand.status, "laeuft")))
      .limit(1);
    if (!v) return;
    const r = await pruefeFax(v);
    if (r.stand !== "laeuft") {
      // Gescheitertes Fax kann ein neues Fax nicht auslösen (E-Mail und Post laufen sofort), daher fertig.
      return;
    }
  }
}

/** Alle laufenden Faxe prüfen (täglicher Job und Verwaltung). Faxe älter als 24 Stunden ohne Ergebnis gelten als gescheitert. */
export async function pruefeLaufende(orderId?: string) {
  const rows = await db
    .select()
    .from(schema.versand)
    .where(and(eq(schema.versand.status, "laeuft"), ...(orderId ? [eq(schema.versand.orderId, orderId)] : [])))
    .orderBy(desc(schema.versand.createdAt))
    .limit(50);
  for (const v of rows) {
    const r = await pruefeFax(v);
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

