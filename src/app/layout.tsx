import type { Metadata } from "next";
import "./globals.css";

// Nur die Verwaltung läuft über React. Die öffentliche Seite ist public/index.html.
export const metadata: Metadata = {
  title: "gewerbe-anmelden.online",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
