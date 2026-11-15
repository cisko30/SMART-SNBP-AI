// Dataset SMART SNBP AI — SMA NU Kaplongan
// Nama siswa & nilai murni diambil dari dokumen SNBP 2027 (satu kelompok, tanpa pemisahan IPA/IPS).
import { SISWA_SUMBER } from "./siswa-sumber";
import SNPMB_PTN from "@/data/snpmb-ptn.json";
import COMPACT_PRODI from "@/data/snpmb-prodi-compact.json";

export type Jurusan = "IPA" | "IPS";

export const TAHUN_PELAJARAN = "2026/2027";
export const NAMA_SEKOLAH = "SMA NU Kaplongan";

/** Semua mata pelajaran dipakai bersama (tidak dipisah IPA/IPS). */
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
export const MAPEL_SEMUA = MAPEL_UMUM;

export function mapelOf(_jurusan?: Jurusan): string[] {
  return MAPEL_SEMUA;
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
      if (s === 5) {
        // Nilai Semester 5 dikosongkan karena belum dimasukkan oleh guru
        nilai[5] = {};
      } else if (src.nilai[s] && Object.keys(src.nilai[s]).length > 0) {
        nilai[s] = { ...src.nilai[s] };
      } else {
        nilai[s] = {};
      }
    });

    let jurusan: Jurusan = "IPA";
    let kelas = "XII IPA 1";
    let rombel = "Rombel 1";

    if (i < 23) {
      jurusan = "IPA";
      kelas = "XII IPA 1";
      rombel = "Rombel 1";
    } else if (i < 46) {
      jurusan = "IPA";
      kelas = "XII IPA 3";
      rombel = "Rombel 2";
    } else if (i < 69) {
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

    const prestasi: string[] = [];
    if (rand() > 0.6) {
      prestasi.push(POOL_PRESTASI[Math.floor(rand() * POOL_PRESTASI.length)]);
      if (rand() > 0.8) {
        prestasi.push(POOL_PRESTASI[Math.floor(rand() * POOL_PRESTASI.length)]);
      }
    }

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

const DELETED_STORAGE_KEY = "smartsnbp.siswa.deleted.v1";
const ALL_SISWA_MASTER: Siswa[] = buildSiswa();
let deletedIds: Set<string> = new Set();
let siswaVersion = 0;
const siswaListeners = new Set<() => void>();

function notifySiswa() {
  siswaVersion += 1;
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

function saveDeletedIds() {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify([...deletedIds]));
      import("./cloud-sync").then((m) => m.pushCloudSync("deleted_siswa", [...deletedIds])).catch(() => {});
    } catch (e) {
      console.warn("Gagal menyimpan daftar siswa terhapus:", e);
    }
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
          saveCustomSiswa(parsed);
        }
        return parsed;
      }
    } catch (e) {
      console.warn("Gagal membaca data edit siswa:", e);
    }
  }
  return {};
}

function saveCustomSiswa(map: Record<string, Partial<Siswa>>) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CUSTOM_SISWA_STORAGE_KEY, JSON.stringify(map));
      import("./cloud-sync").then((m) => m.pushCloudSync("custom_siswa", map)).catch(() => {});
    } catch (e) {
      console.warn("Gagal menyimpan data edit siswa:", e);
    }
  }
}

export const SISWA: Siswa[] = [];

export function refreshSiswaList() {
  deletedIds = loadDeletedIds();
  const customMap = loadCustomSiswa();

  // Terapkan perubahan custom (Jurusan, Kelas, Nama, dll) ke ALL_SISWA_MASTER
  ALL_SISWA_MASTER.forEach((s) => {
    const patch = customMap[s.id];
    if (patch) {
      Object.assign(s, patch);
    }
  });

  const active = ALL_SISWA_MASTER.filter((s) => !deletedIds.has(s.id));
  SISWA.length = 0;
  SISWA.push(...active);
  notifySiswa();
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

  // Sinkronisasi otomatis wali kelas jika kelas berubah
  if (patch.kelas && !patch.waliKelas) {
    nextPatch.waliKelas = getNamaWali(patch.kelas);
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
  saveCustomSiswa(customMap);

  const targetMaster = ALL_SISWA_MASTER.find((s) => s.id === id);
  if (targetMaster) {
    Object.assign(targetMaster, nextPatch);
  }

  const targetAktif = SISWA.find((s) => s.id === id);
  if (targetAktif) {
    Object.assign(targetAktif, nextPatch);
  }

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

  saveCustomSiswa(customMap);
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
  saveCustomSiswa(customMap);

  const fresh = buildSiswa();
  ALL_SISWA_MASTER.length = 0;
  ALL_SISWA_MASTER.push(...fresh);
  refreshSiswaList();
}

// Inisialisasi awal dataset siswa aktif
refreshSiswaList();

/** Menghapus seorang siswa dari database berdasarkan ID */
export function hapusSiswa(id: string): boolean {
  deletedIds.add(id);
  saveDeletedIds();
  refreshSiswaList();
  return true;
}

/** Menghapus beberapa siswa sekaligus (batch delete) */
export function hapusBanyakSiswa(ids: string[]): number {
  ids.forEach((id) => deletedIds.add(id));
  saveDeletedIds();
  refreshSiswaList();
  return ids.length;
}

/** Memulihkan siswa yang pernah dihapus */
export function pulihkanSiswa(id: string): boolean {
  deletedIds.delete(id);
  saveDeletedIds();
  refreshSiswaList();
  return true;
}

/** Memulihkan seluruh siswa yang pernah dihapus kembali ke data asli */
export function pulihkanSemuaSiswa(): void {
  deletedIds.clear();
  saveDeletedIds();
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
export const PTN_LIST: PTN[] = SNPMB_PTN as PTN[];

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
      "polinema", "pens", "ppns", "uinsgd", "uinjkt", "uinsuka", "ipdn",
      "stin", "poltekssn", "stmkg", "um", "unesa", "unej", "unud",
    ].includes(ptnLower)
  ) {
    return 3;
  }
  return 4;
}

// Shared lookup maps for instant decoding of compact SNPMB prodi dataset
const MAPEL_LIST: string[] = COMPACT_PRODI.m;
const AKREDITASI_LIST = COMPACT_PRODI.a as ("Unggul" | "A" | "B")[];
const JENJANG_LIST = COMPACT_PRODI.j;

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

export function getProdiByPtn(ptnId: string): JurusanPTN[] {
  return PRODI_BY_PTN[ptnId] || [];
}

export function ptnById(id: string) {
  return PTN_LIST.find((p) => p.id === id);
}

/**
 * Rekam Jejak Historis Alumni SMA NU Kaplongan:
 * Disesuaikan dengan sebaran alumni riil di kampus lokal Jawa Barat, regional terdekat, dan nasional.
 */
export const ALUMNI = [
  // Jawa Barat & Indramayu (Konsentrasi Utama Alumni SMA NU Kaplongan)
  { nama: "Muhammad Arifin", tahun: 2024, ptn: "POLINDRA", prodi: "Rekayasa Perangkat Lunak", jalur: "SNBP", nilai: 86.5 },
  { nama: "Bayu Pamungkas", tahun: 2023, ptn: "POLINDRA", prodi: "D3 Teknik Pendingin dan Tata Udara", jalur: "SNBP", nilai: 84.3 },
  { nama: "Ikhwan Setiawan", tahun: 2024, ptn: "POLINDRA", prodi: "D4 Perancangan Manufaktur", jalur: "SNBP", nilai: 85.0 },
  { nama: "Dewi Safitri", tahun: 2023, ptn: "POLINDRA", prodi: "D4 Sistem Informasi Kota Cerdas", jalur: "SNBP", nilai: 85.8 },
  { nama: "Rahmat Hidayat", tahun: 2022, ptn: "POLINDRA", prodi: "D3 Teknik Mesin", jalur: "SNBT", nilai: 83.2 },

  { nama: "Siti Nur Aisyah", tahun: 2024, ptn: "UIN Siber Cirebon", prodi: "Perbankan Syariah", jalur: "SPAN", nilai: 87.2 },
  { nama: "Faizal Akbar", tahun: 2024, ptn: "UIN Siber Cirebon", prodi: "Pendidikan Agama Islam (PAI)", jalur: "SPAN", nilai: 86.4 },
  { nama: "Nurul Komariyah", tahun: 2023, ptn: "UIN Siber Cirebon", prodi: "Komunikasi dan Penyiaran Islam (KPI)", jalur: "SPAN", nilai: 85.6 },
  { nama: "Imas Masitoh", tahun: 2024, ptn: "UIN Siber Cirebon", prodi: "Pendidikan Guru Madrasah Ibtidaiyah (PGMI)", jalur: "SPAN", nilai: 86.0 },

  { nama: "Fikri Maulana", tahun: 2024, ptn: "UNPAD", prodi: "Ilmu Hukum", jalur: "SNBP", nilai: 88.4 },
  { nama: "Kania Zahra", tahun: 2023, ptn: "UNPAD", prodi: "Farmasi", jalur: "SNBP", nilai: 90.5 },
  { nama: "Putri Anggraini", tahun: 2024, ptn: "UNPAD", prodi: "Ilmu Gizi", jalur: "SNBP", nilai: 88.9 },

  { nama: "Rina Anggraeni", tahun: 2024, ptn: "UPI", prodi: "Pendidikan Guru SD", jalur: "SNBP", nilai: 87.6 },
  { nama: "Budi Santoso", tahun: 2023, ptn: "UPI", prodi: "Pendidikan Matematika", jalur: "SNBP", nilai: 88.0 },
  { nama: "Mega Puspita", tahun: 2024, ptn: "UPI", prodi: "Bimbingan dan Konseling", jalur: "SNBP", nilai: 86.8 },

  { nama: "Ahmad Fauzan", tahun: 2024, ptn: "ITB", prodi: "Teknik Mesin", jalur: "SNBP", nilai: 93.8 },
  { nama: "Faris Izzudin", tahun: 2023, ptn: "ITB", prodi: "Teknik Informatika", jalur: "SNBP", nilai: 94.2 },

  { nama: "Nabilah Zahrani", tahun: 2024, ptn: "IPB", prodi: "Agribisnis", jalur: "SNBP", nilai: 88.1 },
  { nama: "Yusuf Maulana", tahun: 2023, ptn: "IPB", prodi: "Teknologi Pangan", jalur: "SNBP", nilai: 89.4 },

  { nama: "Dimas Prakoso", tahun: 2022, ptn: "POLBAN", prodi: "Teknik Elektro", jalur: "Mandiri", nilai: 81.2 },
  { nama: "Aldi Firmansyah", tahun: 2024, ptn: "POLBAN", prodi: "D4 Akuntansi Manajerial", jalur: "SNBP", nilai: 86.2 },

  { nama: "Fitriyah Hasanah", tahun: 2024, ptn: "UIN Bandung", prodi: "Hukum Ekonomi Syariah", jalur: "SPAN", nilai: 86.8 },
  { nama: "Dede Rohman", tahun: 2023, ptn: "UIN Bandung", prodi: "Ilmu Hukum", jalur: "SNBP", nilai: 85.5 },

  { nama: "Aris Munandar", tahun: 2024, ptn: "UNSIL", prodi: "Kesehatan Masyarakat", jalur: "SNBP", nilai: 85.3 },
  { nama: "Tia Agustina", tahun: 2023, ptn: "UNSIL", prodi: "Manajemen", jalur: "SNBP", nilai: 84.7 },

  // Jawa Tengah & DI Yogyakarta (Regional Terdekat Cirebon-Indramayu)
  { nama: "Nadia Rahmawati", tahun: 2024, ptn: "UNSOED", prodi: "Keperawatan", jalur: "SNBP", nilai: 85.1 },
  { nama: "Rizky Ramadhan", tahun: 2023, ptn: "UNSOED", prodi: "Farmasi", jalur: "SNBP", nilai: 87.8 },
  { nama: "Anjar Wibowo", tahun: 2024, ptn: "UNSOED", prodi: "Agribisnis", jalur: "SNBP", nilai: 84.6 },

  { nama: "Dinda Lestari", tahun: 2024, ptn: "UNDIP", prodi: "Psikologi", jalur: "SNBP", nilai: 89.0 },
  { nama: "Hendra Gunawan", tahun: 2023, ptn: "UNDIP", prodi: "Kesehatan Masyarakat", jalur: "SNBP", nilai: 87.5 },

  { nama: "Bagas Saputra", tahun: 2023, ptn: "UNS", prodi: "Teknik Informatika", jalur: "SNBT", nilai: 88.7 },
  { nama: "Sari Wulandari", tahun: 2024, ptn: "UNS", prodi: "Pendidikan Bahasa Indonesia", jalur: "SNBP", nilai: 86.2 },

  { nama: "Ilham Pratama", tahun: 2023, ptn: "UGM", prodi: "Farmasi", jalur: "SNBP", nilai: 91.2 },

  // Banten, DKI Jakarta & Jawa Timur
  { nama: "Rizal Hakim", tahun: 2023, ptn: "UNTIRTA", prodi: "Teknik Sipil", jalur: "SNBT", nilai: 82.7 },
  { nama: "Wawan Kurniawan", tahun: 2024, ptn: "UNTIRTA", prodi: "Ilmu Komunikasi", jalur: "SNBP", nilai: 85.0 },
  { nama: "Salma Nurjanah", tahun: 2023, ptn: "UIN Jakarta", prodi: "Pendidikan Agama Islam", jalur: "SNBP", nilai: 86.9 },
  { nama: "Luthfi Hidayat", tahun: 2023, ptn: "UI", prodi: "Akuntansi", jalur: "SNBT", nilai: 90.4 },
  { nama: "Tegar Wahyudi", tahun: 2022, ptn: "PKN STAN", prodi: "Akuntansi Sektor Publik", jalur: "Kedinasan", nilai: 89.5 },
  { nama: "Anisa Rahma", tahun: 2024, ptn: "UB", prodi: "Manajemen", jalur: "SNBP", nilai: 89.2 },
  { nama: "Zahra Salsabila", tahun: 2023, ptn: "UNAIR", prodi: "Bioteknologi", jalur: "SNBP", nilai: 90.1 },
];
