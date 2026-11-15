
# ======================================================================
# Install library pendukung
!pip install -q requests pandas openpyxl tqdm

import requests
import pandas as pd
import json
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from tqdm import tqdm
import os

# Cek lingkungan Google Colab
try:
    from google.colab import files
    IS_COLAB = True
    print("✅ Berjalan di Google Colab: Fitur unduh otomatis aktif.")
except ImportError:
    IS_COLAB = False
    print("ℹ️ Berjalan di komputer lokal.")

# ======================================================================
PTN_API_URL = "https://snpmb.id/proxy-ptn-sn.php"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Referer": "https://snpmb.id/snbp/daya-tampung-snbp"
}

print("⏳ Mengunduh daftar master PTN dari SNPMB...")
resp_ptn = requests.get(PTN_API_URL, headers=HEADERS, timeout=30)
raw_ptn_list = resp_ptn.json()

ptn_clean_list = []
for p in raw_ptn_list:
    prov_name = "-"
    if p.get("provinsi") and len(p["provinsi"]) > 0:
        prov_name = p["provinsi"][0].get("nama_prov1") or "-"
        
    nama_ptn = p.get("nama", "").strip()
    jenis = "Universitas"
    if p.get("is_vokasi") == 1:
        jenis = "Politeknik"
    elif p.get("is_ptkin") == 1:
        jenis = "PTKIN (UIN/IAIN)"
    elif "institut" in nama_ptn.lower():
        jenis = "Institut"

    ptn_clean_list.append({
        "id_ptn": p.get("id_ptn"),
        "kode_ptn": p.get("kode_ptn"),
        "nama_ptn": nama_ptn,
        "provinsi": prov_name,
        "jenis": jenis,
        "is_ptnbh": "PTNBH" if p.get("is_ptnbh") == 1 else "Non-PTNBH",
        "website": p.get("web", ""),
        "alamat": p.get("alamat", "")
    })

df_ptn = pd.DataFrame(ptn_clean_list)
print(f"✅ Sukses! Ditemukan {len(df_ptn)} Perguruan Tinggi Negeri.")
df_ptn.head(10)

# ======================================================================
PRODI_API_URL = "https://snpmb.id/proxy-prodi-sn.php"

def fetch_prodi_for_ptn(ptn_item):
    ptn_id = ptn_item["id_ptn"]
    try:
        url = f"{PRODI_API_URL}?ptn={ptn_id}"
        r = requests.get(url, headers=HEADERS, timeout=20)
        if r.status_code == 200:
            data = r.json()
            if isinstance(data, list):
                return ptn_item, data
    except Exception as e:
        pass
    return ptn_item, []

all_prodi_records = []

print("🚀 Memulai scraping prodi untuk seluruh PTN (15 thread paralel)...")
with ThreadPoolExecutor(max_workers=15) as executor:
    futures = [executor.submit(fetch_prodi_for_ptn, ptn) for ptn in ptn_clean_list]
    for f in tqdm(as_completed(futures), total=len(futures), desc="Progress PTN"):
        ptn_info, prodis = f.result()
        for pr in prodis:
            kuota_sekarang = int(pr.get("daya_tampung_snbp") or 0)
            
            # Riwayat Peminat & Kuota dari tahun-tahun sebelumnya
            hist = pr.get("history_daya_tampung") or []
            hist_sorted = sorted(hist, key=lambda x: x.get("tahun", 0))
            
            peminat_2025 = 0
            peminat_2024 = 0
            peminat_2023 = 0
            peminat_2022 = 0
            peminat_2021 = 0
            
            for h in hist_sorted:
                th = h.get("tahun")
                pem = h.get("peminat", 0)
                if th == 2025: peminat_2025 = pem
                elif th == 2024: peminat_2024 = pem
                elif th == 2023: peminat_2023 = pem
                elif th == 2022: peminat_2022 = pem
                elif th == 2021: peminat_2021 = pem
            
            peminat_terakhir = peminat_2025 or peminat_2024 or (hist_sorted[-1].get("peminat", 0) if hist_sorted else 0)
            
            # Hitung Keketatan (rasio persaingan: X orang memperebutkan 1 kursi)
            rasio_keketatan = round(peminat_terakhir / kuota_sekarang, 2) if kuota_sekarang > 0 else 0
            peluang_persen = round((kuota_sekarang / peminat_terakhir) * 100, 2) if peminat_terakhir > 0 else 0
            
            # Klasifikasi Rumpun Saintek vs Soshum
            nama_lower = pr.get("nama", "").lower()
            saintek_keys = [
                "teknik", "kedokteran", "farmasi", "ilmu komputer", "informatika", "sistem informasi",
                "biologi", "kimia", "fisika", "matematika", "statistika", "pertanian", "peternakan",
                "keperawatan", "kebidanan", "gizi", "kesehatan", "arsitektur", "kehutanan", "kelautan"
            ]
            is_saintek = any(k in nama_lower for k in saintek_keys)
            rumpun = "Saintek" if is_saintek else "Soshum"
            
            all_prodi_records.append({
                "id_ptn": ptn_info["id_ptn"],
                "kode_ptn": ptn_info["kode_ptn"],
                "nama_ptn": ptn_info["nama_ptn"],
                "provinsi_ptn": ptn_info["provinsi"],
                "jenis_ptn": ptn_info["jenis"],
                "id_prodi": pr.get("id_prodi"),
                "kode_prodi": pr.get("kode_prodi"),
                "nama_prodi": pr.get("nama", "").title().strip(),
                "jenjang": pr.get("jenjang", "S1"),
                "rumpun": rumpun,
                "daya_tampung_snbp": kuota_sekarang,
                "peminat_2025": peminat_2025,
                "peminat_2024": peminat_2024,
                "peminat_2023": peminat_2023,
                "peminat_2022": peminat_2022,
                "keketatan_rasio": rasio_keketatan,
                "peluang_lolos_persen": peluang_persen,
                "portofolio": pr.get("nama_portofolio", "Tidak Ada")
            })

df_prodi = pd.DataFrame(all_prodi_records)
print(f"\n🎉 SELESAI! Berhasil mengumpulkan {len(df_prodi)} Program Studi dari {len(ptn_clean_list)} PTN.")
df_prodi.head(10)

# ======================================================================
print("=" * 50)
print("📊 RINGKASAN DATASET RESMI SNBP")
print("=" * 50)
print(f"Total Perguruan Tinggi Negeri (PTN) : {df_prodi['nama_ptn'].nunique()}")
print(f"Total Program Studi                : {len(df_prodi):,}")
print(f"Total Daya Tampung SNBP            : {df_prodi['daya_tampung_snbp'].sum():,} Kursi")
print("-" * 50)
print("Sebaran Jenjang:")
print(df_prodi['jenjang'].value_counts())
print("-" * 50)
print("Sebaran Rumpun:")
print(df_prodi['rumpun'].value_counts())
print("=" * 50)

print("\n🏆 10 PROGRAM STUDI DENGAN PERSAINGAN PALING KETAT:")
top_ketat = df_prodi.sort_values(by="keketatan_rasio", ascending=False).head(10)
display(top_ketat[["nama_ptn", "nama_prodi", "jenjang", "daya_tampung_snbp", "peminat_2025", "keketatan_rasio", "portofolio"]])

# ======================================================================
NAMA_FILE_EXCEL = "Dataset_SNBP_Kemdikbud.xlsx"
NAMA_FILE_CSV = "Dataset_SNBP_Kemdikbud.csv"
NAMA_FILE_JSON = "Dataset_SNBP_Kemdikbud.json"

print("💾 Menyimpan file dataset...")

# 1. Simpan ke Excel dengan 2 Sheet rapi
with pd.ExcelWriter(NAMA_FILE_EXCEL, engine="openpyxl") as writer:
    df_prodi.to_excel(writer, sheet_name="Daftar Program Studi", index=False)
    df_ptn.to_excel(writer, sheet_name="Daftar PTN Nasional", index=False)

# 2. Simpan ke CSV
df_prodi.to_csv(NAMA_FILE_CSV, index=False, encoding="utf-8-sig")

# 3. Simpan ke JSON
with open(NAMA_FILE_JSON, "w", encoding="utf-8") as f:
    json.dump({"total_ptn": len(ptn_clean_list), "total_prodi": len(all_prodi_records), "ptn": ptn_clean_list, "prodi": all_prodi_records}, f, ensure_ascii=False, indent=2)

print("\n✅ File Berhasil Dibuat:")
print(f"1. {NAMA_FILE_EXCEL} ({os.path.getsize(NAMA_FILE_EXCEL) // 1024} KB)")
print(f"2. {NAMA_FILE_CSV} ({os.path.getsize(NAMA_FILE_CSV) // 1024} KB)")
print(f"3. {NAMA_FILE_JSON} ({os.path.getsize(NAMA_FILE_JSON) // 1024} KB)")

# Unduh langsung file Excel ke laptop jika dijalankan di Google Colab
if IS_COLAB:
    print("\n⬇️ Mengunduh file Excel ke komputer Anda...")
    files.download(NAMA_FILE_EXCEL)
    # Jika Anda juga ingin mengunduh CSV atau JSON secara otomatis, hapus tanda '#' di baris berikut:
    # files.download(NAMA_FILE_CSV)
    # files.download(NAMA_FILE_JSON)
else:
    print("\nFile tersimpan di folder lokal Anda.")
