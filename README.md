# gewerbe-anmelden.online

Privater Antragsservice zur Gewerbeanmeldung (GewA 1) mit Verwaltung unter `/admin`.
Aufbau nach dem Vorbild des Grundbuchportals (Next.js, Neon/Postgres, Drizzle, Login mit E-Mail und Passwort).

## Aufbau

- **Website und Antrag:** `index.html`, `gewa1.js`, `gewa1.pdf` im Hauptordner. Diese Dateien bleiben unverändert
  und werden beim Bauen von `scripts/copy-static.mjs` nach `public/` kopiert. `/` zeigt `index.html`.
- **Bestellung:** Klick auf „Kostenpflichtig bestellen“ → `POST /api/auftrag` legt den Auftrag an (Bestellung ist
  ausgelöst) → Weiterleitung auf die **Zahlungsseite** `/auftrag/<token>/bezahlen` → `/bestellung/danke`.
- **Zahlung** wie beim Grundbuchportal: Kreditkarte, PayPal, SEPA-Lastschrift über Stripe Checkout, dazu Überweisung
  (nur wenn `BANK_IBAN` gesetzt ist). Stripe meldet Zahlungen an `/api/stripe/webhook`; Überweisungen bestätigt ihr in
  der Verwaltung mit „Zahlung erhalten“. Ohne `STRIPE_SECRET_KEY` läuft die Zahlungsseite im Testmodus.
- **Verwaltung:** `src/app/admin` – Dashboard, Auftragsliste mit Suche und Status, Auftragsseite mit allen Angaben,
  ausgefülltem GewA 1 als PDF, Ausweis und Unterschrift, Einreichen beim Gewerbeamt (E-Mail, Fax oder Post),
  Status, Zahlung, Notiz und Verlauf. Einstellungen zeigen, welche Dienste konfiguriert sind.
- **Kunden-Mails** (wie beim Grundbuchportal, SMTP über nodemailer, Texte in `src/lib/mail/customer.ts`, Vorschau unter
  `/admin/mail-vorlagen`): Bestellbestätigung mit Zahlungslink direkt nach der Bestellung, „Zahlung erhalten“,
  „beim Gewerbeamt eingereicht“ (beim Einreichen in der Verwaltung), Zahlungserinnerungen an Tag 2 und Tag 5
  (täglicher Job `/api/cron/erinnerungen`). Jede Mail steht im Auftragsverlauf. Ohne SMTP-Werte Testmodus.
- **Datenbank:** `src/db/schema.ts`, Migrationen in `drizzle/`. Laufen beim Deployment automatisch (`vercel-build`).

Auftragsstatus: `eingegangen` → `bezahlt` → `eingereicht` (beim Gewerbeamt) → `bestaetigt` (Gewerbeschein da)
→ `abgeschlossen`, außerdem `rueckfrage`, `abgelehnt`, `storniert`.

## Schnittstelle für den Antrag

`POST /api/auftrag` als `multipart/form-data`:

| Feld | Inhalt |
|---|---|
| `antrag` | JSON der Antragsdaten (`S.d` aus `index.html`) |
| `unterschrift` | Unterschrift als `data:image/png;base64,…` (`sig`) |
| `ausweis` | optional, PDF/JPG/PNG, **höchstens 4 MB** (Vercel nimmt pro Anfrage nur 4,5 MB an; Fotos im Browser vorher verkleinern) |

Antwort `200 { ok: true, auftrag: "GA-2026-00001", token, weiter: "/auftrag/<token>/bezahlen" }` – danach auf `weiter` umleiten, oder Fehler `{ ok: false, fehler, felder }`
(`felder` = Namen der Felder wie in `index.html`, z. B. `["nn", "sig"]`). Höchstens 10 Aufträge pro Stunde und IP.
Die Pflichtfelder prüft der Server noch einmal (`src/lib/order-input.ts`). Der Preis richtet sich nach der Rechtsform.

## Datenschutz

- Anmeldung für `/admin` ist **immer Pflicht**: E-Mail und Passwort (mind. 12 Zeichen, scrypt), auf Wunsch
  ohne Bestätigungs-App. Sperre nach 5 Fehlversuchen je E-Mail bzw. 20 je IP für 15 Minuten. Sitzung höchstens 12 h,
  2 h ohne Aktivität. Anders als beim Grundbuchportal gibt es keinen Schalter, um den Login abzuschalten.
- Antragsdaten (JSON), Ausweis und Unterschrift sind mit AES-256-GCM verschlüsselt (`UPLOAD_ENCRYPTION_KEY`).
  Unverschlüsselt liegen nur Name, E-Mail, Telefon, Rechtsform, Ort und Tätigkeit für Liste und Suche.
- Wer Antragsdaten, Ausweis oder Unterschrift ansieht oder das PDF erzeugt, steht im Verlauf des Auftrags.
- IP-Adressen werden nur als Hash gespeichert (gegen Massenanfragen).
- Löschfristen: Täglicher Job `/api/cron/loeschen` (Vercel Cron). Nach Abschluss, Ablehnung oder Storno werden
  Ausweis und Unterschrift nach 30 Tagen und die übrigen Antragsdaten nach 180 Tagen gelöscht
  (`AUSWEIS_LOESCHEN_TAGE`, `ANTRAG_LOESCHEN_TAGE`). Die Ausweiskopie lässt sich auch sofort von Hand löschen.
- Hosting und Datenbank in Frankfurt (`fra1`, Neon Frankfurt).

## Lokal starten

```bash
cp .env.example .env.local   # Werte eintragen, Schlüssel erzeugen (Befehl steht in der Datei)
npm install
npm run db:migrate
npm run dev                  # http://localhost:3000, Verwaltung unter /admin
```

Änderungen an `index.html` werden erst nach `npm run static` (oder Neustart von `npm run dev`) sichtbar.

## Auf Vercel einrichten

1. Das Framework kommt aus `vercel.json` (`"framework": "nextjs"`), in den Projekteinstellungen muss dafür nichts umgestellt werden.
2. Unter *Storage* eine Neon-Datenbank in **Frankfurt** verbinden. Die Integration setzt `DATABASE_URL` und `DATABASE_URL_UNPOOLED` selbst.
   Die Migrationen laufen bei jedem Build (`vercel-build`).
3. Variablen aus `.env.example` setzen (für Vorschauen `NEXT_PUBLIC_SITE_URL` auf die Branch-Adresse `*.vercel.app`): `UPLOAD_ENCRYPTION_KEY`, `CRON_SECRET`, `ADMIN_SETUP_TOKEN`,
   `NEXT_PUBLIC_SITE_URL`, SMTP-Zugang (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, für Überweisung `BANK_INHABER`, `BANK_IBAN`, `BANK_BIC`.
   In Stripe den Webhook `https://<domain>/api/stripe/webhook` mit `checkout.session.completed`,
   `checkout.session.async_payment_succeeded` und `checkout.session.async_payment_failed` anlegen; PayPal und SEPA im Dashboard aktivieren.
4. Deployen, `/admin/einrichten` öffnen, Zugang mit dem Einrichtungs-Code anlegen.
5. `ADMIN_SETUP_TOKEN` löschen und neu deployen.

## Noch offen

- **Testzugang ersetzen, bevor echte Bestellungen laufen:** `test@gewerbe-anmelden.online` (Passwort im Projekt-Thread)
  funktioniert in Vorschau und Live. Vor dem echten Start `scripts/seed-test-admin.mjs` und den Aufruf in `vercel-build`
  entfernen, den Zugang in `admin_users` löschen und unter `/admin/einrichten` eigene Zugänge mit starkem Passwort anlegen.

- Antrag an `POST /api/auftrag` anschließen (Absenden in `index.html`).
- Rechnungen als PDF, wie beim Grundbuchportal.
- **Automatischer Versand ans Gewerbeamt** (`src/lib/einreichen.ts`): direkt nach der Bestellung, unabhängig von der Zahlung,
  zuerst per Fax, dann E-Mail, zuletzt Brief, über die eigene Versand-API (`src/lib/versand/api.ts`, Vertrag in
  `docs/versand-api.md`), je Versuch ein Versandprotokoll in der Verwaltung. Live erst mit `VERSAND_API_URL`,
  `VERSAND_API_KEY` und `AMT_VERSAND=an`. Vorher die Testaufträge
  mit Testdaten stornieren, damit sie nicht an echte Ämter gehen.
