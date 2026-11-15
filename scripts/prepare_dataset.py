import json
import gzip

ptn_raw = json.load(open('ptn_api.json', encoding='utf-8'))
prodi_raw = json.load(open('all_snpmb_prodi.json', encoding='utf-8'))

# Determine rumpun (Saintek vs Soshum) based on common keywords
def detect_rumpun(nama, jenjang):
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
    # Special exceptions: Psikologi in some PTN is Saintek (e.g. UNPAD, UNDIP), but broadly:
    saintek_keywords = [
        'teknik', 'teknologi', 'rekayasa', 'komputer', 'informatika', 'sistem informasi',
        'kedokteran', 'dokter', 'farmasi', 'kebidanan', 'keperawatan', 'kesehatan',
        'gizi', 'fisioterapi', 'matematika', 'fisika', 'kimia', 'biologi', 'statistika',
        'aktuaria', 'astronomi', 'geofisika', 'geologi', 'meteorologi', 'oseanografi',
        'pertanian', 'agroteknologi', 'agribisnis', 'peternakan', 'perikanan', 'kelautan',
        'kehutanan', 'bioteknologi', 'arsitektur', 'perencanaan wilayah', 'pwk'
    ]
    for kw in saintek_keywords:
        if kw in nama_lower:
            return 'Saintek'
    for kw in soshum_keywords:
        if kw in nama_lower:
            return 'Soshum'
    return 'Saintek' if any(w in nama_lower for w in ['ilmu', 'sains']) else 'Soshum'

def detect_mapel(nama, rumpun):
    nama_lower = nama.lower()
    if 'kedokteran' in nama_lower or 'dokter' in nama_lower:
        return ['Biologi', 'Kimia']
    if 'farmasi' in nama_lower:
        return ['Kimia', 'Biologi']
    if 'keperawatan' in nama_lower or 'kebidanan' in nama_lower or 'gizi' in nama_lower:
        return ['Biologi']
    if 'informatika' in nama_lower or 'komputer' in nama_lower or 'sistem informasi' in nama_lower:
        return ['Matematika', 'Informatika']
    if 'elektro' in nama_lower or 'fisika' in nama_lower or 'mesin' in nama_lower:
        return ['Fisika', 'Matematika']
    if 'sipil' in nama_lower or 'arsitektur' in nama_lower:
        return ['Matematika', 'Fisika']
    if 'kimia' in nama_lower:
        return ['Kimia', 'Matematika']
    if 'biologi' in nama_lower:
        return ['Biologi']
    if 'matematika' in nama_lower or 'statistika' in nama_lower or 'aktuaria' in nama_lower:
        return ['Matematika', 'Matematika Tingkat Lanjut']
    if 'pertanian' in nama_lower or 'agroteknologi' in nama_lower or 'peternakan' in nama_lower or 'perikanan' in nama_lower:
        return ['Biologi', 'Kimia']
    if 'ekonomi' in nama_lower or 'manajemen' in nama_lower or 'akuntansi' in nama_lower or 'bisnis' in nama_lower:
        return ['Ekonomi', 'Matematika']
    if 'hukum' in nama_lower or 'politik' in nama_lower or 'pemerintahan' in nama_lower:
        return ['Sosiologi', 'PPKn']
    if 'sosiologi' in nama_lower or 'antropologi' in nama_lower:
        return ['Sosiologi']
    if 'komunikasi' in nama_lower or 'hubungan internasional' in nama_lower:
        return ['Sosiologi', 'Bahasa Inggris']
    if 'bahasa' in nama_lower or 'sastra' in nama_lower:
        if 'inggris' in nama_lower: return ['Bahasa Inggris']
        if 'indonesia' in nama_lower: return ['Bahasa Indonesia']
        if 'arab' in nama_lower: return ['Bahasa Arab']
        return ['Bahasa Indonesia', 'Bahasa Inggris']
    if 'sejarah' in nama_lower:
        return ['Sejarah']
    if 'geografi' in nama_lower:
        return ['Geografi']
    if 'seni' in nama_lower or 'desain' in nama_lower:
        return ['Seni Budaya']
    if 'olahraga' in nama_lower or 'penjas' in nama_lower:
        return ['PJOK']
    return ['Matematika'] if rumpun == 'Saintek' else ['Sosiologi']

processed_prodi = []
for pid_str, prodis in prodi_raw.items():
    pid = int(pid_str)
    for p in prodis:
        nama = p.get('nama', '').strip().title()
        jenjang = p.get('jenjang', 'S1').strip().upper()
        daya_snbp = int(p.get('daya_tampung_snbp') or 0)
        
        hist = p.get('history_daya_tampung') or []
        hist_sorted = sorted(hist, key=lambda x: x.get('tahun', 0), reverse=True)
        
        # Peminat tahun lalu (2025)
        peminat_2025 = 0
        daya_2025 = 0
        if hist_sorted:
            peminat_2025 = int(hist_sorted[0].get('peminat') or 0)
            daya_2025 = int(hist_sorted[0].get('daya_tampung') or 0)
        
        # Peminat tahun sebelumnya (2024)
        peminat_2024 = 0
        if len(hist_sorted) > 1:
            peminat_2024 = int(hist_sorted[1].get('peminat') or 0)

        # Fallback jika daya tampung snbp kosong
        if daya_snbp <= 0:
            daya_snbp = daya_2025 if daya_2025 > 0 else 25
            
        if peminat_2025 <= 0:
            peminat_2025 = peminat_2024 if peminat_2024 > 0 else daya_snbp * 8

        rumpun = detect_rumpun(nama, jenjang)
        mapel = detect_mapel(nama, rumpun)
        
        porto = p.get('nama_portofolio') or 'Tidak Ada'
        if porto == 'Tidak Ada' or porto == 'null' or not porto:
            porto = None

        processed_prodi.append({
            'id': f"{pid}-{p.get('id_prodi')}",
            'kodeProdi': p.get('kode_prodi'),
            'ptnId': pid,
            'nama': f"{nama} ({jenjang})",
            'namaMurni': nama,
            'jenjang': jenjang,
            'rumpun': rumpun,
            'kuotaSnbp': daya_snbp,
            'peminat': peminat_2025,
            'peminatLalu': peminat_2024,
            'portofolio': porto,
            'mapel': mapel
        })

print(f"Total processed prodi: {len(processed_prodi)}")
json_str = json.dumps(processed_prodi, ensure_ascii=False)
print(f"Raw JSON size: {len(json_str)/1024:.1f} KB")
compressed = gzip.compress(json_str.encode('utf-8'))
print(f"Gzipped size: {len(compressed)/1024:.1f} KB")

