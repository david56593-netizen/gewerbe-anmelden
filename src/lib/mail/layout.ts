import { site, siteUrl, supportEmail } from "@/lib/site";
import { LOGO_CID } from "./logo";

/**
 * Baukasten für Kunden-Mails: Jede Mail wird aus Blöcken beschrieben und daraus als HTML (mit Inline-Styles,
 * Tabellen-Layout, läuft auch in Outlook) und als reiner Text erzeugt. So bleiben beide Fassungen inhaltsgleich.
 */

export type Block =
  | { type: "p"; text: string }
  | { type: "heading"; text: string }
  /** Liste aus Bezeichnung und Wert (Auftragsdaten, Bankverbindung). mono = Wert in fester Schrift. */
  | { type: "facts"; rows: { label: string; value: string; mono?: boolean }[] }
  | { type: "button"; label: string; url: string }
  /** Hervorgehobener Kasten. tone: info (blau), todo (orange, etwas ist zu tun), ok (grün). */
  | { type: "box"; tone: "info" | "todo" | "ok"; title: string; lines: string[]; button?: { label: string; url: string } }
  /** Nummerierte Schritte („So geht es weiter“). */
  | { type: "steps"; items: { title: string; text: string; done?: boolean }[] }
  /** Kleingedrucktes am Ende (Widerrufsbelehrung u. ä.). */
  | { type: "small"; title?: string; lines: string[] };

export type MailContent = {
  subject: string;
  /** Vorschautext, den Mailprogramme neben dem Betreff zeigen. */
  preheader: string;
  greeting: string;
  blocks: Block[];
  /** Grußformel weglassen (z. B. wenn danach nur Kleingedrucktes folgt, steht sie trotzdem davor). */
  signOff?: boolean;
};

export type RenderedMail = { subject: string; html: string; text: string };

const C = {
  brand: "#1f4e79",
  brandLight: "#edf3f9",
  ink: "#1b1f24",
  muted: "#5b6470",
  line: "#dde2e8",
  cta: "#15803d",
  bg: "#f3f5f8",
  todoBg: "#fff7ed",
  todoLine: "#f59e0b",
  okBg: "#ecfdf5",
  okLine: "#10b981",
  infoBg: "#eef2f7",
  infoLine: "#1f4e79",
};
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** **fett** im Fließtext erlauben, sonst alles escapen. */
const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1");

function buttonHtml(label: string, url: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 8px"><tr><td style="border-radius:6px;background:${C.cta}">
<a href="${esc(url)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px">${esc(label)}</a>
</td></tr></table>`;
}

function factsHtml(rows: { label: string; value: string; mono?: boolean }[]) {
  const tr = rows
    .map(
      (r) => `<tr>
<td valign="top" style="padding:7px 12px 7px 0;font-size:14px;color:${C.muted};white-space:nowrap;border-top:1px solid ${C.line}">${esc(r.label)}</td>
<td valign="top" style="padding:7px 0;font-size:14px;color:${C.ink};border-top:1px solid ${C.line};${r.mono ? "font-family:Menlo,Consolas,monospace;" : ""}">${inline(r.value)}</td>
</tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:12px 0 18px;border-bottom:1px solid ${C.line}">${tr}</table>`;
}

function blockHtml(b: Block): string {
  switch (b.type) {
    case "p":
      return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${C.ink}">${inline(b.text)}</p>`;
    case "heading":
      return `<h2 style="margin:24px 0 8px;font-size:17px;line-height:1.3;color:${C.brand}">${esc(b.text)}</h2>`;
    case "facts":
      return factsHtml(b.rows);
    case "button":
      return buttonHtml(b.label, b.url);
    case "box": {
      const bg = b.tone === "todo" ? C.todoBg : b.tone === "ok" ? C.okBg : C.infoBg;
      const line = b.tone === "todo" ? C.todoLine : b.tone === "ok" ? C.okLine : C.infoLine;
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:16px 0 20px"><tr>
<td style="background:${bg};border-left:4px solid ${line};padding:16px 18px;border-radius:4px">
<p style="margin:0 0 6px;font-size:15px;font-weight:700;color:${C.ink}">${esc(b.title)}</p>
${b.lines.map((l) => `<p style="margin:0 0 6px;font-size:14px;line-height:1.55;color:${C.ink}">${inline(l)}</p>`).join("")}
${b.button ? buttonHtml(b.button.label, b.button.url) : ""}
</td></tr></table>`;
    }
    case "steps":
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:8px 0 18px">${b.items
        .map(
          (s, i) => `<tr>
<td valign="top" width="34" style="padding:6px 0">
<div style="width:24px;height:24px;line-height:24px;border-radius:12px;text-align:center;font-size:13px;font-weight:700;${s.done ? `background:${C.okLine};color:#fff` : `background:${C.brandLight};color:${C.brand}`}">${s.done ? "&#10003;" : i + 1}</div>
</td>
<td valign="top" style="padding:6px 0 10px">
<p style="margin:2px 0 2px;font-size:15px;font-weight:600;color:${C.ink}">${esc(s.title)}</p>
<p style="margin:0;font-size:14px;line-height:1.5;color:${C.muted}">${inline(s.text)}</p>
</td></tr>`,
        )
        .join("")}</table>`;
    case "small":
      return `<div style="margin:18px 0 0;padding-top:14px;border-top:1px solid ${C.line}">
${b.title ? `<p style="margin:0 0 6px;font-size:13px;font-weight:700;color:${C.muted}">${esc(b.title)}</p>` : ""}
${b.lines.map((l) => (l ? `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:${C.muted}">${inline(l)}</p>` : "")).join("")}
</div>`;
  }
}

function blockText(b: Block): string {
  switch (b.type) {
    case "p":
      return plain(b.text);
    case "heading":
      return `${b.text}\n${"-".repeat(Math.min(b.text.length, 60))}`;
    case "facts": {
      const w = Math.max(...b.rows.map((r) => r.label.length)) + 2;
      return b.rows.map((r) => `${(r.label + ":").padEnd(w)}${plain(r.value)}`).join("\n");
    }
    case "button":
      return `${b.label}:\n${b.url}`;
    case "box":
      return [`>> ${b.title}`, ...b.lines.map(plain), ...(b.button ? [`${b.button.label}: ${b.button.url}`] : [])].join("\n");
    case "steps":
      return b.items.map((s, i) => `${s.done ? "[x]" : `${i + 1}.`} ${s.title}: ${plain(s.text)}`).join("\n");
    case "small":
      return [...(b.title ? [b.title] : []), ...b.lines.map(plain)].join("\n");
  }
}

export function renderMail(m: MailContent): RenderedMail {
  const base = siteUrl();
  const main = m.blocks.filter((b) => b.type !== "small");
  const small = m.blocks.filter((b) => b.type === "small");
  const signOff = m.signOff === false ? [] : ["Mit freundlichen Grüßen", `Ihr Team von ${site.name}`];
  const footer = [`${site.name} – ${site.tagline}`];

  const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<title>${esc(m.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};font-family:${FONT};color:${C.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(m.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${C.bg}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px">
<tr><td style="padding:4px 4px 16px">
<a href="${esc(base)}" style="text-decoration:none"><img src="cid:${LOGO_CID}" width="265" alt="${esc(site.name)}" style="display:block;width:265px;max-width:75%;height:auto;border:0;font-size:18px;font-weight:700;color:${C.brand}"></a>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid ${C.line};border-top:4px solid ${C.brand};border-radius:6px;padding:28px 28px 24px;font-family:${FONT}">
<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${C.ink}">${esc(m.greeting)}</p>
${main.map(blockHtml).join("\n")}
${signOff.length ? `<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:${C.ink}">${signOff.map(esc).join("<br>")}</p>` : ""}
${small.map(blockHtml).join("\n")}
</td></tr>
<tr><td style="padding:18px 8px;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.muted};text-align:center">
${footer.map(esc).join("<br>")}<br>
Fragen? Antworten Sie einfach auf diese E-Mail oder schreiben Sie an <a href="mailto:${esc(supportEmail())}" style="color:${C.brand}">${esc(supportEmail())}</a>.<br>
<a href="${esc(base)}/#kontakt" style="color:${C.muted}">Impressum, Datenschutz und AGB</a>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;

  const text = [
    m.greeting,
    "",
    ...main.flatMap((b) => [blockText(b), ""]),
    ...signOff,
    ...small.flatMap((b) => ["", blockText(b)]),
    "",
    "—",
    ...footer,
    `Fragen? Antworten Sie einfach auf diese E-Mail oder schreiben Sie an ${supportEmail()}.`,
    `Impressum, Datenschutz und AGB: ${base}/#kontakt`,
  ].join("\n");

  return { subject: m.subject, html, text: text.replace(/\n{3,}/g, "\n\n") };
}

