import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getAdmin } from "@/lib/admin/session";
import { buildInvoicePdf } from "@/lib/invoice-pdf";

/** Rechnung als PDF: /admin/rechnung/<rechnungs-id> (nur angemeldet). */
export async function GET(_req: Request, ctx: RouteContext<"/admin/rechnung/[id]">) {
  if (!(await getAdmin())) return new Response("Nicht angemeldet", { status: 401 });
  const id = Number((await ctx.params).id);
  const [inv] = Number.isInteger(id) ? await db.select().from(schema.invoices).where(eq(schema.invoices.id, id)) : [];
  if (!inv) return new Response("Nicht gefunden", { status: 404 });
  const [order] = await db.select({ orderNumber: schema.orders.orderNumber }).from(schema.orders).where(eq(schema.orders.id, inv.orderId));
  const pdf = await buildInvoicePdf(inv, order?.orderNumber ?? "");
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Rechnung-${inv.number}.pdf"`, "Cache-Control": "no-store, private" },
  });
}
