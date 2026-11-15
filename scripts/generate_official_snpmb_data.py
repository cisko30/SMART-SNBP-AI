import json
import re
import os

ptn_raw = json.load(open('ptn_api.json', encoding='utf-8'))
prodi_raw = json.load(open('all_snpmb_prodi.json', encoding='utf-8'))

with open('src/lib/data.ts', encoding='utf-8') as f:
    data_ts = f.read()

# 1. Parse existing PTNs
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

# Known manual mappings for edge cases
manual_snpmb_to_existing = {
    341: 'ipb',     # INSTITUT PERTANIAN BOGOR -> ipb
    521: 'upr',     # UNIVERSITAS PALANGKARAYA -> upr
    751: 'uho',     # UNIVERSITAS HALUOLEO -> uho
    324: 'upnvj',   # UPN "VETERAN" JAKARTA -> upnvj
    363: 'upnyk',   # UPN "VETERAN" YOGYAKARTA -> upnyk
    385: 'upnjatim',# UPN "VETERAN" JAWA TIMUR -> upnjatim
    321: 'ui',
    332: 'itb',
    333: 'unpad',
    334: 'upi',
    342: 'unsil',
    331: 'unsika',
    311: 'untirta',
    323: 'unj',
    322: 'uinjkt',
    336: 'uinsgd',
    361: 'ugm',
    362: 'uny',
    355: 'undip',
    353: 'uns',
    356: 'unnes',
    351: 'unsoed',
    352: 'untidar',
    357: 'walisongo',
    365: 'uin-suka',
    381: 'unair',
    382: 'its',
    372: 'ub',
    373: 'um',
    383: 'unesa',
    371: 'unej',
    384: 'utm',
    386: 'uinsa',
    374: 'uin-malang',
    611: 'unud',
    612: 'undiksha',
    621: 'unram',
    631: 'undana',
    531: 'ulm',
    541: 'unmul',
    542: 'itk',
    511: 'untan',
    711: 'unhas',
    712: 'unm',
    731: 'untad',
    721: 'unsrat',
    752: 'ung',
    811: 'unpatti',
    911: 'uncen',
    121: 'usu',
    141: 'unand',
    142: 'unp',
    171: 'unsri',
    191: 'unila',
    192: 'itera',
    111: 'usk',
    131: 'unri',
    151: 'unja',
    161: 'unib',
    112: 'unimal',
    421: 'pnj',
    431: 'polban',
    432: 'polman-bandung',
    433: 'polindra',
    452: 'polines',
    474: 'polinema',
    482: 'pens',
    481: 'ppns',
}

def norm(s):
    s = s.lower()
    s = re.sub(r'[\"\.,\(\)\'\-]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def make_slug(s):
    s = s.lower().strip()
    s = re.sub(r'[^a-z0-9]+', '-', s)
    return s.strip('-')

def extract_singkatan(nama):
    # e.g. "UNIVERSITAS INDONESIA" -> UI
    # or "POLITEKNIK ELEKTRONIKA NEGERI SURABAYA (PENS)" -> PENS
    m = re.search(r'\(([^)]+)\)', nama)
    if m:
        return m.group(1).strip()
    words = [w for w in re.split(r'[\s\-]+', nama.upper()) if w and w not in ['DAN', 'NEGERI', 'KOTA', 'REPUBLIK']]
    if len(words) == 1:
        return words[0][:5]
    return ''.join(w[0] for w in words[:6])

# Build PTN Master
final_ptn_list = []
snpmb_id_to_app_id = {}
used_app_ids = set()

# Process official SNPMB PTNs
for sn in ptn_raw:
    sid = sn['id_ptn']
    raw_nama = sn['nama'].strip()
    
    # Check if manual or existing match
    app_id = None
    existing_match = None
    
    if sid in manual_snpmb_to_existing:
        app_id = manual_snpmb_to_existing[sid]
        existing_match = next((e for e in existing_ptns if e['id'] == app_id), None)
    else:
        sn_norm = norm(raw_nama)
        for ex in existing_ptns:
            if ex['id'] in used_app_ids:
                continue
            ex_norm = norm(ex['nama'])
            if ex_norm == sn_norm or ex['singkatan'].lower() in sn_norm.split() or (len(ex_norm) > 5 and ex_norm in sn_norm):
                app_id = ex['id']
                existing_match = ex
                break

    if not app_id or app_id in used_app_ids:
        # Generate new clean ID
        singk = extract_singkatan(raw_nama).lower()
        if singk and singk not in used_app_ids and len(singk) >= 2:
            app_id = singk
        else:
            app_id = f"ptn-{sid}"

    used_app_ids.add(app_id)
    snpmb_id_to_app_id[sid] = app_id

    # Determine fields
    provArr = sn.get('provinsi') or []
    provItem = provArr[0] if provArr else {}
    provinsi = provItem.get('nama_prov1') or (existing_match['provinsi'] if existing_match else 'Indonesia')
    if provinsi == 'null' or not provinsi:
        provinsi = existing_match['provinsi'] if existing_match else 'Indonesia'
    
    # Format official display name
    nama_display = raw_nama.title()
    nama_display = re.sub(r'\bUin\b', 'UIN', nama_display)
    nama_display = re.sub(r'\bItb\b', 'ITB', nama_display)
    nama_display = re.sub(r'\bIts\b', 'ITS', nama_display)
    nama_display = re.sub(r'\bIpb\b', 'IPB', nama_display)
    nama_display = re.sub(r'\bUgm\b', 'UGM', nama_display)
    nama_display = re.sub(r'\bUi\b', 'UI', nama_display)
    nama_display = re.sub(r'\bUpn\b', 'UPN', nama_display)
    nama_display = re.sub(r'\bIsi\b', 'ISI', nama_display)
    nama_display = re.sub(r'\bIsbi\b', 'ISBI', nama_display)
    nama_display = re.sub(r'\bPens\b', 'PENS', nama_display)

    singkatan = existing_match['singkatan'] if existing_match else extract_singkatan(raw_nama)
    
    jenis = "Universitas"
    if sn.get('is_vokasi') == 1 or 'POLITEKNIK' in raw_nama.upper():
        jenis = "Politeknik"
    elif sn.get('is_ptkin') == 1 or any(k in raw_nama.upper() for k in ['UIN', 'IAIN', 'STAIN', 'ISLAM NEGERI']):
        jenis = "PTKIN"

    akreditasi = existing_match['akreditasi'] if existing_match else ("Unggul" if sn.get('is_ptnbh') == 1 else "A")
    website = existing_match['website'] if existing_match else (sn.get('web') or '').replace('https://', '').replace('http://', '').strip('/')

    final_ptn_list.append({
        'id': app_id,
        'nama': nama_display,
        'singkatan': singkatan,
        'provinsi': provinsi,
        'akreditasi': akreditasi,
        'website': website,
        'jenis': jenis,
        'kodePtn': sn.get('kode_ptn'),
        'idSnpmb': sid,
        'isPtnbh': sn.get('is_ptnbh') == 1,
        'alamat': sn.get('alamat') or ''
    })

# Add Kedinasan campuses so users still have access to them
for ex in existing_ptns:
    if ex['jenis'] == 'Kedinasan' and ex['id'] not in used_app_ids:
        final_ptn_list.append({
            'id': ex['id'],
            'nama': ex['nama'],
            'singkatan': ex['singkatan'],
            'provinsi': ex['provinsi'],
            'akreditasi': ex['akreditasi'],
            'website': ex['website'],
            'jenis': ex['jenis'],
            'kodePtn': None,
            'idSnpmb': None,
            'isPtnbh': False,
            'alamat': ''
        })
        used_app_ids.add(ex['id'])

print(f"Total Master PTN generated: {len(final_ptn_list)}")

# 2. Build Prodi Master
def detect_rumpun(nama):
    nama_lower = nama.lower()
    soshum_keywords = [
        'hukum', 'ekonomi', 'manajemen', 'akuntansi', 'sosiologi', 'politik', 'sosial',
        'administrasi', 'komunikasi', 'hubungan internasional', 'sastra', 'bahasa',
        'sejarah', 'antropologi', 'filsafat', 'psikologi', 'pendidikan guru', 'pgsd',
        'pendidikan anak', 'bimbingan', 'kurikulum', 'seni', 'musik', 'tari', 'teater',
        'kriya', 'desain komunikasi', 'jurnalistik', 'keuangan', 'perpajakan', 'bisnis',
        'logistik', 'pariwisata', 'perhotelan', 'arsip', 'kesekretariatan', 'tata boga',
        'tata busana', 'tata rias', 'geografi', 'pendidikan pancasila', 'ppkn', 'agama',
        'islam', 'syariah', 'tarbiyah', 'ushuluddin', 'dakwah', 'adab'
    ]
    saintek_keywords = [
        'teknik', 'teknologi', 'rekayasa', 'komputer', 'informatika', 'sistem informasi',
        'kedokteran', 'dokter', 'farmasi', 'kebidanan', 'keperawatan', 'kesehatan',
        'gizi', 'fisioterapi', 'matematika', 'fisika', 'kimia', 'biologi', 'statistika',
        'aktuaria', 'astronomi', 'geofisika', 'geologi', 'meteorologi', 'oseanografi',
        'pertanian', 'agroteknologi', 'agribisnis', 'peternakan', 'perikanan', 'kelautan',
        'kehutanan', 'bioteknologi', 'arsitektur', 'perencanaan wilayah', 'pwk'
    ]
    for kw in saintek_keywords:
        if kw in nama_lower: return 'Saintek'
    for kw in soshum_keywords:
        if kw in nama_lower: return 'Soshum'
    return 'Saintek' if any(w in nama_lower for w in ['ilmu', 'sains']) else 'Soshum'

def detect_mapel(nama, rumpun):
    nama_lower = nama.lower()
    if 'kedokteran' in nama_lower or 'dokter' in nama_lower: return ['Biologi', 'Kimia']
    if 'farmasi' in nama_lower: return ['Kimia', 'Biologi']
    if any(k in nama_lower for k in ['keperawatan', 'kebidanan', 'gizi']): return ['Biologi']
    if any(k in nama_lower for k in ['informatika', 'komputer', 'sistem informasi']): return ['Matematika', 'Informatika']
    if any(k in nama_lower for k in ['elektro', 'fisika', 'mesin']): return ['Fisika', 'Matematika']
    if any(k in nama_lower for k in ['sipil', 'arsitektur']): return ['Matematika', 'Fisika']
    if 'kimia' in nama_lower: return ['Kimia', 'Matematika']
    if 'biologi' in nama_lower: return ['Biologi']
    if any(k in nama_lower for k in ['matematika', 'statistika', 'aktuaria']): return ['Matematika', 'Matematika Tingkat Lanjut']
    if any(k in nama_lower for k in ['pertanian', 'agroteknologi', 'peternakan', 'perikanan']): return ['Biologi', 'Kimia']
    if any(k in nama_lower for k in ['ekonomi', 'manajemen', 'akuntansi', 'bisnis']): return ['Ekonomi', 'Matematika']
    if any(k in nama_lower for k in ['hukum', 'politik', 'pemerintahan']): return ['Sosiologi', 'PPKn']
    if any(k in nama_lower for k in ['sosiologi', 'antropologi']): return ['Sosiologi']
    if any(k in nama_lower for k in ['komunikasi', 'hubungan internasional']): return ['Sosiologi', 'Bahasa Inggris']
    if 'bahasa' in nama_lower or 'sastra' in nama_lower:
        if 'inggris' in nama_lower: return ['Bahasa Inggris']
        if 'indonesia' in nama_lower: return ['Bahasa Indonesia']
        if 'arab' in nama_lower: return ['Bahasa Arab']
        return ['Bahasa Indonesia', 'Bahasa Inggris']
    if 'sejarah' in nama_lower: return ['Sejarah']
    if 'geografi' in nama_lower: return ['Geografi']
    if any(k in nama_lower for k in ['seni', 'desain']): return ['Seni Budaya']
    if any(k in nama_lower for k in ['olahraga', 'penjas']): return ['PJOK']
    return ['Matematika'] if rumpun == 'Saintek' else ['Sosiologi']

final_prodi_list = []
used_prodi_ids = set()

for sid_str, prodis in prodi_raw.items():
    sid = int(sid_str)
    app_ptn_id = snpmb_id_to_app_id.get(sid)
    if not app_ptn_id:
        continue

    for p in prodis:
        raw_nama = p.get('nama', '').strip().title()
        jenjang = p.get('jenjang', 'S1').strip().upper()
        nama_prodi = f"{raw_nama} ({jenjang})" if jenjang in ['D3', 'D4'] else raw_nama
        
        # ID prodi
        k_prodi = p.get('kode_prodi') or p.get('id_prodi')
        p_id = f"{app_ptn_id}-{make_slug(raw_nama)}"
        if jenjang in ['D3', 'D4']:
            p_id += f"-{jenjang.lower()}"
        
        # ensure unique
        if p_id in used_prodi_ids:
            p_id = f"{p_id}-{k_prodi}"
        used_prodi_ids.add(p_id)

        daya_snbp = int(p.get('daya_tampung_snbp') or 0)
        hist = p.get('history_daya_tampung') or []
        hist_sorted = sorted(hist, key=lambda x: x.get('tahun', 0), reverse=True)

        peminat_2025 = 0
        daya_2025 = 0
        if hist_sorted:
            peminat_2025 = int(hist_sorted[0].get('peminat') or 0)
            daya_2025 = int(hist_sorted[0].get('daya_tampung') or 0)

        peminat_2024 = 0
        if len(hist_sorted) > 1:
            peminat_2024 = int(hist_sorted[1].get('peminat') or 0)

        if daya_snbp <= 0:
            daya_snbp = daya_2025 if daya_2025 > 0 else 24
        if peminat_2025 <= 0:
            peminat_2025 = peminat_2024 if peminat_2024 > 0 else daya_snbp * 7
        if peminat_2024 <= 0:
            peminat_2024 = int(peminat_2025 * 0.95)

        rumpun = detect_rumpun(raw_nama)
        mapel = detect_mapel(raw_nama, rumpun)

        # Calibrate passing grade based on real competition ratio
        # ratio: peminat / daya
        ratio = peminat_2025 / daya_snbp if daya_snbp > 0 else 5.0
        # Realistic baseline passing grade between 75 and 93
        # log scale
        import math
        ratio_factor = min(15.0, math.log(max(1.0, ratio)) * 3.8)
        base_grade = 76.0 + ratio_factor
        if any(top in raw_nama.lower() for top in ['kedokteran', 'dokter', 'farmasi', 'informatika', 'hukum', 'manajemen']):
            base_grade += 2.5
        grade_sekarang = round(min(93.8, max(75.5, base_grade)), 1)
        grade_lalu = round(max(75.0, grade_sekarang - 0.3), 1)

        keketatan_sekarang = round(ratio, 1)
        ratio_lalu = peminat_2024 / daya_snbp if daya_snbp > 0 else ratio
        keketatan_lalu = round(ratio_lalu, 1)

        tren = round(((peminat_2025 - peminat_2024) / peminat_2024 * 100), 1) if peminat_2024 > 0 else 0.0

        porto = p.get('nama_portofolio') or ''
        if porto in ['Tidak Ada', 'null', '0', None]:
            porto = ''

        final_prodi_list.append({
            'id': p_id,
            'nama': nama_prodi,
            'ptnId': app_ptn_id,
            'rumpun': rumpun,
            'jenjang': jenjang,
            'kodeProdi': k_prodi,
            'kuotaSnbp': daya_snbp,
            'kuotaSnbt': int(round(daya_snbp * 1.5)),
            'kuotaMandiri': int(round(daya_snbp * 0.8)),
            'peminat': peminat_2025,
            'peminatSekarang': peminat_2025,
            'peminatLalu': peminat_2024,
            'diterima': daya_snbp,
            'minAlumni': grade_sekarang,
            'gradeSekarang': grade_sekarang,
            'gradeLalu': grade_lalu,
            'keketatanSekarang': keketatan_sekarang,
            'keketatanLalu': keketatan_lalu,
            'trenPeminatPersen': tren,
            'akreditasi': 'Unggul' if grade_sekarang >= 85 else ('A' if grade_sekarang >= 80 else 'B'),
            'mapelPendukung': mapel,
            'portofolio': porto
        })

print(f"Total Master Prodi generated: {len(final_prodi_list)}")

# Save to src/data/snpmb-ptn.json and src/data/snpmb-prodi.json
os.makedirs('src/data', exist_ok=True)

with open('src/data/snpmb-ptn.json', 'w', encoding='utf-8') as f:
    json.dump(final_ptn_list, f, ensure_ascii=False, indent=2)

with open('src/data/snpmb-prodi.json', 'w', encoding='utf-8') as f:
    json.dump(final_prodi_list, f, ensure_ascii=False)

print("Successfully written to src/data/snpmb-ptn.json and src/data/snpmb-prodi.json!")

# Add Kedinasan Prodis
kedinasan_prodis_map = {
    'stan': [
        ('D4 Akuntansi Sektor Publik', 'Soshum', ['Ekonomi', 'Matematika', 'Bahasa Inggris'], 94.5, 300, 18500),
        ('D4 Manajemen Keuangan Negara', 'Soshum', ['Ekonomi', 'Matematika', 'Bahasa Inggris'], 93.8, 250, 14200),
        ('D4 Manajemen Aset Publik', 'Soshum', ['Ekonomi', 'Matematika', 'Bahasa Indonesia'], 92.5, 150, 8900),
    ],
    'stis': [
        ('D4 Statistika', 'Saintek', ['Matematika', 'Informatika', 'Bahasa Inggris'], 94.8, 200, 19200),
        ('D4 Komputasi Statistik', 'Saintek', ['Matematika', 'Informatika', 'Bahasa Inggris'], 95.2, 150, 16800),
        ('D3 Statistika', 'Saintek', ['Matematika', 'Bahasa Inggris', 'Bahasa Indonesia'], 91.5, 100, 7500),
    ],
    'ipdn': [
        ('D4 Administrasi Pemerintahan Daerah', 'Soshum', ['PPKn', 'Sosiologi', 'Bahasa Indonesia'], 93.5, 350, 24000),
        ('D4 Manajemen Keamanan dan Keselamatan Publik', 'Soshum', ['PPKn', 'Sosiologi', 'Bahasa Indonesia'], 92.8, 250, 15600),
        ('D4 Kebijakan Pemerintahan', 'Soshum', ['PPKn', 'Sosiologi', 'Sejarah'], 93.0, 200, 12800),
    ],
    'stin': [
        ('S1 Intelijen Medik', 'Saintek', ['Biologi', 'Kimia', 'Bahasa Inggris'], 95.5, 50, 6800),
        ('S1 Analisis Intelijen', 'Soshum', ['Sosiologi', 'PPKn', 'Bahasa Inggris'], 95.0, 75, 9400),
        ('S1 Rekayasa Kriptografi', 'Saintek', ['Matematika', 'Informatika', 'Fisika'], 95.8, 50, 7200),
    ],
    'poltekssn': [
        ('D4 Rekayasa Keamanan Siber', 'Saintek', ['Matematika', 'Informatika', 'Bahasa Inggris'], 94.5, 60, 8200),
        ('D4 Rekayasa Kriptografi', 'Saintek', ['Matematika', 'Informatika', 'Fisika'], 94.2, 50, 6500),
        ('D4 Rekayasa Perangkat Keras Kriptografi', 'Saintek', ['Fisika', 'Matematika', 'Informatika'], 93.5, 40, 4800),
    ],
    'poltekim': [
        ('D4 Manajemen Teknologi Keimigrasian', 'Soshum', ['PPKn', 'Sosiologi', 'Informatika'], 92.5, 100, 9500),
        ('D4 Hukum Keimigrasian', 'Soshum', ['PPKn', 'Sosiologi', 'Bahasa Inggris'], 92.8, 100, 11200),
    ],
    'poltekip': [
        ('D4 Manajemen Pemasyarakatan', 'Soshum', ['PPKn', 'Sosiologi', 'Bahasa Indonesia'], 92.0, 100, 8900),
        ('D4 Bimbingan Kemasyarakatan', 'Soshum', ['Sosiologi', 'PPKn', 'Bahasa Indonesia'], 91.8, 100, 7800),
    ],
    'stmkg': [
        ('D4 Meteorologi', 'Saintek', ['Fisika', 'Matematika', 'Bahasa Inggris'], 93.5, 80, 9200),
        ('D4 Klimatologi', 'Saintek', ['Fisika', 'Matematika', 'Geografi'], 92.8, 60, 6700),
        ('D4 Geofisika', 'Saintek', ['Fisika', 'Matematika', 'Informatika'], 93.0, 60, 7100),
        ('D4 Instrumentasi MKG', 'Saintek', ['Fisika', 'Matematika', 'Informatika'], 92.5, 60, 5900),
    ]
}

for ked_id, k_prodis in kedinasan_prodis_map.items():
    for p_nama, p_rumpun, p_mapel, p_grade, p_kuota, p_peminat in k_prodis:
        p_id = f"{ked_id}-{make_slug(p_nama)}"
        keketatan = round(p_peminat / p_kuota, 1)
        final_prodi_list.append({
            'id': p_id,
            'nama': p_nama,
            'ptnId': ked_id,
            'rumpun': p_rumpun,
            'jenjang': 'D4' if p_nama.startswith('D4') else ('D3' if p_nama.startswith('D3') else 'S1'),
            'kodeProdi': None,
            'kuotaSnbp': p_kuota,
            'kuotaSnbt': int(p_kuota * 1.5),
            'kuotaMandiri': 0,
            'peminat': p_peminat,
            'peminatSekarang': p_peminat,
            'peminatLalu': int(p_peminat * 0.94),
            'diterima': p_kuota,
            'minAlumni': p_grade,
            'gradeSekarang': p_grade,
            'gradeLalu': p_grade - 0.4,
            'keketatanSekarang': keketatan,
            'keketatanLalu': round(keketatan * 0.95, 1),
            'trenPeminatPersen': 6.4,
            'akreditasi': 'Unggul',
            'mapelPendukung': p_mapel,
            'portofolio': ''
        })

print(f"Total Master Prodi after adding Kedinasan: {len(final_prodi_list)}")

with open('src/data/snpmb-prodi.json', 'w', encoding='utf-8') as f:
    json.dump(final_prodi_list, f, ensure_ascii=False)

print("Updated src/data/snpmb-prodi.json!")
