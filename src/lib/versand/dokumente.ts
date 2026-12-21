import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Gewerbeamt } from "@/db/schema";
import { site, supportEmail } from "@/lib/site";

/** Dokumente für den Versand ans Gewerbeamt: Anschreiben (Fax-Deckblatt bzw. Brief) und Versandprotokolle. */

const MM = 72 / 25.4;
const A4: [number, number] = [210 * MM, 297 * MM];
const WIN_ANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";

/** Nur Zeichen, die die Standardschrift (WinAnsi) kann. */
export function safe(s: string) {
  return [...s.replace(/\u00a0/g, " ").replace(/[‐‑‒]/g, "-")]
    .map((c) => (c.charCodeAt(0) < 256 || WIN_ANSI_EXTRA.includes(c) ? c : "?"))
    .join("");
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const out: string[] = [];
  for (const para of safe(text).split("\n")) {
    let line = "";
    // Sehr lange Wörter (Prüfsummen, Message-IDs) hart umbrechen.
    const words = para.split(" ").flatMap((w) => {
      const parts: string[] = [];
      let rest = w;
      while (font.widthOfTextAtSize(rest, size) > width) {
        let n = rest.length - 1;
        while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
        parts.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      return [...parts, rest];
    });
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line);
        line = w;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** Postanschrift des Amts (Postfach oder Hausanschrift), Zeilen für das Adressfeld. */
export function amtAnschrift(a: Gewerbeamt): string[] | null {
  const name = [a.name, a.traeger && !a.name.includes(a.traeger.split(",")[0]) ? a.traeger : null].filter(Boolean) as string[];
  if (a.postPlz && a.postOrt && (a.postStrasse || a.postPostfach)) {
    return [...name, a.postStrasse || `Postfach ${a.postPostfach}`, `${a.postPlz} ${a.postOrt}`];
  }
  if (a.strasse && a.plz && a.ort) return [...name, a.strasse, `${a.plz} ${a.ort}`];
  return null;
}

const absender = () => [site.company, site.postalAddress.street, [site.postalAddress.postalCode, site.postalAddress.city].filter(Boolean).join(" "), site.postalAddress.country].filter(Boolean);

/**
 * Anschreiben auf A4, Anschrift im Fensterbereich nach DIN 5008 (Form B), damit es als Brief und als Fax-Deckblatt taugt.
 */
export async function anschreiben(input: { anschrift: string[]; betreff: string; text: string; kanal: "fax" | "post"; faxAn?: string }) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage(A4);
  const [, H] = A4;
  const left = 25 * MM;
  const width = 160 * MM;

  // Kopf
  page.drawText(safe(site.name), { x: left, y: H - 20 * MM, size: 14, font: bold, color: rgb(0.07, 0.19, 0.29) });
  page.drawText(safe(`Privater Antragsservice zur Gewerbeanmeldung · ${supportEmail()}`), { x: left, y: H - 25 * MM, size: 8.5, font, color: rgb(0.35, 0.39, 0.44) });

  // Rücksendeangabe und Anschrift (Fensterbereich: 45–90 mm von oben, 20 mm von links)
  const ax = 20 * MM;
  page.drawText(safe(absender().join(" · ")), { x: ax, y: H - 49 * MM, size: 6.5, font, color: rgb(0.35, 0.39, 0.44) });
  let y = H - 56 * MM;
  for (const l of input.anschrift) {
    page.drawText(safe(l), { x: ax, y, size: 10, font });
    y -= 4.6 * MM;
  }
  if (input.faxAn) page.drawText(safe(`Per Fax an ${input.faxAn}`), { x: ax, y: y - 1 * MM, size: 9, font: bold });

  // Datum
  const datum = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
  page.drawText(safe(`Datum: ${datum}`), { x: 145 * MM, y: H - 98 * MM, size: 10, font });

  // Betreff und Text
  y = H - 108 * MM;
  for (const l of wrap(input.betreff, bold, 11, width)) {
    page.drawText(l, { x: left, y, size: 11, font: bold });
    y -= 5.5 * MM;
  }
  y -= 3 * MM;
  for (const l of wrap(input.text, font, 10, width)) {
    page.drawText(l, { x: left, y, size: 10, font });
    y -= 4.8 * MM;
  }
  return pdf;
}

/** Anschreiben, GewA 1 und Ausweiskopie zu einem PDF zusammenfügen. */
export async function paket(teile: { cover?: PDFDocument; gewa1: Uint8Array; ausweis?: { data: Buffer; mime: string } | null }) {
  const out = await PDFDocument.create();
  const add = async (src: PDFDocument) => {
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  };
  if (teile.cover) await add(teile.cover);
  await add(await PDFDocument.load(teile.gewa1));
  const a = teile.ausweis;
  if (a) {
    if (a.mime === "application/pdf") {
      await add(await PDFDocument.load(a.data, { ignoreEncryption: true }));
    } else {
      const img = a.mime === "image/png" ? await out.embedPng(a.data) : await out.embedJpg(a.data);
      const page = out.addPage(A4);
      const max = { w: A4[0] - 40 * MM, h: A4[1] - 60 * MM };
      const s = Math.min(max.w / img.width, max.h / img.height, 1.5);
      const w = img.width * s;
      const h = img.height * s;
      const font = await out.embedFont(StandardFonts.Helvetica);
      page.drawText("Kopie des Ausweisdokuments", { x: 20 * MM, y: A4[1] - 20 * MM, size: 11, font });
      page.drawImage(img, { x: (A4[0] - w) / 2, y: A4[1] - 30 * MM - h, width: w, height: h });
    }
  }
  return { bytes: await out.save(), seiten: out.getPageCount() };
}

/** Einfaches Versandprotokoll als PDF (für E-Mail, Post und Testläufe; beim Fax kommt der Sendebericht vom Anbieter). */
export async function protokollPdf(titel: string, zeilen: [string, string][], hinweis?: string) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage(A4);
  const left = 20 * MM;
  let y = A4[1] - 22 * MM;
  page.drawText(safe(site.name), { x: left, y, size: 10, font, color: rgb(0.35, 0.39, 0.44) });
  y -= 10 * MM;
  page.drawText(safe(titel), { x: left, y, size: 16, font: bold });
  y -= 12 * MM;
  for (const [k, v] of zeilen) {
    const lines = wrap(v, font, 10, 115 * MM);
    if (y - lines.length * 5 * MM < 20 * MM) {
      page = pdf.addPage(A4);
      y = A4[1] - 22 * MM;
    }
    page.drawText(safe(k), { x: left, y, size: 10, font: bold });
    for (const l of lines) {
      page.drawText(l, { x: left + 55 * MM, y, size: 10, font });
      y -= 5 * MM;
    }
    y -= 2 * MM;
  }
  if (hinweis) {
    y -= 4 * MM;
    for (const l of wrap(hinweis, font, 9, 170 * MM)) {
      page.drawText(l, { x: left, y, size: 9, font, color: rgb(0.35, 0.39, 0.44) });
      y -= 4.4 * MM;
    }
  }
  return Buffer.from(await pdf.save());
}
