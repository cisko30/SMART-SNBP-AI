// Menggabungkan data siswa yang sudah ada (v1.0) dengan data v2.0 menjadi BarisPemantauan.
// Fungsi murni: Antigravity cukup menyiapkan input dari store/hook yang sudah ada.
import { ringkasProfil, skorKongruensi, kategoriKongruensi, type Skor } from "./riasec";
import { hitungRisiko, type BobotRisiko, BOBOT_DEFAULT } from "./risiko";
import type { BarisPemantauan, KelengkapanTes, Pembiayaan, StatusKonseling } from "./pemantauan-filter";
import type { RiasecHasilDoc, SeleksiStatusDoc, KonselingDoc } from "./riasec-firestore";
import type { StatusSP } from "./seleksi";

/** Bentuk minimum data siswa v1.0 yang dibutuhkan. */
export interface SiswaSumber {
  siswaId: string; nama: string; nisn: string; jenisKelamin: "L" | "P"; angkatan: string;
  tingkat: "X" | "XI" | "XII"; rombel: string; jurusan: "IPA" | "IPS"; waliKelas: string; ruangTO?: string | null;
  statusSP: StatusSP; rataRapor: number | null; peringkatParalel: number | null;
  skorTO: { tanggal: string; PU: number; PPU: number; PBM: number; PK: number; LBI: number; LBE: number; PM: number }[];
  peluangSnbp?: "Tinggi" | "Sedang" | "Rendah" | null; // dari analysis.ts untuk Pilihan 1
  kodeRiasecPilihan1?: string | null; // kodeRiasec prodi Pilihan 1 dari Database PTN
  pembiayaan?: Pembiayaan; waOrtu?: string | null; hpSiswa?: string | null;
}

const SUBTES = ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"] as const;

export function bangunBaris(
  siswa: SiswaSumber[], hasil: RiasecHasilDoc[], seleksi: Map<string, SeleksiStatusDoc>, konseling: KonselingDoc[],
  bobot: BobotRisiko = BOBOT_DEFAULT, sekarang = new Date(),
): BarisPemantauan[] {
  const hasilPer = new Map<string, RiasecHasilDoc[]>();
  for (const h of hasil) hasilPer.set(h.siswaId, [...(hasilPer.get(h.siswaId) ?? []), h]);
  const konsPer = new Map<string, KonselingDoc[]>();
  for (const k of konseling) konsPer.set(k.siswaId, [...(konsPer.get(k.siswaId) ?? []), k]);

  return siswa.map((s) => {
    const hs = (hasilPer.get(s.siswaId) ?? []).filter((h) => !h.flagTesUlang)
      .sort((a, b) => a.tanggal.toMillis() - b.tanggal.toMillis());
    const semua = hasilPer.get(s.siswaId) ?? [];
    const terakhir = hs.at(-1);
    const tingkatAda = new Set(hs.map((h) => h.tingkat));
    const perluUlang = semua.length > 0 && hs.length === 0;
    const wajib: ("X" | "XI" | "XII")[] = s.tingkat === "X" ? ["X"] : s.tingkat === "XI" ? ["X", "XI"] : ["X", "XI", "XII"];
    const kelengkapanTes: KelengkapanTes = perluUlang ? "Perlu tes ulang" : hs.length === 0 ? "Belum"
      : wajib.every((t) => tingkatAda.has(t)) ? "Lengkap" : "Sebagian";
    const pertama = hs[0];
    const hurufPertamaBerubah = pertama && terakhir && pertama !== terakhir ? pertama.kode[0] !== terakhir.kode[0] : null;
    const profil = terakhir ? ringkasProfil(terakhir.skor as Skor, terakhir.skorMentah as Skor) : null;
    const kong = profil && s.kodeRiasecPilihan1 ? kategoriKongruensi(skorKongruensi(profil.kode, s.kodeRiasecPilihan1)) : null;

    const sel = seleksi.get(s.siswaId);
    const ks = (konsPer.get(s.siswaId) ?? []).sort((a, b) => b.tanggal.toMillis() - a.tanggal.toMillis());
    const statusKonseling: StatusKonseling = ks.length === 0 ? "Belum"
      : ks.some((k) => k.status === "Perlu tindak lanjut") ? "Perlu tindak lanjut"
      : ks.some((k) => k.status === "Terjadwal" && k.tanggal.toMillis() >= sekarang.getTime()) ? "Terjadwal" : "Selesai";
    const selesai = ks.filter((k) => k.status !== "Terjadwal");

    const toRata = s.skorTO.map((t) => SUBTES.reduce((a, k) => a + t[k], 0) / SUBTES.length);
    const toTerakhir = s.skorTO.at(-1);
    const subtesTerlemah = toTerakhir ? SUBTES.reduce((m, k) => (toTerakhir[k] < toTerakhir[m] ? k : m), SUBTES[0]) : null;

    const subKelompok = sel?.subKelompok ?? "C";
    const tahap = sel?.tahapSeleksi ?? "Belum Ditentukan";
    const jalurRencana = sel?.jalurRencana ?? [];
    const risiko = hitungRisiko({
      subKelompok, tahap, jalurRencana, statusSP: s.statusSP, skorTO: toRata,
      tanggalPengumumanEligible: sel?.tanggalPengumuman?.toDate() ?? null,
      konselingTerakhir: selesai[0]?.tanggal.toDate() ?? null,
      kongruensi: kong, profilDatar: profil ? profil.profilDatar : null, sekarang,
    }, bobot);

    return {
      siswaId: s.siswaId, nama: s.nama, nisn: s.nisn, jenisKelamin: s.jenisKelamin, angkatan: s.angkatan,
      tingkat: s.tingkat, rombel: s.rombel, jurusan: s.jurusan, waliKelas: s.waliKelas, ruangTO: s.ruangTO ?? null,
      subKelompok, tahap, jalurRencana,
      kodeRiasec: profil?.kode ?? null, kongruensi: kong, profilDatar: profil ? profil.profilDatar : null,
      kelengkapanTes, hurufPertamaBerubah,
      rataRapor: s.rataRapor, peringkatParalel: s.peringkatParalel,
      rataTO: toRata.length ? Math.round(toRata.at(-1)!) : null, subtesTerlemah, peluangSnbp: s.peluangSnbp ?? null,
      statusSP: s.statusSP, statusKonseling, risiko, pembiayaan: s.pembiayaan ?? "Tidak ada data",
      waOrtu: s.waOrtu ?? null, hpSiswa: s.hpSiswa ?? null,
    };
  });
}
