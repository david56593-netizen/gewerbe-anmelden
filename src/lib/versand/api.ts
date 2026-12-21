import "server-only";

/**
 * Anschluss an die eigene Versand-API (Fax, E-Mail, Brief). Vertrag siehe docs/versand-api.md.
 * Solange VERSAND_API_URL nicht gesetzt ist, wird jeder Versand nur simuliert (mit Protokoll „Testlauf“).
 *
 * In Vercel: VERSAND_API_URL (z. B. https://versand.example.de/v1), VERSAND_API_KEY (Bearer-Token).
 * Wer eine andere API anschließen will, ändert nur diese Datei: sendeSendung() und sendungsStatus().
 */

export type Kanal = "fax" | "email" | "post";

export type Sendung = {
  kanal: Kanal;
  /** Unsere Referenz, z. B. Auftragsnummer und Versuch: „GA-2026-00042/fax“ */
  referenz: string;
  /** true = nichts an ein Amt schicken (Testmodus der API) */
  test: boolean;
  empfaenger: {
    name: string;
    /** fax: internationale Nummer (+49…) */
    fax?: string;
    /** email: Adresse */
    email?: string;
    /** post: Anschriftzeilen ohne Namen */
    anschrift?: string[];
  };
  absender: { name: string; email: string };
  betreff: string;
  /** Begleittext (E-Mail-Text; bei Fax und Brief steht er schon im Anschreiben, Seite 1 des PDFs) */
  text: string;
  /** Bei Fax und Brief ein einziges PDF (Anschreiben + GewA 1 + Ausweis), bei E-Mail die Anhänge */
  dokumente: { name: string; mime: string; inhaltBase64: string }[];
  /** Brief: Einschreiben gewünscht */
  einschreiben?: boolean;
};

export type SendungsStand = {
  id: string;
  /** angenommen = läuft noch; gesendet = zugestellt bzw. übertragen/eingeliefert; fehlgeschlagen = endgültig */
  status: "angenommen" | "gesendet" | "fehlgeschlagen";
  fehler?: string;
  /** Versandprotokoll vom Anbieter (Faxbericht, SMTP-Protokoll, Einlieferungsbeleg) als PDF in Base64 */
  protokollBase64?: string;
  /** Freitext-Details für unser eigenes Protokoll (z. B. Seiten, Sendungsnummer, Antwort des Mailservers) */
  details?: Record<string, string | number>;
};

export const apiConfigured = () => !!process.env.VERSAND_API_URL;
const base = () => process.env.VERSAND_API_URL!.replace(/\/$/, "");
const headers = () => ({
  "Content-Type": "application/json",
  Accept: "application/json",
  ...(process.env.VERSAND_API_KEY ? { Authorization: `Bearer ${process.env.VERSAND_API_KEY}` } : {}),
});

async function antwort(res: Response): Promise<SendungsStand> {
  const text = await res.text();
  let json: Partial<SendungsStand> & { message?: string } = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* kein JSON */
  }
  if (!res.ok) throw new Error(`Versand-API ${res.status}: ${(json.fehler ?? json.message ?? text).slice(0, 200)}`);
  if (!json.id || !json.status) throw new Error("Versand-API: Antwort ohne id oder status");
  return json as SendungsStand;
}

/** Sendung anlegen. Idempotent über `referenz`: die API soll bei gleicher Referenz dieselbe Sendung zurückgeben. */
export async function sendeSendung(s: Sendung): Promise<SendungsStand> {
  const res = await fetch(`${base()}/sendungen`, { method: "POST", headers: headers(), body: JSON.stringify(s), signal: AbortSignal.timeout(60_000) });
  return antwort(res);
}

/** Stand einer Sendung abfragen (für Fax und Brief, die nicht sofort fertig sind). */
export async function sendungsStatus(id: string): Promise<SendungsStand> {
  const res = await fetch(`${base()}/sendungen/${encodeURIComponent(id)}`, { headers: headers(), signal: AbortSignal.timeout(20_000) });
  return antwort(res);
}

/** Faxnummer in internationales Format bringen: „0221 123-45“ → „+4922112345“. */
export function faxE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  else if (s.startsWith("0")) s = `+49${s.slice(1)}`;
  else if (!s.startsWith("+")) return null;
  return /^\+\d{8,15}$/.test(s) ? s : null;
}
