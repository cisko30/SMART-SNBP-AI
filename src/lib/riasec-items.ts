// Butir instrumen minat RIASEC (60 butir, 10 per tipe), skala Likert 1–5.
// Disusun ulang dalam konteks siswa SMA Indonesia. Guru BK dapat mengganti
// versi instrumen dengan menambah array baru dan mengubah VERSI_INSTRUMEN_AKTIF.
import type { Tipe } from "./riasec";

export interface ButirRiasec {
  id: string; // contoh: "R01"
  tipe: Tipe;
  teks: string;
}

export const VERSI_INSTRUMEN_AKTIF = "SNU-RIASEC-60-v1";

const R = [
  "Memperbaiki sepeda motor atau peralatan rumah yang rusak",
  "Merakit perangkat komputer atau elektronik",
  "Bercocok tanam atau merawat kebun",
  "Menggunakan perkakas seperti obeng, gergaji, dan bor",
  "Membuat maket atau kerajinan dari kayu/logam",
  "Bekerja di luar ruangan, misalnya di sawah, tambak, atau lapangan",
  "Mengoperasikan mesin atau kendaraan",
  "Merawat dan memelihara hewan ternak atau peliharaan",
  "Memasang instalasi listrik sederhana atau pipa air",
  "Mengikuti kegiatan praktik bengkel atau laboratorium teknik",
];
const I = [
  "Melakukan percobaan di laboratorium IPA",
  "Memecahkan soal matematika atau teka-teki logika yang sulit",
  "Membaca artikel tentang penemuan ilmiah terbaru",
  "Mencari tahu penyebab suatu penyakit",
  "Menganalisis data dan menarik kesimpulan dari angka",
  "Mempelajari cara kerja tubuh manusia",
  "Belajar bahasa pemrograman atau membuat program komputer",
  "Mengamati bintang, cuaca, atau gejala alam",
  "Mengikuti olimpiade sains",
  "Menyusun penelitian sederhana untuk tugas sekolah",
];
const A = [
  "Menggambar, melukis, atau membuat desain",
  "Menulis cerpen, puisi, atau naskah",
  "Bermain alat musik atau bernyanyi",
  "Membuat dan mengedit video atau foto",
  "Tampil dalam drama, teater, atau pertunjukan",
  "Mendesain pakaian, interior, atau poster",
  "Membuat konten kreatif untuk media sosial",
  "Mempelajari bahasa asing dan sastranya",
  "Membuat kaligrafi atau karya seni Islami",
  "Merancang bentuk bangunan atau taman",
];
const S = [
  "Membantu teman memahami pelajaran yang sulit",
  "Mendengarkan dan membantu teman yang sedang punya masalah",
  "Mengajar anak-anak, misalnya di TPQ atau les",
  "Merawat orang sakit atau lansia",
  "Ikut kegiatan sosial atau bakti masyarakat",
  "Menjadi relawan saat terjadi bencana",
  "Memberi penyuluhan kesehatan kepada warga",
  "Menjadi pendamping kegiatan keagamaan atau pembina adik kelas",
  "Bekerja dalam tim untuk menolong orang lain",
  "Mempelajari perilaku dan perasaan manusia",
];
const E = [
  "Memimpin organisasi seperti OSIS, IPNU/IPPNU, atau ekstrakurikuler",
  "Menjual produk atau berjualan online",
  "Meyakinkan orang lain agar setuju dengan pendapat saya",
  "Berbicara di depan umum atau menjadi MC",
  "Merencanakan usaha atau bisnis sendiri",
  "Mengikuti lomba debat",
  "Mengatur jalannya sebuah acara atau kepanitiaan",
  "Bernegosiasi untuk mendapatkan kesepakatan",
  "Mempelajari hukum, politik, atau pemerintahan",
  "Mengambil keputusan penting untuk kelompok",
];
const C = [
  "Mencatat keuangan kelas atau organisasi",
  "Menyusun data dalam tabel atau spreadsheet",
  "Merapikan arsip dan dokumen agar mudah dicari",
  "Mengikuti prosedur kerja yang jelas dan teratur",
  "Memeriksa kesalahan ketik atau angka pada laporan",
  "Mengelola inventaris barang di sekolah atau toko",
  "Membuat jadwal dan memastikan semua berjalan sesuai rencana",
  "Menghitung pajak, laba, atau anggaran",
  "Mengetik dan memformat dokumen resmi",
  "Bekerja di bank atau kantor administrasi",
];

function buat(tipe: Tipe, daftar: string[]): ButirRiasec[] {
  return daftar.map((teks, i) => ({ id: `${tipe}${String(i + 1).padStart(2, "0")}`, tipe, teks }));
}

export const BUTIR_RIASEC: ButirRiasec[] = [
  ...buat("R", R), ...buat("I", I), ...buat("A", A),
  ...buat("S", S), ...buat("E", E), ...buat("C", C),
];

export const SKALA_LIKERT = [
  { nilai: 1, label: "Sangat tidak suka" },
  { nilai: 2, label: "Tidak suka" },
  { nilai: 3, label: "Ragu-ragu" },
  { nilai: 4, label: "Suka" },
  { nilai: 5, label: "Sangat suka" },
] as const;

/** Urutan acak tetapi stabil per siswa (seed = siswaId), agar tidak berubah saat halaman dimuat ulang. */
export function acakButir(siswaId: string, butir = BUTIR_RIASEC): ButirRiasec[] {
  let seed = 0;
  for (const ch of siswaId) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const arr = [...butir];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
