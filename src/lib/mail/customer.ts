import { CHANNEL_LABEL } from "@/lib/admin/data";
import { KIND_LABEL, LEGAL_FORMS } from "@/lib/order-input";
import { bank } from "@/lib/payment";
import { musterWiderrufsformular, WAIVER_TEXT, WITHDRAWAL_PATH, WITHDRAWAL_STATEMENT, widerrufsbelehrung } from "@/lib/legal";
import { site, siteUrl } from "@/lib/site";
import { renderMail, type Block, type RenderedMail } from "./layout";

/**
 * Alle E-Mails an Kunden (Aufbau wie beim Grundbuchportal). Jede Funktion liefert Betreff, HTML und Text –
 * ohne Datenbank, damit sie sich in der Verwaltung (Mail-Vorlagen) mit Beispieldaten anzeigen lassen.
 */

export type MailOrder = {
  orderNumber: string;
  createdAt: Date;
  firstName: string;
  lastName: string;
  company: string | null;
  legalForm: string;
  kind: string;
  businessPostalCode: string;
  businessCity: string;
  activity: string;
  priceCents: number;
  authorityName?: string | null;
  submissionChannel?: string | null;
  /** Geheimer Kundenlink (Klartext, nur zum Versand entschlüsselt). */
  token: string;
};

const fmtDateTime = (d: Date) =>
  d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const euro = (cents: number) => (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const greeting = (o: MailOrder) => `Guten Tag ${o.firstName} ${o.lastName},`.replace(/\s+,/, ",");
const payUrl = (o: MailOrder) => `${siteUrl()}/auftrag/${o.token}/bezahlen`;

export { WAIVER_TEXT };

function orderFacts(o: MailOrder, extra: { label: string; value: string; mono?: boolean }[] = []): Block {
  return {
    type: "facts",
    rows: [
      { label: "Auftragsnummer", value: o.orderNumber, mono: true },
      { label: "Leistung", value: `Gewerbeanmeldung (${KIND_LABEL[o.kind] ?? o.kind})` },
      { label: "Betrieb", value: [o.company, `${o.businessPostalCode} ${o.businessCity}`].filter(Boolean).join(", ") },
      { label: "Rechtsform", value: LEGAL_FORMS[o.legalForm]?.label ?? o.legalForm },
      { label: "Tätigkeit", value: o.activity.length > 140 ? `${o.activity.slice(0, 140)} …` : o.activity },
      ...extra,
    ],
  };
}

/** Online bezahlen (Link) und, falls hinterlegt, Überweisung. */
function payBlocks(o: MailOrder): Block[] {
  const b = bank();
  const blocks: Block[] = [
    { type: "p", text: "**Online bezahlen** mit Kreditkarte, PayPal oder Lastschrift. Das dauert eine Minute:" },
    { type: "button", label: `Jetzt ${euro(o.priceCents)} bezahlen`, url: payUrl(o) },
  ];
  if (b.iban) {
    blocks.push(
      { type: "p", text: "**Oder per Überweisung** an diese Bankverbindung:" },
      {
        type: "facts",
        rows: [
          { label: "Empfänger", value: b.holder || site.name },
          { label: "IBAN", value: b.iban, mono: true },
          ...(b.bic ? [{ label: "BIC", value: b.bic, mono: true }] : []),
          { label: "Betrag", value: `**${euro(o.priceCents)}**` },
          { label: "Verwendungszweck", value: `**${o.orderNumber}**`, mono: true },
        ],
      },
    );
  }
  return blocks;
}

/* ------------------------------------------------------------------ */
/* Zahlungserinnerungen (täglicher Job /api/cron/erinnerungen)          */
/* ------------------------------------------------------------------ */

/** Erinnerungsstufen ab Bestellung. Jede Stufe geht einmal raus; verpasste Tage holen nur die höchste fällige Stufe nach. */
export const ERINNERUNGEN = [
  { kind: "erinnerung_1", tag: 2, title: "Zahlungserinnerung" },
  { kind: "erinnerung_2", tag: 5, title: "Zweite Zahlungserinnerung" },
] as const;
export type ErinnerungKind = (typeof ERINNERUNGEN)[number]["kind"];

/* ------------------------------------------------------------------ */
/* 1. Bestellbestätigung (direkt nach „Kostenpflichtig bestellen“) */
/* ------------------------------------------------------------------ */

export function bestellbestaetigung(o: MailOrder): RenderedMail {
  return renderMail({
    subject: `Ihr Auftrag ${o.orderNumber} bei ${site.name}`,
    preheader: `Wir haben Ihre Gewerbeanmeldung erhalten. Bitte schließen Sie die Zahlung über ${euro(o.priceCents)} ab.`,
    greeting: greeting(o),
    blocks: [
      { type: "p", text: `vielen Dank für Ihren Auftrag. Wir haben Ihre Gewerbeanmeldung am ${fmtDateTime(o.createdAt)} Uhr erhalten.` },
      orderFacts(o, [{ label: "Preis", value: `**${euro(o.priceCents)}** (unsere Servicegebühr)` }]),
      { type: "p", text: "Die Gebühr des Gewerbeamts (meist 15 bis 65 €) ist darin nicht enthalten. Das Amt erhebt sie gesondert bei Ihnen." },
      { type: "heading", text: "Bitte bezahlen Sie jetzt" },
      ...payBlocks(o),
      { type: "heading", text: "So geht es weiter" },
      {
        type: "steps",
        items: [
          { title: "Auftrag erhalten", text: "Ihre Angaben liegen uns vor.", done: true },
          { title: "Einreichung beim Gewerbeamt", text: "Wir senden Ihre Gewerbeanmeldung direkt an das zuständige Gewerbeamt (per Fax, E-Mail oder Post) und sagen Ihnen per E-Mail Bescheid." },
          { title: "Bestätigung vom Amt", text: "Das Gewerbeamt schickt Ihnen die Bestätigung (Gewerbeschein) und seinen Gebührenbescheid direkt." },
        ],
      },
      {
        type: "small",
        title: "Ihre Erklärung bei der Bestellung",
        lines: [WAIVER_TEXT, `Bestätigt am ${fmtDateTime(o.createdAt)} Uhr. Es gelten unsere AGB: ${siteUrl()}/agb`],
      },
      {
        type: "small",
        title: "Widerrufsbelehrung",
        lines: [
          ...widerrufsbelehrung().flatMap((b) => [...(b.title ? [`**${b.title}**`] : []), b.text]),
          `Online widerrufen: ${siteUrl()}${WITHDRAWAL_PATH}?nr=${o.orderNumber}`,
          "– Ende der Widerrufsbelehrung –",
        ],
      },
      { type: "small", title: "Muster-Widerrufsformular", lines: musterWiderrufsformular() },
    ],
  });
}

/* ------------------------------------------------------------------ */
/* 2. Zahlung erhalten                                                 */
/* ------------------------------------------------------------------ */

export function zahlungErhalten(o: MailOrder, submitted = false): RenderedMail {
  return renderMail({
    subject: `Zahlung erhalten – Auftrag ${o.orderNumber}`,
    preheader: `Vielen Dank, Ihre Zahlung über ${euro(o.priceCents)} ist bei uns eingegangen.`,
    greeting: greeting(o),
    blocks: [
      { type: "box", tone: "ok", title: "Zahlung eingegangen", lines: [`Ihre Zahlung über **${euro(o.priceCents)}** für den Auftrag **${o.orderNumber}** ist bei uns eingegangen. Vielen Dank.`] },
      {
        type: "p",
        text: submitted
          ? "Ihre Gewerbeanmeldung haben wir bereits beim Gewerbeamt eingereicht. Die Bestätigung (Gewerbeschein) und den Gebührenbescheid schickt Ihnen das Amt direkt."
          : "Wir kümmern uns jetzt um Ihre Gewerbeanmeldung und melden uns, sobald sie beim Gewerbeamt eingereicht ist.",
      },
      orderFacts(o),
    ],
  });
}

/* ------------------------------------------------------------------ */
/* 3. Beim Gewerbeamt eingereicht                                      */
/* ------------------------------------------------------------------ */

export function eingereicht(o: MailOrder, paid: boolean): RenderedMail {
  const amt = o.authorityName || "das zuständige Gewerbeamt";
  const weg = CHANNEL_LABEL[o.submissionChannel ?? ""];
  return renderMail({
    subject: `Ihre Gewerbeanmeldung ist beim Gewerbeamt – Auftrag ${o.orderNumber}`,
    preheader: `Wir haben Ihre Gewerbeanmeldung bei ${amt} eingereicht.`,
    greeting: greeting(o),
    blocks: [
      {
        type: "box",
        tone: "ok",
        title: "Ihre Gewerbeanmeldung ist eingereicht",
        lines: [`Wir haben Ihre Gewerbeanmeldung bei **${amt}**${weg ? ` per ${weg}` : ""} eingereicht.`],
      },
      {
        type: "p",
        text: "Das Gewerbeamt bearbeitet die Anmeldung und schickt Ihnen die Bestätigung (Gewerbeschein) und seinen Gebührenbescheid direkt zu. Das dauert je nach Amt einige Tage bis wenige Wochen. Rückfragen des Amts kommen ebenfalls direkt zu Ihnen.",
      },
      {
        type: "p",
        text: "Das Gewerbeamt informiert automatisch auch das Finanzamt. Von dort erhalten Sie in der Regel einen Fragebogen zur steuerlichen Erfassung.",
      },
      orderFacts(o),
      ...(paid
        ? []
        : [
            {
              type: "box" as const,
              tone: "todo" as const,
              title: "Noch offen: Ihre Zahlung",
              lines: [`Bitte bezahlen Sie unsere Servicegebühr über **${euro(o.priceCents)}**.`],
              button: { label: "Jetzt bezahlen", url: payUrl(o) },
            },
          ]),
    ],
  });
}

/* ------------------------------------------------------------------ */
/* 4. Zahlungserinnerung                                               */
/* ------------------------------------------------------------------ */

export function erinnerung(o: MailOrder, kind: ErinnerungKind): RenderedMail {
  const stufe = ERINNERUNGEN.find((e) => e.kind === kind)!;
  const second = kind === "erinnerung_2";
  return renderMail({
    subject: `${stufe.title}: Auftrag ${o.orderNumber}`,
    preheader: `Ihre Zahlung über ${euro(o.priceCents)} für die Gewerbeanmeldung ist noch offen.`,
    greeting: greeting(o),
    blocks: [
      {
        type: "p",
        text: second
          ? `wir haben Sie bereits an die Zahlung erinnert. Für Ihren Auftrag vom ${fmtDateTime(o.createdAt)} Uhr ist unsere Servicegebühr über **${euro(o.priceCents)}** weiterhin offen.`
          : `für Ihren Auftrag vom ${fmtDateTime(o.createdAt)} Uhr ist unsere Servicegebühr über **${euro(o.priceCents)}** noch offen. Vielleicht wurde die Zahlung nicht abgeschlossen.`,
      },
      ...payBlocks(o),
      orderFacts(o),
      { type: "p", text: "Haben Sie in den letzten Tagen bezahlt? Dann betrachten Sie diese E-Mail bitte als gegenstandslos." },
      { type: "p", text: "Möchten Sie den Auftrag nicht mehr? Antworten Sie einfach auf diese E-Mail." },
    ],
  });
}

/* ------------------------------------------------------------------ */
/* Vorschau mit Beispieldaten (/admin/mail-vorlagen)                   */
/* ------------------------------------------------------------------ */

export const SAMPLE_ORDER: MailOrder = {
  orderNumber: "GA-2026-00042",
  createdAt: new Date("2026-12-18T09:30:00Z"),
  firstName: "Erika",
  lastName: "Muster",
  company: null,
  legalForm: "einzel",
  kind: "haupt",
  businessPostalCode: "50667",
  businessCity: "Köln",
  activity: "Onlinehandel mit Fahrradzubehör sowie Reparatur von Fahrrädern",
  priceCents: 4900,
  authorityName: "Stadt Köln, Gewerbeamt",
  submissionChannel: "email",
  token: "BEISPIEL-LINK-NICHT-ECHT",
};

/* ------------------------------------------------------------------ */
/* Widerruf eingegangen (Online-Widerruf, § 356a BGB)                   */
/* ------------------------------------------------------------------ */

export function widerrufEingang(input: { name: string; orderNumber: string; email: string; receivedAt: Date }): RenderedMail {
  const t = input.receivedAt.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Europe/Berlin",
  });
  return renderMail({
    subject: `Eingangsbestätigung Ihres Widerrufs – ${input.orderNumber}`,
    preheader: `Ihr Widerruf ist am ${t} Uhr bei uns eingegangen.`,
    greeting: "Guten Tag,",
    blocks: [
      { type: "p", text: `Ihr Widerruf ist am **${t} Uhr** über die Online-Widerrufsfunktion auf ${siteUrl()} bei uns eingegangen.` },
      {
        type: "facts",
        rows: [
          { label: "Name", value: input.name },
          { label: "Auftragsnummer", value: input.orderNumber, mono: true },
          { label: "E-Mail", value: input.email },
          { label: "Erklärung", value: WITHDRAWAL_STATEMENT },
        ],
      },
      { type: "p", text: "Diese E-Mail bestätigt den Eingang Ihres Widerrufs. Ist Ihre Gewerbeanmeldung noch nicht beim Gewerbeamt eingereicht, reichen wir sie nicht mehr ein und erstatten bereits Gezahltes. Wir melden uns, falls wir Rückfragen haben." },
    ],
  });
}

export const TEMPLATES: { id: string; label: string; render: () => RenderedMail }[] = [
  { id: "bestaetigung", label: "Bestellbestätigung", render: () => bestellbestaetigung(SAMPLE_ORDER) },
  { id: "zahlung", label: "Zahlung erhalten", render: () => zahlungErhalten(SAMPLE_ORDER) },
  { id: "eingereicht", label: "Beim Gewerbeamt eingereicht", render: () => eingereicht(SAMPLE_ORDER, true) },
  { id: "eingereicht_offen", label: "Eingereicht, Zahlung offen", render: () => eingereicht(SAMPLE_ORDER, false) },
  { id: "erinnerung_1", label: "Zahlungserinnerung (Tag 2)", render: () => erinnerung(SAMPLE_ORDER, "erinnerung_1") },
  { id: "erinnerung_2", label: "Zweite Erinnerung (Tag 5)", render: () => erinnerung(SAMPLE_ORDER, "erinnerung_2") },
  {
    id: "widerruf",
    label: "Widerruf eingegangen",
    render: () => widerrufEingang({ name: "Anna Beispiel", orderNumber: SAMPLE_ORDER.orderNumber, email: "anna@example.de", receivedAt: new Date() }),
  },
];
