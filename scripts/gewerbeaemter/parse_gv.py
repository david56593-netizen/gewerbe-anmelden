import json, sys
src = sys.argv[1]
ver, gem, kreise, laender = {}, [], {}, {}
for line in open(src, encoding='utf-8'):
    line = line.rstrip('\r\n')
    st = line[0:2]
    if st == '10': laender[line[10:12]] = line[22:72].strip()
    elif st == '40': kreise[line[10:15]] = line[22:72].strip()
    elif st == '50':
        ver[line[10:15] + line[18:22]] = {"name": line[22:72].strip(), "sitz": line[72:122].strip(), "typ": int(line[122:124] or 0)}
    elif st == '60':
        ags = line[10:18]; vb = line[18:22]
        typ = int(line[122:124].strip() or 0)
        gem.append({"ags": ags, "ars": ags[:5] + vb + ags[5:], "verband": ags[:5] + vb, "name": line[22:72].strip(),
                    "typ": typ, "einwohner": int(line[139:150].strip() or 0), "plz": line[165:170].strip(),
                    "plz_eindeutig": line[170:175].strip() == ''})
out = {"stand": src[-12:-4], "laender": laender, "kreise": kreise, "verbaende": ver, "gemeinden": gem}
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False)
from collections import Counter
print(len(gem), Counter(g['typ'] for g in gem), Counter(v['typ'] for v in ver.values()))
