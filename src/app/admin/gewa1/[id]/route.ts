import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNotNull } from "drizzle-orm";
import * as PDFLib from "pdf-lib";
import { db, schema } from "@/db";
import { antragOf, logView, orderDetail } from "@/lib/admin/data";
import { getAdmin } from "@/lib/admin/session";
import { decrypt } from "@/lib/storage";
// Dieselbe Funktion, die auch der Antrag im Browser nutzt (Datei im Hauptordner).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fillGewA1 } = require("../../../../../gewa1.js") as {
  fillGewA1: (bytes: Uint8Array, d: Record<string, unknown>, lib: typeof PDFLib) => Promise<Uint8Array>;
};

/** Ausgefüllter Vordruck GewA 1 mit Unterschrift – nur für angemeldete Mitarbeiter, mit Protokoll. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/gewa1/[id]">) {
  const admin = await getAdmin();
  if (!admin) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await ctx.params;
  const detail = await orderDetail(id);
  const d = detail && antragOf(detail.order);
  if (!detail || !d) return new Response("Nicht gefunden oder Daten bereits gelöscht", { status: 404 });

  const [sig] = await db
    .select({ data: schema.uploads.encryptedData })
    .from(schema.uploads)
    .where(and(eq(schema.uploads.orderId, id), eq(schema.uploads.kind, "unterschrift"), isNotNull(schema.uploads.encryptedData)));
  const sigUrl = sig?.data ? `data:image/png;base64,${decrypt(sig.data).toString("base64")}` : "";

  const template = await readFile(path.join(process.cwd(), "gewa1.pdf"));
  const pdf = await fillGewA1(new Uint8Array(template), { ...d, sig: sigUrl }, PDFLib);
  await logView(id, admin.email, "GewA 1 als PDF erzeugt");

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="GewA1-${detail.order.orderNumber}.pdf"`,
      "Cache-Control": "no-store, private",
    },
  });
}
