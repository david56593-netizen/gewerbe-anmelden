import type { Metadata } from "next";
import "./globals.css";

// Startseite und Antrag sind public/index.html. Über React laufen Zahlungsseite, Danke-Seite und Verwaltung.
export const metadata: Metadata = {
  title: "gewerbe-anmelden.online",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className="h-full antialiased">
      <head>
        {/* Gleiche Schrift wie die Startseite, vom eigenen Server (fonts/ wird nach public/ kopiert, keine Verbindung zu Google) */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link href="/fonts/fonts.css" rel="stylesheet" />
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
