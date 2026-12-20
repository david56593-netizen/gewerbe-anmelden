import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { sendMail } from "@/lib/admin/mail";
import { widerrufEingang } from "@/lib/mail/customer";
import { WITHDRAWAL_STATEMENT } from "@/lib/legal";
import { supportEmail } from "@/lib/site";

const input = z.object({
  name: z.string().trim().min(2).max(200),
  orderNumber: z.string().trim().min(3).max(60),
  email: z.string().trim().email().max(200),
});

const fmt = (d: Date) =>
  d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Berlin" });

/**
 * Online-Widerruf (§ 356a BGB). Jeder Widerruf wird angenommen und bestätigt – auch wenn die Auftragsnummer
 * nicht passt (Tippfehler); dann prüft das Team von Hand.
 * Passt der Name zum Auftrag und ist der Antrag noch nicht beim Amt, wird der Auftrag storniert, damit nichts mehr
 * rausgeht. Ob eine Rückzahlung fällig ist, entscheidet das Team in der Verwaltung.
 */
export async function POST(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bitte Name, Auftragsnummer und E-Mail prüfen." }, { status: 422 });
  const { name, orderNumber, email } = parsed.data;
  const receivedAt = new Date();
  const nr = orderNumber.toUpperCase().replace(/\s+/g, "");

  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.orderNumber, nr));
  const nameMatches = !!order && name.toLowerCase().includes(order.lastName.trim().toLowerCase());
  const stoppable = !!order && nameMatches && (order.status === "eingegangen" || order.status === "bezahlt");

  if (order) {
    await db.transaction(async (tx) => {
      await tx.insert(schema.orderEvents).values({
        orderId: order.id,
        type: "widerruf_eingegangen",
        note: `Online-Widerruf von „${name}“ (${email})${nameMatches ? "" : " – Name passt nicht zum Auftrag, bitte prüfen"}`,
      });
      if (stoppable) {
        await tx.update(schema.orders).set({ status: "storniert", updatedAt: new Date() }).where(eq(schema.orders.id, order.id));
        await tx.insert(schema.orderEvents).values({
          orderId: order.id,
          type: "storniert",
          note: order.paidAt ? "Wegen Widerruf storniert – Zahlung prüfen und erstatten" : "Wegen Widerruf storniert (noch nicht bezahlt)",
        });
      }
    });
  }

  const content = [
    `Name: ${name}`,
    `Auftragsnummer: ${orderNumber}`,
    `E-Mail: ${email}`,
    `Erklärung: ${WITHDRAWAL_STATEMENT}`,
  ];
  const mail = widerrufEingang({ name, orderNumber, email, receivedAt });
  const receipt = await sendMail({ to: email, subject: mail.subject, text: mail.text, html: mail.html });
  if (order) {
    await db.insert(schema.orderEvents).values({
      orderId: order.id,
      type: receipt.status === "gesendet" ? "widerruf_bestaetigung_gesendet" : "widerruf_bestaetigung_fehlgeschlagen",
      note: `an ${email}${receipt.provider === "test" ? " – Testmodus" : ""}${receipt.error ? ` – ${receipt.error}` : ""}`,
    });
  }

  // Interne Meldung ans Team.
  await sendMail({
    to: supportEmail(),
    subject: `Widerruf eingegangen: ${orderNumber}`,
    text: [
      `Eingang: ${fmt(receivedAt)}`,
      ...content,
      "",
      !order
        ? "Kein Auftrag mit dieser Nummer gefunden – bitte von Hand zuordnen."
        : stoppable
          ? `Auftrag wurde automatisch storniert (Status vorher: ${order.status}).${order.paidAt ? " Bitte Zahlung erstatten." : ""}`
          : !nameMatches
            ? "Name passt nicht zum Auftrag – bitte prüfen. Auftrag wurde nicht storniert."
            : `Auftrag hat Status „${order.status}“ – Antrag ist schon beim Gewerbeamt eingereicht, Widerrufsrecht ist in der Regel erloschen. Bitte prüfen und dem Kunden antworten.`,
    ].join("\n"),
  });

  if (receipt.status !== "gesendet") {
    return Response.json({ error: "Ihr Widerruf ist eingegangen, aber die Bestätigungs-E-Mail konnte nicht gesendet werden. Bitte E-Mail-Adresse prüfen und erneut senden." }, { status: 502 });
  }
  return Response.json({ ok: true, receivedAt: fmt(receivedAt) });
}
