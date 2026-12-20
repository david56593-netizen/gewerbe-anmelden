import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";
import PrintButton from "@/components/legal/PrintButton";
import { agb, TERMS_VERSION } from "@/lib/legal";

export const metadata: Metadata = { title: "Allgemeine Geschäftsbedingungen" };

export default function Page() {
  return (
    <LegalPage title="Allgemeine Geschäftsbedingungen" intro={<p className="text-sm">Stand: {TERMS_VERSION}</p>}>
      <div className="card space-y-8">
        {agb().map((s) => (
          <section key={s.title}>
            <h2 className="text-lg font-bold text-brand-700">{s.title}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i} className="mt-2">{p}</p>
            ))}
          </section>
        ))}
      </div>
      <PrintButton label="AGB drucken" />
    </LegalPage>
  );
}
