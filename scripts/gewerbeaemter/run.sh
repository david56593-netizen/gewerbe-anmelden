#!/usr/bin/env bash
# Baut das Gewerbeamt-Verzeichnis neu (ca. 20 Minuten) und schreibt data/gewerbeaemter/*.csv.
#   GV100AD_URL  Link auf die aktuelle Quartalsausgabe des Destatis-Gemeindeverzeichnisses (ZIP)
# Danach: stand.json anpassen und `npm run db:seed-gewerbeaemter` bzw. Deployment.
set -euo pipefail
cd "$(dirname "$0")"
export ARBEIT="${ARBEIT:-$PWD/arbeit}"; mkdir -p "$ARBEIT"
python3 -m pip install -q requests
: "${GV100AD_URL:?Bitte GV100AD_URL setzen (destatis.de → Gemeindeverzeichnis → GV100AD Quartalsausgabe)}"
curl -sfL -A "Mozilla/5.0" "$GV100AD_URL" -o "$ARBEIT/gv100ad.zip"
mkdir -p "$ARBEIT/gv100ad" && unzip -o -q "$ARBEIT/gv100ad.zip" -d "$ARBEIT/gv100ad"
python3 -I parse_gv.py "$(ls "$ARBEIT"/gv100ad/GV100AD_*.txt | head -1)" "$ARBEIT/gv.json"
[ -d "$ARBEIT/openplzapi.data" ] || git clone -q --depth 1 https://github.com/openpotato/openplzapi.data.git "$ARBEIT/openplzapi.data"
python3 -I build_plz.py "$ARBEIT/openplzapi.data/src/de/osm/streets.csv" "$ARBEIT/gv.json" "$ARBEIT/plz_raw.json"
python3 -I crawl_pvog.py "$ARBEIT/gv.json" "$ARBEIT/raw_pvog"
python3 -I build.py "$ARBEIT/out" >/dev/null   # erste Runde, um Lücken zu finden
python3 -I - <<'PY'
import csv, json, os
W = os.environ["ARBEIT"]
a = {r["quelle_id"]: r for r in csv.DictReader(open(f"{W}/out/gewerbeaemter.csv"))}
gap = {r["ags"] for r in csv.DictReader(open(f"{W}/out/zustaendigkeiten.csv")) if r["rang"] == "1" and a[r["quelle_id"]]["kanal"] != "email"}
gv = json.load(open(f"{W}/gv.json")); gv["gemeinden"] = [g for g in gv["gemeinden"] if g["ags"] in gap]
json.dump(gv, open(f"{W}/gv_gap.json", "w"))
EX = ("kammer", "einheitlicher ansprech", "einheitliche ansprech", "ansprechpartner")
need = set()
for f in os.listdir(f"{W}/raw_pvog"):
    for l in json.load(open(f"{W}/raw_pvog/{f}"))["leistungen"]:
        for o in l["orgs"]:
            comm = ((o.get("detail") or {}).get("location") or {}).get("communications", [])
            if not any(k in o["title"]["title"].lower() for k in EX) and not ({c["code"] for c in comm} >= {"01", "04"}):
                need.add(o["title"]["id"])
json.dump(sorted(need), open(f"{W}/oe_need.json", "w"))
PY
LEIKA=99050012070000 python3 -I crawl_pvog.py "$ARBEIT/gv_gap.json" "$ARBEIT/raw_pvog_ab"   # Gewerbeabmeldung
LEIKA=99050012071000 python3 -I crawl_pvog.py "$ARBEIT/gv_gap.json" "$ARBEIT/raw_pvog_um"   # Gewerbeummeldung
LEIKA=99115005104000 python3 -I crawl_pvog.py "$ARBEIT/gv_gap.json" "$ARBEIT/raw_pvog_melde" # Wohnsitz anmelden
python3 -I crawl_jzufi.py "$ARBEIT/oe_need.json" "$ARBEIT/raw_jzufi"
bash osm_rathaeuser.sh || true
python3 -I build.py "$ARBEIT/out"
cp "$ARBEIT"/out/*.csv "$ARBEIT"/out/abdeckung.json ../../data/gewerbeaemter/
echo "Fertig. Bitte data/gewerbeaemter/stand.json auf das heutige Datum setzen."
