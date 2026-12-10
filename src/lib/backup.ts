// Engine Backup & Restore Google Drive / Google Colab untuk SMART-SNBP-AI
// Mengambil snapshot langsung dari database utama Firebase Firestore (dan state aktif)
import * as XLSX from "xlsx";
import {
  ALUMNI,
  MAPEL_UMUM,
  PTN_LIST,
  PRODI_LIST,
  getAllSiswaMaster,
  getCompactProdiPayload,
  getDeletedSiswaIds,
  type AlumniItem,
  type CompactProdiPayload,
  type FirebaseSiswaDoc,
  type PTN,
} from "./data";
import { getProfilSekolah, type ProfilSekolah } from "./profil-sekolah";
import { getNilaiOverride, loadNilaiRapor, type NilaiOverride } from "./import-nilai";
import { getTKASnapshot, loadTKA, type MapelTKA, type NilaiTKA } from "./tka";
import { getTryOutSnapshot, loadTO, type DataTryOut } from "./tryout";
import { getPemetaanSnapshot, loadPemetaan } from "./pemetaan";
import { getCustomStudentPasswords } from "./auth";
import { getPilihanTargetMap, type PilihanTargetSiswa } from "./adapter-v1";
import { getCustomJadwal, type ItemJadwal } from "./jadwal";
import { exportV3LocalSnapshot, importV3LocalSnapshot } from "./v3-store";
import { getFirebaseProjectInfo } from "./firebase";
import { restoreSnapshotToFirebase } from "./firebase-sync";
import { downloadFile } from "./export";

export interface FullDatabaseBackupSnapshot {
  schema_version: number;
  exported_at: string;
  source: "firebase-firestore" | "local-cache";
  firebase_project_id: string | null;
  sekolah: string;
  tahun_pelajaran: string;
  total_siswa_aktif: number;
  total_siswa_terhapus: number;
  total_ptn: number;
  total_prodi: number;
  total_alumni: number;
  mapel_umum: string[];
  profil_sekolah: ProfilSekolah;
  siswa: FirebaseSiswaDoc[];
  deleted_siswa: string[];
  nilai_override: NilaiOverride;
  tka: { mapel: MapelTKA; nilai: NilaiTKA };
  tryout: DataTryOut;
  pemetaan: ReturnType<typeof getPemetaanSnapshot>;
  student_passwords: Record<string, string>;
  pilihan_target?: Record<string, PilihanTargetSiswa>;
  jadwal_custom?: ItemJadwal[];
  v3_snapshot?: Record<string, unknown>;
  alumni: AlumniItem[];
  ptn: PTN[];
  prodi: Array<{
    id: string;
    nama: string;
    ptnId: string;
    rumpun: string;
    jenjang?: string;
    kuotaSnbp: number;
    peminat: number;
    gradeSekarang: number;
    akreditasi: string;
    portofolio?: string;
    mapelPendukung: string[];
  }>;
  prodi_compact: CompactProdiPayload;
}

export function buildFullDatabaseBackup(): FullDatabaseBackupSnapshot {
  loadNilaiRapor();
  loadTKA();
  loadTO();
  loadPemetaan();

  const profil = getProfilSekolah();
  const deletedList = getDeletedSiswaIds();
  const deletedSet = new Set(deletedList);
  const allSiswa: FirebaseSiswaDoc[] = getAllSiswaMaster().map((s) => ({
    ...s,
    deleted: deletedSet.has(s.id),
  }));
  const fbInfo = getFirebaseProjectInfo();

  return {
    schema_version: 2,
    exported_at: new Date().toISOString(),
    source: fbInfo.configured ? "firebase-firestore" : "local-cache",
    firebase_project_id: fbInfo.projectId,
    sekolah: profil.nama,
    tahun_pelajaran: profil.tahunPelajaran,
    total_siswa_aktif: allSiswa.filter((s) => !s.deleted).length,
    total_siswa_terhapus: deletedList.length,
    total_ptn: PTN_LIST.length,
    total_prodi: PRODI_LIST.length,
    total_alumni: ALUMNI.length,
    mapel_umum: MAPEL_UMUM,
    profil_sekolah: profil,
    siswa: allSiswa,
    deleted_siswa: deletedList,
    nilai_override: getNilaiOverride(),
    tka: getTKASnapshot(),
    tryout: getTryOutSnapshot(),
    pemetaan: getPemetaanSnapshot(),
    student_passwords: getCustomStudentPasswords(),
    pilihan_target: getPilihanTargetMap(),
    jadwal_custom: getCustomJadwal(),
    v3_snapshot: exportV3LocalSnapshot(),
    alumni: ALUMNI,
    ptn: PTN_LIST,
    prodi: PRODI_LIST.map((p) => ({
      id: p.id,
      nama: p.nama,
      ptnId: p.ptnId,
      rumpun: p.rumpun,
      jenjang: p.jenjang,
      kuotaSnbp: p.kuotaSnbp,
      peminat: p.peminat,
      gradeSekarang: p.gradeSekarang,
      akreditasi: p.akreditasi,
      portofolio: p.portofolio,
      mapelPendukung: p.mapelPendukung,
    })),
    prodi_compact: getCompactProdiPayload(),
  };
}

export function downloadColabJsonBackup(): FullDatabaseBackupSnapshot {
  const snapshot = buildFullDatabaseBackup();
  downloadFile(
    "SMART_SNBP_Database_Full.json",
    JSON.stringify(snapshot, null, 2),
    "application/json;charset=utf-8",
  );
  return snapshot;
}

export function downloadColabExcelBackup(): void {
  const snapshot = buildFullDatabaseBackup();
  const wb = XLSX.utils.book_new();

  // 1. Daftar Siswa & Rapor
  const siswaRows: Record<string, string | number>[] = [];
  const nilaiDetailRows: Record<string, string | number>[] = [];

  for (const s of snapshot.siswa.filter((item) => !item.deleted)) {
    const semAvgs: Record<string, number> = {};
    let totalSum = 0;
    let totalCount = 0;

    for (let sem = 1; sem <= 5; sem++) {
      const mapelObj = s.nilai[sem] || {};
      const vals = Object.values(mapelObj).filter((v) => typeof v === "number" && !Number.isNaN(v));
      const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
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

    siswaRows.push({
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
      rata_rata_rapor_total: totalCount > 0 ? Number((totalSum / totalCount).toFixed(2)) : 0,
      prestasi: (s.prestasi || []).join("; "),
      organisasi: (s.organisasi || []).join("; "),
      catatan_bk: s.catatanBK || "",
      catatan_wali: s.catatanWali || "",
      hp: s.hp || "-",
      wa_ortu: s.waOrtu || "-",
      alamat: s.alamat || "-",
    });
  }

  // 2. Nilai TKA
  const tkaRows: Record<string, string | number>[] = [];
  for (const s of snapshot.siswa.filter((item) => !item.deleted)) {
    const scores = snapshot.tka.nilai[s.id] || {};
    if (Object.keys(scores).length > 0) {
      tkaRows.push({
        id_siswa: s.id,
        nis: s.nis,
        nama_siswa: s.nama,
        kelas: s.kelas,
        jurusan: s.jurusan,
        ...scores,
      });
    }
  }

  // 3. Riwayat Try Out
  const toRows: Record<string, string | number>[] = [];
  for (const [siswaId, items] of Object.entries(snapshot.tryout)) {
    const siswa = snapshot.siswa.find((s) => s.id === siswaId);
    for (const to of items) {
      toRows.push({
        id_siswa: siswaId,
        nama_siswa: siswa?.nama || siswaId,
        kelas: siswa?.kelas || "-",
        id_to: to.id,
        nama_to: to.nama,
        tanggal: to.tanggal,
        ...to.skor,
      });
    }
  }

  const ptnRows = snapshot.ptn.map((p) => ({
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

  const alumniRows = snapshot.alumni.map((a) => ({
    nama_alumni: a.nama,
    tahun_lulus: a.tahun,
    kampus_ptn: a.ptn,
    program_studi: a.prodi,
    jalur_masuk: a.jalur,
    rata_nilai_diterima: a.nilai,
  }));

  const profilRows = [
    {
      yayasan: snapshot.profil_sekolah.yayasan,
      nama_sekolah: snapshot.profil_sekolah.nama,
      npsn: snapshot.profil_sekolah.npsn,
      nss: snapshot.profil_sekolah.nss,
      akreditasi: snapshot.profil_sekolah.akreditasi,
      kepala_sekolah: snapshot.profil_sekolah.kepalaSekolah,
      guru_bk: snapshot.profil_sekolah.guruBK,
      tahun_pelajaran: snapshot.profil_sekolah.tahunPelajaran,
      semester: snapshot.profil_sekolah.semester,
      kuota_snbp_persen: snapshot.profil_sekolah.kuotaSnbpPersen,
      exported_at: snapshot.exported_at,
      firebase_project: snapshot.firebase_project_id || "local",
    },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(siswaRows), "Daftar Siswa & Rapor");
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(nilaiDetailRows.slice(0, 10000)),
    "Detail Nilai Mapel",
  );
  if (tkaRows.length) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tkaRows), "Nilai TKA");
  }
  if (toRows.length) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(toRows), "Riwayat Try Out");
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodiRows), "Master Prodi SNBP");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ptnRows), "Master PTN");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(alumniRows), "Rekam Jejak Alumni");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(profilRows), "Profil Sekolah");

  XLSX.writeFile(wb, "SMART_SNBP_Full_Database.xlsx");
}

export async function parseAndRestoreBackupJson(
  rawText: string,
): Promise<{ ok: boolean; docsWritten: number; summary?: string; error?: string }> {
  try {
    const parsed = JSON.parse(rawText) as Partial<FullDatabaseBackupSnapshot>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      (!Array.isArray(parsed.siswa) && !parsed.profil_sekolah)
    ) {
      return {
        ok: false,
        docsWritten: 0,
        error: "Format JSON tidak sesuai struktur SMART_SNBP_Database_Full.json.",
      };
    }

    if (parsed.v3_snapshot && typeof parsed.v3_snapshot === "object") {
      importV3LocalSnapshot(parsed.v3_snapshot);
    }
    const res = await restoreSnapshotToFirebase({
      profil_sekolah: parsed.profil_sekolah,
      siswa: parsed.siswa as FirebaseSiswaDoc[] | undefined,
      deleted_siswa: parsed.deleted_siswa,
      nilai_override: parsed.nilai_override,
      tka: parsed.tka,
      tryout: parsed.tryout,
      pemetaan: parsed.pemetaan,
      student_passwords: parsed.student_passwords,
      pilihan_target: parsed.pilihan_target,
      jadwal_custom: parsed.jadwal_custom,
      alumni: parsed.alumni,
      ptn: parsed.ptn,
      prodi_compact: parsed.prodi_compact,
    });

    return {
      ok: res.ok,
      docsWritten: res.docsWritten,
      summary: `Dipulihkan ${parsed.siswa?.length ?? 0} siswa${parsed.tka ? ", TKA" : ""}${parsed.tryout ? ", Try Out" : ""}${parsed.profil_sekolah ? ", Profil Sekolah" : ""}.`,
      error: res.error,
    };
  } catch (e) {
    return {
      ok: false,
      docsWritten: 0,
      error: (e as Error).message || "File JSON rusak atau tidak valid.",
    };
  }
}

export async function sendBackupToGoogleDriveWebhook(
  webhookUrl: string,
): Promise<{ ok: boolean; message: string; fileUrl?: string; folderUrl?: string }> {
  const cleanUrl = webhookUrl.trim();
  if (!cleanUrl || !/^https:\/\/script\.google\.com\//i.test(cleanUrl)) {
    return {
      ok: false,
      message:
        "Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/...).",
    };
  }

  const snapshot = buildFullDatabaseBackup();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 16);
  const payload = {
    action: "backup_smart_snbp",
    fileName: `SMART_SNBP_Backup_${stamp}.json`,
    latestFileName: "SMART_SNBP_Database_Full.json",
    snapshot,
  };

  try {
    // Menggunakan text/plain agar Google Apps Script tidak terblokir preflight CORS OPTIONS
    const res = await fetch(cleanUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    try {
      const json = JSON.parse(text) as {
        ok?: boolean;
        message?: string;
        fileUrl?: string;
        folderUrl?: string;
        error?: string;
      };
      if (json.ok) {
        return {
          ok: true,
          message: json.message || "Backup berhasil disimpan ke Google Drive!",
          fileUrl: json.fileUrl,
          folderUrl: json.folderUrl,
        };
      }
      return {
        ok: false,
        message: json.error || "Apps Script mengembalikan error saat menyimpan backup.",
      };
    } catch {
      if (res.ok) {
        return { ok: true, message: "Backup terkirim ke Google Drive Web App." };
      }
      return { ok: false, message: `HTTP ${res.status} dari Google Apps Script.` };
    }
  } catch (e) {
    return {
      ok: false,
      message: (e as Error).message || "Gagal mengirim backup ke Google Drive.",
    };
  }
}

export const GOOGLE_APPS_SCRIPT_DRIVE_BACKUP = `// Salin kode ini ke https://script.google.com -> Project Baru -> Deploy sebagai Web App
// Access: Anyone (atau Anyone within domain sekolah)
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var folderName = "SMART_SNBP_Backup";
    var folders = DriveApp.getFoldersByName(folderName);
    var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

    var jsonStr = JSON.stringify(payload.snapshot, null, 2);
    var archiveFile = folder.createFile(payload.fileName || ("SMART_SNBP_Backup_" + Date.now() + ".json"), jsonStr, MimeType.PLAIN_TEXT);

    // Perbarui file terbaru SMART_SNBP_Database_Full.json agar selalu siap dibaca Google Colab
    var latestName = payload.latestFileName || "SMART_SNBP_Database_Full.json";
    var existing = folder.getFilesByName(latestName);
    while (existing.hasNext()) {
      existing.next().setTrashed(true);
    }
    var latestFile = folder.createFile(latestName, jsonStr, MimeType.PLAIN_TEXT);

    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      message: "Backup tersimpan di Google Drive folder SMART_SNBP_Backup",
      fileUrl: latestFile.getUrl(),
      archiveUrl: archiveFile.getUrl(),
      folderUrl: folder.getUrl()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: String(err)
    })).setMimeType(ContentService.MimeType.JSON);
  }
}`;
