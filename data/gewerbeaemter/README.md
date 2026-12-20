# Verzeichnis der Gewerbeämter

Zuständig für die Gewerbeanzeige (GewA 1) ist die Gemeinde der Betriebsstätte (§ 14 GewO). In vielen Ländern
übernimmt das ein Amt, eine Samt-, Verbandsgemeinde oder Verwaltungsgemeinschaft, in Berlin und Hamburg das Bezirksamt.
Diese Dateien bilden **PLZ und Ort → Gemeinde → zuständige Stelle → E-Mail, Fax, Post** für ganz Deutschland ab.

Datenstand: Abruf 20.12.2026, Gemeindeverzeichnis 30.09.2026. Eingespielt wird automatisch beim Deployment
(`scripts/migrate.mjs` → `scripts/seed-gewerbeaemter.mjs`), wenn `stand.json` einen neuen Stand nennt.

| Datei | Inhalt |
| --- | --- |
| `gemeinden.csv` | 10.747 Gemeinden (AGS, ARS, Land, Kreis, Gemeindeverband, Einwohner) |
| `gewerbeaemter.csv` | Zuständige Stellen mit Anschrift, Postfach, E-Mail, Fax, Telefon, bevorzugtem Kanal, Quelle, Quell-URL und Abrufdatum |
| `zustaendigkeiten.csv` | Gemeinde → Stelle, mit Rang (1 = Vorschlag), Bezirk (Berlin/Hamburg) und Herkunft |
| `plz_orte.csv` | PLZ + Ort (+ Bezirk) → Gemeinde, gewichtet nach Anzahl Straßen |
| `abdeckung.json` | Abdeckung je Kanal und Land |

## Quellen

1. **PVOG-Suchdienst** (Portalverbund Online-Gateway von FITKO/Dataport, öffentlich ohne Anmeldung):
   je Gemeinde die Stellen für die Leistung *Gewerbeanzeige* (LeiKa 99050012104000), dazu Kontaktdaten der
   Organisationseinheit (`/v5/organisationunits/detail`) und ihrer Kontaktpersonen (`/v1/organisationunits/{id}/jzufi-2-3`).
   Wo die Stelle keine E-Mail hatte: Gewerbeab- und -ummeldung (99050012070000, 99050012071000) derselben Stelle.
   Die Daten pflegen die Länder und Kommunen selbst (BayernPortal, Service-BW, Verwaltungsportal Hessen usw.).
2. **Destatis Gemeindeverzeichnis GV100AD**, Quartalsausgabe 30.09.2026 (Vervielfältigung mit Quellenangabe gestattet).
3. **OpenPLZ API Data** (openpotato/openplzapi.data, Stand 22.11.2025): Straßen mit PLZ, Ort und Gemeindeschlüssel aus
   OpenStreetMap. Lizenz **ODbL**, © OpenStreetMap-Mitwirkende. Bei Weitergabe der Datenbank Namensnennung und Share-Alike beachten.
4. **OpenStreetMap-Rathäuser** (`amenity=townhall`, Overpass, ODbL) nur als Ersatz für Gemeinden ohne Eintrag im PVOG.
   Geladen für 12 von 16 Ländern; für NRW, MV, TH und Hamburg war der Overpass-Server beim Abruf überlastet.

## Herkunft je Zuordnung (`zustaendigkeiten.herkunft`)

- `pvog`: Stelle laut Behördenverzeichnis für die Gewerbeanzeige (10.384 Gemeinden).
- `abgeleitet_verband`: kein eigener Eintrag, aber andere Gemeinden desselben Amts/Verbands haben eine Stelle (66).
- `ersatz_gemeindeverwaltung`: kein Gewerbe-Eintrag, stattdessen die Gemeindeverwaltung aus der Leistung *Wohnsitz anmelden* (144).
- `alternative_gemeindeverwaltung`: Gewerbestelle hat keine E-Mail, die allgemeine Gemeindeverwaltung schon (Rang 2, 233 Gemeinden).
- `ersatz_osm`: Rathaus aus OpenStreetMap (86).
- `ersatz_gemeindeverzeichnis`: nur Name und PLZ des Verwaltungssitzes bekannt, Anschrift fehlt (65).
- `manuell`: von Hand gesetzt, wird beim Import nie gelöscht.

Von Hand geänderte Stellen (`geprueft = true`) überschreibt der Import nicht.

## Neu aufbauen

`scripts/gewerbeaemter/run.sh` (Python 3, ca. 20 Minuten, rund 30.000 Abrufe beim PVOG). Danach `stand.json` anpassen.
