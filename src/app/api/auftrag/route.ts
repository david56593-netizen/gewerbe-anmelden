import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { after } from "next/server";
import { db, schema } from "@/db";
import { einreichen, wartenAufVersand } from "@/lib/einreichen";
import { sendOrderConfirmation } from "@/lib/order-mail";
import { LEGAL_FORMS, antragSchema, fmtDmy } from "@/lib/order-input";
import { encrypt } from "@/lib/storage";

/**
 * Neuer Auftrag aus dem Antrag (index.html). multipart/form-data mit:
 *   antrag        JSON der Antragsdaten (S.d)
 *   unterschrift  PNG als data:-URL (Pflicht)
 *   ausweis       Datei, optional (PDF, JPG oder PNG, höchstens 4 MB – Vercel nimmt nur 4,5 MB pro Anfrage an)
 * Antwort: { ok: true, auftrag: "GA-2026-00001", token, weiter: "/auftrag/<token>/bezahlen" } oder { ok: false, fehler, felder? }
 * Mit dem Absenden ist die Bestellung ausgelöst. Danach leitet der Antrag auf `weiter` (Zahlungsseite) um.
 */
const MAX_ID_BYTES = 4 * 1024 * 1024;
const MAX_SIG_BYTES = 400 * 1024;
const MAX_PER_IP_HOUR = 10;

/** Genug Zeit, um nach der Antwort ein Fax zu senden und sein Ergebnis abzuwarten. */
export const maxDuration = 300;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const fail = (status: number, fehler: string, felder?: string[]) => Response.json({ ok: false, fehler, felder }, { status });

function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const ipHash = ip ? sha256(`gewa:${ip}`) : null;
  if (ipHash) {
    const [{ n }] = await db
      .select({ n: count() })
      .from(schema.orders)
      .where(and(eq(schema.orders.ipHash, ipHash), gt(schema.orders.createdAt, new Date(Date.now() - 3600_000))));
    if (n >= MAX_PER_IP_HOUR) return fail(429, "Zu viele Aufträge in kurzer Zeit. Bitte später erneut versuchen.");
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, "Die Anfrage konnte nicht gelesen werden.");
  }

  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("antrag") ?? "").slice(0, 100_000));
  } catch {
    return fail(400, "Antragsdaten fehlen.");
  }
  const parsed = antragSchema.safeParse(raw);
  if (!parsed.success) {
    return fail(422, "Bitte prüfen Sie Ihre Angaben.", [...new Set(parsed.error.issues.map((i) => String(i.path[0])))]);
  }
  const d = parsed.data;

  // Unterschrift (Pflicht)
  const sigUrl = String(form.get("unterschrift") ?? "");
  const sigMatch = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(sigUrl);
  const sig = sigMatch ? Buffer.from(sigMatch[1], "base64") : null;
  if (!sig || sig.length > MAX_SIG_BYTES || sniff(sig) !== "image/png") return fail(422, "Bitte unterschreiben Sie den Antrag.", ["sig"]);

  // Ausweis (optional)
  let idFile: { data: Buffer; mime: string } | null = null;
  const file = form.get("ausweis");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_ID_BYTES) return fail(413, "Die Ausweisdatei ist zu groß (höchstens 4 MB).", ["idfile"]);
    const data = Buffer.from(await file.arrayBuffer());
    const mime = sniff(data);
    if (!mime) return fail(415, "Bitte laden Sie den Ausweis als PDF, JPG oder PNG hoch.", ["idfile"]);
    idFile = { data, mime };
  }

  const token = randomBytes(24).toString("base64url");
  const same = !!d.same;
  const phone = d.w_tel ? `${d.w_pre || "+49"} ${d.w_tel}` : null;
  const firma = d.rf !== "einzel";

  const order = await db.transaction(async (tx) => {
    const [{ id }] = await tx
      .insert(schema.orders)
      .values({
        orderNumber: `neu-${sha256(token).slice(0, 16)}`, // wird gleich durch GA-<Jahr>-<Nummer> ersetzt
        dataEnc: encrypt(Buffer.from(JSON.stringify(d))),
        firstName: d.vn,
        lastName: d.nn,
        company: firma ? d.regname?.split("\n")[0] || null : d.fname || null,
        email: d.w_mail.toLowerCase(),
        phone,
        legalForm: d.rf,
        kind: d.fuer,
        reason: d.grund,
        businessPostalCode: same ? d.w_plz : d.b_plz!,
        businessCity: same ? d.w_ort : d.b_ort!,
        activity: d.taet,
        startDate: fmtDmy(d.begT, d.begM, d.begJ),
        idStatus: idFile ? "hochgeladen" : "beim_amt",
        priceCents: LEGAL_FORMS[d.rf].price * 100,
        consentAt: new Date(),
        accessTokenHash: sha256(token),
        accessTokenEnc: encrypt(Buffer.from(token)),
        ipHash,
      })
      .returning({ id: schema.orders.id });
    const [o] = await tx
      .update(schema.orders)
      .set({ orderNumber: sql`'GA-' || to_char(now() at time zone 'Europe/Berlin', 'YYYY') || '-' || lpad(${schema.orders.seq}::text, 5, '0')` })
      .where(eq(schema.orders.id, id))
      .returning({ id: schema.orders.id, orderNumber: schema.orders.orderNumber });
    await tx.insert(schema.uploads).values({ orderId: o.id, kind: "unterschrift", encryptedData: encrypt(sig), mimeType: "image/png", sizeBytes: sig.length });
    if (idFile) {
      await tx.insert(schema.uploads).values({ orderId: o.id, kind: "ausweis", encryptedData: encrypt(idFile.data), mimeType: idFile.mime, sizeBytes: idFile.data.length });
    }
    await tx.insert(schema.orderEvents).values({
      orderId: o.id,
      type: "eingegangen",
      note: idFile ? "Auftrag mit Ausweis eingegangen" : "Auftrag eingegangen, Ausweis legt der Kunde selbst beim Amt vor",
    });
    return o;
  });

  // Nach der Antwort, damit der Kunde nicht wartet: Bestellbestätigung mit Zahlungslink, dann sofort beim
  // Gewerbeamt einreichen (Fax → E-Mail → Post, unabhängig von der Zahlung) und ein laufendes Fax verfolgen.
  after(async () => {
    await sendOrderConfirmation(order.id).catch((err) => console.error("Bestellbestätigung", err));
    const r = await einreichen(order.id).catch((err) => {
      console.error("Einreichen", err);
      return null;
    });
    if (r?.stand === "laeuft") await wartenAufVersand(order.id).catch((err) => console.error("Fax-Status", err));
  });
  return Response.json({ ok: true, auftrag: order.orderNumber, token, weiter: `/auftrag/${token}/bezahlen` });
}
