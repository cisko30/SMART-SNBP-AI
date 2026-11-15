import fs from "fs";
import path from "path";
import * as XLSX from "xlsx";
import { SISWA, PTN_LIST, PRODI_LIST, ALUMNI, MAPEL_UMUM } from "../src/lib/data";

const OUT_DIR = path.resolve(process.cwd(), "colab_database");
if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

console.log("=== MEMULAI EKSPOR DATABASE SMART-SNBP-AI KE GOOGLE COLAB ===");

// 1. DATA SISWA LENGKAP
console.log(`- Memproses ${SISWA.length} data siswa & nilai rapor semester 1-5...`);
const siswaFlatRows: any[] = [];
const nilaiDetailRows: any[] = [];

for (const s of SISWA) {
  // Hitung rata-rata tiap semester & rata-rata keseluruhan
  const semAvgs: Record<string, number> = {};
  let totalSemSum = 0;
  let totalSemCount = 0;

  for (let sem = 1; sem <= 5; sem++) {
    const mapelObj = s.nilai[sem] || {};
    const values = Object.values(mapelObj).filter((v) => typeof v === "number" && !isNaN(v));
    const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    semAvgs[`rata_sem_${sem}`] = Number(avg.toFixed(2));
    if (avg > 0) {
      totalSemSum += avg;
      totalSemCount++;
    }

    // Nilai detail per mapel
    for (const [mName, mScore] of Object.entries(mapelObj)) {
      nilaiDetailRows.push({
        id_siswa: s.id,
        nisn: s.nisn,
        nama_siswa: s.nama,
        kelas: s.kelas,
        jurusan: s.jurusan,
        semester: sem,
        mata_pelajaran: mName,
        nilai: mScore,
      });
    }
  }

  const rataKeseluruhan = totalSemCount > 0 ? Number((totalSemSum / totalSemCount).toFixed(2)) : 0;

  siswaFlatRows.push({
    id: s.id,
    nis: s.nis,
    nisn: s.nisn,
    nama: s.nama,
    jenis_kelamin: s.jenisKelamin,
    kelas: s.kelas,
    jurusan: s.jurusan,
    wali_kelas: s.waliKelas,
    status_sp: s.statusSP || "Tidak Ada",
    jumlah_pelanggaran: s.jumlahPelanggaran || 0,
    rata_semester_1: semAvgs["rata_sem_1"] || 0,
    rata_semester_2: semAvgs["rata_sem_2"] || 0,
    rata_semester_3: semAvgs["rata_sem_3"] || 0,
    rata_semester_4: semAvgs["rata_sem_4"] || 0,
    rata_semester_5: semAvgs["rata_sem_5"] || 0,
    rata_rata_rapor_total: rataKeseluruhan,
    prestasi: (s.prestasi || []).join("; "),
    organisasi: (s.organisasi || []).join("; "),
    hp: s.hp || "-",
    wa_ortu: s.waOrtu || "-",
    alamat: s.alamat || "-",
  });
}

// 2. DATA PTN
console.log(`- Memproses ${PTN_LIST.length} master PTN se-Indonesia...`);
const ptnRows = PTN_LIST.map((p) => ({
  id_ptn: p.id,
  kode_ptn: p.kodePtn || "-",
  nama_ptn: p.nama,
  singkatan: p.singkatan,
  provinsi: p.provinsi,
  jenis: p.jenis,
  akreditasi: p.akreditasi,
  is_ptnbh: p.isPtnbh ? "PTNBH" : "Non-PTNBH",
  website: p.website,
  alamat: p.alamat || "-",
}));

// 3. DATA PRODI
console.log(`- Memproses ${PRODI_LIST.length} program studi resmi SNPMB...`);
const prodiRows = PRODI_LIST.map((pr) => ({
  id_prodi: pr.id,
  nama_prodi: pr.nama,
  id_ptn: pr.ptnId,
  rumpun: pr.rumpun,
  jenjang: pr.jenjang || "S1",
  kuota_snbp: pr.kuotaSnbp,
  peminat: pr.peminat,
  keketatan_rasio: pr.keketatanSekarang,
  grade_passing_standar: pr.gradeSekarang,
  akreditasi: pr.akreditasi,
  portofolio: pr.portofolio || "Tidak Ada",
  mapel_pendukung: (pr.mapelPendukung || []).join("; "),
}));

// 4. DATA ALUMNI
console.log(`- Memproses ${ALUMNI.length} riwayat alumni SMA NU Kaplongan...`);
const alumniRows = ALUMNI.map((a) => ({
  nama_alumni: a.nama,
  tahun_lulus: a.tahun,
  kampus_ptn: a.ptn,
  program_studi: a.prodi,
  jalur_masuk: a.jalur,
  rata_nilai_diterima: a.nilai,
}));

// 5. GENERATE EXCEL MULTI-SHEET LENGKAP
console.log("- Menyusun Workbook Excel Multi-Sheet...");
const workbook = XLSX.utils.book_new();

const wsSiswa = XLSX.utils.json_to_sheet(siswaFlatRows);
XLSX.utils.book_append_sheet(workbook, wsSiswa, "Daftar Siswa & Rapor");

const wsNilai = XLSX.utils.json_to_sheet(nilaiDetailRows.slice(0, 10000));
XLSX.utils.book_append_sheet(workbook, wsNilai, "Detail Nilai Mapel");

const wsProdi = XLSX.utils.json_to_sheet(prodiRows);
XLSX.utils.book_append_sheet(workbook, wsProdi, "Master Prodi SNBP");

const wsPtn = XLSX.utils.json_to_sheet(ptnRows);
XLSX.utils.book_append_sheet(workbook, wsPtn, "Master PTN");

const wsAlumni = XLSX.utils.json_to_sheet(alumniRows);
XLSX.utils.book_append_sheet(workbook, wsAlumni, "Rekam Jejak Alumni");

const excelPath = path.join(OUT_DIR, "SMART_SNBP_Full_Database.xlsx");
XLSX.writeFile(workbook, excelPath);
console.log(`✅ File Excel berhasil dibuat: ${excelPath}`);

// 6. GENERATE JSON INDIVIDUAL & COMBINED
console.log("- Menyimpan file JSON individual dan database gabungan...");
fs.writeFileSync(path.join(OUT_DIR, "siswa.json"), JSON.stringify(SISWA, null, 2), "utf-8");
fs.writeFileSync(path.join(OUT_DIR, "ptn.json"), JSON.stringify(PTN_LIST, null, 2), "utf-8");
fs.writeFileSync(path.join(OUT_DIR, "prodi.json"), JSON.stringify(PRODI_LIST, null, 2), "utf-8");
fs.writeFileSync(path.join(OUT_DIR, "alumni.json"), JSON.stringify(ALUMNI, null, 2), "utf-8");

const fullDatabaseJson = {
  sekolah: "SMA NU Kaplongan",
  tahun_pelajaran: "2026/2027",
  total_siswa: SISWA.length,
  total_ptn: PTN_LIST.length,
  total_prodi: PRODI_LIST.length,
  total_alumni: ALUMNI.length,
  mapel_umum: MAPEL_UMUM,
  siswa: SISWA,
  ptn: PTN_LIST,
  prodi: PRODI_LIST,
  alumni: ALUMNI,
};

const fullJsonPath = path.join(OUT_DIR, "SMART_SNBP_Database_Full.json");
fs.writeFileSync(fullJsonPath, JSON.stringify(fullDatabaseJson, null, 2), "utf-8");

// Juga simpan CSV untuk memudahkan impor langsung pandas di Colab
function toCSV(data: any[]): string {
  if (data.length === 0) return "";
  const headers = Object.keys(data[0]);
  const rows = data.map((row) =>
    headers
      .map((h) => {
        const val = row[h] === null || row[h] === undefined ? "" : String(row[h]);
        return `"${val.replace(/"/g, '""')}"`;
      })
      .join(","),
  );
  return [headers.join(","), ...rows].join("\n");
}

fs.writeFileSync(path.join(OUT_DIR, "siswa.csv"), toCSV(siswaFlatRows), "utf-8");
fs.writeFileSync(path.join(OUT_DIR, "ptn.csv"), toCSV(ptnRows), "utf-8");
fs.writeFileSync(path.join(OUT_DIR, "prodi.csv"), toCSV(prodiRows), "utf-8");
fs.writeFileSync(path.join(OUT_DIR, "alumni.csv"), toCSV(alumniRows), "utf-8");

console.log("✅ Seluruh file database berhasil diekspor ke folder colab_database/!");
