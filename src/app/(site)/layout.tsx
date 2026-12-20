import Link from "next/link";
import { site } from "@/lib/site";

/** Rahmen für Zahlungs- und Danke-Seite, angelehnt an Kopf und Fuß der Startseite (index.html). */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <div role="note" className="border-b-2 border-amber-400 bg-amber-50 px-4 py-2 text-[15px]">
        <b>Privater, kostenpflichtiger Antragsservice. Keine Behörde.</b> Sie können Ihr Gewerbe auch selbst und ohne
        Servicegebühr beim zuständigen Gewerbeamt anmelden.
      </div>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center px-4 py-3">
          <Link href="/" aria-label={site.name}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="Gewerbeanmeldung Online" className="h-10 w-auto" />
          </Link>
        </div>
      </header>
      <main className="flex-1 bg-slate-50">{children}</main>
      <footer className="border-t border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-slate-600">
          <b className="text-slate-800">{site.name}</b> · Privater Antragsservice zur Gewerbeanmeldung. Keine Behörde und mit keiner Behörde verbunden.
        </div>
      </footer>
    </div>
  );
}
