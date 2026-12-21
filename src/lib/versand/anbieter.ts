import "server-only";
import { createHash } from "node:crypto";
import https from "node:https";

/**
 * Anbieter für Fax (sipgate) und Brief (LetterXpress). Zugangsdaten in Vercel:
 *   SIPGATE_TOKEN_ID, SIPGATE_TOKEN (persönlicher Zugangs-Token mit Fax- und Verlauf-Rechten), SIPGATE_FAXLINE_ID (z. B. f0)
 *   LETTERXPRESS_USER, LETTERXPRESS_API_KEY, optional LETTERXPRESS_EINSCHREIBEN (r1 = Einwurf-Einschreiben, Standard; aus = normaler Brief)
 */

/* ------------------------------- Fax (sipgate) ------------------------------- */

const SIPGATE = "https://api.sipgate.com/v2";

export const faxConfigured = () => !!(process.env.SIPGATE_TOKEN_ID && process.env.SIPGATE_TOKEN && process.env.SIPGATE_FAXLINE_ID);

const sipgateAuth = () => `Basic ${Buffer.from(`${process.env.SIPGATE_TOKEN_ID}:${process.env.SIPGATE_TOKEN}`).toString("base64")}`;

/** Faxnummer in internationales Format bringen: „0221 123-45“ → „+4922112345“. */
export function faxE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  else if (s.startsWith("0")) s = `+49${s.slice(1)}`;
  else if (!s.startsWith("+")) return null;
  return /^\+\d{8,15}$/.test(s) ? s : null;
}

export async function sendFax(to: string, pdf: Uint8Array, filename: string): Promise<string> {
  const res = await fetch(`${SIPGATE}/sessions/fax`, {
    method: "POST",
    headers: { Authorization: sipgateAuth(), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ faxlineId: process.env.SIPGATE_FAXLINE_ID, recipient: to, filename, base64Content: Buffer.from(pdf).toString("base64") }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`sipgate ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { sessionId?: string };
  if (!data.sessionId) throw new Error("sipgate hat keine Vorgangsnummer geliefert");
  return data.sessionId;
}

export type FaxStatus = { status: "SENT" | "FAILED" | "PENDING" | "SENDING" | "SCHEDULED"; reportUrl?: string; pageCount?: number };

export async function faxStatus(sessionId: string): Promise<FaxStatus> {
  const res = await fetch(`${SIPGATE}/history/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: sipgateAuth(), Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`sipgate ${res.status}`);
  const d = (await res.json()) as { faxStatusType: FaxStatus["status"]; reportUrl?: string; pageCount?: number };
  return { status: d.faxStatusType, reportUrl: d.reportUrl, pageCount: d.pageCount };
}

/** Sendebericht (PDF) von sipgate laden. */
export async function faxReport(url: string): Promise<Buffer | null> {
  const res = await fetch(url, { headers: { Authorization: sipgateAuth() }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  return buf.subarray(0, 5).toString("latin1") === "%PDF-" ? buf : null;
}

/* ---------------------------- Brief (LetterXpress) ---------------------------- */

const LXP = "https://api.letterxpress.de/v3";

export const postConfigured = () => !!(process.env.LETTERXPRESS_USER && process.env.LETTERXPRESS_API_KEY);

const lxpAuth = (test: boolean) => ({ username: process.env.LETTERXPRESS_USER, apikey: process.env.LETTERXPRESS_API_KEY, mode: test ? "test" : "live" });

/** LetterXpress erwartet auch beim Abrufen einen JSON-Körper, daher hier node:https statt fetch. */
function lxpRequest(method: "GET" | "POST", path: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const payload = Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = https.request(
      `${LXP}${path}`,
      { method, headers: { "Content-Type": "application/json", Accept: "application/json", "Content-Length": payload.length }, timeout: 30_000 },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          try {
            resolve({ status: res.statusCode ?? 0, json: JSON.parse(text) });
          } catch {
            resolve({ status: res.statusCode ?? 0, json: { message: text.slice(0, 200) } });
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("LetterXpress antwortet nicht")));
    req.on("error", reject);
    req.end(payload);
  });
}

export function einschreiben(): "r1" | "r2" | null {
  const v = (process.env.LETTERXPRESS_EINSCHREIBEN || "r1").toLowerCase();
  return v === "r1" || v === "r2" ? v : null;
}

/** Brief beauftragen (schwarz-weiß, einseitig, Inland). test = landet nur in der Postbox, wird nicht gedruckt. */
export async function sendLetter(pdf: Uint8Array, notice: string, test: boolean) {
  const b64 = Buffer.from(pdf).toString("base64");
  const reg = einschreiben();
  const { status, json } = await lxpRequest("POST", "/printjobs", {
    auth: lxpAuth(test),
    letter: {
      base64_file: b64,
      base64_file_checksum: createHash("md5").update(b64).digest("hex"),
      specification: { color: "1", mode: "simplex", shipping: "national" },
      ...(reg ? { registered: reg } : {}),
      notice: notice.slice(0, 255),
    },
  });
  const data = json.data as { id?: number; status?: string } | undefined;
  if (status >= 300 || !data?.id) throw new Error(`LetterXpress ${status}: ${String(json.message ?? "").slice(0, 200)}`);
  return { id: String(data.id), status: data.status ?? "", einschreiben: reg };
}
