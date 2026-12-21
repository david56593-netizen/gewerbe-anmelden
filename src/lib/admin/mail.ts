import "server-only";
import nodemailer from "nodemailer";
import { LOGO_CID, LOGO_PNG_BASE64 } from "@/lib/mail/logo";

/**
 * E-Mail-Versand über einen normalen Postausgangsserver (SMTP), z. B. vom eigenen E-Mail-Anbieter
 * (IONOS, Strato, Google Workspace, Microsoft 365 …).
 *
 * In Vercel eintragen: SMTP_HOST, SMTP_PORT (meist 465 oder 587), SMTP_USER, SMTP_PASS, MAIL_FROM
 * (z. B. "gewerbe-anmelden.online <auftrag@gewerbe-anmelden.online>").
 * Ohne diese Werte läuft der Versand im Testmodus (nichts wird verschickt, aber protokolliert).
 */

export type MailResult = { status: "gesendet" | "fehlgeschlagen"; ref?: string; error?: string; provider: string; /** Antwort des Mailservers, z. B. „250 2.0.0 Ok: queued as …“ */ response?: string; accepted?: string[] };

export function mailConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.MAIL_FROM);
}

export function isEmail(s: string) {
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);
}

export async function sendMail(input: {
  to: string;
  subject: string;
  text: string;
  /** HTML-Fassung (Kunden-Mails). Der Text bleibt als Alternative für Mailprogramme ohne HTML. */
  html?: string;
  attachment?: { filename: string; content: Buffer };
  /** Weitere Anhänge mit eigenem Typ (z. B. Ausweiskopie als JPG). */
  attachments?: { filename: string; content: Buffer; contentType: string }[];
  /** Antworten an diese Adresse statt an MAIL_REPLY_TO. */
  replyTo?: string;
}): Promise<MailResult> {
  if (!mailConfigured()) {
    return { status: "gesendet", ref: `test-${Date.now()}`, provider: "test" };
  }
  const port = Number(process.env.SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    // Nicht ewig hängen, wenn der Mailserver nicht antwortet (Vercel-Funktionen haben ein Zeitlimit).
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  try {
    const info = await transport.sendMail({
      from: process.env.MAIL_FROM,
      to: input.to,
      replyTo: input.replyTo || process.env.MAIL_REPLY_TO || undefined,
      subject: input.subject,
      text: input.text,
      html: input.html,
      attachments: [
        ...(input.attachment ? [{ filename: input.attachment.filename, content: input.attachment.content, contentType: "application/pdf" }] : []),
        ...(input.attachments ?? []),
        // Logo als eingebettetes Bild für die HTML-Vorlagen (src="cid:…")
        ...(input.html?.includes(`cid:${LOGO_CID}`)
          ? [{ filename: "logo.png", content: Buffer.from(LOGO_PNG_BASE64, "base64"), contentType: "image/png", cid: LOGO_CID, contentDisposition: "inline" as const }]
          : []),
      ],
    });
    if (info.rejected?.length) return { status: "fehlgeschlagen", error: `Abgelehnt: ${info.rejected.join(", ")}`, provider: "smtp" };
    return { status: "gesendet", ref: info.messageId, provider: "smtp", response: info.response, accepted: (info.accepted ?? []).map(String) };
  } catch (err) {
    return { status: "fehlgeschlagen", error: (err as Error).message.slice(0, 300), provider: "smtp" };
  }
}
