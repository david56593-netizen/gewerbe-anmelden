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
        {/* Gleiche Schrift wie die Startseite (index.html) */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
