import Link from "next/link";
import type { Viewport } from "next";
import { site } from "@/lib/site";

/** Kundenseiten immer hell, auch wenn das Gerät im Dunkelmodus ist. */
export const viewport: Viewport = { colorScheme: "only light", themeColor: "#ffffff" };

const LINKS = [
  ["/impressum", "Impressum"],
  ["/datenschutz", "Datenschutz"],
  ["/agb", "AGB"],
  ["/widerruf", "Widerrufsbelehrung"],
  ["/kontakt", "Kontakt"],
] as const;

/** Rahmen für Zahlungs-, Danke- und Rechtstext-Seiten, angelehnt an Kopf und Fuß der Startseite (index.html). */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900" style={{ colorScheme: "light" }}>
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
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <b className="text-slate-800">{site.name}</b> · Privater Antragsservice zur Gewerbeanmeldung. Keine Behörde und mit keiner Behörde verbunden.
          </div>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 print:hidden">
            {LINKS.map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-brand-700 hover:underline">
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
