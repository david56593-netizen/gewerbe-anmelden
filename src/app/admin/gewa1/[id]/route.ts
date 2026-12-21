import { antragOf, logView, orderDetail } from "@/lib/admin/data";
import { getAdmin } from "@/lib/admin/session";
import { buildGewA1 } from "@/lib/gewa1-pdf";

/** Ausgefüllter Vordruck GewA 1 mit Unterschrift – nur für angemeldete Mitarbeiter, mit Protokoll. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/gewa1/[id]">) {
  const admin = await getAdmin();
  if (!admin) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await ctx.params;
  const detail = await orderDetail(id);
  const d = detail && antragOf(detail.order);
  if (!detail || !d) return new Response("Nicht gefunden oder Daten bereits gelöscht", { status: 404 });

  const pdf = await buildGewA1(id, d);
  await logView(id, admin.email, "GewA 1 als PDF erzeugt");

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="GewA1-${detail.order.orderNumber}.pdf"`,
      "Cache-Control": "no-store, private",
    },
  });
}
