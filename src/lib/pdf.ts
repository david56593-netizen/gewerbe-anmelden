import { rgb, type PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";
import { LOGO_PNG_BASE64 } from "./mail/logo";

/** Gemeinsame Bausteine für erzeugte PDFs (Antrag, Sendeprotokoll, Rechnung). */

/** Farben der Website: Dunkelblau und Hellblau wie im Logo. */
export const BRAND = rgb(0x1f / 255, 0x4e / 255, 0x79 / 255);
export const ACCENT = rgb(0x4f / 255, 0x86 / 255, 0xc6 / 255);

/** Briefkopf im Stil der Website: Logo links, Kontakt rechts, hellblaue Linie darunter. */
export async function letterhead(doc: PDFDocument, w: Writer, right: string[]) {
  const logo = await doc.embedPng(Buffer.from(LOGO_PNG_BASE64, "base64"));
  const h = 26;
  const lw = (logo.width / logo.height) * h;
  const top = A4[1] - M + 18;
  w.page.drawImage(logo, { x: M, y: top - h, width: lw, height: h });
  right.forEach((line, i) => {
    const t = safe(line);
    const size = 8.5;
    w.page.drawText(t, { x: A4[0] - M - w.font.widthOfTextAtSize(t, size), y: top - 9 - i * 11, size, font: w.font, color: rgb(0.35, 0.35, 0.35) });
  });
  const lineY = top - Math.max(h, right.length * 11) - 10;
  w.page.drawLine({ start: { x: M, y: lineY }, end: { x: A4[0] - M, y: lineY }, thickness: 1.5, color: ACCENT });
  w.y = lineY - 24;
}

export const A4: [number, number] = [595.28, 841.89];
export const M = 64; // Rand

/** Standard-Schriften im PDF können nur „westliche“ Zeichen; alles andere ersetzen statt abzustürzen. */
export function safe(text: string) {
  return text
    .replace(/[‐-‒−]/g, "-")
    .replace(/[  ]/g, " ")
    .replace(/[^\x0A\x20-\x7E -ÿ€‚-„–—‘’•…]/g, "?");
}

export function wrap(text: string, font: PDFFont, size: number, width: number) {
  const out: string[] = [];
  for (const para of safe(text).split("\n")) {
    let line = "";
    for (const word of para.split(/ +/)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > width && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

export class Writer {
  page!: PDFPage;
  y = 0;
  constructor(
    private doc: PDFDocument,
    public font: PDFFont,
    public bold: PDFFont,
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - M;
  }
  text(t: string, opts: { size?: number; bold?: boolean; gap?: number; x?: number; color?: number; brand?: boolean } = {}) {
    const size = opts.size ?? 10.5;
    const f = opts.bold ? this.bold : this.font;
    const x = opts.x ?? M;
    for (const line of wrap(t, f, size, A4[0] - x - M)) {
      if (this.y < M + size) this.newPage();
      this.page.drawText(line, { x, y: this.y - size, size, font: f, color: opts.brand ? BRAND : rgb(opts.color ?? 0, opts.color ?? 0, opts.color ?? 0) });
      this.y -= size * 1.4;
    }
    this.y -= opts.gap ?? 0;
  }
  space(n = 10) {
    this.y -= n;
  }
  /** Eine Tabellenzeile: Spalten mit fester x-Position; align "right" richtet am rechten Spaltenende aus. */
  row(cells: { text: string; x: number; w: number; align?: "right"; bold?: boolean }[], size = 9.5) {
    const lines = cells.map((c) => wrap(c.text, c.bold ? this.bold : this.font, size, c.w));
    const h = Math.max(...lines.map((l) => l.length)) * size * 1.35;
    if (this.y - h < M) this.newPage();
    cells.forEach((c, i) => {
      const f = c.bold ? this.bold : this.font;
      lines[i].forEach((line, j) => {
        const x = c.align === "right" ? c.x + c.w - f.widthOfTextAtSize(line, size) : c.x;
        this.page.drawText(line, { x, y: this.y - size - j * size * 1.35, size, font: f });
      });
    });
    this.y -= h + 3;
  }
  rule(gap = 6) {
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 0.6, color: rgb(0.7, 0.7, 0.7) });
    this.y -= gap;
  }
}

export const dateDe = (d: Date) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });

