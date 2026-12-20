import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/legal/LegalPage";
import { anbieterZeilen, WITHDRAWAL_PATH } from "@/lib/legal";
import { site, supportEmail } from "@/lib/site";

export const metadata: Metadata = { title: "Kontakt" };

export default function Page() {
  const email = supportEmail();
  return (
    <LegalPage title="Kontakt" intro={<p>Fragen zu Ihrem Auftrag oder zur Gewerbeanmeldung? Schreiben Sie uns. Wir antworten in der Regel innerhalb eines Werktags.</p>}>
      <div className="card space-y-6">
        <section>
          <h2 className="text-lg font-bold text-brand-700">E-Mail</h2>
          <p className="mt-2">
            <a href={`mailto:${email}`} className="font-semibold underline">{email}</a>
          </p>
          <p className="mt-1 text-sm text-slate-600">Bitte geben Sie bei Fragen zu einem Auftrag Ihre Auftragsnummer an (steht in Ihrer Bestellbestätigung).</p>
        </section>
        {site.phone && (
          <section>
            <h2 className="text-lg font-bold text-brand-700">Telefon</h2>
            <p className="mt-2">{site.phone}</p>
          </section>
        )}
        <section>
          <h2 className="text-lg font-bold text-brand-700">Anschrift</h2>
          <p className="mt-2">
            {anbieterZeilen()
              .filter((l) => !l.startsWith("E-Mail:") && !l.startsWith("Telefon:"))
              .map((l) => (
                <span key={l} className="block">{l}</span>
              ))}
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold text-brand-700">Auftrag widerrufen</h2>
          <p className="mt-2">
            Sie möchten Ihren Auftrag widerrufen? Das geht online über die Seite{" "}
            <Link href={WITHDRAWAL_PATH} className="underline">Vertrag widerrufen</Link>. Alle Einzelheiten stehen in der{" "}
            <Link href="/widerruf" className="underline">Widerrufsbelehrung</Link>.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold text-brand-700">Hinweis</h2>
          <p className="mt-2">
            {site.name} ist ein privater Dienstleister und keine Behörde. Fragen zu Gebühren, Bearbeitungszeit oder zum Gewerbeschein
            beantwortet das zuständige Gewerbeamt.
          </p>
        </section>
      </div>
    </LegalPage>
  );
}
