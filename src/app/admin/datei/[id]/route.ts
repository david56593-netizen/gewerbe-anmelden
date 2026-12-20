import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { logView } from "@/lib/admin/data";
import { getAdmin } from "@/lib/admin/session";
import { decrypt } from "@/lib/storage";

const LABEL: Record<string, string> = { ausweis: "Ausweiskopie", unterschrift: "Unterschrift" };

/** Ausweis oder Unterschrift entschlüsselt anzeigen – nur für angemeldete Mitarbeiter, mit Protokoll. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/datei/[id]">) {
  const admin = await getAdmin();
  if (!admin) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Nicht gefunden", { status: 404 });
  const [u] = await db.select().from(schema.uploads).where(eq(schema.uploads.id, id));
  if (!u?.encryptedData) return new Response("Nicht gefunden oder bereits gelöscht", { status: 404 });

  await logView(u.orderId, admin.email, `${LABEL[u.kind] ?? u.kind} angesehen`);

  return new Response(new Uint8Array(decrypt(u.encryptedData)), {
    headers: {
      "Content-Type": u.mimeType,
      "Content-Disposition": `inline; filename="${u.kind}"`,
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
