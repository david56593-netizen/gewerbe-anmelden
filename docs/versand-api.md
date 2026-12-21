# Versand-API: Anschluss für Fax, E-Mail und Brief

Der Antrag geht direkt nach der Bestellung ans zuständige Gewerbeamt: zuerst per **Fax**, wenn das Amt eine Nummer hat,
sonst oder wenn das scheitert per **E-Mail**, als letzter Weg per **Brief**. Verschickt wird über eine eigene API.
Diese Seite beschreibt, was die API können muss. Der Code dazu steht in `src/lib/versand/api.ts` (nur diese Datei
anpassen, falls die API anders aussieht) und der Ablauf in `src/lib/einreichen.ts`.

## Einrichten

In Vercel setzen:

| Variable | Bedeutung |
| --- | --- |
| `VERSAND_API_URL` | Basisadresse, z. B. `https://versand.example.de/v1` |
| `VERSAND_API_KEY` | Token, wird als `Authorization: Bearer …` mitgeschickt |
| `AMT_VERSAND` | `an` = echt an die Ämter, `test` = Sendungen mit `test: true`, `aus` = nur von Hand. Leer: Vorschau `test`, Live `aus` |
| `VERSAND_EINSCHREIBEN` | Briefe als Einschreiben (Standard) oder `nein` |

Ohne `VERSAND_API_URL` wird jeder Versand nur simuliert (im Testmodus) bzw. der Auftrag bleibt zum Einreichen von Hand.

## `POST {VERSAND_API_URL}/sendungen`

Eine Sendung anlegen. Gleiche `referenz` = dieselbe Sendung (bitte idempotent behandeln).

```json
{
  "kanal": "fax",
  "referenz": "GA-2026-00042/fax/1b4e…",
  "test": false,
  "empfaenger": {
    "name": "Gewerbeamt, Stadt Köln",
    "fax": "+4922112345678",
    "email": "gewerbe@stadt-koeln.de",
    "anschrift": ["Willy-Brandt-Platz 3", "50679 Köln"]
  },
  "absender": { "name": "Digital Service Platforms L.L.C-FZ", "email": "kontakt@gewerbe-anmelden.online" },
  "betreff": "Gewerbeanzeige (GewA 1): Erika Muster, 50667 Köln",
  "text": "Sehr geehrte Damen und Herren, …",
  "dokumente": [{ "name": "Gewerbeanzeige-GA-2026-00042.pdf", "mime": "application/pdf", "inhaltBase64": "JVBERi0…" }],
  "einschreiben": true
}
```

- `kanal`: `fax`, `email` oder `post`. Im Empfänger steht jeweils nur das passende Feld (`fax`, `email` oder `anschrift`).
- **Fax und Brief:** genau ein PDF in `dokumente`: Seite 1 ist das Anschreiben (Anschrift im Fensterbereich nach
  DIN 5008, also direkt druckbar), danach der unterschriebene GewA 1 und gegebenenfalls die Ausweiskopie.
- **E-Mail:** `betreff` und `text` sind die Mail, `dokumente` die Anhänge (GewA 1 als PDF, Ausweis als PDF/JPG/PNG).
  Antworten des Amts sollen an `absender.email` gehen.
- `test: true`: nichts an ein Amt schicken, aber so antworten, als wäre es gelaufen.

## Antwort (auch für `GET {VERSAND_API_URL}/sendungen/{id}`)

```json
{
  "id": "snd_123",
  "status": "gesendet",
  "fehler": null,
  "protokollBase64": "JVBERi0…",
  "details": { "Seiten": 4, "Übertragen um": "21.12.2026 10:41", "Sendungsnummer": "RR123456789DE" }
}
```

- `status`: `angenommen` (läuft noch), `gesendet` (Fax übertragen, Mail vom Server angenommen, Brief eingeliefert)
  oder `fehlgeschlagen` (endgültig, dann versuchen wir den nächsten Weg).
- `protokollBase64`: Versandprotokoll als PDF (Faxbericht, Mailserver-Protokoll, Einlieferungsbeleg). Fehlt es,
  erstellen wir selbst eines aus `id`, `status` und `details`.
- Bei `angenommen` fragen wir `GET /sendungen/{id}` nach der Bestellung bis zu 4 Minuten lang alle 20 Sekunden ab,
  danach einmal täglich und bei jedem Öffnen des Auftrags in der Verwaltung. Nach 24 Stunden ohne Ergebnis gilt die
  Sendung als gescheitert.
- Fehler: HTTP-Status ≥ 400 mit `{ "fehler": "…" }`. Dann versuchen wir den nächsten Weg.
