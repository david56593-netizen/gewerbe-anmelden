/** Rahmen für Rechtstexte (Texte vor dem Start anwaltlich prüfen lassen) im Stil der Startseite: heller Kopfbereich, Text in einer Karte. */
export default function LegalPage({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <section className="border-b border-line bg-gradient-to-b from-brand-50 to-white print:hidden">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
          <h1 className="text-3xl font-bold leading-tight text-brand-700 sm:text-4xl">{title}</h1>
          {intro && <div className="mt-3 text-slate-700">{intro}</div>}
        </div>
      </section>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-slate-700">
        {children}
      </div>
    </div>
  );
}
