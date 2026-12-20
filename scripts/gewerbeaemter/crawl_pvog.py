"""Fragt im PVOG-Suchdienst je Gemeinde (ARS) die für die Gewerbeanzeige (LeiKa 99050012104000)
zuständigen Organisationseinheiten ab und speichert die Rohantworten (resumable)."""
import json, os, sys, time, threading
from concurrent.futures import ThreadPoolExecutor
import requests

B = "https://pvog.fitko.net/suchdienst/api"
LEIKA = os.environ.get("LEIKA", "99050012104000")
H = {"Accept": "application/json", "User-Agent": "gewerbe-anmelden-verzeichnis/0.1 (Behoerdenverzeichnis)"}
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
s = requests.Session(); s.headers.update(H)
lock = threading.Lock()

def get(path, params, tries=5):
    for i in range(tries):
        try:
            r = s.get(B + path, params=params, timeout=40)
            if r.status_code == 200: return r.json()
            if r.status_code == 404: return None
            if r.status_code == 429:
                time.sleep(int(r.headers.get("RateLimit-Reset", "10")) + 1); continue
            time.sleep(2 * (i + 1))
        except Exception:
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"failed {path} {params}")

oe_cache = {}
def oe_detail(oeid, ars, lbid):
    # Kontaktdaten können je Leistung variieren; daher Schlüssel (oe, lb)
    key = (oeid, lbid)
    with lock:
        if key in oe_cache: return oe_cache[key]
    d = get("/v5/organisationunits/detail", {"q": oeid, "ars": ars, "lbId": lbid})
    with lock: oe_cache[key] = d
    return d

def work(g):
    ars = g["ars"]
    fn = os.path.join(OUT, ars + ".json")
    if os.path.exists(fn): return
    sd = get("/v3/servicedescriptions/leikaid", {"leikaIds": LEIKA, "ars": ars, "withOrgIds": "true", "size": 20})
    res = {"ars": ars, "abgerufen": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "leistungen": []}
    for c in (sd or {}).get("content", []):
        lb = {"id": c["id"], "name": c.get("name"), "ars": c.get("ars"), "leikakeys": c.get("leikakeys"),
              "lastUpdate": c.get("lastUpdate"), "sourcePortals": c.get("sourcePortals"), "orgs": []}
        titles = get("/v2/organisationunits/titles", {"ars": ars, "lbId": c["id"]}) or []
        for t in titles:
            o = {"title": t}
            tl = (t.get("title") or "").lower()
            if "kammer" not in tl:
                o["detail"] = oe_detail(t["id"], ars, c["id"])
            lb["orgs"].append(o)
        res["leistungen"].append(lb)
    with open(fn + ".tmp", "w") as f: json.dump(res, f, ensure_ascii=False)
    os.replace(fn + ".tmp", fn)

gv = json.load(open(sys.argv[1]))
todo = [g for g in gv["gemeinden"] if g["typ"] not in (65, 66)]
if len(sys.argv) > 3: todo = todo[: int(sys.argv[3])]
n = 0; t0 = time.time()
with ThreadPoolExecutor(int(os.environ.get("CONC", "4"))) as ex:
    for _ in ex.map(work, todo):
        n += 1
        if n % 200 == 0: print(n, len(todo), f"{time.time()-t0:.0f}s", flush=True)
print("fertig", n)
