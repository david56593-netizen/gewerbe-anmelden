import { createHash, timingSafeEqual } from "node:crypto";
import { and, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { CLOSED } from "@/lib/admin/data";

/**
 * Täglicher Lösch-Job (vercel.json → crons). Löscht nach Abschluss, Ablehnung oder Storno:
 *  - Ausweiskopie und Unterschrift nach AUSWEIS_LOESCHEN_TAGE (Standard 30)
 *  - die verschlüsselten Antragsdaten nach ANTRAG_LOESCHEN_TAGE (Standard 180)
 * Name, E-Mail, Ort, Tätigkeit und Betrag bleiben für Buchhaltung und Nachweise stehen.
 */
const days = (v: string | undefined, def: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
};
const ago = (d: number) => new Date(Date.now() - d * 86400_000);

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = createHash("sha256").update(req.headers.get("authorization") ?? "").digest();
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(given, expected);
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Nicht erlaubt", { status: 401 });

  const fileCut = ago(days(process.env.AUSWEIS_LOESCHEN_TAGE, 30));
  const dataCut = ago(days(process.env.ANTRAG_LOESCHEN_TAGE, 180));
  const closed = and(inArray(schema.orders.status, CLOSED), isNotNull(schema.orders.closedAt));

  const files = await db.transaction(async (tx) => {
    const due = tx
      .select({ id: schema.orders.id })
      .from(schema.orders)
      .where(and(closed, lt(schema.orders.closedAt, fileCut)));
    const res = await tx
      .update(schema.uploads)
      .set({ encryptedData: null, deletedAt: new Date() })
      .where(and(inArray(schema.uploads.orderId, due), isNotNull(schema.uploads.encryptedData)))
      .returning({ orderId: schema.uploads.orderId, kind: schema.uploads.kind });
    const ids = [...new Set(res.map((r) => r.orderId))];
    if (ids.length) {
      await tx.update(schema.orders).set({ idStatus: sql`case when ${schema.orders.idStatus} = 'hochgeladen' then 'geloescht' else ${schema.orders.idStatus} end` }).where(inArray(schema.orders.id, ids));
      await tx.insert(schema.orderEvents).values(ids.map((orderId) => ({ orderId, type: "geloescht", note: "Ausweiskopie und Unterschrift nach Ablauf der Frist gelöscht" })));
    }
    return ids.length;
  });

  const data = await db.transaction(async (tx) => {
    const res = await tx
      .update(schema.orders)
      .set({ dataEnc: null, dataDeletedAt: new Date() })
      .where(and(closed, lt(schema.orders.closedAt, dataCut), isNotNull(schema.orders.dataEnc)))
      .returning({ id: schema.orders.id });
    if (res.length) {
      await tx.insert(schema.orderEvents).values(res.map((r) => ({ orderId: r.id, type: "geloescht", note: "Antragsdaten nach Ablauf der Frist gelöscht" })));
    }
    return res.length;
  });

  return Response.json({ ok: true, dateienGeloescht: files, antraegeGeloescht: data });
}
