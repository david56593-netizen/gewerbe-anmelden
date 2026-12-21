import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/legal/LegalPage";
import { widerrufsbelehrung, WAIVER_TEXT, WITHDRAWAL_PATH } from "@/lib/legal";

export const metadata: Metadata = { title: "Widerrufsbelehrung" };

export default function Page() {
  return (
    <LegalPage title="Widerrufsbelehrung" intro={<p>Für Verbraucher, die über unsere Website ihre Gewerbeanmeldung in Auftrag geben.</p>}>
      <div className="card flex flex-col gap-4 border-l-4! border-l-brand-500! sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-brand-700">Auftrag widerrufen</p>
          <p className="text-sm">Online in einer Minute, ohne Anmeldung. Sie erhalten sofort eine Eingangsbestätigung.</p>
        </div>
        <Link href={WITHDRAWAL_PATH} className="btn-primary shrink-0">Vertrag widerrufen</Link>
      </div>

      <div className="card space-y-4">
        {widerrufsbelehrung().map((b, i) => (
          <div key={i}>
            {b.title && <h2 className="mt-2 text-lg font-bold text-brand-700">{b.title}</h2>}
            <p className="mt-2">{b.text}</p>
          </div>
        ))}
        <p className="text-sm text-slate-500">– Ende der Widerrufsbelehrung –</p>
      </div>

      <div className="card space-y-3">
        <h2 className="text-lg font-bold text-brand-700">Sofortiger Beginn bei Bestellung</h2>
        <p>Bei der Bestellung bestätigen Sie mit einem eigenen Haken:</p>
        <blockquote className="border-l-4 border-brand-500 pl-4 italic">{WAIVER_TEXT}</blockquote>
        <p>
          Wir reichen Ihre Gewerbeanmeldung deshalb direkt nach Ihrer Bestellung beim zuständigen Gewerbeamt ein, auch bevor Ihre Zahlung
          eingegangen ist. Mit der Einreichung ist unsere Leistung vollständig erbracht und das Widerrufsrecht erlischt. Solange wir noch
          nicht eingereicht haben, können Sie widerrufen und schulden dann nichts. Bereits Gezahltes erstatten wir vollständig.
        </p>
      </div>

      <div className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-brand-700">Muster-Widerrufsformular</h2>
          <p className="text-sm">Zum Ausdrucken, Ausfüllen und Zurücksenden per Post oder E-Mail.</p>
        </div>
        <Link href="/widerruf/formular" className="btn-secondary shrink-0">Formular öffnen</Link>
      </div>
    </LegalPage>
  );
}
