import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNotNull } from "drizzle-orm";
import * as PDFLib from "pdf-lib";
import { db, schema } from "@/db";
import type { Antrag } from "@/lib/order-input";
import { decrypt } from "@/lib/storage";
// Dieselbe Funktion, die auch der Antrag im Browser nutzt (Datei im Hauptordner).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fillGewA1 } = require("../../gewa1.js") as {
  fillGewA1: (bytes: Uint8Array, d: Record<string, unknown>, lib: typeof PDFLib) => Promise<Uint8Array>;
};

/** Ausgefüllter Vordruck GewA 1 mit der Unterschrift des Kunden (für Verwaltung und Versand ans Gewerbeamt). */
export async function buildGewA1(orderId: string, d: Antrag): Promise<Uint8Array> {
  const [sig] = await db
    .select({ data: schema.uploads.encryptedData })
    .from(schema.uploads)
    .where(and(eq(schema.uploads.orderId, orderId), eq(schema.uploads.kind, "unterschrift"), isNotNull(schema.uploads.encryptedData)));
  const sigUrl = sig?.data ? `data:image/png;base64,${decrypt(sig.data).toString("base64")}` : "";
  const template = await readFile(path.join(process.cwd(), "gewa1.pdf"));
  return fillGewA1(new Uint8Array(template), { ...d, sig: sigUrl }, PDFLib);
}
