import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";
import PrintButton from "@/components/legal/PrintButton";
import { datenschutz, PRIVACY_VERSION } from "@/lib/legal";

export const metadata: Metadata = { title: "Datenschutzerklärung" };

export default function Page() {
  return (
    <LegalPage title="Datenschutzerklärung" intro={<p className="text-sm">Stand: {PRIVACY_VERSION}</p>}>
      <div className="card space-y-8">
        {datenschutz().map((s) => (
          <section key={s.title}>
            <h2 className="text-lg font-bold text-brand-700">{s.title}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i} className="mt-2">{p}</p>
            ))}
          </section>
        ))}
      </div>
      <PrintButton label="Datenschutzerklärung drucken" />
    </LegalPage>
  );
}
