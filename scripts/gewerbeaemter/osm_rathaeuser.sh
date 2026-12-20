#!/usr/bin/env bash
# Rathäuser (amenity=townhall) je Bundesland aus OpenStreetMap über Overpass laden (ODbL).
# Der öffentliche Overpass-Server ist oft ausgelastet: das Skript wiederholt fehlgeschlagene Länder.
set -u
OUT="${ARBEIT:-arbeit}/osm"; mkdir -p "$OUT"
for round in 1 2 3 4; do
  for st in SH HH NI HB NW HE RP BW BY SL BE BB MV SN ST TH; do
    python3 -c "import json;json.load(open('$OUT/th_$st.json'))['elements']" 2>/dev/null && continue
    printf '[out:json][timeout:180];area["ISO3166-2"="DE-%s"]->.a;nwr["amenity"="townhall"](area.a);out tags center;' "$st" > "$OUT/q_$st.txt"
    curl -s -m 280 -A "gewerbe-anmelden-verzeichnis/0.1" --data-urlencode "data@$OUT/q_$st.txt" https://overpass-api.de/api/interpreter -o "$OUT/th_$st.json"
    echo "Runde $round $st $(stat -c %s "$OUT/th_$st.json" 2>/dev/null)"; sleep 20
  done
done
