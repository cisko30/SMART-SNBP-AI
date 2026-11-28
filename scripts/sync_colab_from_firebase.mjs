// Script CLI Backup & Sinkronisasi Live dari Firebase Firestore ke Folder Google Colab (colab_database/)
// Jalankan: npm run backup:colab  (atau node scripts/sync_colab_from_firebase.mjs)

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import * as XLSX from "xlsx";
import { initializeApp } from "firebase/app";
import { collection, doc, getDoc, getDocs, getFirestore } from "firebase/firestore";

function loadEnvFiles() {
  for (const name of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, "utf-8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key] && val) {
        process.env[key] = val;
      }
    }
  }
}

function toCSV(rows) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const lines = rows.map((row) =>
    headers
      .map((h) => {
        const val = row[h] === null || row[h] === undefined ? "" : String(row[h]);
        return `"${val.replace(/"/g, '""')}"`;
      })
      .join(","),
  );
  return [headers.join(","), ...lines].join("\n");
}

function decodeProdiCompact(prodiCompact) {
  if (!prodiCompact || !Array.isArray(prodiCompact.p)) return [];
  const m = prodiCompact.m || [];
  const a = prodiCompact.a || ["Unggul", "A", "B"];
  const j = prodiCompact.j || ["S1", "D4", "D3"];
  return prodiCompact.p.map((raw) => {
    const kuotaSnbp = Number(raw[4] || 0);
    const peminat = Number(raw[5] || 0);
    const gradeSekarang = Number(raw[6] || 0);
    return {
      id: raw[0],
      nama: raw[1],
      ptnId: raw[2],
      rumpun: raw[3] === 1 ? "Saintek" : "Soshum",
      kuotaSnbp,
      peminat,
      gradeSekarang,
      peminatSekarang: peminat,
      peminatLalu: Math.round(peminat * 0.9),
      diterima: kuotaSnbp,
      minAlumni: gradeSekarang,
      gradeLalu: Number((gradeSekarang - 0.3).toFixed(1)),
      kuotaSnbt: Math.round(kuotaSnbp * 1.5),
      kuotaMandiri: Math.round(kuotaSnbp * 0.8),
      keketatanSekarang: kuotaSnbp > 0 ? Number((peminat / kuotaSnbp).toFixed(1)) : 1,
      keketatanLalu: kuotaSnbp > 0 ? Number(((peminat * 0.9) / kuotaSnbp).toFixed(1)) : 1,
      trenPeminatPersen: 10.5,
      akreditasi: a[raw[9]] || "A",
      jenjang: j[raw[10]] || "S1",
      portofolio: raw[8] || undefined,
      mapelPendukung: Array.isArray(raw[7]) ? raw[7].map((idx) => m[idx]).filter(Boolean) : [],
    };
  });
}

async function main() {
  loadEnvFiles();

  const apiKey = process.env.VITE_FIREBASE_API_KEY || "";
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "";
  if (!apiKey || !projectId) {
    console.error("❌ VITE_FIREBASE_API_KEY dan VITE_FIREBASE_PROJECT_ID wajib diisi di .env.");
    process.exit(1);
  }

  const app = initializeApp({
    apiKey,
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
    messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
    appId: process.env.VITE_FIREBASE_APP_ID || undefined,
  });
  const db = getFirestore(app);

  console.log(`=== MENARIK BACKUP LIVE DARI FIREBASE (${projectId}) KE colab_database/ ===`);

  const [
    profilSnap,
    siswaSnap,
    nilaiOvrSnap,
    tkaSnap,
    pemetaanSnap,
    tryoutSnap,
    alumniSnap,
    ptnSnap,
    prodiSnap,
  ] = await Promise.all([
    getDoc(doc(db, "config", "profil_sekolah")),
    getDocs(collection(db, "siswa")),
    getDoc(doc(db, "app_state", "nilai_override")),
    getDoc(doc(db, "app_state", "tka")),
    getDoc(doc(db, "app_state", "pemetaan")),
    getDocs(collection(db, "tryout")),
    getDoc(doc(db, "master_data", "alumni_bundle")),
    getDoc(doc(db, "master_data", "ptn_bundle")),
    getDoc(doc(db, "master_data", "prodi_bundle")),
  ]);

  const profil = profilSnap.exists() ? profilSnap.data() : {};
  const allSiswa = siswaSnap.docs.map((d) => d.data()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const activeSiswa = allSiswa.filter((s) => !s.deleted);
  const deletedSiswa = allSiswa.filter((s) => s.deleted).map((s) => s.id);
  const nilaiOverride = nilaiOvrSnap.exists() ? nilaiOvrSnap.data().override || {} : {};
  const tkaData = tkaSnap.exists() ? tkaSnap.data() : { mapel: {}, nilai: {} };
  const pemetaanData = pemetaanSnap.exists() ? pemetaanSnap.data() : {};

  const tryoutMap = {};
  for (const d of tryoutSnap.docs) {
    const item = d.data();
    tryoutMap[item.siswaId || d.id] = item.items || [];
  }

  const alumniList = alumniSnap.exists() ? alumniSnap.data().items || [] : [];
  const ptnList = ptnSnap.exists() ? ptnSnap.data().items || [] : [];
  const prodiCompact = prodiSnap.exists() ? JSON.parse(prodiSnap.data().compactJson || "{}") : {};
  const prodiList = decodeProdiCompact(prodiCompact);

  const outDir = path.resolve(process.cwd(), "colab_database");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  // 1. Flat rows untuk Excel, CSV & SQLite
  const siswaFlatRows = [];
  const nilaiDetailRows = [];

  for (const s of activeSiswa) {
    const semAvgs = {};
    let totalSum = 0;
    let totalCount = 0;
    for (let sem = 1; sem <= 5; sem++) {
      const mapelObj = s.nilai?.[sem] || s.nilai?.[String(sem)] || {};
      const vals = Object.values(mapelObj).filter((v) => typeof v === "number" && !Number.isNaN(v));
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      semAvgs[`rata_sem_${sem}`] = Number(avg.toFixed(2));
      if (avg > 0) {
        totalSum += avg;
        totalCount++;
      }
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
      rata_semester_1: semAvgs.rata_sem_1 || 0,
      rata_semester_2: semAvgs.rata_sem_2 || 0,
      rata_semester_3: semAvgs.rata_sem_3 || 0,
      rata_semester_4: semAvgs.rata_sem_4 || 0,
      rata_semester_5: semAvgs.rata_sem_5 || 0,
      rata_rata_rapor_total: totalCount ? Number((totalSum / totalCount).toFixed(2)) : 0,
      prestasi: (s.prestasi || []).join("; "),
      organisasi: (s.organisasi || []).join("; "),
      hp: s.hp || "-",
      wa_ortu: s.waOrtu || "-",
      alamat: s.alamat || "-",
    });
  }

  const ptnRows = ptnList.map((p) => ({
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

  const prodiRows = prodiList.map((pr) => ({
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

  const alumniRows = alumniList.map((a) => ({
    nama_alumni: a.nama,
    tahun_lulus: a.tahun,
    kampus_ptn: a.ptn,
    program_studi: a.prodi,
    jalur_masuk: a.jalur,
    rata_nilai_diterima: a.nilai,
  }));

  // 2. Excel Workbook
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(siswaFlatRows), "Daftar Siswa & Rapor");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(nilaiDetailRows.slice(0, 10000)), "Detail Nilai Mapel");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodiRows), "Master Prodi SNBP");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ptnRows), "Master PTN");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(alumniRows), "Rekam Jejak Alumni");
  XLSX.writeFile(wb, path.join(outDir, "SMART_SNBP_Full_Database.xlsx"));

  // 3. JSON Files
  const fullSnapshot = {
    schema_version: 2,
    exported_at: new Date().toISOString(),
    source: "firebase-firestore",
    firebase_project_id: projectId,
    sekolah: profil.nama || "SMA NU Kaplongan",
    tahun_pelajaran: profil.tahunPelajaran || "2026/2027",
    total_siswa: activeSiswa.length,
    total_ptn: ptnList.length,
    total_prodi: prodiList.length,
    total_alumni: alumniList.length,
    profil_sekolah: profil,
    siswa: allSiswa,
    deleted_siswa: deletedSiswa,
    nilai_override: nilaiOverride,
    tka: { mapel: tkaData.mapel || {}, nilai: tkaData.nilai || {} },
    tryout: tryoutMap,
    pemetaan: pemetaanData,
    ptn: ptnList,
    prodi: prodiList,
    prodi_compact: prodiCompact,
    alumni: alumniList,
  };

  fs.writeFileSync(path.join(outDir, "siswa.json"), JSON.stringify(activeSiswa, null, 2), "utf-8");
  fs.writeFileSync(path.join(outDir, "ptn.json"), JSON.stringify(ptnList, null, 2), "utf-8");
  fs.writeFileSync(path.join(outDir, "prodi.json"), JSON.stringify(prodiList, null, 2), "utf-8");
  fs.writeFileSync(path.join(outDir, "alumni.json"), JSON.stringify(alumniList, null, 2), "utf-8");
  fs.writeFileSync(path.join(outDir, "SMART_SNBP_Database_Full.json"), JSON.stringify(fullSnapshot, null, 2), "utf-8");

  // 4. CSV Files
  fs.writeFileSync(path.join(outDir, "siswa.csv"), toCSV(siswaFlatRows), "utf-8");
  fs.writeFileSync(path.join(outDir, "ptn.csv"), toCSV(ptnRows), "utf-8");
  fs.writeFileSync(path.join(outDir, "prodi.csv"), toCSV(prodiRows), "utf-8");
  fs.writeFileSync(path.join(outDir, "alumni.csv"), toCSV(alumniRows), "utf-8");

  // 5. SQLite smart_snbp.db
  const sqlitePath = path.join(outDir, "smart_snbp.db");
  if (fs.existsSync(sqlitePath)) fs.unlinkSync(sqlitePath);
  const sqliteDb = new DatabaseSync(sqlitePath);
  sqliteDb.exec(`
    CREATE TABLE siswa (
      id TEXT PRIMARY KEY, nis TEXT, nisn TEXT, nama TEXT, jenis_kelamin TEXT,
      kelas TEXT, jurusan TEXT, wali_kelas TEXT, status_sp TEXT,
      jumlah_pelanggaran INTEGER, prestasi TEXT, organisasi TEXT, alamat TEXT
    );
    CREATE TABLE nilai_rapor (
      id_siswa TEXT, semester INTEGER, mata_pelajaran TEXT, nilai REAL
    );
    CREATE TABLE ptn (
      id TEXT PRIMARY KEY, kode_ptn TEXT, nama TEXT, singkatan TEXT,
      provinsi TEXT, jenis TEXT, akreditasi TEXT, is_ptnbh INTEGER, website TEXT
    );
    CREATE TABLE prodi (
      id TEXT PRIMARY KEY, nama TEXT, ptn_id TEXT, rumpun TEXT, jenjang TEXT,
      kuota_snbp INTEGER, peminat INTEGER, keketatan REAL, passing_grade REAL,
      akreditasi TEXT, portofolio TEXT, mapel_pendukung TEXT
    );
    CREATE TABLE alumni (
      id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT, tahun INTEGER,
      ptn TEXT, prodi TEXT, jalur TEXT, nilai REAL
    );
  `);

  sqliteDb.exec("BEGIN");
  const insSiswa = sqliteDb.prepare(
    "INSERT INTO siswa (id,nis,nisn,nama,jenis_kelamin,kelas,jurusan,wali_kelas,status_sp,jumlah_pelanggaran,prestasi,organisasi,alamat) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
  );
  for (const s of activeSiswa) {
    insSiswa.run(
      s.id,
      s.nis || "",
      s.nisn || "",
      s.nama || "",
      s.jenisKelamin || "L",
      s.kelas || "",
      s.jurusan || "",
      s.waliKelas || "",
      s.statusSP || "Tidak Ada",
      Number(s.jumlahPelanggaran || 0),
      (s.prestasi || []).join("; "),
      (s.organisasi || []).join("; "),
      s.alamat || "",
    );
  }
  const insNilai = sqliteDb.prepare(
    "INSERT INTO nilai_rapor (id_siswa,semester,mata_pelajaran,nilai) VALUES (?,?,?,?)",
  );
  for (const r of nilaiDetailRows) {
    insNilai.run(r.id_siswa, r.semester, r.mata_pelajaran, r.nilai);
  }
  const insPtn = sqliteDb.prepare(
    "INSERT INTO ptn (id,kode_ptn,nama,singkatan,provinsi,jenis,akreditasi,is_ptnbh,website) VALUES (?,?,?,?,?,?,?,?,?)",
  );
  for (const p of ptnList) {
    insPtn.run(
      p.id,
      String(p.kodePtn || ""),
      p.nama || "",
      p.singkatan || "",
      p.provinsi || "",
      p.jenis || "",
      p.akreditasi || "",
      p.isPtnbh ? 1 : 0,
      p.website || "",
    );
  }
  const insProdi = sqliteDb.prepare(
    "INSERT INTO prodi (id,nama,ptn_id,rumpun,jenjang,kuota_snbp,peminat,keketatan,passing_grade,akreditasi,portofolio,mapel_pendukung) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
  );
  for (const pr of prodiList) {
    insProdi.run(
      pr.id,
      pr.nama || "",
      pr.ptnId || "",
      pr.rumpun || "",
      pr.jenjang || "S1",
      Number(pr.kuotaSnbp || 0),
      Number(pr.peminat || 0),
      Number(pr.keketatanSekarang || 0),
      Number(pr.gradeSekarang || 0),
      pr.akreditasi || "A",
      pr.portofolio || "",
      (pr.mapelPendukung || []).join("; "),
    );
  }
  const insAlumni = sqliteDb.prepare(
    "INSERT INTO alumni (nama,tahun,ptn,prodi,jalur,nilai) VALUES (?,?,?,?,?,?)",
  );
  for (const a of alumniList) {
    insAlumni.run(a.nama, Number(a.tahun || 0), a.ptn, a.prodi, a.jalur, Number(a.nilai || 0));
  }
  sqliteDb.exec("COMMIT");
  sqliteDb.close();

  console.log(
    `✅ Backup Colab tersinkron dari Firebase: ${activeSiswa.length} siswa aktif, ${ptnList.length} PTN, ${prodiList.length} prodi, ${alumniList.length} alumni -> colab_database/`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Gagal sinkronisasi backup Colab dari Firebase:", err);
  process.exit(1);
});
