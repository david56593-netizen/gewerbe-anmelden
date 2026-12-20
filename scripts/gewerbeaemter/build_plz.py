import csv, json, sys
from collections import defaultdict
cnt = defaultdict(int)
with open(sys.argv[1], encoding='utf-8') as f:
    for r in csv.DictReader(f):
        if r['PostalCode'] and r['RegionalKey']:
            cnt[(r['PostalCode'], r['Locality'], r['RegionalKey'])] += 1
gv = json.load(open(sys.argv[2]))
ags_ok = {g['ags'] for g in gv['gemeinden']}
rows = [(p, o, a, n) for (p, o, a), n in cnt.items()]
bad = [r for r in rows if r[2] not in ags_ok]
print('pairs', len(rows), 'plz', len({r[0] for r in rows}), 'ags', len({r[2] for r in rows}), 'ags not in GV', len({r[2] for r in bad}))
print('GV ags without plz', len(ags_ok - {r[2] for r in rows}))
json.dump(rows, open(sys.argv[3], 'w'), ensure_ascii=False)
