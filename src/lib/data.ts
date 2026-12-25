// Dataset SMART SNBP AI — SMA NU Kaplongan
// Nama siswa & nilai murni diambil dari dokumen SNBP 2027 (satu kelompok, tanpa pemisahan IPA/IPS).
import { SISWA_SUMBER } from "./siswa-sumber";
import SNPMB_PTN from "@/data/snpmb-ptn.json";
import COMPACT_PRODI from "@/data/snpmb-prodi-compact.json";

export type Jurusan = "IPA" | "IPS";

export const TAHUN_PELAJARAN = "2026/2027";
export const NAMA_SEKOLAH = "SMA NU Kaplongan";

/** Daftar lengkap mata pelajaran per rumpun jurusan (Semester 3–5 Fase F). */
export const MAPEL_UMUM = [
  "PAI",
  "PPKn",
  "Bahasa Indonesia",
  "Bahasa Inggris",
  "Matematika",
  "Matematika Tingkat Lanjut",
  "Sejarah",
  "Seni Budaya",
  "PJOK",
  "Informatika",
  "Aswaja",
  "Bahasa Arab",
  "Fisika",
  "Kimia",
  "Biologi",
  "Sosiologi",
  "Ekonomi",
  "Geografi",
];

export const MAPEL_IPA = ["Biologi", "Kimia", "Fisika"];
export const MAPEL_IPS = ["Geografi", "Ekonomi", "Sosiologi"];
export const MAPEL_IPA_LENGKAP = [
  "PAI",
  "PPKn",
  "Bahasa Indonesia",
  "Bahasa Inggris",
  "Matematika",
  "Matematika Tingkat Lanjut",
  "Sejarah",
  "Seni Budaya",
  "PJOK",
  "Aswaja",
  "Bahasa Arab",
  "Fisika",
  "Kimia",
  "Biologi",
];
export const MAPEL_IPS_LENGKAP = [
  "PAI",
  "PPKn",
  "Bahasa Indonesia",
  "Bahasa Inggris",
  "Matematika",
  "Sejarah",
  "Seni Budaya",
  "PJOK",
  "Aswaja",
  "Bahasa Arab",
  "Ekonomi",
  "Geografi",
  "Sosiologi",
  "Informatika",
];
export const MAPEL_SEMUA = MAPEL_UMUM;

export function mapelOf(jurusan?: Jurusan): string[] {
  if (jurusan === "IPA") return MAPEL_IPA_LENGKAP;
  if (jurusan === "IPS") return MAPEL_IPS_LENGKAP;
  return MAPEL_SEMUA;
}

/** Format nilai rapor agar angka bulat tampil 1 desimal (91.0) dan angka leger 2 desimal tampil presisi (93.25). */
export function formatNilaiRapor(nilai: number): string {
  return Math.abs(nilai * 10 - Math.round(nilai * 10)) < 1e-6
    ? nilai.toFixed(1)
    : nilai.toFixed(2);
}

export const SEMESTERS = [1, 2, 3, 4, 5] as const;
export type Semester = (typeof SEMESTERS)[number];
export const SEMESTER_TERAKHIR: Semester = 5;


export type StatusSP = "Tidak Ada" | "SP 1" | "SP 2" | "SP 3";

export interface Siswa {
  id: string;
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: "L" | "P";
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  hp: string;
  namaOrtu?: string;
  waOrtu: string;
  jurusan: Jurusan;
  kelas: string;
  rombel: string;
  waliKelas: string;
  aktif: boolean;
  prestasi: string[];
  organisasi: string[];
  /** nilai murni: nilai[semester][mapel] */
  nilai: Record<number, Record<string, number>>;
  catatanBK: string;
  catatanWali: string;
  /** Syarat mutlak kelayakan eligible SNBP: Bebas dari sanksi SP dan pelanggaran */
  statusSP?: StatusSP;
  jumlahPelanggaran?: number;
  catatanPelanggaran?: string;
}

export interface JurusanPTN {
  id: string;
  nama: string;
  ptnId: string;
  rumpun: "Saintek" | "Soshum";
  kuotaSnbp: number;
  kuotaSnbt: number;
  kuotaMandiri: number;
  peminat: number; // peminat default (tahun sekarang)
  peminatSekarang: number; // peminat tahun sekarang (2026/2027)
  peminatLalu: number; // peminat tahun sebelumnya (2025/2026)
  diterima: number;
  minAlumni: number; // patokan grade default (tahun sekarang)
  gradeSekarang: number; // patokan passing grade rapor tahun sekarang (2026)
  gradeLalu: number; // patokan passing grade rapor tahun sebelumnya (2025)
  keketatanSekarang: number; // rasio persaingan tahun sekarang (misal: 30.4 : 1)
  keketatanLalu: number; // rasio persaingan tahun sebelumnya (misal: 28.5 : 1)
  trenPeminatPersen: number; // persentase perubahan jumlah peminat (+/- %)
  akreditasi: "Unggul" | "A" | "B";
  mapelPendukung: string[];
  jenjang?: string;
  kodeProdi?: number | string | null;
  portofolio?: string;
}

export interface PTN {
  id: string;
  nama: string;
  singkatan: string;
  provinsi: string;
  akreditasi: "Unggul" | "A" | "B";
  website: string;
  jenis: "Universitas" | "Politeknik" | "PTKIN" | "Kedinasan";
  kodePtn?: number | null;
  idSnpmb?: number | null;
  isPtnbh?: boolean;
  alamat?: string;
}

// ---------- deterministic RNG ----------
function mulberry(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KOTA = ["Indramayu", "Cirebon", "Karangampel", "Kaplongan", "Jatibarang", "Sindang", "Losarang"];

import {
  DEFAULT_PROFIL_SEKOLAH,
  getDaftarWaliKelas,
  getNamaWali,
  getProfilSekolah,
  getWaliKelasByKelas,
  loadProfilSekolah,
  resetProfilSekolah,
  saveProfilSekolah,
  saveProfilSekolahAsync,
  subscribeProfil,
  updateWaliKelas,
  useProfilSekolah,
  type ProfilSekolah,
  type WaliKelasItem,
} from "./profil-sekolah";

export {
  DEFAULT_PROFIL_SEKOLAH,
  getDaftarWaliKelas,
  getNamaWali,
  getProfilSekolah,
  getWaliKelasByKelas,
  loadProfilSekolah,
  resetProfilSekolah,
  saveProfilSekolah,
  saveProfilSekolahAsync,
  subscribeProfil,
  updateWaliKelas,
  useProfilSekolah,
  type ProfilSekolah,
  type WaliKelasItem,
};

export let GURU_BK = getProfilSekolah().guruBK;
subscribeProfil(() => {
  GURU_BK = getProfilSekolah().guruBK;
});

const POOL_PRESTASI = [
  "Juara 1 OSN Matematika Tingkat Kabupaten Indramayu (2025)",
  "Juara 2 OSN Biologi Tingkat Kabupaten Indramayu (2025)",
  "Juara 1 FLS2N Cipta Baca Puisi Tingkat Kabupaten (2024)",
  "Juara 1 O2SN Pencak Silat Tingkat Wilayah III Cirebon (2025)",
  "Juara 3 Karya Ilmiah Remaja (KIR) Tingkat Provinsi Jawa Barat (2025)",
  "Sertifikat Tahfidz Al-Qur'an 5 Juz LP Ma'arif NU (2025)",
  "Juara 2 Lomba Debat Bahasa Inggris MGMP Jawa Barat (2025)",
  "Juara 1 Musabaqah Tilawatil Qur'an (MTQ) Pelajar Kabupaten (2024)",
  "Finalis Lomba Cerdas Cermat Wawasan Kebangsaan (2025)",
  "Juara 2 Lomba Desain Poster Edukasi FLS2N (2024)",
  "Sertifikat Tahfidz Al-Qur'an 3 Juz (2024)",
];

const POOL_ORGANISASI = [
  "Ketua OSIS SMA NU Kaplongan",
  "Wakil Ketua OSIS",
  "Anggota MPK (Musyawarah Perwakilan Kelas)",
  "Pradana Pramuka Gugus Depan SMA NU Kaplongan",
  "Koordinator PMR (Palang Merah Remaja)",
  "Ketua Rohis / Ikatan Remaja Masjid",
  "Anggota Paskibra Sekolah",
  "Anggota Tim Jurnalistik & Mading Sekolah",
  "Anggota Pasukan Keamanan Sekolah (PKS)",
];

const POOL_ALAMAT = [
  "Jl. Raya Kaplongan No. ",
  "Jl. KH. Hasyim Asy'ari No. ",
  "Desa Dukuh Jeruk RT 02/RW 01, Karangampel, Indramayu",
  "Jl. Raya Cirebon-Indramayu KM 28, Indramayu",
  "Desa Bunder RT 03/RW 02, Jatibarang, Indramayu",
  "Desa Mundu RT 01/RW 04, Karangampel, Indramayu",
  "Desa Segeran Kidul RT 05/RW 02, Juntinyuat, Indramayu",
];

function buildSiswa(): Siswa[] {
  const rand = mulberry(20260728);
  return SISWA_SUMBER.map((src, i) => {
    const n = i + 1;
    const nilai: Record<number, Record<string, number>> = {};
    SEMESTERS.forEach((s) => {
      if (src.nilai[s] && Object.keys(src.nilai[s]).length > 0) {
        nilai[s] = { ...src.nilai[s] };
      } else {
        nilai[s] = {};
      }
    });

    let jurusan: Jurusan = "IPA";
    let kelas = "XII IPA 1";
    let rombel = "Rombel 1";

    if (i < 25 || i === 54) {
      // S001-S025 (Putra IPA) + S055 (MOHAMMAD ALAM MULYAQIN) -> XII IPA 1
      jurusan = "IPA";
      kelas = "XII IPA 1";
      rombel = "Rombel 1";
    } else if (i < 50) {
      // S026-S050 (25 Putri IPA, 23 aktif setelah dikurangi S032/S033) -> XII IPA 3
      jurusan = "IPA";
      kelas = "XII IPA 3";
      rombel = "Rombel 2";
    } else if (i < 69 || i === 89) {
      // S051-S069 (kecuali S055) + S090 (RAYHAN ANGGARA PUTRA) -> XII IPS 2
      jurusan = "IPS";
      kelas = "XII IPS 2";
      rombel = "Rombel 3";
    } else {
      jurusan = "IPS";
      kelas = "XII IPS 4";
      rombel = "Rombel 4";
    }

    const waliKelas = getNamaWali(kelas);

    const tgl = `${2006 + Math.floor(rand() * 2)}-${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rand() * 28)).padStart(2, "0")}`;
    const tempat = KOTA[Math.floor(rand() * KOTA.length)];
    const noHp = "08" + (Math.floor(rand() * 3) === 0 ? "12" : Math.floor(rand() * 2) === 0 ? "57" : "85") + String(10000000 + Math.floor(rand() * 90000000)).slice(0, 8);
    const wa = "08" + (Math.floor(rand() * 2) === 0 ? "13" : "21") + String(10000000 + Math.floor(rand() * 90000000)).slice(0, 8);
    const alamat = POOL_ALAMAT[Math.floor(rand() * POOL_ALAMAT.length)] + (Math.floor(rand() * 50) + 1);

    // Prestasi dikosongkan di data bawaan agar diisi riil oleh siswa & dicek oleh Guru BK
    const prestasi: string[] = [];

    const organisasi: string[] = [];
    if (rand() > 0.45) {
      organisasi.push(POOL_ORGANISASI[Math.floor(rand() * POOL_ORGANISASI.length)]);
      if (rand() > 0.75) {
        organisasi.push(POOL_ORGANISASI[Math.floor(rand() * POOL_ORGANISASI.length)]);
      }
    }

    const catatanBK = jurusan === "IPA"
      ? "Siswa berminat di prodi rumpun Saintek. Pertahankan tren nilai mapel MIPA dan tingkatkan capaian pendukung."
      : "Siswa berpotensi kuat di rumpun Soshum. Disarankan memilih PTN dengan daya tampung relevan dan portofolio konsisten.";

    const catatanWali = "Siswa aktif, tertib, dan memiliki disiplin belajar yang baik di kelas.";

    return {
      id: `S${String(n).padStart(3, "0")}`,
      nis: `2627${String(1000 + n)}`,
      nisn: `00${String(70000000 + n * 137)}`,
      nama: src.nama,
      jenisKelamin: src.jenisKelamin,
      tempatLahir: tempat,
      tanggalLahir: tgl,
      alamat,
      hp: noHp,
      waOrtu: wa,
      jurusan,
      kelas,
      rombel,
      waliKelas,
      aktif: true,
      prestasi: [...new Set(prestasi)],
      organisasi: [...new Set(organisasi)],
      nilai,
      catatanBK,
      catatanWali,
      statusSP: "Tidak Ada",
      jumlahPelanggaran: 0,
      catatanPelanggaran: "",
    };
  });
}

/** Nilai yang perlu diperbaiki: kosong (belum ada di rapor) atau di bawah KKM. */
export const KKM = 75;
export function perluDiperbaiki(nilai: number | undefined): boolean {
  return typeof nilai !== "number" || Number.isNaN(nilai) || nilai < KKM;
}

export interface AlumniItem {
  nama: string;
  tahun: number;
  ptn: string;
  prodi: string;
  jalur: string;
  nilai: number;
}

export type FirebaseSiswaDoc = Siswa & {
  deleted?: boolean;
  updatedAt?: string;
};

export interface CompactProdiPayload {
  m: string[];
  a: string[];
  j: string[];
  p: unknown[][];
}

const DELETED_STORAGE_KEY = "smartsnbp.siswa.deleted.v1";
const CLOUD_SISWA_CACHE_KEY = "smartsnbp.siswa.cloud_cache.v1";
const ALL_SISWA_MASTER: Siswa[] = buildSiswa();
let deletedIds: Set<string> = new Set();
let siswaVersion = 0;
const siswaListeners = new Set<() => void>();

let ptnIndexMap: Map<string, PTN> | null = null;

function notifySiswa() {
  siswaVersion += 1;
  ptnIndexMap = null;
  siswaListeners.forEach((fn) => fn());
}

export function subscribeSiswa(fn: () => void) {
  siswaListeners.add(fn);
  return () => {
    siswaListeners.delete(fn);
  };
}

export function getSiswaVersion(): number {
  return siswaVersion;
}

function loadDeletedIds(): Set<string> {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(DELETED_STORAGE_KEY);
      if (raw) {
        return new Set(JSON.parse(raw));
      }
    } catch (e) {
      console.warn("Gagal membaca daftar siswa terhapus:", e);
    }
  }
  return new Set();
}

function saveDeletedIdsLocalOnly() {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify([...deletedIds]));
    } catch (e) {
      console.warn("Gagal menyimpan daftar siswa terhapus:", e);
    }
  }
}

function saveDeletedIds(affectedIds?: string[]) {
  saveDeletedIdsLocalOnly();
  if (typeof window !== "undefined") {
    const targets = affectedIds?.length
      ? ALL_SISWA_MASTER.filter((s) => affectedIds.includes(s.id))
      : ALL_SISWA_MASTER;
    import("./firebase-sync")
      .then((m) => m.pushSiswaDocs(targets))
      .catch(() => {});
  }
}

export const DAFTAR_KELAS_STANDAR = [
  "XII IPA 1",
  "XII IPA 3",
  "XII IPS 2",
  "XII IPS 4",
] as const;

const CUSTOM_SISWA_STORAGE_KEY = "smartsnbp.siswa.custom.v1";

export function loadCustomSiswa(): Record<string, Partial<Siswa>> {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(CUSTOM_SISWA_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        let changed = false;
        // Migrasi penamaan kelas lama ke 4 kelas kondisi riil
        Object.values(parsed).forEach((item: any) => {
          if (item && typeof item === "object") {
            if (item.kelas === "XII IPA 2") {
              item.kelas = "XII IPA 3";
              changed = true;
            } else if (item.kelas === "XII IPS 1") {
              item.kelas = "XII IPS 2";
              changed = true;
            } else if (item.kelas === "XII IPS 3") {
              item.kelas = "XII IPS 4";
              changed = true;
            }
          }
        });
        if (changed) {
          saveCustomSiswaLocalOnly(parsed);
        }
        return parsed;
      }
    } catch (e) {
      console.warn("Gagal membaca data edit siswa:", e);
    }
  }
  return {};
}

function saveCustomSiswaLocalOnly(map: Record<string, Partial<Siswa>>) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CUSTOM_SISWA_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {
      console.warn("Gagal menyimpan data edit siswa:", e);
    }
  }
}

function saveCustomSiswa(map: Record<string, Partial<Siswa>>, affectedIds?: string[]) {
  saveCustomSiswaLocalOnly(map);
  if (typeof window !== "undefined") {
    const targets = affectedIds?.length
      ? ALL_SISWA_MASTER.filter((s) => affectedIds.includes(s.id))
      : ALL_SISWA_MASTER;
    import("./firebase-sync")
      .then((m) => m.pushSiswaDocs(targets))
      .catch(() => {});
  }
}

export const SISWA: Siswa[] = [];

function saveCloudSiswaCache() {
  if (typeof window === "undefined") return;
  try {
    const snapshot: FirebaseSiswaDoc[] = ALL_SISWA_MASTER.map((s) => ({
      ...s,
      deleted: deletedIds.has(s.id),
    }));
    window.localStorage.setItem(CLOUD_SISWA_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

function rebuildActiveSiswa() {
  const active = ALL_SISWA_MASTER.filter((s) => !deletedIds.has(s.id));
  SISWA.length = 0;
  SISWA.push(...active);
  notifySiswa();
}

export function initSiswaFromLocalCache() {
  deletedIds = loadDeletedIds();
  const customMap = loadCustomSiswa();

  if (typeof window !== "undefined") {
    try {
      const cachedCloudRaw = window.localStorage.getItem(CLOUD_SISWA_CACHE_KEY);
      if (cachedCloudRaw) {
        const cachedDocs = JSON.parse(cachedCloudRaw) as FirebaseSiswaDoc[];
        if (Array.isArray(cachedDocs) && cachedDocs.length > 0) {
          mergeSiswaDocsIntoMaster(cachedDocs);
        }
      }
    } catch {
      // fallback ke baseline + customMap
    }
  }

  // Terapkan perubahan custom lokal (jika ada perubahan offline sebelum sinkron)
  ALL_SISWA_MASTER.forEach((s) => {
    const patch = customMap[s.id];
    if (patch) {
      Object.assign(s, patch);
    }
    if (typeof window !== "undefined") {
      const bk = window.localStorage.getItem(`catatan_bk_${s.id}`);
      if (bk !== null) s.catatanBK = bk;
      const wl = window.localStorage.getItem(`catatan_wali_${s.id}`);
      if (wl !== null) s.catatanWali = wl;
    }
  });

  rebuildActiveSiswa();
}

export function refreshSiswaList() {
  saveCloudSiswaCache();
  rebuildActiveSiswa();
}

function mergeSiswaDocsIntoMaster(docs: FirebaseSiswaDoc[]) {
  for (const docItem of docs) {
    if (!docItem || !docItem.id) continue;
    const { deleted, updatedAt: _u, ...cleanFields } = docItem;
    const normalized: Siswa = {
      id: cleanFields.id,
      nis: cleanFields.nis ?? "",
      nisn: cleanFields.nisn ?? "",
      nama: cleanFields.nama ?? "",
      jenisKelamin: cleanFields.jenisKelamin === "P" ? "P" : "L",
      tempatLahir: cleanFields.tempatLahir ?? "-",
      tanggalLahir: cleanFields.tanggalLahir ?? "-",
      alamat: cleanFields.alamat ?? "-",
      hp: cleanFields.hp ?? "-",
      namaOrtu: cleanFields.namaOrtu ?? "",
      waOrtu: cleanFields.waOrtu ?? "-",
      jurusan: cleanFields.jurusan === "IPS" ? "IPS" : "IPA",
      kelas: cleanFields.kelas ?? "XII IPA 1",
      rombel: cleanFields.rombel ?? "Rombel 1",
      waliKelas: getNamaWali(cleanFields.kelas ?? "XII IPA 1") || cleanFields.waliKelas || "",
      aktif: cleanFields.aktif ?? true,
      prestasi: Array.isArray(cleanFields.prestasi) ? [...cleanFields.prestasi] : [],
      organisasi: Array.isArray(cleanFields.organisasi) ? [...cleanFields.organisasi] : [],
      nilai: cleanFields.nilai && typeof cleanFields.nilai === "object" ? cleanFields.nilai : {},
      catatanBK: cleanFields.catatanBK ?? "",
      catatanWali: cleanFields.catatanWali ?? "",
      statusSP: cleanFields.statusSP ?? "Tidak Ada",
      jumlahPelanggaran: Number(cleanFields.jumlahPelanggaran ?? 0),
      catatanPelanggaran: cleanFields.catatanPelanggaran ?? "",
    };

    const existing = ALL_SISWA_MASTER.find((s) => s.id === normalized.id);
    if (existing) {
      Object.assign(existing, normalized);
    } else {
      ALL_SISWA_MASTER.push(normalized);
    }

    if (deleted) {
      deletedIds.add(normalized.id);
    } else {
      deletedIds.delete(normalized.id);
    }

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(`catatan_bk_${normalized.id}`, normalized.catatanBK);
        window.localStorage.setItem(`catatan_wali_${normalized.id}`, normalized.catatanWali);
      } catch {
        // ignore storage quota errors
      }
    }
  }
}

export function getAllSiswaMaster(): Siswa[] {
  return ALL_SISWA_MASTER;
}

export function getDeletedSiswaIds(): string[] {
  return [...deletedIds];
}

export function isSiswaDeleted(id: string): boolean {
  return deletedIds.has(id);
}

export function applyCloudSiswaDocs(docs: FirebaseSiswaDoc[]): void {
  if (!Array.isArray(docs) || docs.length === 0) return;
  deletedIds = new Set();
  mergeSiswaDocsIntoMaster(docs);
  saveDeletedIdsLocalOnly();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CLOUD_SISWA_CACHE_KEY, JSON.stringify(docs));
    } catch {
      // ignore quota errors
    }
  }
  rebuildActiveSiswa();
}

export function applyLegacyCloudCustomSiswa(map: Record<string, Partial<Siswa>>): void {
  if (!map || typeof map !== "object") return;
  saveCustomSiswaLocalOnly(map);
  ALL_SISWA_MASTER.forEach((s) => {
    const patch = map[s.id];
    if (patch) Object.assign(s, patch);
  });
  rebuildActiveSiswa();
}

export function applyLegacyCloudDeletedIds(ids: string[]): void {
  if (!Array.isArray(ids)) return;
  deletedIds = new Set(ids);
  saveDeletedIdsLocalOnly();
  rebuildActiveSiswa();
}

export function restoreBaselineNilaiForAllSiswa(): void {
  const baseline = buildSiswa();
  const baseMap = new Map(baseline.map((s) => [s.id, s.nilai]));
  for (const s of ALL_SISWA_MASTER) {
    const orig = baseMap.get(s.id);
    if (orig) {
      s.nilai = JSON.parse(JSON.stringify(orig)) as Record<number, Record<string, number>>;
    }
  }
  rebuildActiveSiswa();
}

/** Menyimpan catatan BK & catatan Wali Kelas siswa secara real-time ke Firebase */
export function updateCatatanSiswa(
  id: string,
  catatan: { catatanBK?: string; catatanWali?: string },
): Siswa | null {
  const customMap = loadCustomSiswa();
  const nextPatch: Partial<Siswa> = {
    ...(customMap[id] || {}),
    ...(catatan.catatanBK !== undefined ? { catatanBK: catatan.catatanBK } : {}),
    ...(catatan.catatanWali !== undefined ? { catatanWali: catatan.catatanWali } : {}),
  };
  customMap[id] = nextPatch;

  const targetMaster = ALL_SISWA_MASTER.find((s) => s.id === id);
  if (targetMaster) Object.assign(targetMaster, nextPatch);

  const targetAktif = SISWA.find((s) => s.id === id);
  if (targetAktif) Object.assign(targetAktif, nextPatch);

  if (typeof window !== "undefined") {
    try {
      if (catatan.catatanBK !== undefined) {
        window.localStorage.setItem(`catatan_bk_${id}`, catatan.catatanBK);
      }
      if (catatan.catatanWali !== undefined) {
        window.localStorage.setItem(`catatan_wali_${id}`, catatan.catatanWali);
      }
    } catch {
      // ignore
    }
  }

  saveCustomSiswa(customMap, [id]);
  saveCloudSiswaCache();
  notifySiswa();
  return targetAktif ?? targetMaster ?? null;
}

/** Menambahkan siswa baru ke database Firebase */
export function tambahSiswa(input: Omit<Siswa, "id"> & { id?: string }): Siswa {
  const nextNum =
    ALL_SISWA_MASTER.reduce((max, s) => {
      const m = /^S(\d+)$/.exec(s.id);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0) + 1;
  const id = input.id?.trim() || `S${String(nextNum).padStart(3, "0")}`;
  const created: Siswa = {
    ...input,
    id,
    waliKelas: input.waliKelas || getNamaWali(input.kelas),
    prestasi: Array.isArray(input.prestasi) ? [...input.prestasi] : [],
    organisasi: Array.isArray(input.organisasi) ? [...input.organisasi] : [],
    nilai: input.nilai ?? { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} },
  };
  const existingIdx = ALL_SISWA_MASTER.findIndex((s) => s.id === id);
  if (existingIdx >= 0) {
    ALL_SISWA_MASTER[existingIdx] = created;
  } else {
    ALL_SISWA_MASTER.push(created);
  }
  deletedIds.delete(id);
  saveDeletedIdsLocalOnly();
  rebuildActiveSiswa();
  if (typeof window !== "undefined") {
    import("./firebase-sync")
      .then((m) => m.pushSiswaDocs([created]))
      .catch(() => {});
  }
  return created;
}

/** Mengedit jurusan (IPA/IPS), kelas, identitas, dan status kedisiplinan/SP siswa */
export function updateSiswa(
  id: string,
  patch: Partial<
    Pick<
      Siswa,
      | "jurusan"
      | "kelas"
      | "nama"
      | "nis"
      | "nisn"
      | "jenisKelamin"
      | "tempatLahir"
      | "tanggalLahir"
      | "alamat"
      | "hp"
      | "namaOrtu"
      | "waOrtu"
      | "waliKelas"
      | "statusSP"
      | "jumlahPelanggaran"
      | "catatanPelanggaran"
      | "prestasi"
      | "organisasi"
    >
  >,
): Siswa | null {
  const customMap = loadCustomSiswa();
  const currentPatch = customMap[id] || {};

  const nextPatch: Partial<Siswa> = {
    ...currentPatch,
    ...patch,
  };

  // Sinkronisasi otomatis wali kelas & rombel jika kelas berubah
  if (patch.kelas && !patch.waliKelas) {
    nextPatch.waliKelas = getNamaWali(patch.kelas);
  }
  if (patch.kelas) {
    const kUpper = patch.kelas.toUpperCase();
    if (kUpper === "XII IPA 1") nextPatch.rombel = "Rombel 1";
    else if (kUpper === "XII IPA 3") nextPatch.rombel = "Rombel 2";
    else if (kUpper === "XII IPS 2") nextPatch.rombel = "Rombel 3";
    else if (kUpper === "XII IPS 4") nextPatch.rombel = "Rombel 4";
  }

  // Sinkronisasi jurusan otomatis jika kelas berubah tapi jurusan belum dipilih
  if (patch.kelas && !patch.jurusan) {
    if (patch.kelas.toUpperCase().includes("IPA")) {
      nextPatch.jurusan = "IPA";
    } else if (patch.kelas.toUpperCase().includes("IPS")) {
      nextPatch.jurusan = "IPS";
    }
  }

  customMap[id] = nextPatch;

  const targetMaster = ALL_SISWA_MASTER.find((s) => s.id === id);
  if (targetMaster) {
    Object.assign(targetMaster, nextPatch);
  }

  const targetAktif = SISWA.find((s) => s.id === id);
  if (targetAktif) {
    Object.assign(targetAktif, nextPatch);
  }

  saveCustomSiswa(customMap, [id]);
  saveCloudSiswaCache();
  notifySiswa();
  return targetAktif ?? targetMaster ?? null;
}

/** Mengubah Jurusan / Kelas untuk banyak siswa sekaligus (Batch Edit) */
export function updateBanyakSiswa(
  ids: string[],
  patch: Partial<Pick<Siswa, "jurusan" | "kelas" | "waliKelas">>,
): number {
  const customMap = loadCustomSiswa();
  let count = 0;

  for (const id of ids) {
    const nextPatch: Partial<Siswa> = {
      ...(customMap[id] || {}),
      ...patch,
    };
    if (patch.kelas && !patch.waliKelas) {
      nextPatch.waliKelas = getNamaWali(patch.kelas);
    }
    if (patch.kelas && !patch.jurusan) {
      if (patch.kelas.toUpperCase().includes("IPA")) {
        nextPatch.jurusan = "IPA";
      } else if (patch.kelas.toUpperCase().includes("IPS")) {
        nextPatch.jurusan = "IPS";
      }
    }
    customMap[id] = nextPatch;

    const targetMaster = ALL_SISWA_MASTER.find((s) => s.id === id);
    if (targetMaster) Object.assign(targetMaster, nextPatch);

    const targetAktif = SISWA.find((s) => s.id === id);
    if (targetAktif) Object.assign(targetAktif, nextPatch);

    count++;
  }

  saveCustomSiswa(customMap, ids);
  notifySiswa();
  return count;
}

/** Mereset hasil edit data siswa kembali ke data default */
export function resetCustomSiswa(id?: string): void {
  const customMap = loadCustomSiswa();
  if (id) {
    delete customMap[id];
  } else {
    Object.keys(customMap).forEach((k) => delete customMap[k]);
  }
  saveCustomSiswaLocalOnly(customMap);

  const fresh = buildSiswa();
  ALL_SISWA_MASTER.length = 0;
  ALL_SISWA_MASTER.push(...fresh);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(CLOUD_SISWA_CACHE_KEY);
    } catch {
      // ignore
    }
  }
  refreshSiswaList();
  saveCustomSiswa(customMap, id ? [id] : undefined);
}

// Inisialisasi awal dataset siswa aktif
initSiswaFromLocalCache();

/** Menghapus seorang siswa dari database berdasarkan ID */
export function hapusSiswa(id: string): boolean {
  deletedIds.add(id);
  saveDeletedIds([id]);
  refreshSiswaList();
  return true;
}

/** Menghapus beberapa siswa sekaligus (batch delete) */
export function hapusBanyakSiswa(ids: string[]): number {
  ids.forEach((id) => deletedIds.add(id));
  saveDeletedIds(ids);
  refreshSiswaList();
  return ids.length;
}

/** Memulihkan siswa yang pernah dihapus */
export function pulihkanSiswa(id: string): boolean {
  deletedIds.delete(id);
  saveDeletedIds([id]);
  refreshSiswaList();
  return true;
}

/** Memulihkan seluruh siswa yang pernah dihapus kembali ke data asli */
export function pulihkanSemuaSiswa(): void {
  const prev = [...deletedIds];
  deletedIds.clear();
  saveDeletedIds(prev);
  refreshSiswaList();
}

/** Menghitung jumlah siswa yang sedang dalam status terhapus */
export function getJumlahSiswaTerhapus(): number {
  return deletedIds.size;
}

/** Mengambil daftar objek siswa yang telah dihapus */
export function getDaftarSiswaTerhapus(): Siswa[] {
  return ALL_SISWA_MASTER.filter((s) => deletedIds.has(s.id));
}

// Sinkronisasi otomatis seluruh nama Wali Kelas pada data siswa ketika profil diperbarui
subscribeProfil(() => {
  ALL_SISWA_MASTER.forEach((s) => {
    s.waliKelas = getNamaWali(s.kelas);
  });
  SISWA.forEach((s) => {
    s.waliKelas = getNamaWali(s.kelas);
  });
  notifySiswa();
});

// ---------- Master PTN Seluruh Indonesia (Sumber Resmi SNPMB: https://snpmb.id/snbp/daya-tampung-snbp) ----------
export const PTN_LIST: PTN[] = [...(SNPMB_PTN as PTN[])];

export type PTNTier = 1 | 2 | 3 | 4;

/**
 * Klasterisasi Tingkat Keketatan & Reputasi PTN Nasional:
 * - Tier 1: Flagship Top Nasional (Persaingan Ekstrem Nasional, Passing Grade 93.5 - 96.5)
 * - Tier 2: PTN Unggulan Nasional (Sangat Favorit, Passing Grade 88.5 - 93.0)
 * - Tier 3: PTN Favorit Regional (Passing Grade 83.0 - 88.5)
 * - Tier 4: PTN Daerah, Politeknik & PTKIN Terdekat (Paling Ramah / Safety Net Kuat)
 */
export function getPtnTier(ptnId: string): PTNTier {
  const ptnLower = ptnId.toLowerCase();
  if (["ui", "itb", "ugm", "stan", "stis"].includes(ptnLower)) return 1;
  if (["unair", "its", "undip", "unpad", "ub", "ipb", "uns", "polban"].includes(ptnLower)) return 2;
  if (
    [
      "unsoed", "upi", "unj", "uny", "unnes", "upnvj", "upnyk", "upnjatim",
      "untirta", "usu", "unhas", "unand", "unsri", "unila", "pnj", "polines",
      "polinema", "pens", "ppns", "uinsgd", "uinjkt", "uin-suka", "uinsuka", "ipdn",
      "stin", "poltekssn", "stmkg", "um", "ptn-373", "unesa", "unej", "unud",
    ].includes(ptnLower)
  ) {
    return 3;
  }
  return 4;
}

// Shared lookup maps for instant decoding of compact SNPMB prodi dataset
let MAPEL_LIST: string[] = COMPACT_PRODI.m;
let AKREDITASI_LIST = COMPACT_PRODI.a as ("Unggul" | "A" | "B")[];
let JENJANG_LIST = COMPACT_PRODI.j;
let activeCompactProdi: CompactProdiPayload = COMPACT_PRODI as CompactProdiPayload;

class ProdiModel implements JurusanPTN {
  id: string;
  nama: string;
  ptnId: string;
  rumpun: "Saintek" | "Soshum";
  kuotaSnbp: number;
  peminat: number;
  gradeSekarang: number;
  portofolio?: string;
  private _m: number[];
  private _a: number;
  private _j: number;

  constructor(raw: any[]) {
    this.id = raw[0];
    this.nama = raw[1];
    this.ptnId = raw[2];
    this.rumpun = raw[3] === 1 ? "Saintek" : "Soshum";
    this.kuotaSnbp = raw[4];
    this.peminat = raw[5];
    this.gradeSekarang = raw[6];
    this._m = raw[7];
    this.portofolio = raw[8] || undefined;
    this._a = raw[9];
    this._j = raw[10];
  }

  get peminatSekarang(): number {
    return this.peminat;
  }
  get peminatLalu(): number {
    return Math.round(this.peminat * 0.9);
  }
  get diterima(): number {
    return this.kuotaSnbp;
  }
  get minAlumni(): number {
    return this.gradeSekarang;
  }
  get gradeLalu(): number {
    return Number((this.gradeSekarang - 0.3).toFixed(1));
  }
  get kuotaSnbt(): number {
    return Math.round(this.kuotaSnbp * 1.5);
  }
  get kuotaMandiri(): number {
    return Math.round(this.kuotaSnbp * 0.8);
  }
  get keketatanSekarang(): number {
    return this.kuotaSnbp > 0 ? Number((this.peminat / this.kuotaSnbp).toFixed(1)) : 1;
  }
  get keketatanLalu(): number {
    return this.kuotaSnbp > 0 ? Number(((this.peminat * 0.9) / this.kuotaSnbp).toFixed(1)) : 1;
  }
  get trenPeminatPersen(): number {
    return 10.5;
  }
  get akreditasi(): "Unggul" | "A" | "B" {
    return AKREDITASI_LIST[this._a] || "A";
  }
  get jenjang(): string {
    return JENJANG_LIST[this._j] || "S1";
  }
  get mapelPendukung(): string[] {
    return this._m.map((idx) => MAPEL_LIST[idx]);
  }
}

// ---------- Master Program Studi Seluruh Indonesia (Sumber Resmi SNPMB BPPP Kemdikbudristek) ----------
export const PRODI_LIST: JurusanPTN[] = (COMPACT_PRODI.p as any[][]).map(
  (raw) => new ProdiModel(raw),
);

// Map index by PTN for O(1) instant filtering
export const PRODI_BY_PTN: Record<string, JurusanPTN[]> = {};
for (const p of PRODI_LIST) {
  if (!PRODI_BY_PTN[p.ptnId]) {
    PRODI_BY_PTN[p.ptnId] = [];
  }
  PRODI_BY_PTN[p.ptnId].push(p);
}

export function getCompactProdiPayload(): CompactProdiPayload {
  return activeCompactProdi;
}

const MASTER_PTN_STORAGE = "smartsnbp.master_ptn.v1";
const MASTER_PRODI_STORAGE = "smartsnbp.master_prodi.v1";
let masterLocalLoaded = false;

function persistMasterLocal(type: "ptn" | "prodi") {
  if (typeof window === "undefined") return;
  try {
    if (type === "ptn") {
      window.localStorage.setItem(MASTER_PTN_STORAGE, JSON.stringify(PTN_LIST));
    } else {
      window.localStorage.setItem(MASTER_PRODI_STORAGE, JSON.stringify(activeCompactProdi));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadMasterDataLocal(): void {
  if (masterLocalLoaded || typeof window === "undefined") return;
  masterLocalLoaded = true;
  try {
    const rawPtn = window.localStorage.getItem(MASTER_PTN_STORAGE);
    const rawProdi = window.localStorage.getItem(MASTER_PRODI_STORAGE);
    const payload: { ptn?: PTN[]; prodiCompact?: CompactProdiPayload } = {};
    if (rawPtn) {
      const parsed = JSON.parse(rawPtn) as PTN[];
      if (Array.isArray(parsed) && parsed.length > 0) payload.ptn = parsed;
    }
    if (rawProdi) {
      const parsed = JSON.parse(rawProdi) as CompactProdiPayload;
      if (parsed && Array.isArray(parsed.p) && parsed.p.length > 0) payload.prodiCompact = parsed;
    }
    if (payload.ptn || payload.prodiCompact) {
      applyCloudMasterData(payload, false);
    }
  } catch {
    // ignore malformed local cache
  }
}

function rebuildProdiIndexFromCompact(payload: CompactProdiPayload) {
  activeCompactProdi = payload;
  MAPEL_LIST = payload.m;
  AKREDITASI_LIST = payload.a as ("Unggul" | "A" | "B")[];
  JENJANG_LIST = payload.j;

  const rebuilt = (payload.p as any[][]).map((raw) => new ProdiModel(raw));
  PRODI_LIST.length = 0;
  PRODI_LIST.push(...rebuilt);

  for (const key of Object.keys(PRODI_BY_PTN)) {
    delete PRODI_BY_PTN[key];
  }
  for (const p of PRODI_LIST) {
    if (!PRODI_BY_PTN[p.ptnId]) PRODI_BY_PTN[p.ptnId] = [];
    PRODI_BY_PTN[p.ptnId].push(p);
  }
}

export function applyCloudMasterData(
  payload: {
    ptn?: PTN[];
    prodiCompact?: CompactProdiPayload;
    alumni?: AlumniItem[];
  },
  saveLocal = true,
): void {
  let changed = false;

  if (Array.isArray(payload.ptn) && payload.ptn.length > 0) {
    PTN_LIST.length = 0;
    PTN_LIST.push(...payload.ptn);
    if (saveLocal) persistMasterLocal("ptn");
    changed = true;
  }

  if (
    payload.prodiCompact &&
    Array.isArray(payload.prodiCompact.m) &&
    Array.isArray(payload.prodiCompact.a) &&
    Array.isArray(payload.prodiCompact.j) &&
    Array.isArray(payload.prodiCompact.p) &&
    payload.prodiCompact.p.length > 0
  ) {
    rebuildProdiIndexFromCompact(payload.prodiCompact);
    if (saveLocal) persistMasterLocal("prodi");
    changed = true;
  }

  if (Array.isArray(payload.alumni) && payload.alumni.length > 0) {
    ALUMNI.length = 0;
    ALUMNI.push(...payload.alumni);
    changed = true;
  }

  if (changed) {
    notifySiswa();
  }
}

/** Menambah atau memperbarui data PTN dan langsung menyinkronkan ke Firebase Firestore. */
export async function upsertPTN(ptnInput: PTN): Promise<boolean> {
  const idx = PTN_LIST.findIndex((p) => p.id === ptnInput.id);
  if (idx >= 0) {
    PTN_LIST[idx] = { ...PTN_LIST[idx], ...ptnInput };
  } else {
    PTN_LIST.unshift(ptnInput);
  }
  persistMasterLocal("ptn");
  notifySiswa();
  try {
    const m = await import("./firebase-sync");
    return await m.pushCloudSyncImmediate("ptn", [...PTN_LIST]);
  } catch {
    return false;
  }
}

/** Menghapus PTN beserta program studinya dan langsung menyinkronkan ke Firebase Firestore. */
export async function deletePTN(ptnId: string): Promise<boolean> {
  const nextPtn = PTN_LIST.filter((p) => p.id !== ptnId);
  PTN_LIST.length = 0;
  PTN_LIST.push(...nextPtn);
  persistMasterLocal("ptn");

  const nextRows = (activeCompactProdi.p as any[][]).filter((row) => row[2] !== ptnId);
  rebuildProdiIndexFromCompact({ ...activeCompactProdi, p: nextRows });
  persistMasterLocal("prodi");
  notifySiswa();

  try {
    const m = await import("./firebase-sync");
    const ok1 = await m.pushCloudSyncImmediate("ptn", [...PTN_LIST]);
    const ok2 = await m.pushCloudSyncImmediate("prodi", activeCompactProdi);
    return ok1 && ok2;
  } catch {
    return false;
  }
}

export interface ProdiUpsertInput {
  id?: string;
  ptnId: string;
  nama: string;
  rumpun: "Saintek" | "Soshum";
  kuotaSnbp: number;
  peminat: number;
  gradeSekarang: number;
  mapelPendukung: string[];
  portofolio?: string;
  akreditasi: "Unggul" | "A" | "B";
  jenjang: string;
}

/** Menambah atau memperbarui Program Studi pada suatu PTN dan langsung menyinkronkan ke Firebase Firestore. */
export async function upsertProdi(input: ProdiUpsertInput): Promise<{ prodiId: string; synced: boolean }> {
  const mList = [...activeCompactProdi.m];
  const aList = [...activeCompactProdi.a];
  const jList = [...activeCompactProdi.j];

  const mapelIndices = input.mapelPendukung
    .map((mp) => mp.trim())
    .filter(Boolean)
    .map((mp) => {
      let i = mList.indexOf(mp);
      if (i < 0) {
        i = mList.length;
        mList.push(mp);
      }
      return i;
    });

  let aIdx = aList.indexOf(input.akreditasi);
  if (aIdx < 0) {
    aIdx = aList.length;
    aList.push(input.akreditasi);
  }

  const jenjangVal = input.jenjang.trim() || "S1";
  let jIdx = jList.indexOf(jenjangVal);
  if (jIdx < 0) {
    jIdx = jList.length;
    jList.push(jenjangVal);
  }

  const prodiId =
    input.id ||
    `${input.ptnId}-${input.nama
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${Date.now().toString(36).slice(-4)}`;

  const newRow: any[] = [
    prodiId,
    input.nama.trim(),
    input.ptnId,
    input.rumpun === "Saintek" ? 1 : 0,
    Math.max(1, Math.round(input.kuotaSnbp)),
    Math.max(0, Math.round(input.peminat)),
    Number(input.gradeSekarang) || 85,
    mapelIndices,
    input.portofolio?.trim() || "",
    aIdx,
    jIdx,
  ];

  const rows = [...(activeCompactProdi.p as any[][])];
  const existingIdx = rows.findIndex((r) => r[0] === prodiId);
  if (existingIdx >= 0) {
    rows[existingIdx] = newRow;
  } else {
    rows.unshift(newRow);
  }

  rebuildProdiIndexFromCompact({
    m: mList,
    a: aList,
    j: jList,
    p: rows,
  });
  persistMasterLocal("prodi");
  notifySiswa();

  try {
    const m = await import("./firebase-sync");
    const synced = await m.pushCloudSyncImmediate("prodi", activeCompactProdi);
    return { prodiId, synced };
  } catch {
    return { prodiId, synced: false };
  }
}

/** Menghapus Program Studi dan langsung menyinkronkan ke Firebase Firestore. */
export async function deleteProdi(prodiId: string): Promise<boolean> {
  const rows = (activeCompactProdi.p as any[][]).filter((r) => r[0] !== prodiId);
  rebuildProdiIndexFromCompact({
    ...activeCompactProdi,
    p: rows,
  });
  persistMasterLocal("prodi");
  notifySiswa();

  try {
    const m = await import("./firebase-sync");
    return await m.pushCloudSyncImmediate("prodi", activeCompactProdi);
  } catch {
    return false;
  }
}

export function getProdiByPtn(ptnId: string): JurusanPTN[] {
  return PRODI_BY_PTN[ptnId] || [];
}

export function ptnById(id: string) {
  if (!ptnIndexMap) {
    ptnIndexMap = new Map(PTN_LIST.map((p) => [p.id, p]));
  }
  return ptnIndexMap.get(id);
}

/**
 * Rekam Jejak Historis Alumni SMA NU Kaplongan (Data Riil Tahun 2023–2026):
 * Bersumber dari DATA ALUMNI 2021-2026 SNBP.xlsx (SNBP, SNBT, SPAN-PTKIN, UM-PTKIN, Mandiri PTN, Poltekkes, Kedinasan, PTS, dan Luar Negeri).
 */
export const ALUMNI: AlumniItem[] = [
  // Angkatan / Tahun Masuk 2023
  { nama: "Ferry Dinata", tahun: 2023, ptn: "UPI", prodi: "Geografi", jalur: "SNBP", nilai: 0 },
  { nama: "Nellya Diniasri", tahun: 2023, ptn: "UNSOED", prodi: "Teknik Elektro", jalur: "SNBP", nilai: 0 },
  { nama: "Sadya Hartanti Hakma", tahun: 2023, ptn: "UPNYK", prodi: "Manajemen", jalur: "SNBP", nilai: 0 },
  { nama: "Salsah Billah", tahun: 2023, ptn: "POLINDRA", prodi: "Rekayasa Perangkat Lunak", jalur: "SNBP", nilai: 0 },
  { nama: "Handy Fadillah", tahun: 2023, ptn: "Universitas Singaperbangsa Karawang", prodi: "Manajemen Pendidikan Islam", jalur: "SNBP", nilai: 0 },
  { nama: "Hafsah Putri Nabila", tahun: 2023, ptn: "UNSOED", prodi: "Pendidikan Bahasa Inggris", jalur: "SNBP", nilai: 0 },
  { nama: "Najwa Syafa", tahun: 2023, ptn: "UPNYK", prodi: "Hubungan Masyarakat", jalur: "SNBP", nilai: 0 },
  { nama: "Rachma Sayyida", tahun: 2023, ptn: "Poltekkes Kemenkes Surakarta", prodi: "Pendidikan Profesi Fisioterapi", jalur: "Poltekkes", nilai: 0 },
  { nama: "Devasha Ananda Fithra", tahun: 2023, ptn: "Poltekkes Kemenkes Bandung", prodi: "Keperawatan", jalur: "Poltekkes", nilai: 0 },
  { nama: "Rustianti Maulidyah", tahun: 2023, ptn: "Poltekkes Kemenkes Yogyakarta", prodi: "Keperawatan", jalur: "Poltekkes", nilai: 0 },
  { nama: "Refha Nuril", tahun: 2023, ptn: "Poltekkes Kemenkes Yogyakarta", prodi: "Gizi", jalur: "Poltekkes", nilai: 0 },
  { nama: "Triana Imelda", tahun: 2023, ptn: "Poltekkes Kemenkes Semarang", prodi: "Rekam Medik dan Informasi Kesehatan D3", jalur: "Poltekkes", nilai: 0 },
  { nama: "Rustianti Maulidyah", tahun: 2023, ptn: "UIN Jakarta", prodi: "Keperawatan", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Kania Sepoa", tahun: 2023, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "Tadris Biologi", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Rena Alisa", tahun: 2023, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "Tasawuf dan Psikoterapi", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Hafsah Putri Nabilla", tahun: 2023, ptn: "UIN Profesor Kiai Haji Saifuddin Zuhri Purwokerto", prodi: "Tadris Bahasa Inggris", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Nazwa Salika", tahun: 2023, ptn: "Luar Negeri — Jerman", prodi: "Administrasi Perkantoran", jalur: "Lainnya", nilai: 0 },
  { nama: "Kania Sepoa", tahun: 2023, ptn: "Luar Negeri — Jerman", prodi: "Administrasi Perkantoran", jalur: "Lainnya", nilai: 0 },
  { nama: "M. Rizky Supriadi", tahun: 2023, ptn: "Luar Negeri — Jerman", prodi: "Teknik", jalur: "Lainnya", nilai: 0 },
  { nama: "M. Farhan Ali", tahun: 2023, ptn: "Luar Negeri — Jerman", prodi: "Administrasi Perhotelan", jalur: "Lainnya", nilai: 0 },
  { nama: "M. Raihan Alfian", tahun: 2023, ptn: "Luar Negeri — Jerman", prodi: "Administrasi Perhotelan", jalur: "Lainnya", nilai: 0 },
  { nama: "M. Teguh Ardiansyah", tahun: 2023, ptn: "Luar Negeri — Jerman", prodi: "Administrasi Perhotelan", jalur: "Lainnya", nilai: 0 },
  { nama: "Rohmah Rodhyatul Maula", tahun: 2023, ptn: "Luar Negeri — Taiwan", prodi: "Perhotelan dan Pariwisata", jalur: "Lainnya", nilai: 0 },
  { nama: "Mega Fadliyah", tahun: 2023, ptn: "Luar Negeri — Taiwan", prodi: "Perawat Rumah Sakit", jalur: "Lainnya", nilai: 0 },
  // Angkatan / Tahun Masuk 2024
  { nama: "Hayna Nurfauziyah", tahun: 2024, ptn: "UPI", prodi: "Pendidikan Guru Sekolah Dasar", jalur: "SNBP", nilai: 0 },
  { nama: "Annisa Nurhidayati", tahun: 2024, ptn: "POLINDRA", prodi: "Teknologi Rekayasa Instrumentasi dan Kontrol", jalur: "SNBP", nilai: 0 },
  { nama: "Adiva Purnama Zahra", tahun: 2024, ptn: "UPI", prodi: "Matematika", jalur: "SNBP", nilai: 0 },
  { nama: "Diajeng Hanum Sulistya Ningrum", tahun: 2024, ptn: "UPI", prodi: "Industri Pariwisata (Kampus Sumedang)", jalur: "SNBP", nilai: 0 },
  { nama: "Regina Venus Yuniar", tahun: 2024, ptn: "UPI", prodi: "Keperawatan (Kampus Sumedang)", jalur: "SNBP", nilai: 0 },
  { nama: "Adittia Permana Putra", tahun: 2024, ptn: "UNSOED", prodi: "Teknik Geologi", jalur: "SNBP", nilai: 0 },
  { nama: "Meisya Salsabila Putri", tahun: 2024, ptn: "UPNYK", prodi: "Manajemen", jalur: "SNBP", nilai: 0 },
  { nama: "Meisya Salsabila Putri", tahun: 2024, ptn: "UNJ", prodi: "Pendidikan Bisnis", jalur: "Beasiswa Baznas", nilai: 0 },
  { nama: "Mettha Artela Agnesia", tahun: 2024, ptn: "Akademi Maritim Suaka Bahari Cirebon", prodi: "Akademi Maritim", jalur: "Kedinasan", nilai: 0 },
  { nama: "Muhammad Ubaidillah", tahun: 2024, ptn: "Kemenhub Politeknik Negeri Surabaya", prodi: "D-IV Transportasi Laut", jalur: "Kedinasan", nilai: 0 },
  { nama: "Putra Andin Septianwar", tahun: 2024, ptn: "Politeknik Ilmu Pelayaran Semarang", prodi: "D-IV Tata Laksana dan Kepelabuhan", jalur: "Kedinasan", nilai: 0 },
  { nama: "Naela Azzahra", tahun: 2024, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "Komunikasi dan Penyiaran Islam", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Masya Alfitri Gumilar", tahun: 2024, ptn: "Poltekkes Kemenkes Bandung", prodi: "Keperawatan", jalur: "Poltekkes", nilai: 0 },
  { nama: "Aliy Rafael", tahun: 2024, ptn: "Universitas Muhammadiyah Yogyakarta (UMY)", prodi: "Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nafis Spalanzani", tahun: 2024, ptn: "Universitas Muhammadiyah Yogyakarta (UMY)", prodi: "Teknik Informasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Hasna Fany Fadiah", tahun: 2024, ptn: "Universitas Muhammadiyah Yogyakarta (UMY)", prodi: "Farmasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Ayinun Juliyanti", tahun: 2024, ptn: "ITPB Balongan (Akamigas)", prodi: "Teknik Perminyakan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Fhardly Syahriza", tahun: 2024, ptn: "ITPB Balongan (Akamigas)", prodi: "Fire and Safety", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Raihan Ali", tahun: 2024, ptn: "ITPB Balongan (Akamigas)", prodi: "Lingkungan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Muhammad Ubaidillah", tahun: 2024, ptn: "Institut Teknologi PLN (ITPLN)", prodi: "Teknik Informatika", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Verra Febrihatin", tahun: 2024, ptn: "Universitas Wiralodra (UNWIR)", prodi: "Management Bisnis", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Melani Puspita Sari", tahun: 2024, ptn: "Universitas Wiralodra (UNWIR)", prodi: "Hukum", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Pujiana Lestari", tahun: 2024, ptn: "Universitas Wiralodra (UNWIR)", prodi: "Manajemen", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Naimah Putri Khana", tahun: 2024, ptn: "Universitas Muhammadiyah Cirebon (UMC)", prodi: "Ilmu Olahraga", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Viah Astrie Septyaningsih", tahun: 2024, ptn: "Universitas Muhammadiyah Cirebon (UMC)", prodi: "PGSD", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Dinda Maharani", tahun: 2024, ptn: "Universitas Muhammadiyah Cirebon (UMC)", prodi: "Keperawatan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Arini Rizkia Kholqi", tahun: 2024, ptn: "Universitas Islam Nusantara (UNINUS)", prodi: "Perbankan Syariah", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Jessica Estiningtyas", tahun: 2024, ptn: "STTKD Yogyakarta", prodi: "Ground Handling", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Safitri Azizah", tahun: 2024, ptn: "UNJANI (Universitas Jenderal Achmad Yani)", prodi: "Kesehatan Masyarakat", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Kultsum Ameliana Putri", tahun: 2024, ptn: "UNJANI (Universitas Jenderal Achmad Yani)", prodi: "Hub. International", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Abidah Ardelia", tahun: 2024, ptn: "UNJANI (Universitas Jenderal Achmad Yani)", prodi: "Keperawatan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Rakhsanda Kesya", tahun: 2024, ptn: "Politeknik Astra", prodi: "Teknologi Rekayasa Perangkat Lunak", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Vitasya Nindani", tahun: 2024, ptn: "STIKES Indramayu", prodi: "Profesi Keperawatan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Azka Naila Maulidyah", tahun: 2024, ptn: "Universitas Baturaja (UNBARA)", prodi: "-", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nadhif Putra Hidarpa", tahun: 2024, ptn: "Universitas Islam Indonesia (UII)", prodi: "Hubungan Internasional", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Muhammad Nizar Zain", tahun: 2024, ptn: "Universitas Buana Perjuangan (UBP Karawang)", prodi: "Sistem Informasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Tauhid Firman", tahun: 2024, ptn: "Universitas Dian Nuswantoro (UDINUS)", prodi: "Manajemen", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Fauzy Ibrahimovic", tahun: 2024, ptn: "Universitas Swadaya Gunung Jati (UGJ)", prodi: "Management", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Sidik Bambang", tahun: 2024, ptn: "Universitas Swadaya Gunung Jati (UGJ)", prodi: "Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Ayesha Danish Raya", tahun: 2024, ptn: "Telkom University", prodi: "Ilmu Komunikasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Aghni Dina Ma'rifah", tahun: 2024, ptn: "Telkom University", prodi: "Ilmu Komunikasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Diyanti Putri Shofiyah", tahun: 2024, ptn: "Universitas YARSI", prodi: "Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nayli Hidayati", tahun: 2024, ptn: "Universitas YARSI", prodi: "Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Mutiara", tahun: 2024, ptn: "Luar Negeri — Taiwan", prodi: "Keperawatan", jalur: "Luar Negeri", nilai: 0 },
  { nama: "Mohamad Ramadhan Mubarak", tahun: 2024, ptn: "Luar Negeri (Perhotelan / Kapal Pesiar)", prodi: "Perhotelan", jalur: "Luar Negeri", nilai: 0 },
  { nama: "Leo Sutanto", tahun: 2024, ptn: "Luar Negeri (Perhotelan / Kapal Pesiar)", prodi: "Perhotelan", jalur: "Luar Negeri", nilai: 0 },
  { nama: "Nayla Hafizah", tahun: 2024, ptn: "Luar Negeri — Jepang", prodi: "-", jalur: "Luar Negeri", nilai: 0 },
  { nama: "Keyza Febriana", tahun: 2024, ptn: "Luar Negeri — Jerman", prodi: "-", jalur: "Luar Negeri", nilai: 0 },
  { nama: "Dina Shofiani", tahun: 2024, ptn: "Luar Negeri — Jerman", prodi: "-", jalur: "Luar Negeri", nilai: 0 },
  { nama: "Amri Faqih", tahun: 2024, ptn: "UNY", prodi: "Teknik Manufaktur", jalur: "SNBT", nilai: 0 },
  { nama: "Labib Fadrurahmad", tahun: 2024, ptn: "UNHAS", prodi: "Manajemen Sumberdaya Perairan", jalur: "SNBT", nilai: 0 },
  { nama: "M. Rezqi Robiansyah", tahun: 2024, ptn: "POLINDRA", prodi: "Teknik Informatika", jalur: "SNBT", nilai: 0 },
  { nama: "Irma Cantika", tahun: 2024, ptn: "UIN Walisongo", prodi: "Manajemen Haji dan Umroh", jalur: "UM-PTKIN", nilai: 0 },
  { nama: "Jihaan Nur Shabrina", tahun: 2024, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "Bimbingan dan Konseling Islam", jalur: "UM-PTKIN", nilai: 0 },
  { nama: "Labib Fadlurrohman", tahun: 2024, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "Perbankan Syariah", jalur: "UM-PTKIN", nilai: 0 },
  { nama: "Luthfia Alfi Tsoraya", tahun: 2024, ptn: "UIN Profesor Kiai Haji Saifuddin Zuhri Purwokerto", prodi: "Perbankan Syariah", jalur: "UM-PTKIN", nilai: 0 },
  { nama: "Rizka Dwi Ramadhani", tahun: 2024, ptn: "UINSA Surabaya", prodi: "Komunikasi dan Penyiaran Islam", jalur: "UM-PTKIN", nilai: 0 },
  { nama: "Adika Sakhi", tahun: 2024, ptn: "UIN Bandung", prodi: "Sejarah Peradaban Islam", jalur: "UM-PTKIN", nilai: 0 },
  { nama: "Nayla Rizqiyah", tahun: 2024, ptn: "UIN Profesor Kiai Haji Saifuddin Zuhri Purwokerto", prodi: "Bimbingan Konseling Islam", jalur: "UM-PTKIN", nilai: 0 },
  { nama: "Ghifri Adi Ramadhan", tahun: 2024, ptn: "UIN Bandung", prodi: "Ilmu Politik", jalur: "UM-PTKIN", nilai: 0 },
  // Angkatan / Tahun Masuk 2025
  { nama: "Nur Lailla Lestari", tahun: 2025, ptn: "UPI", prodi: "S1 Keperawatan (Kampus Sumedang)", jalur: "SNBP", nilai: 0 },
  { nama: "Tazkia Moza Nur Ikrima", tahun: 2025, ptn: "UNAIR", prodi: "D4 Perbankan dan Keuangan", jalur: "SNBP", nilai: 0 },
  { nama: "M. Zaenudin Almalibari", tahun: 2025, ptn: "UIN Bandung", prodi: "S1 Sastra Arab", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Amanda Putri Zazkia", tahun: 2025, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "S1 Perbankan Syariah", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Nida An Chofiyya Masyhud", tahun: 2025, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "S1 Pendidikan Agama Islam", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "M. Amry Samsudin", tahun: 2025, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "S1 Matematika Murni", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Nazwa Habiba Humairo", tahun: 2025, ptn: "Poltekkes Kemenkes Bandung (PSDKU)", prodi: "D3 Kebidanan", jalur: "Poltekkes", nilai: 0 },
  { nama: "Fathiya Rahmi Azmi", tahun: 2025, ptn: "Poltekkes Kemenkes Tasikmalaya", prodi: "D4/str Kebidanan Kampus Cirebon", jalur: "Poltekkes", nilai: 0 },
  { nama: "Talitha Nafisa Rahma", tahun: 2025, ptn: "POLINES", prodi: "D4 Administrasi Bisnis", jalur: "Politeknik", nilai: 0 },
  { nama: "Salwa Rahmatina", tahun: 2025, ptn: "Politeknik AKA Bogor", prodi: "D3 Analisis Kimia", jalur: "Politeknik", nilai: 0 },
  { nama: "Fajri Asshidiqy Basri", tahun: 2025, ptn: "Politeknik AKA Bogor", prodi: "D3 Analisis Kimia", jalur: "Politeknik", nilai: 0 },
  { nama: "Pungki Perial", tahun: 2025, ptn: "Telkom University", prodi: "S1 Teknik Telekomunikasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Aida Nursabrina", tahun: 2025, ptn: "STIKES Indramayu", prodi: "S1 Keperawatan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nita Safitri", tahun: 2025, ptn: "STIKES Indramayu", prodi: "S1 Keperawatan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Valina Radhisty Susanto", tahun: 2025, ptn: "Universitas Muhammadiyah Yogyakarta (UMY)", prodi: "S1 Hubungan Internasional", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nenti Nurhayati", tahun: 2025, ptn: "Universitas Muhammadiyah Yogyakarta (UMY)", prodi: "S1 Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Rizky Nur Kamal", tahun: 2025, ptn: "ITPB Balongan (Akamigas)", prodi: "S1 Teknik Perminyakan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Fitrin Virgandini", tahun: 2025, ptn: "ITPB Balongan (Akamigas)", prodi: "S1 Teknik Lingkungan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Daffa Hafidz Saputra", tahun: 2025, ptn: "STTKD Yogyakarta", prodi: "D4 Manajemen Transportasi Udara", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Selviana", tahun: 2025, ptn: "STTKD Yogyakarta", prodi: "D3 Manajemen Transportasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nazwa Rachma Halim", tahun: 2025, ptn: "Universitas Swadaya Gunung Jati (UGJ)", prodi: "S1 Manajemen Bisnis", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nita Arti Afriliani", tahun: 2025, ptn: "Universitas Swadaya Gunung Jati (UGJ)", prodi: "S1 Pendidikan Bahasa Inggris", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Alfia Dea Akmali", tahun: 2025, ptn: "Universitas Muhammadiyah Kuningan", prodi: "S1 Farmasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Ghea Nauli Sabriyunita", tahun: 2025, ptn: "Universitas Mandiri Subang", prodi: "S1 Sistem Informasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Hafiza Jamalita", tahun: 2025, ptn: "Universitas Terbuka", prodi: "S1 PGSD (UT Karawang)", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Sabrina Fajrin", tahun: 2025, ptn: "Universitas Pasundan (UNPAS)", prodi: "S1 Teknologi Pangan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Sakira Nuaima", tahun: 2025, ptn: "Universitas Buana Perjuangan (UBP Karawang)", prodi: "S1 PGSD", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Armel Auliya Suherman", tahun: 2025, ptn: "UNJAYA Yogyakarta", prodi: "S1 Kebidanan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Amelia Putri", tahun: 2025, ptn: "Cruise World International Institute Yogyakarta", prodi: "Perhotelan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nur Azizah", tahun: 2025, ptn: "Cruise World International Institute Yogyakarta", prodi: "Perhotelan", jalur: "PTS / Swasta", nilai: 0 },
  // Angkatan / Tahun Masuk 2026
  { nama: "Siska Bunga", tahun: 2026, ptn: "UNSOED", prodi: "S1 Akuakultur", jalur: "SNBP", nilai: 0 },
  { nama: "M. Ubaidillah Habibie", tahun: 2026, ptn: "UNRI", prodi: "S1 Ilmu Administrasi", jalur: "SNBT", nilai: 0 },
  { nama: "Syarif Hidayatullah", tahun: 2026, ptn: "Universitas Singaperbangsa Karawang", prodi: "S1 Gizi", jalur: "SNBT", nilai: 0 },
  { nama: "Nabila Azzahra", tahun: 2026, ptn: "Universitas Singaperbangsa Karawang", prodi: "S1 Manajemen", jalur: "SNBT", nilai: 0 },
  { nama: "Zaskia Angelina", tahun: 2026, ptn: "UNSOED", prodi: "S1 Ilmu Komunikasi", jalur: "SNBT", nilai: 0 },
  { nama: "Ramdan Maulana Fadli", tahun: 2026, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "S1 Ekonomi Syariah", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Syerin Amaria Setyaji", tahun: 2026, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "S1 Tadris Kimia", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Aisyah", tahun: 2026, ptn: "UIN Bandung", prodi: "S1 Hukum Ekonomi Syariah (mua'malah)", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Nailal Muna", tahun: 2026, ptn: "UIN Profesor Kiai Haji Saifuddin Zuhri Purwokerto", prodi: "S1 Pengembangan Masyarakat Islam", jalur: "SPAN-PTKIN", nilai: 0 },
  { nama: "Syerin Amaria Setyaji", tahun: 2026, ptn: "Poltekkes Kemenkes Semarang", prodi: "Teknik Laboratorium Medis Sarjana Terapan", jalur: "Poltekkes", nilai: 0 },
  { nama: "Almira Salsabil", tahun: 2026, ptn: "Poltekkes Kemenkes Bandung", prodi: "D4 Kebidanan", jalur: "Poltekkes", nilai: 0 },
  { nama: "Aghni Rihatul", tahun: 2026, ptn: "Poltekkes Kemenkes Bandung", prodi: "S1 Farmasi", jalur: "Poltekkes", nilai: 0 },
  { nama: "Mawar Fadelia", tahun: 2026, ptn: "Poltekkes Kemenkes Jakarta III", prodi: "D4 Fisioterapi", jalur: "Poltekkes", nilai: 0 },
  { nama: "Al-Fathi Zihni", tahun: 2026, ptn: "UB", prodi: "S1 Peternakan", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Suhardi Marta", tahun: 2026, ptn: "UNNES", prodi: "S1 Teknik Elektro", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Nida Assyfa", tahun: 2026, ptn: "UNPAD", prodi: "S1 Teknologi Industri Pertanian", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Nadila Asifa", tahun: 2026, ptn: "UIN Siber Syekh Nurjati Cirebon", prodi: "S1 Pariwisata Syari'ah", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Zahra Alifah", tahun: 2026, ptn: "UNDIP", prodi: "S1 Kimia", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Nailal Muna", tahun: 2026, ptn: "UIN Bandung", prodi: "S1 Administrasi Publik", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Novia Humairoh", tahun: 2026, ptn: "UIN Bandung", prodi: "S1 Manajemen Pendidikan Islam", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Dudun Al-Hadad Alawi", tahun: 2026, ptn: "UIN Bandung", prodi: "S1 Ekonomi Syariah", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Nayla Fatika", tahun: 2026, ptn: "UNSOED", prodi: "S1 Farmasi", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Chikal Gio", tahun: 2026, ptn: "UIN Bandung", prodi: "S1 Tarbiyah dan Keguruan", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Fatih Musyafa", tahun: 2026, ptn: "UIN Sultan Maulana Hasanuddin Banten", prodi: "S1 Ekonomi dan Bisnis Islam", jalur: "Mandiri PTN", nilai: 0 },
  { nama: "Sugiarti", tahun: 2026, ptn: "Telkom University", prodi: "S1 Bisnis Digital", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Aurora Fathania", tahun: 2026, ptn: "Telkom University", prodi: "S1 Manajemen Bisnis", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Aisyah", tahun: 2026, ptn: "Universitas Muhammadiyah Yogyakarta (UMY)", prodi: "S1 Hukum", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Delima", tahun: 2026, ptn: "Universitas Buana Perjuangan (UBP Karawang)", prodi: "S1 Farmasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Farhana Azmi", tahun: 2026, ptn: "STIKES Indramayu", prodi: "S1 Perawat", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Tsita Fajri", tahun: 2026, ptn: "Universitas Wiralodra (UNWIR)", prodi: "S1 Ilmu Hukum", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Melinda Hardiyanti", tahun: 2026, ptn: "Institut Kesehatan Rajawali", prodi: "D3 Teknologi Laboratorium", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Ika Setia Putri", tahun: 2026, ptn: "UNJANI (Universitas Jenderal Achmad Yani)", prodi: "S1 Kedokteran Gigi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Khanza Aul", tahun: 2026, ptn: "Universitas Muhammadiyah Ahmad Dahlan Cirebon", prodi: "S1 Farmasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Khanza Nuzul", tahun: 2026, ptn: "Universitas Muhammadiyah Ahmad Dahlan Cirebon", prodi: "S1 Farmasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Raidah Nisa", tahun: 2026, ptn: "Universitas Subang", prodi: "S1 Agribisnis", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Sekar Sari", tahun: 2026, ptn: "Universitas YPIB Majalengka/Cirebon", prodi: "S1 Farmasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Yeter Yulianti", tahun: 2026, ptn: "Universitas Komputer Indonesia (UNIKOM)", prodi: "S1 Manajemen Pemasaran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Shella Muflihatun", tahun: 2026, ptn: "Universitas Swadaya Gunung Jati (UGJ)", prodi: "S1 Pendidikan Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Yasmin Putri Maharani", tahun: 2026, ptn: "Universitas Swadaya Gunung Jati (UGJ)", prodi: "S1 Pendidikan Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Nawwal", tahun: 2026, ptn: "Universitas Yogyakarta", prodi: "S1 Ilmu Komunikasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Devi Sinthia", tahun: 2026, ptn: "Universitas Terbuka", prodi: "S1 Sastra Bahasa Indonesia", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Khaleda", tahun: 2026, ptn: "UNJANI (Universitas Jenderal Achmad Yani)", prodi: "S1 Kesehatan Masyarakat", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Asti Wiranti", tahun: 2026, ptn: "Institut Kesehatan Rajawali", prodi: "D3 Teknologi Laboratorium Medis", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Ghina Febriana", tahun: 2026, ptn: "Telkom University", prodi: "S1 DKV", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Lutfytha Medina", tahun: 2026, ptn: "Universitas Trisakti", prodi: "S1 Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Muadzah Aulia", tahun: 2026, ptn: "Universitas Dian Nuswantoro (UDINUS)", prodi: "S1 Kesehatan Masyarakat", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Syifa Dea Syafira", tahun: 2026, ptn: "Universitas YPIB Majalengka/Cirebon", prodi: "S1 Farmasi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Natasha Dea", tahun: 2026, ptn: "Universitas Islam Bandung (UNISBA)", prodi: "S1 Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Devano Jibriel", tahun: 2026, ptn: "UNJANI (Universitas Jenderal Achmad Yani)", prodi: "S1 Metalurgi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Alwan", tahun: 2026, ptn: "Universitas Islam Bandung (UNISBA)", prodi: "S1 Manajemen", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Dumiali", tahun: 2026, ptn: "UNJANI (Universitas Jenderal Achmad Yani)", prodi: "S1 Kedokteran Gigi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Muhammad Fadli", tahun: 2026, ptn: "President University", prodi: "S1 Interior Desain", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Andika", tahun: 2026, ptn: "ITPB Balongan (Akamigas)", prodi: "S1 Teknik Lingkungan", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Fauzi Aziz", tahun: 2026, ptn: "Universitas Muhammadiyah Cirebon (UMC)", prodi: "S1 Management", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "M. Fahdan Al Majid", tahun: 2026, ptn: "Telkom University", prodi: "S1 Bisnis Digital", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "M. Budi Sutiyoso", tahun: 2026, ptn: "Universitas Islam Bandung (UNISBA)", prodi: "S1 Kedokteran", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Rafif Advyka", tahun: 2026, ptn: "Universitas Buana Perjuangan (UBP Karawang)", prodi: "S1 Manajemen", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Sofyan Ali Murtado", tahun: 2026, ptn: "Universitas Muhammadiyah Yogyakarta (UMY)", prodi: "S1 Agribisnis", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Mughit Afiyah Nafis", tahun: 2026, ptn: "Universitas Duta Bangsa Surakarta", prodi: "S1 Kedokteran Gigi", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Zhiko Ardio", tahun: 2026, ptn: "Institut Teknologi PLN (ITPLN)", prodi: "S1 Teknik Elektro", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Ananggi Nur Nur", tahun: 2026, ptn: "Universitas Komputer Indonesia (UNIKOM)", prodi: "S1 Teknik dan Ilmu Komputer", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Ibnu Shina", tahun: 2026, ptn: "Universitas Pertamina", prodi: "S1 Teknik Elektro", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Fidyan", tahun: 2026, ptn: "PTS / Kampus Swasta (Belum Terdata)", prodi: "S1 Manajemen", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "M. Adnaf Syahputra", tahun: 2026, ptn: "Universitas Pasundan (UNPAS)", prodi: "S1 Teknik Industri", jalur: "PTS / Swasta", nilai: 0 },
  { nama: "Sucipto Adi Nugroho", tahun: 2026, ptn: "Luar Negeri — Neijiang, China", prodi: "S1 Business Administration", jalur: "Beasiswa", nilai: 0 },
  { nama: "Nurcahyati", tahun: 2026, ptn: "POLINDRA", prodi: "S1 Sistem Informasi Kota Cerdas", jalur: "Beasiswa", nilai: 0 },
  { nama: "Resya Seftiyani", tahun: 2026, ptn: "POLINES", prodi: "S1 Akuntansi (POLINES / UNY)", jalur: "Proses Raport", nilai: 0 },
];
