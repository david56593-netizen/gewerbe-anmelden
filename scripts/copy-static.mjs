// Kopiert die statische Website (index.html, Vordruck, Logos) aus dem Hauptordner nach public/,
// damit Next.js sie ausliefert. Der Antrag bleibt so unverändert im Hauptordner liegen.
import { copyFileSync, cpSync, mkdirSync } from "node:fs";

const FILES = ["index.html", "gewa1.js", "gewa1.pdf", "logo.svg", "favicon.svg", "pdf-lib.min.js"];
mkdirSync("public", { recursive: true });
for (const f of FILES) copyFileSync(f, `public/${f}`);
// Schriften lokal (keine Google-Fonts-Verbindung beim Seitenaufruf)
cpSync("fonts", "public/fonts", { recursive: true });
console.log(`Statische Dateien nach public/ kopiert: ${FILES.join(", ")}, fonts/`);
