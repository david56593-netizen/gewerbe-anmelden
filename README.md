# gewerbe-anmelden.online (Entwurf)

Statische Website für einen privaten Antragsservice zur Gewerbeanmeldung (GewA 1).

- `index.html` enthält Infoseite und Antrag (Antrag unter `#antrag`).
- Kein Build-Schritt. Vercel liefert die Dateien direkt aus.
- Bezahlung und Einreichung sind noch nicht angebunden.

## Deployment auf Vercel

1. Auf vercel.com „Add New… → Project“ wählen.
2. Dieses GitHub-Repository importieren.
3. Framework Preset: „Other“, Build Command leer lassen, Output Directory leer lassen.
4. „Deploy“. Danach baut Vercel jeden Push auf `main` automatisch neu.
