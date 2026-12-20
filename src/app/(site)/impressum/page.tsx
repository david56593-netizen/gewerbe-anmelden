import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";
import { site, supportEmail } from "@/lib/site";

export const metadata: Metadata = { title: "Impressum" };

/** Impressum nach § 5 DDG und § 18 MStV. Leere Angaben in src/lib/site.ts werden ausgeblendet. */
export default function Page() {
  const a = site.postalAddress;
  const i = site.imprint;
  const anschrift = [a.street, [a.postalCode, a.city].filter(Boolean).join(" "), a.country].filter(Boolean);
  return (
    <LegalPage title="Impressum">
      <div className="card space-y-8">
        <section>
          <h2 className="text-lg font-bold text-brand-700">Anbieter</h2>
          <p className="mt-2">
            {site.company}
            {anschrift.map((l) => (
              <span key={l} className="block">{l}</span>
            ))}
          </p>
        </section>
        {i.representative && (
          <section>
            <h2 className="text-lg font-bold text-brand-700">Vertreten durch</h2>
            <p className="mt-2">{i.representative}</p>
          </section>
        )}
        <section>
          <h2 className="text-lg font-bold text-brand-700">Kontakt</h2>
          <p className="mt-2">
            E-Mail: <a href={`mailto:${supportEmail()}`} className="underline">{supportEmail()}</a>
            {site.phone && <span className="block">Telefon: {site.phone}</span>}
          </p>
        </section>
        {i.license && (
          <section>
            <h2 className="text-lg font-bold text-brand-700">Registereintrag</h2>
            <p className="mt-2">
              {i.license}
              {i.licenseAuthority && <span className="block">Ausgestellt von: {i.licenseAuthority}</span>}
            </p>
          </section>
        )}
        {(site.invoice.vatId || site.invoice.taxNumber) && (
          <section>
            <h2 className="text-lg font-bold text-brand-700">Umsatzsteuer</h2>
            <p className="mt-2">{site.invoice.vatId ? `USt-IdNr.: ${site.invoice.vatId}` : `Steuernummer: ${site.invoice.taxNumber}`}</p>
          </section>
        )}
        <section>
          <h2 className="text-lg font-bold text-brand-700">Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
          <p className="mt-2">
            {i.contentResponsible || (
              <>
                {site.company}
                {anschrift.map((l) => (
                  <span key={l} className="block">{l}</span>
                ))}
              </>
            )}
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold text-brand-700">Hinweis</h2>
          <p className="mt-2">
            {site.name} ist ein privater Dienstleister und keine Behörde. Wir sind kein Gewerbeamt und handeln nicht in dessen
            Auftrag. Wir erstellen Gewerbeanzeigen im Auftrag unserer Kunden und reichen sie beim zuständigen Gewerbeamt ein.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold text-brand-700">Verbraucherstreitbeilegung</h2>
          <p className="mt-2">Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
        </section>
      </div>
    </LegalPage>
  );
}
