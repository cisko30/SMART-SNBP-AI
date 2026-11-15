import json
import re

# Load raw official data from SNPMB
ptn_raw = json.load(open('ptn_api.json', encoding='utf-8'))
prodi_raw = json.load(open('all_snpmb_prodi.json', encoding='utf-8'))

print(f"Total PTN dari SNPMB: {len(ptn_raw)}")
total_prodi = sum(len(v) for v in prodi_raw.values())
print(f"Total Prodi dari SNPMB: {total_prodi}")

# Let's inspect prodi fields
sample_prodi = None
for plist in prodi_raw.values():
    if plist:
        sample_prodi = plist[0]
        break

print("Sample Prodi fields:")
for k, v in sample_prodi.items():
    if k != 'history_daya_tampung':
        print(f"  {k}: {v}")
    else:
        print(f"  history_daya_tampung: {len(v)} years recorded -> {v}")

with open('src/lib/data.ts', encoding='utf-8') as f:
    text = f.read()

ptn_matches = re.findall(r'\{\s*id:\s*"([^"]+)",\s*nama:\s*"([^"]+)"', text)
print(f"Current PTNs in data.ts: {len(ptn_matches)}")

# Check matching between data.ts PTNs and SNPMB PTNs
snpmb_names = {p['nama'].lower(): p for p in ptn_raw}
matched = 0
for pid, name in ptn_matches:
    clean_name = name.lower()
    found = False
    for sname in snpmb_names:
        if clean_name in sname or sname in clean_name or pid in sname:
            found = True
            break
    if found:
        matched += 1

print(f"Matched {matched} of {len(ptn_matches)} existing PTNs with SNPMB official records!")
