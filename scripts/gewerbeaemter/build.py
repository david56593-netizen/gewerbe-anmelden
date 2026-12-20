"""Baut das Gewerbeamt-Verzeichnis aus den Rohdaten (PVOG, Destatis GV100AD, OpenPLZ/OSM)."""
import csv, glob, json, os, re, sys, unicodedata
from collections import Counter, defaultdict

W = os.environ.get("ARBEIT", "arbeit")
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
gv = json.load(open(f"{W}/gv.json"))
STAND_GV = "2026-09-30"
PVOG_URL = "https://pvog.fitko.net/suchdienst/api"
EX = ("kammer", "einheitlicher ansprech", "einheitliche ansprech", "ansprechpartner")
VTYP = {50: "verbandsfrei", 51: "Amt", 52: "Samtgemeinde", 53: "Verbandsgemeinde", 54: "Verwaltungsgemeinschaft",
        55: "Kirchspielslandgemeinde", 56: "Verwaltungsverband", 57: "VG (Trägermodell)", 58: "Erfüllende Gemeinde"}

def norm_email(v):
    v = (v or "").strip().replace("mailto:", "").strip(" .;,<>")
    v = v.split()[0] if v else v
    return v.lower() if re.fullmatch(r"[^@\s]+@[^@\s]+\.[a-z]{2,}", v or "", re.I) else None

def norm_phone(v):
    if not v: return None
    v = v.strip()
    d = re.sub(r"[^\d+]", "", v)
    if d.startswith("+49"): d = "0" + d[3:]
    elif d.startswith("0049"): d = "0" + d[4:]
    d = d.replace("+", "")
    if d.startswith("00"): return None
    if d.startswith("49") and len(d) > 10 and not d.startswith("0"): d = "0" + d[2:]
    return d if 6 <= len(d) <= 16 and d.startswith("0") else None

def fmt_fax(d):
    return "+49" + d[1:] if d else None

gem = {g["ags"]: g for g in gv["gemeinden"] if g["typ"] not in (65, 66)}
ars2ags = {g["ars"]: g["ags"] for g in gem.values()}
jz = {}
for f in glob.glob(f"{W}/raw_jzufi/*.json"):
    jz[os.path.basename(f)[:-5]] = json.load(open(f))

aemter = {}      # quelle_id -> dict
zust = []        # (ags, quelle_id, rang, bezirk, quelle, stand)

def amt_from_pvog(o, abgerufen, quelle=None):
    t = o["title"]; det = o.get("detail") or {}; oid = t["id"]
    if oid in aemter: return oid
    loc = det.get("location") or {}
    haus = next((a for a in loc.get("addresses", []) if a.get("type") == "Hausanschrift"), None)
    post = next((a for a in loc.get("addresses", []) if a.get("type") == "Postanschrift"), None)
    emails, faxes, tels, kontakt = [], [], [], []
    for c in loc.get("communications", []):
        if c["code"] == "01": emails.append(c["value"])
        elif c["code"] == "04": faxes.append(c["value"])
        elif c["code"] in ("02", "03"): tels.append(c["value"])
        elif c["code"] == "11": kontakt.append(c["value"])
    quelle_kanal = "pvog_oe_ab_ummeldung" if o.get("_ergaenzt") else "pvog_oe"
    j = jz.get(oid)
    if j and (not emails or not faxes):
        ke, kf = [], []
        for k in (j.get("kontaktperson") or []):
            for e in k.get("erreichbarkeit") or []:
                (ke if e["kanal"]["code"] == "01" else kf if e["kanal"]["code"] == "04" else []).append(e.get("kennung"))
        if not emails and ke: emails = ke; quelle_kanal = "pvog_kontaktperson"
        if not faxes and kf: faxes = kf
    email = next((x for x in map(norm_email, emails) if x), None)
    fax = next((x for x in map(norm_phone, faxes) if x), None)
    tel = next((x for x in map(norm_phone, tels) if x), None)
    def street(a):
        return " ".join(x for x in [a.get("street"), a.get("houseNumber")] if x) if a else None
    web = next((i.get("uri") for i in det.get("internetAddresses", []) if i.get("uri")), None)
    aemter[oid] = {
        "quelle_id": oid, "name": (det.get("title") or t["title"]).strip(),
        "strasse": street(haus), "plz": (haus or {}).get("zip"), "ort": (haus or {}).get("city"),
        "post_postfach": (post or {}).get("postbox"), "post_strasse": street(post) if post and not post.get("postbox") else None,
        "post_plz": (post or {}).get("zip"), "post_ort": (post or {}).get("city"),
        "email": email, "fax": fmt_fax(fax), "telefon": fmt_fax(tel), "website": web,
        "kontaktformular": kontakt[0] if kontakt else None,
        "quelle": quelle or "PVOG Suchdienst (Portalverbund Online-Gateway), Leistung Gewerbeanzeige LeiKa 99050012104000",
        "quelle_url": f"{PVOG_URL}/v5/organisationunits/detail?q={oid}",
        "quelle_kanal": quelle_kanal, "stand": abgerufen[:10],
        "_lat": ((haus or {}).get("geo") or {}).get("latitude"), "_lon": ((haus or {}).get("geo") or {}).get("longitude"),
    }
    return oid

def score(o):
    t = o["title"]; tl = t["title"].lower(); r = t["role"]["code"]
    det = o.get("detail") or {}
    comm = ((det.get("location") or {}).get("communications")) or []
    s = {"01": 30, "02": 20, "03": 10, "11": 15}.get(r, 0)
    if "gewerbe" in tl: s += 8
    if "ordnung" in tl: s += 3
    if any(c["code"] == "01" for c in comm): s += 4
    if any(c["code"] == "04" for c in comm): s += 2
    return s

stats = Counter(); ohne = []
for f in sorted(glob.glob(f"{W}/raw_pvog/*.json")):
    d = json.load(open(f)); ags = ars2ags[d["ars"]]
    orgs = [o for l in d["leistungen"] for o in l["orgs"] if not any(k in o["title"]["title"].lower() for k in EX)]
    sek = []
    for dd in ("raw_pvog_ab", "raw_pvog_um"):
        fn = f"{W}/{dd}/{d['ars']}.json"
        if os.path.exists(fn):
            sek += [o for l in json.load(open(fn))["leistungen"] for o in l["orgs"] if not any(k in o["title"]["title"].lower() for k in EX)]
    ids = {o["title"]["id"] for o in orgs}
    for o in sek:  # Kontaktdaten derselben Stelle aus Gewerbeab-/ummeldung ergänzen
        if o["title"]["id"] in ids and o.get("detail"):
            for m in orgs:
                if m["title"]["id"] == o["title"]["id"] and m.get("detail"):
                    lm = m["detail"].setdefault("location", {}); lo = (o["detail"].get("location") or {})
                    have = {c["code"] for c in lm.get("communications", [])}
                    for c in lo.get("communications", []):
                        if c["code"] in ("01", "04") and c["code"] not in have:
                            lm.setdefault("communications", []).append(c); have.add(c["code"]); m["_ergaenzt"] = True
    if not orgs: orgs = sek
    seen = {}
    for o in orgs:
        oid = o["title"]["id"]
        if oid not in seen or score(o) > score(seen[oid]): seen[oid] = o
    ranked = sorted(seen.values(), key=lambda o: -score(o))
    if not ranked: ohne.append(ags); continue
    multi_bezirk = ags in ("11000000", "02000000")
    for i, o in enumerate(ranked):
        oid = amt_from_pvog(o, d["abgerufen"])
        zust.append([ags, oid, 1 if multi_bezirk else i + 1, None, "pvog", d["abgerufen"][:10]])

# Berlin / Hamburg: Bezirk zuordnen
BEZ = {}
for z in zust:
    if z[0] not in ("11000000", "02000000"): continue
    a = aemter[z[1]]; s = (a["name"] + " " + (a["email"] or "")).lower()
    for b in ["Charlottenburg-Wilmersdorf", "Friedrichshain-Kreuzberg", "Lichtenberg", "Marzahn-Hellersdorf", "Mitte", "Neukölln",
              "Pankow", "Reinickendorf", "Spandau", "Steglitz-Zehlendorf", "Tempelhof-Schöneberg", "Treptow-Köpenick",
              "Altona", "Bergedorf", "Eimsbüttel", "Hamburg-Mitte", "Hamburg-Nord", "Harburg", "Wandsbek"]:
        keys = {b.lower(), b.lower().replace("ö", "oe")}
        short = {"Tempelhof-Schöneberg": "ba-ts", "Friedrichshain-Kreuzberg": "ba-fk", "Steglitz-Zehlendorf": "ba-sz", "Treptow-Köpenick": "ba-tk",
                 "Marzahn-Hellersdorf": "ba-mh", "Mitte": "ba-mitte", "Pankow": "ba-pankow"}.get(b)
        if short: keys.add(short)
        if z[0] == "11000000" and b in ("Hamburg-Mitte", "Hamburg-Nord", "Altona", "Bergedorf", "Eimsbüttel", "Harburg", "Wandsbek"): continue
        if z[0] == "02000000" and b not in ("Hamburg-Mitte", "Hamburg-Nord", "Altona", "Bergedorf", "Eimsbüttel", "Harburg", "Wandsbek"): continue
        if b == "Mitte" and "hamburg" in s: continue
        if any(k in s for k in keys):
            z[3] = b; break

# Gemeindeverwaltung (Meldebehörde, Leistung „Wohnsitz anmelden“) als Ersatz bzw. Alternative
melde = {}
QM = "PVOG Suchdienst, Leistung Wohnsitz anmelden LeiKa 99115005104000 (allgemeine Gemeindeverwaltung, Ersatz)"
for f in glob.glob(f"{W}/raw_pvog_melde/*.json"):
    d = json.load(open(f)); ags = ars2ags[d["ars"]]
    orgs = [o for l in d["leistungen"] for o in l["orgs"] if o.get("detail") and not any(k in o["title"]["title"].lower() for k in EX)]
    def has(o, code): return any(c["code"] == code for c in ((o["detail"].get("location") or {}).get("communications") or []))
    orgs.sort(key=lambda o: -(4 * has(o, "01") + 2 * has(o, "04") + {"01": 3, "02": 2}.get(o["title"]["role"]["code"], 0)))
    if orgs and (has(orgs[0], "01") or has(orgs[0], "04")): melde[ags] = (orgs[0], d["abgerufen"])
prim_ids = defaultdict(set)
for z in zust: prim_ids[z[0]].add(z[1])
for ags, (o, ab) in melde.items():
    if ags in ohne or o["title"]["id"] in prim_ids[ags]: continue
    cur = [aemter[z[1]] for z in zust if z[0] == ags and z[2] == 1]
    if cur and not any(c["email"] for c in cur):
        oid = o["title"]["id"]
        if oid not in aemter: amt_from_pvog(o, ab, QM)
        if aemter[oid]["email"]:
            zust.append([ags, oid, max(z[2] for z in zust if z[0] == ags) + 1, None, "alternative_gemeindeverwaltung", ab[:10]]); stats["alternative_gemeindeverwaltung"] += 1

# Innerhalb eines Bezirks (Berlin/Hamburg) die Gewerbestelle zuerst
grp = defaultdict(list)
for z in zust:
    if z[0] in ("11000000", "02000000"): grp[(z[0], z[3])].append(z)
for zs in grp.values():
    zs.sort(key=lambda z: 0 if "gewerbe" in (aemter[z[1]]["email"] or "") else 1)
    for i, z in enumerate(zs): z[2] = i + 1

# Lücken: über den Gemeindeverband ableiten
by_verband = defaultdict(Counter)
for z in zust:
    if z[2] == 1: by_verband[gem[z[0]]["verband"]][z[1]] += 1
for ags in ohne:
    g = gem[ags]; v = gv["verbaende"].get(g["verband"])
    if v and v["typ"] != 50 and by_verband[g["verband"]]:
        oid, n = by_verband[g["verband"]].most_common(1)[0]
        zust.append([ags, oid, 1, None, "abgeleitet_verband", "2026-12-20"]); stats["abgeleitet"] += 1
    else:
        stats["offen"] += 1

# OSM-Rathäuser als Ersatz für Gemeinden ohne Eintrag
osm = []
for f in glob.glob(f"{W}/osm/th_*.json"):
    try: osm += json.load(open(f))["elements"]
    except Exception: pass
covered = {z[0] for z in zust}
plz_rows = json.load(open(f"{W}/plz_raw.json"))
HANAU_ALT = {"06435014": "06415000"}
plz_by_ags = defaultdict(set)
for p, o, a, n in plz_rows: plz_by_ags[HANAU_ALT.get(a, a)].add(p)
def nm(s): return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", (s or "").lower().replace("ß", "ss")).encode("ascii", "ignore").decode())
osm_idx = defaultdict(list)
for e in osm:
    t = e.get("tags", {})
    osm_idx[(t.get("addr:postcode"), nm(t.get("addr:city")))].append(e)
for ags in ohne:
    if ags in covered: continue
    if ags in melde:
        o, ab = melde[ags]; oid = o["title"]["id"]
        if oid not in aemter: amt_from_pvog(o, ab, QM)
        zust.append([ags, oid, 1, None, "ersatz_gemeindeverwaltung", ab[:10]]); stats["ersatz_gemeindeverwaltung"] += 1
        continue
    g = gem[ags]; v = gv["verbaende"].get(g["verband"])
    traeger = v["name"] if v and v["typ"] != 50 else g["name"]
    sitz = v["sitz"] if v and v["typ"] != 50 else g["name"]
    cand = []
    for p in plz_by_ags.get(ags, set()) | {g["plz"]}:
        cand += osm_idx.get((p, nm(sitz.split(",")[0])), []) + osm_idx.get((p, nm(g["name"].split(",")[0])), [])
    best = None
    for e in cand:
        t = e["tags"]
        if t.get("email") or t.get("contact:email") or t.get("fax") or t.get("contact:fax") or t.get("addr:street"):
            best = e; break
    oid = f"gv:{g['verband']}" if v and v["typ"] != 50 else f"gv:{ags}"
    if oid not in aemter:
        t = (best or {}).get("tags", {})
        aemter[oid] = {
            "quelle_id": oid, "name": (t.get("name") or f"Verwaltung {traeger}").strip(),
            "strasse": " ".join(x for x in [t.get("addr:street"), t.get("addr:housenumber")] if x) or None,
            "plz": t.get("addr:postcode") or g["plz"], "ort": t.get("addr:city") or sitz.split(",")[0],
            "post_postfach": None, "post_strasse": None, "post_plz": None, "post_ort": None,
            "email": norm_email(t.get("email") or t.get("contact:email")),
            "fax": fmt_fax(norm_phone(t.get("fax") or t.get("contact:fax"))),
            "telefon": fmt_fax(norm_phone(t.get("phone") or t.get("contact:phone"))),
            "website": t.get("website") or t.get("contact:website"), "kontaktformular": None,
            "quelle": ("OpenStreetMap (Rathaus, ODbL) + Destatis GV100AD" if best else "Destatis GV100AD (nur Verwaltungssitz, Anschrift fehlt)"),
            "quelle_url": (f"https://www.openstreetmap.org/{best['type']}/{best['id']}" if best else "https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/_inhalt.html"),
            "quelle_kanal": "osm" if best else "keine", "stand": "2026-12-20", "_lat": None, "_lon": None,
        }
    zust.append([ags, oid, 1, None, "ersatz_osm" if best else "ersatz_gemeindeverzeichnis", "2026-12-20"])
    stats["ersatz_osm" if best else "ersatz_ohne"] += 1

used = {z[1] for z in zust}
for oid in [k for k in aemter if k not in used]: del aemter[oid]  # nur Stellen mit Zuständigkeit behalten
for a in aemter.values():
    a["kanal"] = "email" if a["email"] else "fax" if a["fax"] else "post" if (a["strasse"] or a["post_postfach"]) else "unbekannt"

# Träger (Gemeinde bzw. Verband) je Amt ableiten
serves = defaultdict(set)
for z in zust: serves[z[1]].add(z[0])
for oid, a in aemter.items():
    s = serves[oid]
    vs = {gem[x]["verband"] for x in s}
    if len(s) == 1:
        g = gem[next(iter(s))]; a["traeger"] = g["name"]
    elif len(vs) == 1 and gv["verbaende"].get(next(iter(vs)), {}).get("typ", 50) != 50:
        a["traeger"] = gv["verbaende"][next(iter(vs))]["name"]
    else:
        a["traeger"] = None
    a["anzahl_gemeinden"] = len(s)

# PLZ/Ort -> Gemeinde
plz_out = defaultdict(int)
bez = {}
for r in csv.DictReader(open(f"{W}/openplzapi.data/src/de/osm/streets.csv", encoding="utf-8")):
    a = HANAU_ALT.get(r["RegionalKey"], r["RegionalKey"])
    if a not in gem or not r["PostalCode"]: continue
    b = r["Borough"] if a in ("11000000", "02000000") else ""
    plz_out[(r["PostalCode"], r["Locality"], a, b)] += 1
for g in gem.values():  # Gemeinden ohne Straßen in OSM: PLZ des Verwaltungssitzes aus GV100AD
    if not any(k[2] == g["ags"] for k in []) and g["ags"] not in plz_by_ags and g["plz"]:
        plz_out[(g["plz"], g["name"].split(",")[0], g["ags"], "")] += 0

# Schreiben
cols = ["quelle_id", "name", "traeger", "strasse", "plz", "ort", "post_postfach", "post_strasse", "post_plz", "post_ort",
        "email", "fax", "telefon", "website", "kontaktformular", "kanal", "anzahl_gemeinden", "quelle", "quelle_url", "quelle_kanal", "stand"]
with open(f"{OUT}/gewerbeaemter.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(cols)
    for oid in sorted(aemter): w.writerow([aemter[oid].get(c) or "" for c in cols])
with open(f"{OUT}/gemeinden.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["ags", "ars", "name", "land", "kreis", "verband_name", "verband_typ", "einwohner", "plz_verwaltung", "stand"])
    for g in sorted(gem.values(), key=lambda x: x["ags"]):
        v = gv["verbaende"].get(g["verband"])
        w.writerow([g["ags"], g["ars"], g["name"], gv["laender"][g["ags"][:2]], gv["kreise"].get(g["ags"][:5], ""),
                    v["name"] if v and v["typ"] != 50 else "", VTYP.get(v["typ"], "") if v else "", g["einwohner"], g["plz"], STAND_GV])
with open(f"{OUT}/zustaendigkeiten.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["ags", "quelle_id", "rang", "bezirk", "herkunft", "stand"])
    for z in sorted(zust, key=lambda z: (z[0], z[2], z[1])): w.writerow([x if x is not None else "" for x in z])
with open(f"{OUT}/plz_orte.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["plz", "ort", "ags", "bezirk", "strassen"])
    for k in sorted(plz_out): w.writerow([*k, plz_out[k]])

# Abdeckung
prim = {z[0]: aemter[z[1]] for z in zust if z[2] == 1}
cov = Counter(); covl = defaultdict(Counter); einw = Counter(); einw_all = 0
for ags, g in gem.items():
    land = gv["laender"][ags[:2]]; covl[land]["gemeinden"] += 1; einw_all += g["einwohner"]
    a = prim.get(ags)
    if ags in ("11000000", "02000000"):
        cands = [aemter[z[1]] for z in zust if z[0] == ags]
        k = "email" if all(c["email"] for c in cands) else "fax" if all(c["email"] or c["fax"] for c in cands) else "post"
        a = {"kanal": k, "email": k == "email", "fax": True, "strasse": True}
    if not a: cov["ohne_amt"] += 1; covl[land]["ohne_amt"] += 1; continue
    cov["mit_amt"] += 1; covl[land]["mit_amt"] += 1
    for c in ("email", "fax"):
        if a.get(c): cov[c] += 1; covl[land][c] += 1; einw[c] += g["einwohner"]
    if a.get("strasse") or a.get("post_postfach"): cov["post"] += 1; covl[land]["post"] += 1
    cov["kanal_" + a["kanal"]] += 1; covl[land]["kanal_" + a["kanal"]] += 1; einw["kanal_" + a["kanal"]] += g["einwohner"]
rep = {"gemeinden": len(gem), "aemter": len(aemter), "abdeckung": dict(cov), "einwohner_gesamt": einw_all, "einwohner": dict(einw),
       "laender": {k: dict(v) for k, v in covl.items()}, "luecken": dict(stats), "plz_orte": len(plz_out),
       "plz": len({k[0] for k in plz_out}), "zustaendigkeiten": len(zust)}
json.dump(rep, open(f"{OUT}/abdeckung.json", "w"), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in rep.items() if k != "laender"}, ensure_ascii=False, indent=1))
