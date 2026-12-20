import "server-only";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { schema } from "@/db";
import { formatEuro } from "@/lib/admin/data";
import { A4, M, Writer, dateDe, letterhead } from "@/lib/pdf";
import { site, supportEmail, vatActive } from "@/lib/site";

type Invoice = typeof schema.invoices.$inferSelect;

/** Rechnung als PDF mit den Pflichtangaben nach § 14 UStG (Aufbau wie beim Grundbuchportal). */
export async function buildInvoicePdf(inv: Invoice, orderNumber: string) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Rechnung ${inv.number}`);
  doc.setAuthor(site.company || site.name);
  const w = new Writer(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));
  const addr = site.postalAddress;
  const sender = site.company || site.name;
  const place = [[addr.postalCode, addr.city].filter(Boolean).join(" "), addr.country].filter(Boolean).join(", ");

  await letterhead(doc, w, [sender, addr.street, place, supportEmail(), site.phone ? `Tel. ${site.phone}` : ""].filter(Boolean));
  w.text([sender, addr.street, place].filter(Boolean).join(" · "), { size: 7.5, color: 0.45, gap: 4 });

  const c = inv.customer;
  for (const line of [c.company, c.name, c.street, `${c.postalCode} ${c.city}`.trim()].filter(Boolean) as string[]) w.text(line);
  w.space(24);

  w.text(`Rechnung ${inv.number}`, { size: 17, bold: true, brand: true, gap: 6 });
  const meta: [string, string][] = [
    ["Rechnungsdatum", dateDe(inv.issuedAt)],
    ["Leistungsdatum", dateDe(inv.serviceDate)],
    ["Auftragsnummer", orderNumber],
  ];
  for (const [k, v] of meta) w.row([{ text: k, x: M, w: 130 }, { text: v, x: M + 130, w: 250 }]);
  w.space(14);

  const right = A4[0] - M;
  const cols = (a: string, b: string, cc: string, bold = false) =>
    w.row([
      { text: a, x: M, w: vatActive ? 300 : 370, bold },
      ...(vatActive ? [{ text: b, x: M + 310, w: 60, align: "right" as const, bold }] : []),
      { text: cc, x: right - 90, w: 90, align: "right", bold },
    ]);
  cols("Leistung", "USt", "Betrag", true);
  w.rule();
  for (const i of inv.items) cols(i.text, `${i.vatRate} %`, formatEuro(i.grossCents));
  w.rule(10);

  const sum = (label: string, value: string, bold = false) =>
    w.row([{ text: label, x: right - 320, w: 220, bold }, { text: value, x: right - 90, w: 90, align: "right", bold }]);
  if (vatActive) {
    sum("Nettobetrag", formatEuro(inv.netCents));
    sum(`zzgl. ${site.invoice.vatRatePercent} % Umsatzsteuer`, formatEuro(inv.vatCents));
    w.space(2);
  }
  sum("Rechnungsbetrag", formatEuro(inv.totalCents), true);
  w.rule(4);
  w.space(18);

  if (inv.paymentNote) w.text(inv.paymentNote, { gap: 6 });
  w.text("Die Gebühr des Gewerbeamts ist nicht enthalten. Sie stellt Ihnen das Amt direkt in Rechnung.", { size: 9, color: 0.35, gap: 6 });
  w.text("Vielen Dank für Ihren Auftrag.", { gap: 28 });

  const footer = [
    sender,
    (site.invoice.managingDirector || site.imprint.representative) && `Vertreten durch: ${site.invoice.managingDirector || site.imprint.representative}`,
    site.invoice.register || [site.imprint.license, site.imprint.licenseAuthority].filter(Boolean).join(", "),
    site.invoice.vatId ? `USt-IdNr.: ${site.invoice.vatId}` : site.invoice.taxNumber && `Steuernummer: ${site.invoice.taxNumber}`,
    process.env.BANK_IBAN && `IBAN ${process.env.BANK_IBAN}${process.env.BANK_BIC ? ` · BIC ${process.env.BANK_BIC}` : ""}`,
  ].filter(Boolean) as string[];
  w.rule(4);
  for (const f of footer) w.text(f, { size: 8, color: 0.4 });

  return Buffer.from(await doc.save());
}
