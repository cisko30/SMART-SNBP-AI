// Perhitungan skor RIASEC sesuai PRD v2.0 bagian 8.4 & 8.6.
import { BUTIR_RIASEC, type ButirRiasec } from "./riasec-items";
import { spearman } from "./riset-stats";

export type Tipe = "R" | "I" | "A" | "S" | "E" | "C";
export const TIPE: Tipe[] = ["R", "I", "A", "S", "E", "C"]; // urutan heksagon Holland

export const NAMA_TIPE: Record<Tipe, { nama: string; ringkas: string }> = {
  R: { nama: "Realistic", ringkas: "Suka kerja praktik, alat, mesin, dan alam terbuka." },
  I: { nama: "Investigative", ringkas: "Suka meneliti, menganalisis, dan memecahkan masalah ilmiah." },
  A: { nama: "Artistic", ringkas: "Suka berekspresi, mencipta, seni, dan bahasa." },
  S: { nama: "Social", ringkas: "Suka membantu, mengajar, dan merawat orang lain." },
  E: { nama: "Enterprising", ringkas: "Suka memimpin, meyakinkan orang, dan berbisnis." },
  C: { nama: "Conventional", ringkas: "Suka data, keteraturan, dan administrasi." },
};

export type Skor = Record<Tipe, number>;
export type Konsistensi = "Tinggi" | "Sedang" | "Rendah";
export type KategoriKongruensi = "Tinggi" | "Sedang" | "Rendah";

export interface HasilRiasec {
  skorMentah: Skor; // 10–50
  skor: Skor; // 0–100
  kode: string; // 3 huruf, mis. "ISA"
  seimbang: Tipe[]; // tipe yang selisihnya ≤ 2 poin mentah dengan tipe sebelumnya di urutan teratas
  diferensiasi: number; // 0–100
  profilDatar: boolean;
  konsistensi: Konsistensi;
}

export const AMBANG_PROFIL_DATAR = 20;
export const AMBANG_SEIMBANG_MENTAH = 2;

const kosong = (): Skor => ({ R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 });

export function hitungSkor(jawaban: Record<string, number>, butir: ButirRiasec[] = BUTIR_RIASEC): HasilRiasec {
  const mentah = kosong();
  const jumlah = kosong();
  for (const b of butir) {
    const v = jawaban[b.id];
    if (v == null) continue;
    if (!Number.isInteger(v) || v < 1 || v > 5) throw new Error(`Jawaban butir ${b.id} harus 1–5`);
    mentah[b.tipe] += v;
    jumlah[b.tipe] += 1;
  }
  const skor = kosong();
  for (const t of TIPE) {
    const n = jumlah[t];
    if (n === 0) throw new Error(`Belum ada jawaban untuk tipe ${t}`);
    // normalisasi berbasis jumlah butir terjawab per tipe agar adil bila ada butir kosong
    skor[t] = Math.round(((mentah[t] - n) / (4 * n)) * 100);
  }
  return ringkasProfil(skor, mentah);
}

export function ringkasProfil(skor: Skor, skorMentah: Skor = skor): HasilRiasec {
  const urut = [...TIPE].sort((a, b) => skor[b] - skor[a] || TIPE.indexOf(a) - TIPE.indexOf(b));
  const kode = urut.slice(0, 3).join("");
  const seimbang: Tipe[] = [];
  for (let i = 1; i < 4; i++) {
    if (Math.abs(skorMentah[urut[i - 1]] - skorMentah[urut[i]]) <= AMBANG_SEIMBANG_MENTAH) {
      if (!seimbang.includes(urut[i - 1])) seimbang.push(urut[i - 1]);
      seimbang.push(urut[i]);
    }
  }
  const nilai = TIPE.map((t) => skor[t]);
  const diferensiasi = Math.max(...nilai) - Math.min(...nilai);
  return {
    skorMentah, skor, kode, seimbang, diferensiasi,
    profilDatar: diferensiasi < AMBANG_PROFIL_DATAR,
    konsistensi: hitungKonsistensi(kode),
  };
}

export function jarakHeksagon(a: Tipe, b: Tipe): number {
  const d = Math.abs(TIPE.indexOf(a) - TIPE.indexOf(b));
  return Math.min(d, 6 - d);
}

export function hitungKonsistensi(kode: string): Konsistensi {
  const d = jarakHeksagon(kode[0] as Tipe, kode[1] as Tipe);
  return d <= 1 ? "Tinggi" : d === 2 ? "Sedang" : "Rendah";
}

/** Skor kongruensi 0–3 (PRD 8.6). */
export function skorKongruensi(kodeSiswa: string, kodeProdi: string): number {
  if (!kodeSiswa || !kodeProdi) return 0;
  let s = 0;
  const pertamaCocok = kodeSiswa[0] === kodeProdi[0];
  if (pertamaCocok) s += 2;
  for (let i = pertamaCocok ? 1 : 0; i < kodeSiswa.length; i++) {
    if (kodeProdi.includes(kodeSiswa[i])) s += 0.5;
  }
  return Math.min(3, s);
}

export function kategoriKongruensi(skor: number): KategoriKongruensi {
  return skor >= 2.5 ? "Tinggi" : skor >= 1.5 ? "Sedang" : "Rendah";
}

/** Kontrol kualitas jawaban (PRD 8.4). */
export function cekKualitas(jawaban: Record<string, number>, durasiDetik: number) {
  const nilai = Object.values(jawaban);
  const frek = new Map<number, number>();
  for (const v of nilai) frek.set(v, (frek.get(v) ?? 0) + 1);
  const modus = Math.max(0, ...frek.values());
  const polaSama = nilai.length > 0 && modus / nilai.length >= 0.9;
  const terlaluCepat = durasiDetik < 240;
  const alasan: string[] = [];
  if (polaSama) alasan.push("≥ 90% jawaban sama");
  if (terlaluCepat) alasan.push("dikerjakan kurang dari 4 menit");
  return { perluTesUlang: polaSama || terlaluCepat, alasan };
}

/** Stabilitas minat antar-tahun (PRD 8.4). */
export function stabilitas(lama: Skor, baru: Skor) {
  const rho = spearman(TIPE.map((t) => lama[t]), TIPE.map((t) => baru[t]));
  const kodeLama = ringkasProfil(lama).kode;
  const kodeBaru = ringkasProfil(baru).kode;
  return { rho, hurufPertamaBerubah: kodeLama[0] !== kodeBaru[0], kodeLama, kodeBaru };
}
