// Status seleksi & pengelompokan riset (PRD v2.0 bagian 8.5).
export type StatusSP = "Tidak Ada" | "SP 1" | "SP 2" | "SP 3";
export type StatusEligible = "Eligible" | "Tidak Eligible" | "Belum Ditentukan";
export type SubKelompok = "A" | "B1" | "B2" | "B3" | "C";

export const LABEL_SUBKELOMPOK: Record<SubKelompok, string> = {
  A: "Eligible SNBP",
  B1: "Tidak Eligible – di luar kuota",
  B2: "Tidak Eligible – kedisiplinan",
  B3: "Tidak Eligible – administrasi",
  C: "Belum ditentukan",
};
/** Label yang boleh dilihat siswa (bahasa positif, PRD 14). */
export const LABEL_SISWA: Record<SubKelompok, string> = {
  A: "Eligible SNBP", B1: "Jalur SNBT & lainnya", B2: "Jalur SNBT & lainnya", B3: "Jalur SNBT & lainnya", C: "Menunggu pengumuman",
};

export const TAHAP_SELEKSI = [
  "Belum Ditentukan", "Eligible", "Tidak Eligible", "Terdaftar SNBP", "Lolos SNBP", "Tidak Lolos SNBP",
  "Persiapan SNBT", "Terdaftar SNBT", "Lolos SNBT", "Tidak Lolos SNBT", "Jalur Lain", "Status Akhir",
] as const;
export type TahapSeleksi = (typeof TAHAP_SELEKSI)[number];

export const JALUR = ["SNBP", "SNBT", "SPAN-PTKIN", "UM-PTKIN", "Mandiri", "Kedinasan", "PTS", "Kerja", "Wirausaha"] as const;
export type Jalur = (typeof JALUR)[number];

/** Transisi yang diizinkan (agar papan Kanban tidak bisa memindah tahap sembarangan). */
export const TRANSISI: Record<TahapSeleksi, TahapSeleksi[]> = {
  "Belum Ditentukan": ["Eligible", "Tidak Eligible"],
  Eligible: ["Terdaftar SNBP", "Tidak Eligible", "Persiapan SNBT"],
  "Tidak Eligible": ["Persiapan SNBT", "Jalur Lain", "Eligible"],
  "Terdaftar SNBP": ["Lolos SNBP", "Tidak Lolos SNBP"],
  "Lolos SNBP": ["Status Akhir"],
  "Tidak Lolos SNBP": ["Persiapan SNBT", "Jalur Lain"],
  "Persiapan SNBT": ["Terdaftar SNBT", "Jalur Lain"],
  "Terdaftar SNBT": ["Lolos SNBT", "Tidak Lolos SNBT"],
  "Lolos SNBT": ["Status Akhir"],
  "Tidak Lolos SNBT": ["Jalur Lain"],
  "Jalur Lain": ["Status Akhir"],
  "Status Akhir": [],
};
export const bolehPindah = (dari: TahapSeleksi, ke: TahapSeleksi) => TRANSISI[dari].includes(ke);

export interface SiswaUntukEligible {
  siswaId: string;
  jurusan: "IPA" | "IPS";
  rataRapor: number | null; // rata-rata semester 1–5
  statusSP: StatusSP;
  dataLengkap: boolean; // nilai 5 semester & biodata PDSS lengkap
  aktif: boolean;
}

export interface OpsiKuota {
  persen: number; // 40 untuk akreditasi A
  mode: "sekolah" | "perJurusan"; // perJurusan = kuota dibagi proporsional jumlah siswa per jurusan
  ditetapkan: boolean; // false = semua C
}

export interface HasilEligible { siswaId: string; subKelompok: SubKelompok; peringkat: number | null; status: StatusEligible }

/**
 * Menetapkan status Eligible berdasarkan kuota persen dari jumlah siswa aktif.
 * Siswa ber-SP atau data tidak lengkap dikeluarkan dari antrean, lalu kursinya diisi peringkat berikutnya.
 * Hasil ini adalah usulan sistem; Guru BK tetap dapat mengoreksi (PRD 13.4).
 */
export function hitungEligible(siswa: SiswaUntukEligible[], opsi: OpsiKuota): HasilEligible[] {
  const aktif = siswa.filter((s) => s.aktif);
  if (!opsi.ditetapkan) return aktif.map((s) => ({ siswaId: s.siswaId, subKelompok: "C", peringkat: null, status: "Belum Ditentukan" }));
  const grup: Record<string, SiswaUntukEligible[]> =
    opsi.mode === "sekolah" ? { semua: aktif } : { IPA: aktif.filter((s) => s.jurusan === "IPA"), IPS: aktif.filter((s) => s.jurusan === "IPS") };
  const hasil: HasilEligible[] = [];
  for (const anggota of Object.values(grup)) {
    const kuota = Math.floor((anggota.length * opsi.persen) / 100);
    const urut = [...anggota].sort((a, b) => (b.rataRapor ?? -1) - (a.rataRapor ?? -1));
    let terisi = 0;
    urut.forEach((s, i) => {
      const peringkat = i + 1;
      let sub: SubKelompok;
      if (!s.dataLengkap || s.rataRapor == null) sub = "B3";
      else if (s.statusSP !== "Tidak Ada") sub = "B2";
      else if (terisi < kuota) { sub = "A"; terisi++; }
      else sub = "B1";
      hasil.push({ siswaId: s.siswaId, subKelompok: sub, peringkat, status: sub === "A" ? "Eligible" : "Tidak Eligible" });
    });
  }
  return hasil;
}
