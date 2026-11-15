import json
import re

ptn_raw = json.load(open('ptn_api.json', encoding='utf-8'))
prodi_raw = json.load(open('all_snpmb_prodi.json', encoding='utf-8'))

with open('src/lib/data.ts', encoding='utf-8') as f:
    data_ts = f.read()

# Extract existing PTNs from data.ts
existing_ptns = []
for m in re.finditer(r'\{\s*id:\s*"([^"]+)",\s*nama:\s*"([^"]+)",\s*singkatan:\s*"([^"]+)",\s*provinsi:\s*"([^"]+)",\s*akreditasi:\s*"([^"]+)",\s*website:\s*"([^"]+)",\s*jenis:\s*"([^"]+)"\s*\}', data_ts):
    existing_ptns.append({
        'id': m.group(1),
        'nama': m.group(2),
        'singkatan': m.group(3),
        'provinsi': m.group(4),
        'akreditasi': m.group(5),
        'website': m.group(6),
        'jenis': m.group(7)
    })

print(f"Loaded {len(existing_ptns)} existing PTNs from data.ts")

# Helper to normalize names
def norm(s):
    s = s.lower()
    s = re.sub(r'[\"\.,\(\)\'\-]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

# Map existing PTNs to SNPMB
mapping = {} # id_ptn -> existing_ptn
used_ids = set()

for sn in ptn_raw:
    sid = sn['id_ptn']
    sn_norm = norm(sn['nama'])
    matched = None
    
    # 1. Direct match on normalized name or singkatan
    for ex in existing_ptns:
        if ex['id'] in used_ids:
            continue
        ex_norm = norm(ex['nama'])
        if ex_norm == sn_norm or ex['singkatan'].lower() in sn_norm.split() or sn_norm == norm(ex['singkatan']):
            matched = ex
            break
            
    # 2. Substring match
    if not matched:
        for ex in existing_ptns:
            if ex['id'] in used_ids:
                continue
            ex_norm = norm(ex['nama'])
            if (len(ex_norm) > 5 and ex_norm in sn_norm) or (len(sn_norm) > 5 and sn_norm in ex_norm):
                matched = ex
                break

    if matched:
        mapping[sid] = matched
        used_ids.add(matched['id'])

print(f"Mapped {len(mapping)} official SNPMB PTNs directly to existing PTN IDs!")

unmapped_snpmb = [p for p in ptn_raw if p['id_ptn'] not in mapping]
print(f"Remaining {len(unmapped_snpmb)} official PTNs to be added with clean IDs.")
for p in unmapped_snpmb[:5]:
    print(f"  [{p['id_ptn']}] {p['nama']}")

unmapped_existing = [ex for ex in existing_ptns if ex['id'] not in used_ids]
print(f"Unmapped existing in data.ts ({len(unmapped_existing)}):")
for ex in unmapped_existing:
    print(f"  {ex['id']}: {ex['nama']} ({ex['jenis']})")
