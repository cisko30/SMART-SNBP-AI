// Mesin filter Ruang Pemantauan (PRD v2.0 bagian 9.2–9.3).
// Aturan: DAN antar-kategori, ATAU di dalam satu kategori. Filter disimpan di query string URL.
import type { SubKelompok, TahapSeleksi, Jalur, StatusSP } from "./seleksi";
import type { Tipe, KategoriKongruensi } from "./riasec";
import type { TingkatRisiko } from "./risiko";

export type StatusKonseling = "Belum" | "Terjadwal" | "Selesai" | "Perlu tindak lanjut";
export type KelengkapanTes = "Lengkap" | "Sebagian" | "Belum" | "Perlu tes ulang";
export type Pembiayaan = "KIP/PIP" | "Minat KIP-K" | "Tidak ada data";

/** Satu baris siswa yang sudah digabung dari semua sumber data (lihat pemantauan-data.ts). */
export interface BarisPemantauan {
  siswaId: string; nama: string; nisn: string; jenisKelamin: "L" | "P";
  angkatan: string; tingkat: "X" | "XI" | "XII"; rombel: string; jurusan: "IPA" | "IPS"; waliKelas: string;
  ruangTO?: string | null;
  subKelompok: SubKelompok; tahap: TahapSeleksi; jalurRencana: Jalur[];
  kodeRiasec: string | null; kongruensi: KategoriKongruensi | null; profilDatar: boolean | null;
  kelengkapanTes: KelengkapanTes; hurufPertamaBerubah: boolean | null;
  rataRapor: number | null; peringkatParalel: number | null; rataTO: number | null; subtesTerlemah: string | null;
  peluangSnbp: "Tinggi" | "Sedang" | "Rendah" | null;
  statusSP: StatusSP; statusKonseling: StatusKonseling; risiko: { skor: number; tingkat: TingkatRisiko; alasan: string[] };
  pembiayaan: Pembiayaan; waOrtu?: string | null; hpSiswa?: string | null;
}

export interface FilterPemantauan {
  q?: string;
  angkatan?: string[]; tingkat?: string[]; rombel?: string[]; jurusan?: string[]; waliKelas?: string[]; ruangTO?: string[];
  subKelompok?: SubKelompok[]; tahap?: TahapSeleksi[]; jalur?: Jalur[];
  huruf?: Tipe[]; kongruensi?: (KategoriKongruensi | "Belum ada")[]; diferensiasi?: ("Datar" | "Terarah")[];
  kelengkapanTes?: KelengkapanTes[]; minatBerubah?: ("Ya" | "Tidak")[];
  raporMin?: number; raporMax?: number; peringkatMin?: number; peringkatMax?: number;
  toMin?: number; toMax?: number; subtesTerlemah?: string[]; peluang?: string[];
  sp?: StatusSP[]; konseling?: StatusKonseling[]; risiko?: TingkatRisiko[]; pembiayaan?: Pembiayaan[]; jk?: ("L" | "P")[];
}

const ARRAY_KEYS = ["angkatan", "tingkat", "rombel", "jurusan", "waliKelas", "ruangTO", "subKelompok", "tahap", "jalur", "huruf",
  "kongruensi", "diferensiasi", "kelengkapanTes", "minatBerubah", "subtesTerlemah", "peluang", "sp", "konseling", "risiko", "pembiayaan", "jk"] as const;
const NUM_KEYS = ["raporMin", "raporMax", "peringkatMin", "peringkatMax", "toMin", "toMax"] as const;

/** Filter yang hanya boleh dipakai Guru BK (PRD 9.6). */
export const FILTER_KHUSUS_BK: (keyof FilterPemantauan)[] = ["sp"];

function inSet<T>(sel: T[] | undefined, v: T | null | undefined) { return !sel || sel.length === 0 || (v != null && sel.includes(v)); }
function inRange(v: number | null, min?: number, max?: number) {
  if (min == null && max == null) return true;
  if (v == null) return false;
  return (min == null || v >= min) && (max == null || v <= max);
}

export function cocok(b: BarisPemantauan, f: FilterPemantauan): boolean {
  if (f.q) { const q = f.q.toLowerCase(); if (!b.nama.toLowerCase().includes(q) && !b.nisn.includes(q)) return false; }
  return inSet(f.angkatan, b.angkatan) && inSet(f.tingkat, b.tingkat) && inSet(f.rombel, b.rombel) && inSet(f.jurusan, b.jurusan)
    && inSet(f.waliKelas, b.waliKelas) && inSet(f.ruangTO, b.ruangTO)
    && inSet(f.subKelompok, b.subKelompok) && inSet(f.tahap, b.tahap)
    && (!f.jalur?.length || f.jalur.some((j) => b.jalurRencana.includes(j)))
    && inSet(f.huruf, (b.kodeRiasec?.[0] as Tipe) ?? null)
    && inSet(f.kongruensi, b.kongruensi ?? "Belum ada")
    && inSet(f.diferensiasi, b.profilDatar == null ? null : b.profilDatar ? "Datar" : "Terarah")
    && inSet(f.kelengkapanTes, b.kelengkapanTes)
    && inSet(f.minatBerubah, b.hurufPertamaBerubah == null ? null : b.hurufPertamaBerubah ? "Ya" : "Tidak")
    && inRange(b.rataRapor, f.raporMin, f.raporMax) && inRange(b.peringkatParalel, f.peringkatMin, f.peringkatMax)
    && inRange(b.rataTO, f.toMin, f.toMax) && inSet(f.subtesTerlemah, b.subtesTerlemah) && inSet(f.peluang, b.peluangSnbp)
    && inSet(f.sp, b.statusSP) && inSet(f.konseling, b.statusKonseling) && inSet(f.risiko, b.risiko.tingkat)
    && inSet(f.pembiayaan, b.pembiayaan) && inSet(f.jk, b.jenisKelamin);
}

export interface Pengguna { peran: "admin_bk" | "wali_kelas" | "siswa"; rombelBinaan?: string[] }

/** Menerapkan batas akses peran sebelum filter pengguna (walas hanya kelas binaan, tanpa filter SP). */
export function terapkanFilter(rows: BarisPemantauan[], f: FilterPemantauan, user: Pengguna): BarisPemantauan[] {
  if (user.peran === "siswa") return [];
  const aman: FilterPemantauan = { ...f };
  let basis = rows;
  if (user.peran === "wali_kelas") {
    const binaan = user.rombelBinaan ?? [];
    basis = rows.filter((r) => binaan.includes(r.rombel));
    for (const k of FILTER_KHUSUS_BK) delete aman[k];
  }
  return basis.filter((r) => cocok(r, aman));
}

export function keURL(f: FilterPemantauan): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  for (const k of ARRAY_KEYS) { const v = f[k] as string[] | undefined; if (v?.length) p.set(k, v.join(",")); }
  for (const k of NUM_KEYS) { const v = f[k]; if (v != null) p.set(k, String(v)); }
  return p;
}
export function dariURL(p: URLSearchParams | Record<string, string | undefined>): FilterPemantauan {
  const get = (k: string) => (p instanceof URLSearchParams ? p.get(k) : p[k]) ?? null;
  const f: FilterPemantauan = {};
  const q = get("q"); if (q) f.q = q;
  for (const k of ARRAY_KEYS) { const v = get(k); if (v) (f as Record<string, unknown>)[k] = v.split(",").filter(Boolean); }
  for (const k of NUM_KEYS) { const v = get(k); if (v != null && v !== "" && !Number.isNaN(Number(v))) (f as Record<string, unknown>)[k] = Number(v); }
  return f;
}
export function jumlahFilterAktif(f: FilterPemantauan) {
  return Object.entries(f).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v != null && v !== "")).length;
}

/** Ruang bawaan (PRD 9.3). */
export const RUANG_BAWAAN: { id: string; nama: string; filter: FilterPemantauan }[] = [
  { id: "tidak-eligible", nama: "Semua Tidak Eligible", filter: { tingkat: ["XII"], subKelompok: ["B1", "B2", "B3"] } },
  { id: "eligible-belum-final", nama: "Eligible belum finalisasi pilihan", filter: { tingkat: ["XII"], subKelompok: ["A"], tahap: ["Eligible"] } },
  { id: "risiko-tinggi", nama: "Risiko tinggi", filter: { risiko: ["Tinggi"] } },
  { id: "belum-tes", nama: "Belum tes RIASEC", filter: { kelengkapanTes: ["Belum", "Perlu tes ulang"] } },
  { id: "transisi-snbt", nama: "Tidak lolos SNBP – transisi SNBT", filter: { tahap: ["Tidak Lolos SNBP"] } },
];

export function ringkasan(rows: BarisPemantauan[]) {
  const hitung = <K extends string>(f: (r: BarisPemantauan) => K | null) => {
    const m: Record<string, number> = {}; for (const r of rows) { const k = f(r) ?? "Belum ada"; m[k] = (m[k] ?? 0) + 1; } return m;
  };
  const rapor = rows.map((r) => r.rataRapor).filter((v): v is number => v != null);
  return {
    total: rows.length,
    huruf: hitung((r) => (r.kodeRiasec?.[0] ?? null)),
    subKelompok: hitung((r) => r.subKelompok),
    kongruensi: hitung((r) => r.kongruensi),
    risiko: hitung((r) => r.risiko.tingkat),
    rataRapor: rapor.length ? rapor.reduce((a, b) => a + b, 0) / rapor.length : null,
  };
}

/** Tautan wa.me berisi pesan siap kirim (tidak mengirim otomatis, PRD 9.5). */
export function tautanWA(nomor: string | null | undefined, pesan: string): string | null {
  if (!nomor) return null;
  let n = nomor.replace(/\D/g, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  if (!n.startsWith("62")) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(pesan)}`;
}
export const TEMPLAT_WA = {
  undanganKonseling: (nama: string, tanggal: string) =>
    `Assalamu'alaikum Bapak/Ibu orang tua/wali ${nama}. Kami dari BK SMA NU Kaplongan mengundang ananda ${nama} untuk sesi konseling perencanaan studi lanjut pada ${tanggal}. Terima kasih.`,
  pengingatTes: (nama: string) =>
    `Halo ${nama}, tes minat karir (RIASEC) sudah dibuka di SMART SNBP AI menu Tes Minat. Mohon dikerjakan sebelum sesi ditutup. Terima kasih.`,
};
