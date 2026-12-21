import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { logView } from "@/lib/admin/data";
import { getAdmin } from "@/lib/admin/session";
import { decrypt } from "@/lib/storage";

/** Versandprotokoll (PDF) eines Versands ans Gewerbeamt – nur für angemeldete Mitarbeiter, mit Protokoll. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/versand/[id]">) {
  const admin = await getAdmin();
  if (!admin) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Nicht gefunden", { status: 404 });
  const [v] = await db.select().from(schema.versand).where(eq(schema.versand.id, id));
  if (!v?.protokollEnc) return new Response("Kein Protokoll vorhanden oder bereits gelöscht", { status: 404 });
  const [o] = await db.select({ nr: schema.orders.orderNumber }).from(schema.orders).where(eq(schema.orders.id, v.orderId));
  await logView(v.orderId, admin.email, `Versandprotokoll ${v.kanal} angesehen`);
  return new Response(new Uint8Array(decrypt(v.protokollEnc)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Versandprotokoll-${o?.nr ?? "Auftrag"}-${v.kanal}.pdf"`,
      "Cache-Control": "no-store, private",
    },
  });
}
