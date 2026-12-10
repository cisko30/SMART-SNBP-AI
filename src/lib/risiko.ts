// Indikator risiko / early warning (PRD v2.0 bagian 9.4). Bobot dapat diubah Guru BK.
import type { SubKelompok, TahapSeleksi, Jalur, StatusSP } from "./seleksi";
import type { KategoriKongruensi } from "./riasec";

export interface BobotRisiko {
  tidakEligibleTanpaRencana: number; belumKonseling14Hari: number; kongruensiRendah: number;
  profilDatarAtauBelumTes: number; trenTOMenurun: number; spAktif: number; tidakLolosSnbpBelumDaftarSnbt: number;
}
export const BOBOT_DEFAULT: BobotRisiko = {
  tidakEligibleTanpaRencana: 3, belumKonseling14Hari: 2, kongruensiRendah: 1,
  profilDatarAtauBelumTes: 1, trenTOMenurun: 1, spAktif: 1, tidakLolosSnbpBelumDaftarSnbt: 1,
};

export interface InputRisiko {
  subKelompok: SubKelompok;
  tahap: TahapSeleksi;
  jalurRencana: Jalur[];
  tanggalPengumumanEligible?: Date | null;
  konselingTerakhir?: Date | null;
  kongruensi?: KategoriKongruensi | null;
  profilDatar?: boolean | null; // null = belum tes
  skorTO: number[]; // urut waktu, rata-rata 7 subtes
  statusSP: StatusSP;
  sekarang?: Date;
}
export type TingkatRisiko = "Rendah" | "Sedang" | "Tinggi";

const HARI = 86_400_000;

export function trenMenurunBeruntun(skor: number[], kali = 2): boolean {
  if (skor.length < kali + 1) return false;
  const akhir = skor.slice(-(kali + 1));
  for (let i = 1; i < akhir.length; i++) if (!(akhir[i] < akhir[i - 1])) return false;
  return true;
}

export function hitungRisiko(x: InputRisiko, b: BobotRisiko = BOBOT_DEFAULT) {
  const now = x.sekarang ?? new Date();
  const alasan: string[] = [];
  let skor = 0;
  const tambah = (cond: boolean, poin: number, teks: string) => { if (cond) { skor += poin; alasan.push(teks); } };
  const tidakEligible = ["B1", "B2", "B3"].includes(x.subKelompok);
  tambah(tidakEligible && x.jalurRencana.length === 0, b.tidakEligibleTanpaRencana, "Tidak eligible dan belum ada rencana jalur");
  const lewat14 = x.tanggalPengumumanEligible ? now.getTime() - x.tanggalPengumumanEligible.getTime() > 14 * HARI : false;
  const sudahKonselingSetelah = x.konselingTerakhir && x.tanggalPengumumanEligible ? x.konselingTerakhir >= x.tanggalPengumumanEligible : false;
  tambah(lewat14 && !sudahKonselingSetelah, b.belumKonseling14Hari, "Belum konseling > 14 hari setelah pengumuman");
  tambah(x.kongruensi === "Rendah", b.kongruensiRendah, "Kongruensi pilihan prodi rendah");
  tambah(x.profilDatar == null || x.profilDatar === true, b.profilDatarAtauBelumTes, x.profilDatar == null ? "Belum tes RIASEC" : "Profil minat datar");
  tambah(trenMenurunBeruntun(x.skorTO), b.trenTOMenurun, "Skor Try Out turun 2 kali berturut-turut");
  tambah(x.statusSP !== "Tidak Ada", b.spAktif, `Status ${x.statusSP}`);
  tambah(x.tahap === "Tidak Lolos SNBP" && !x.jalurRencana.includes("SNBT"), b.tidakLolosSnbpBelumDaftarSnbt, "Tidak lolos SNBP, belum terdaftar SNBT");
  skor = Math.min(10, skor);
  const tingkat: TingkatRisiko = skor >= 6 ? "Tinggi" : skor >= 3 ? "Sedang" : "Rendah";
  return { skor, tingkat, alasan };
}
