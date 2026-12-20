import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
import requests
B = "https://pvog.fitko.net/suchdienst/api"
s = requests.Session(); s.headers.update({"Accept": "application/json", "User-Agent": "gewerbe-anmelden-verzeichnis/0.1 (Behoerdenverzeichnis)"})
OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
def work(oe):
    fn = os.path.join(OUT, oe.replace("/", "_") + ".json")
    if os.path.exists(fn): return
    for i in range(5):
        try:
            r = s.get(f"{B}/v1/organisationunits/{oe}/jzufi-2-3", timeout=40)
            if r.status_code in (200, 404):
                json.dump(r.json() if r.status_code == 200 else None, open(fn, "w"), ensure_ascii=False); return
        except Exception: pass
        time.sleep(3 * (i + 1))
ids = json.load(open(sys.argv[1]))
with ThreadPoolExecutor(4) as ex: list(ex.map(work, ids))
print("fertig", len(ids))
