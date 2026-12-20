import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Einstellungen" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  );
}

function keyOk() {
  try {
    return Buffer.from(process.env.UPLOAD_ENCRYPTION_KEY ?? "", "base64").length === 32;
  } catch {
    return false;
  }
}

async function Settings() {
  await connection();
  await requireAdmin();
  const checks: [string, boolean, string][] = [
    ["Datenbank", !!process.env.DATABASE_URL, "DATABASE_URL"],
    ["Verschlüsselung", keyOk(), "UPLOAD_ENCRYPTION_KEY (32 Byte, base64)"],
    ["Tägliche Jobs (Erinnerungen, Löschen)", !!process.env.CRON_SECRET, "CRON_SECRET"],
    ["Einrichtungsseite abgeschaltet", !process.env.ADMIN_SETUP_TOKEN, "ADMIN_SETUP_TOKEN nach dem Anlegen der Zugänge löschen"],
    ["Zahlung (Stripe)", !!process.env.STRIPE_SECRET_KEY, "STRIPE_SECRET_KEY – ohne Schlüssel springt die Zahlungsseite im Testmodus direkt weiter"],
    ["Stripe-Webhook", !!process.env.STRIPE_WEBHOOK_SECRET, "STRIPE_WEBHOOK_SECRET, Endpoint /api/stripe/webhook"],
    ["Überweisung", !!process.env.BANK_IBAN, "BANK_INHABER, BANK_IBAN, BANK_BIC – ohne IBAN wird Überweisung nicht angeboten"],
    ["Öffentliche Adresse", !!process.env.NEXT_PUBLIC_SITE_URL, "NEXT_PUBLIC_SITE_URL für die Rücksprung-Links von Stripe"],
    ["E-Mails an Kunden (SMTP)", !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.MAIL_FROM), "SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM – ohne sie Testmodus (nichts wird verschickt)"],
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Einstellungen" subtitle="Stand der Konfiguration in Vercel" />
      <Panel title="Dienste">
        <ul className="space-y-2 text-sm">
          {checks.map(([label, ok, hint]) => (
            <li key={label} className="flex items-center gap-3">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${ok ? "bg-green-600" : "bg-red-500"}`} aria-hidden />
              <span className="w-64 font-semibold">{label}</span>
              <span className="text-slate-500">{hint}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Löschfristen">
        <p className="text-sm text-slate-700">
          Nach Abschluss, Ablehnung oder Storno löscht ein täglicher Job die Ausweiskopie und Unterschrift nach{" "}
          <strong>{process.env.AUSWEIS_LOESCHEN_TAGE || 30} Tagen</strong> und die übrigen Antragsdaten nach{" "}
          <strong>{process.env.ANTRAG_LOESCHEN_TAGE || 180} Tagen</strong>. Name, E-Mail, Ort, Tätigkeit und Betrag bleiben für Buchhaltung und Nachweise erhalten.
        </p>
      </Panel>
    </div>
  );
}
