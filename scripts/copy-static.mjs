// Kopiert die statische Website (index.html, Vordruck, Logos) aus dem Hauptordner nach public/,
// damit Next.js sie ausliefert. Der Antrag bleibt so unverändert im Hauptordner liegen.
import { copyFileSync, mkdirSync } from "node:fs";

const FILES = ["index.html", "gewa1.js", "gewa1.pdf", "logo.svg", "favicon.svg"];
mkdirSync("public", { recursive: true });
for (const f of FILES) copyFileSync(f, `public/${f}`);
console.log(`Statische Dateien nach public/ kopiert: ${FILES.join(", ")}`);
