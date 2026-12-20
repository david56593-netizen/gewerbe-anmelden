import type { Metadata } from "next";
import PrintButton from "@/components/legal/PrintButton";
import { musterWiderrufsformular } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Muster-Widerrufsformular" };

/** Druckbares Muster-Widerrufsformular mit Logo. */
export default function Page() {
  const [hinweis, an, ...felder] = musterWiderrufsformular();
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="card space-y-5 print:border-0 print:p-0">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="Gewerbeanmeldung Online" className="h-9 w-auto" />
          <span className="text-xs text-slate-500">{site.tagline}</span>
        </div>
        <h1 className="text-2xl font-bold text-brand-700">Muster-Widerrufsformular</h1>
        <p className="text-sm text-slate-600">{hinweis}</p>
        <p className="font-medium">{an}</p>
        <div className="space-y-5">
          {felder.map((l) =>
            l.endsWith("…") ? (
              <div key={l}>
                <p>{l.replace(/\s*…$/, "")}</p>
                <div className="mt-6 border-b border-slate-400" />
              </div>
            ) : (
              <p key={l} className="text-xs text-slate-500">{l}</p>
            ),
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-3 print:hidden">
        <PrintButton label="Formular drucken" />
        <a href="/widerruf/erklaeren" className="btn-primary">Lieber online widerrufen</a>
      </div>
    </div>
  );
}
