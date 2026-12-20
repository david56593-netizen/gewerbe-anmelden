// Migrationen beim Deployment. Ohne Datenbank (z. B. bevor Neon in Vercel verbunden ist)
// wird der Schritt übersprungen, damit der Build trotzdem durchläuft.
import { execSync } from "node:child_process";

if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_UNPOOLED) {
  console.warn("⚠ Keine DATABASE_URL gesetzt: Migrationen übersprungen. Die Verwaltung funktioniert erst mit verbundener Datenbank.");
} else {
  execSync("npx drizzle-kit migrate", { stdio: "inherit" });
  // Verzeichnis der Gewerbeämter einspielen, sobald ein neuer Datenstand im Repo liegt.
  // Ein Fehler hier soll das Deployment nicht stoppen: die Seite läuft auch ohne Verzeichnis.
  try {
    execSync("node scripts/seed-gewerbeaemter.mjs", { stdio: "inherit" });
  } catch {
    console.warn("⚠ Gewerbeamt-Verzeichnis konnte nicht eingespielt werden (siehe Fehler oben). Später mit `npm run db:seed-gewerbeaemter` nachholen.");
  }
}
