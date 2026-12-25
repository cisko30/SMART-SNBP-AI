// Database Direktori Beasiswa Resmi & Terverifikasi Multi-Sumber (v3.2)
// Seluruh data disusun dari sumber resmi kementerian (.go.id), lembaga zakat/keagamaan resmi,
// BUMN/korporasi resmi, PTS terakreditasi, serta pemerintah negara tujuan.
// TIDAK mencantumkan program tidak resmi atau berbayar di muka (anti-penipuan).

import { formatLocalISODate, getActiveCycleYears } from "@/lib/jadwal";
import type { BeasiswaDynamicOverride, LivePortalProbeResult } from "@/types/v3";

export type KategoriBeasiswa =
  | "Pemerintah Pusat"
  | "Pemda Jabar / Zakat / NU"
  | "BUMN & Korporasi"
  | "Luar Negeri";

export type TahapBeasiswa =
  | "Persiapan PTN (Kelas XI–XII)"
  | "Kelas XII / Camaba"
  | "Mahasiswa Baru (Sem 1)"
  | "Mahasiswa Aktif (Sem 2–5)";

export type SifatJaminanBeasiswa =
  | "Full Funding (UKT + Biaya Hidup)"
  | "Ikatan Kerja + Kuliah Gratis"
  | "Full UKT / SPP + Tunjangan"
  | "Subsidi UKT / Dana Stimulan"
  | "Dana Persiapan PTN + Bimbel";

export interface BeasiswaResmi {
  id: string;
  nama: string;
  penyelenggara: string;
  kategori: KategoriBeasiswa;
  tahap: TahapBeasiswa;
  sifatJaminan: SifatJaminanBeasiswa;
  ringkasanManfaat: string;
  syaratUtama: string[];
  dokumenWajib: string[];
  estimasiJadwal: string;
  bisaDobel: boolean;
  catatanPenting: string;
  portalResmiUrl: string;
  /** Kriteria kecocokan cepat untuk routing BK & siswa */
  cocokUntuk: string[];
  /** Bulan pembukaan umum (1-12) untuk deteksi otomatis status siklus tahunan */
  openMonths?: number[];
}

export interface ResolvedBeasiswa extends BeasiswaResmi {
  siklusLabel: string;
  statusTerbaru: "dibuka" | "segera" | "tutup" | "pantau";
  statusBadgeLabel: string;
  mulaiISO?: string;
  selesaiISO?: string;
  catatanPembaruan?: string;
  sumberVerifikasi?: string;
  updatedAt?: string;
  portalProbe?: LivePortalProbeResult;
  adaPembaruanCloud: boolean;
}

export interface PtsMitraResmi {
  id: string;
  nama: string;
  kota: string;
  klusterUnggulan: string;
  terimaKipk: boolean;
  jalurBeasiswa: string[];
  jalurMasukResmi?: string[];
  aturanKhusus?: string;
  jejakAlumniKaplongan?: string;
  portalPmbUrl: string;
}

export const BEASISWA_RESMI: BeasiswaResmi[] = [
  // ================= A. PEMERINTAH PUSAT (.GO.ID) =================
  {
    id: "kip-k-kemdiktisaintek",
    nama: "KIP-Kuliah Kemdiktisaintek (PTN & PTS)",
    penyelenggara: "Kemdiktisaintek RI / Puslapdik",
    kategori: "Pemerintah Pusat",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Sesuai Permendiktisaintek No. 2/2026: bebas biaya pendaftaran UTBK (Rp200.000), bebas UKT/SPP & pungutan tambahan (UTS/UAS/praktikum/skripsi/IPI), serta bantuan biaya hidup utuh tanpa potongan (5 klaster BPS: Rp800 rb, Rp950 rb, Rp1,1 jt, Rp1,25 jt, hingga Rp1,4 jt/bln).",
    syaratUtama: [
      "Lulusan SMA/SMK/MA tahun berjalan & maksimal 2 tahun sebelumnya (2025–2027), lolos seleksi PTN (SNBP/SNBT/Mandiri) atau Seleksi Mandiri PTS pada prodi terakreditasi resmi (Verval PD/Dapodik valid).",
      "Prioritas penerima mengacu DTSEN maksimal Desil 1–4 BPS (Inpres 4/2025) / pemegang PIP Dikmen / KKS. Pendaftar Desil 5+ dapat mengecek/sanggah melalui dtsen-form.bps.go.id atau melampirkan SKTM & penghasilan ≤ UMP/Rp4 jt/bln untuk verifikasi kampus.",
    ],
    dokumenWajib: [
      "NISN, NPSN, NIK sinkron Verval PD / Dapodik",
      "Status DTSEN Desil 1–4 (atau bukti sanggah DTSEN / KIP / KKS / SKTM)",
      "Slip penghasilan orang tua & rekening listrik/foto rumah",
    ],
    estimasiJadwal: "Februari – Oktober (sinkron SNBP, SNBT, Mandiri PTN & Seleksi Mandiri PTS)",
    bisaDobel: false,
    catatanPenting:
      "Memiliki akun KIP-K belum otomatis diterima; wajib lolos seleksi PTN/PTS mitra & lolos verifikasi ekonomi kampus. Untuk PTS pilih jalur Seleksi Mandiri PTS & pastikan prodi memiliki kuota akreditasi. Tidak boleh dobel APBN/APBD lain.",
    portalResmiUrl: "https://kip-kuliah.kemdiktisaintek.go.id",
    cocokUntuk: ["Ekonomi / DTKS", "SNBP", "SNBT", "Mandiri", "PTS"],
  },
  {
    id: "kip-k-kemenag",
    nama: "KIP-Kuliah Kemenag RI (PTKIN & PTKIS)",
    penyelenggara: "Puspenma Setjen Kementerian Agama RI",
    kategori: "Pemerintah Pusat",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Total Rp6.600.000/semester per mahasiswa: Rp2.400.000/sem biaya pendidikan (UKT di UIN/IAIN/STAIN) + Rp4.200.000/sem biaya hidup (Rp700.000/bulan).",
    syaratUtama: [
      "Diterima di PTKIN (UIN/IAIN/STAIN) jalur SPAN-PTKIN, UM-PTKIN, atau Mandiri pada prodi terakreditasi.",
      "Berasal dari keluarga kurang mampu (KIP/KKS/DTKS/batas penghasilan sesuai juknis Puspenma Kemenag).",
    ],
    dokumenWajib: [
      "KTP, KK, KIP/KKS atau SKTM & bukti penghasilan orang tua",
      "Bukti kelulusan SPAN-PTKIN / UM-PTKIN / Mandiri PTKIN",
      "Rapor & sertifikat prestasi akademik/keagamaan bila ada",
    ],
    estimasiJadwal: "Juli – September (setelah pengumuman SPAN/UM-PTKIN di masing-masing PTKIN)",
    bisaDobel: false,
    catatanPenting:
      "Khusus kampus binaan Kemenag (UIN SGD Bandung, UIN Jakarta, UIN Syekh Nurjati Cirebon, UIN Saizu, UIN Walisongo, dll.), pendaftaran KIP-K mengikuti jadwal kampus PTKIN masing-masing.",
    portalResmiUrl: "https://kip-kuliah.kemenag.go.id",
    cocokUntuk: ["Ekonomi / DTKS", "PTKIN", "Santri / NU"],
  },
  {
    id: "beasiswa-garuda",
    nama: "Beasiswa Garuda (Kemdiktisaintek × LPDP)",
    penyelenggara: "Kemdiktisaintek RI & LPDP",
    kategori: "Pemerintah Pusat",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Pembiayaan penuh S1/D4 Luar Negeri & Program Joint/Double Degree: biaya pendaftaran, tuition fee penuh, biaya hidup bulanan, tiket PP, visa, asuransi kesehatan, buku, dan dana kedatangan.",
    syaratUtama: [
      "WNI siswa kelas XII atau lulusan baru SMA/SMK/MA dengan prestasi akademik/non-akademik kuat & memenuhi standar rapor Semester 1–5.",
      "Bidang prioritas nasional: Kesehatan, Ketahanan Pangan, Maritim, Material & Manufaktur Maju, Energi, Digitalisasi, Hilirisasi, serta Hukum/Kebijakan Publik.",
    ],
    dokumenWajib: [
      "Rapor Semester 1–5 & surat keterangan Kepala Sekolah",
      "Personal Statement / Esai kontribusi & sertifikat prestasi",
      "Sertifikat kemampuan bahasa / LoA sesuai gelombang",
    ],
    estimasiJadwal: "Gelombang awal: Nov – Jan · Gelombang lanjutan: s/d Juni",
    bisaDobel: false,
    catatanPenting:
      "Memiliki kewajiban kontribusi kembali ke Indonesia setelah lulus sesuai ketentuan LPDP & Kemdiktisaintek.",
    portalResmiUrl: "https://beasiswagaruda.kemdiktisaintek.go.id",
    cocokUntuk: ["Prestasi / Nilai Tinggi", "Target Luar Negeri"],
  },
  {
    id: "bib-kemenag-santri",
    nama: "Beasiswa Indonesia Bangkit (BIB) Kemenag–LPDP (Jalur Santri / PBSB)",
    penyelenggara: "Kementerian Agama RI & LPDP",
    kategori: "Pemerintah Pusat",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Full Scholarship S1 di PTN/PTKIN unggulan mitra (bahkan jalur akselerasi S1–S2): biaya SPP/UKT penuh, biaya hidup bulanan, tunjangan buku, biaya riset/skripsi, asuransi, dan tiket.",
    syaratUtama: [
      "Santri lulusan Pondok Pesantren / MA / SMA berbasis pesantren yang memiliki Nomor Statistik Pondok Pesantren (NSPP) resmi Kemenag (atau skema umum BIB sesuai panduan).",
      "Lulus seleksi administrasi, tes skolastik/bahasa, dan wawancara BIB Kemenag–LPDP.",
    ],
    dokumenWajib: [
      "Surat keterangan santri aktif/alumni bermeterai dengan NSPP Pesantren",
      "Rapor / Ijazah & SKL resmi",
      "Esai rencana studi & pengabdian",
    ],
    estimasiJadwal: "April – Mei (tahunan, cek pengumuman resmi BIB Kemenag)",
    bisaDobel: false,
    catatanPenting:
      "Sangat potensial bagi siswa SMA NU Kaplongan yang juga berstatus santri aktif Pondok Pesantren Darul Ma'arif yang memiliki NSPP resmi.",
    portalResmiUrl: "https://beasiswa.kemenag.go.id",
    cocokUntuk: ["Santri / NU", "Prestasi / Nilai Tinggi", "PTKIN", "SNBP"],
  },
  {
    id: "beasiswa-unggulan-kemendikdasmen",
    nama: "Beasiswa Unggulan Kemendikdasmen (S1 Dalam Negeri)",
    penyelenggara: "Puslapdik Kemendikdasmen RI",
    kategori: "Pemerintah Pusat",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Biaya pendidikan/UKT penuh (maks. 8 semester S1), uang saku bulanan, dan tunjangan buku bagi mahasiswa baru maupun on-going berprestasi tingkat nasional/internasional.",
    syaratUtama: [
      "Camaba S1 wajib sudah mengantongi LoA Unconditional (diterima tanpa syarat) di PTN/PTS dalam negeri berakreditasi minimal B / Baik Sekali, ATAU mahasiswa aktif maksimal Semester 3 (IPK ≥ 2,75–3,25 sesuai pedoman).",
      "Wajib melampirkan sertifikat Uji Kemahiran Berbahasa Indonesia (UKBI) Paket 1 sesuai predikat syarat + diutamakan sertifikat prestasi nasional/internasional 3 tahun terakhir.",
    ],
    dokumenWajib: [
      "LoA Unconditional / Surat Keterangan Aktif Kuliah",
      "Sertifikat UKBI (Wajib Bahasa Indonesia)",
      "Esai Bahasa Indonesia 1.000–1.500 kata & sertifikat prestasi",
    ],
    estimasiJadwal: "Juli – Agustus (setelah pengumuman kelulusan PTN/PTS)",
    bisaDobel: false,
    catatanPenting:
      "Karena wajib sudah memiliki LoA Unconditional (atau aktif ≤ Sem 3) serta sertifikat UKBI, siswa disarankan mengikuti tes UKBI resmi terlebih dahulu sebelum pembukaan bulan Juli.",
    portalResmiUrl: "https://beasiswaunggulan.kemendikdasmen.go.id",
    cocokUntuk: ["Prestasi / Nilai Tinggi", "SNBP", "SNBT", "PTS"],
  },

  // ================= B. PEMDA JABAR / INDRAMAYU / ZAKAT / NU =================
  {
    id: "jfls-jabar",
    nama: "Jabar Future Leaders Scholarship (JFLS)",
    penyelenggara: "Dinas Pendidikan Pemerintah Provinsi Jawa Barat",
    kategori: "Pemda Jabar / Zakat / NU",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full UKT / SPP + Tunjangan",
    ringkasanManfaat:
      "Jalur Akademik Penuh (D4/S1 4 tahun di PTN/PTS mitra Unggul/A: UKT penuh s/d pagu ±Rp50 jt akumulatif); Jalur Percepatan Akses / Non-Akademik Tahfidz, Olahraga, Seni, Aktivis (1 tahun ±Rp8 jt/tahun).",
    syaratUtama: [
      "Warga Jawa Barat ber-KTP & KK Jawa Barat (lulusan SMA/SMK/MA maks. 3 tahun terakhir, usia maks. 25 tahun).",
      "Jalur Akademik: rata-rata nilai rapor/ijazah minimal 80 (skala 100) dan diterima di Perguruan Tinggi mitra Pemprov Jabar (tidak sedang menerima beasiswa APBN/APBD lain).",
    ],
    dokumenWajib: [
      "KTP & KK Jawa Barat",
      "Surat Keterangan Diterima / Bukti Registrasi Kampus Mitra JFLS",
      "Rapor/Ijazah (rata-rata ≥ 80) atau Sertifikat Prestasi / Tahfidz",
    ],
    estimasiJadwal: "Juni – Juli (tahunan via portal Disdik Jabar)",
    bisaDobel: false,
    catatanPenting:
      "Beasiswa prioritas utama bagi seluruh siswa SMA NU Kaplongan karena berdomisili KTP/KK Jawa Barat. Jika tidak lolos KIP-K, JFLS adalah opsi jaminan terkuat wilayah Jabar.",
    portalResmiUrl: "https://beasiswa-jfl.disdik.jabarprov.go.id",
    cocokUntuk: ["KTP Jawa Barat", "Prestasi / Nilai Tinggi", "Santri / NU", "SNBP", "SNBT", "PTS"],
  },
  {
    id: "baznas-santri-persiapan",
    nama: "Beasiswa Santri BAZNAS (Persiapan Masuk PTN)",
    penyelenggara: "BAZNAS RI (Badan Amil Zakat Nasional)",
    kategori: "Pemda Jabar / Zakat / NU",
    tahap: "Persiapan PTN (Kelas XI–XII)",
    sifatJaminan: "Dana Persiapan PTN + Bimbel",
    ringkasanManfaat:
      "Dana bantuan persiapan SNPMB PTN senilai Rp4.000.000 per santri + program bimbingan belajar intensif menuju PTN unggulan.",
    syaratUtama: [
      "Santri aktif kelas XII MA/SMA berbasis pesantren yang berprestasi dan berasal dari keluarga dhuafa / desil ekonomi terbawah.",
      "Diajukan secara kolektif melalui institusi pesantren/sekolah kepada BAZNAS.",
    ],
    dokumenWajib: [
      "Surat pengajuan kolektif pesantren/sekolah (NSPP)",
      "KK, KTP/KIA, SKTM keluarga dhuafa",
      "Rapor & rekap prestasi siswa",
    ],
    estimasiJadwal: "Mengikuti siklus pembukaan tahunan BAZNAS (umumnya triwulan IV / awal kelas XII)",
    bisaDobel: true,
    catatanPenting:
      "Diperuntukkan khusus tahap persiapan kelas XII agar siswa dhuafa mampu ikut try out, tes masuk, dan daftar ulang PTN (sejalan dengan rekam jejak alumni 2024 penerima Beasiswa BAZNAS).",
    portalResmiUrl: "https://beasiswa.baznas.go.id",
    cocokUntuk: ["Ekonomi / DTKS", "Santri / NU"],
  },
  {
    id: "nu-scholarship-pbnu",
    nama: "NU Scholarship (PBNU · LPTNU · RMI & LP Ma'arif NU)",
    penyelenggara: "PBNU (LPTNU / RMI PBNU / Lakpesdam / LP Ma'arif)",
    kategori: "Pemda Jabar / Zakat / NU",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Mencakup Beasiswa S1 Maroko (kerja sama PBNU & Kerajaan Maroko: kuliah, asrama, makan, uang saku penuh), Jalur S1 Al-Azhar Mesir PBNU, serta program pendampingan S1 STEM & Beasiswa Santri RMI/LP Ma'arif.",
    syaratUtama: [
      "Pelajar/santri dari sekolah/pesantren di lingkungan NU & LP Ma'arif NU dengan rekomendasi PCNU / RMI setempat.",
      "Untuk jalur Maroko: usia 18–25 tahun, syahadah hafalan Al-Qur'an 30 Juz, ijazah MA/Ulya/Muadalah maks. 3 tahun terakhir, dan bersedia mengabdi di NU.",
    ],
    dokumenWajib: [
      "Surat rekomendasi PCNU / RMI NU / LP Ma'arif NU",
      "Ijazah / SKL & transkrip nilai",
      "Syahadah Tahfidz (untuk jalur Maroko/khusus keagamaan)",
    ],
    estimasiJadwal: "Menyesuaikan pembukaan gelombang resmi pada portal NU Scholarship",
    bisaDobel: false,
    catatanPenting:
      "Ekosistem resmi sekolah di bawah LP Ma'arif NU. Pastikan memeriksa skema dalam negeri (STEM/Vokasi/PTNU) maupun luar negeri (Maroko/Al-Azhar) langsung di nuscholarship.or.id.",
    portalResmiUrl: "https://nuscholarship.or.id",
    cocokUntuk: ["Santri / NU", "Target Luar Negeri", "PTKIN"],
  },
  {
    id: "baznas-pemda-indramayu",
    nama: "Beasiswa Daerah BAZNAS Indramayu & BAZNAS Jabar",
    penyelenggara: "BAZNAS Kab. Indramayu / Setda Kesra Pemkab & BAZNAS Jabar",
    kategori: "Pemda Jabar / Zakat / NU",
    tahap: "Mahasiswa Aktif (Sem 2–5)",
    sifatJaminan: "Subsidi UKT / Dana Stimulan",
    ringkasanManfaat:
      "Bantuan subsidi UKT dan keringanan biaya pendidikan tinggi daerah (termasuk skema kolaborasi Polindra, kampus lokal Indramayu, dan mahasiswa prasejahtera KTP Indramayu/Jawa Barat).",
    syaratUtama: [
      "Penduduk ber-KTP & KK Kabupaten Indramayu / Provinsi Jawa Barat dari keluarga prasejahtera/mustahik, mahasiswa aktif di kampus mitra (mis. Polindra / PTN/PTS).",
      "Melampirkan surat keterangan tidak mampu & rekomendasi kampus/UPZ setempat.",
    ],
    dokumenWajib: [
      "KTP & KK Indramayu / Jawa Barat",
      "Kartu Hasil Studi (KHS) & Surat Aktif Kuliah",
      "SKTM Kelurahan/Desa & berkas verifikasi ZIS",
    ],
    estimasiJadwal: "Mengikuti kalender penyaluran ZIS BAZNAS Kab. Indramayu & BAZNAS Jabar",
    bisaDobel: false,
    catatanPenting:
      "Pengajuan resmi dikoordinasikan melalui Bagian Kemahasiswaan kampus tujuan atau kantor layanan BAZNAS Kabupaten Indramayu / BAZNAS Provinsi Jawa Barat.",
    portalResmiUrl: "https://baznas.go.id",
    cocokUntuk: ["Ekonomi / DTKS", "KTP Jawa Barat"],
  },
  {
    id: "baznas-cendekia-bcb",
    nama: "Beasiswa Cendekia BAZNAS (BCB Dalam Negeri — Sem 5)",
    penyelenggara: "BAZNAS RI",
    kategori: "Pemda Jabar / Zakat / NU",
    tahap: "Mahasiswa Aktif (Sem 2–5)",
    sifatJaminan: "Subsidi UKT / Dana Stimulan",
    ringkasanManfaat:
      "Subsidi UKT/SPP Rp4.000.000 s.d. Rp7.000.000 per semester selama Semester 5 sampai Semester 8 + dukungan biaya riset skripsi + pembinaan mentor kampus.",
    syaratUtama: [
      "Mahasiswa aktif D4/S1 Semester 5 di PTN/PTS mitra resmi BAZNAS (rumpun STEM atau SHARE), IPK minimal 3,00.",
      "Memenuhi kategori Prestasi, Aktivis organisasi, atau Khusus Disabilitas + melampirkan rekomendasi BAZNAS Kab/Kota atau tokoh masyarakat.",
    ],
    dokumenWajib: [
      "KTP, KK, KHS dengan IPK ≥ 3,00",
      "Esai bertema Generasi Zakat Berdampak",
      "Surat rekomendasi tokoh/BAZNAS Kab. Indramayu",
    ],
    estimasiJadwal: "Sekitar Agustus – September (dibuka saat memasuki Semester 5)",
    bisaDobel: false,
    catatanPenting:
      "Penting dicatat: Beasiswa Cendekia BAZNAS BUKAN untuk mahasiswa baru (Sem 1), melainkan jaring pengaman kuat ketika siswa sudah duduk di Semester 5 kuliah.",
    portalResmiUrl: "https://beasiswa.baznas.go.id",
    cocokUntuk: ["Ekonomi / DTKS", "Prestasi / Nilai Tinggi"],
  },

  // ================= C. BUMN, PERBANKAN & KORPORASI RESMI =================
  {
    id: "beasiswa-bca-ppbp-ppti",
    nama: "Beasiswa BCA (PPBP Bisnis Perbankan & PPTI Teknik Informatika)",
    penyelenggara: "PT Bank Central Asia Tbk (BCA)",
    kategori: "BUMN & Korporasi",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Ikatan Kerja + Kuliah Gratis",
    ringkasanManfaat:
      "Gratis penuh biaya pendidikan 2,5 tahun di BCA Learning Institute Sentul + uang saku bulanan + asrama & makan siang + shuttle + laptop khusus PPTI + peluang kuat langsung direkrut karyawan tetap BCA.",
    syaratUtama: [
      "Siswa kelas XII / lulusan SMA/SMK usia maksimal 19 tahun, rata-rata rapor X–XII minimal 75,00 & rata-rata nilai Matematika (SMA) atau Produktif (SMK) minimal 75,00.",
      "Tidak pernah tinggal kelas (SD–SMA/SMK), kemampuan dasar Bahasa Inggris, bebas narkoba/pelanggaran hukum, dan lulus rangkaian seleksi.",
    ],
    dokumenWajib: [
      "Rapor kelas X–XII & KTP/KIA",
      "Data pendaftaran daring via portal resmi karir.bca.co.id",
    ],
    estimasiJadwal: "April – Oktober (bertahap per batch setiap tahun)",
    bisaDobel: false,
    catatanPenting:
      "Sangat direkomendasikan bagi siswa SMA NU Kaplongan dengan rapor Matematika ≥ 75 yang menginginkan jaminan biaya 0 rupiah + uang saku + jalur karier perbankan/IT tercepat.",
    portalResmiUrl: "https://karir.bca.co.id/beasiswa-bca",
    cocokUntuk: ["Siap Kerja / Vokasi", "Ekonomi / DTKS", "Prestasi / Nilai Tinggi"],
  },
  {
    id: "aperti-bumn",
    nama: "Beasiswa APERTI BUMN (Telkom Univ · UPER · IT-PLN · ULBI · UISI)",
    penyelenggara: "Aliansi Perguruan Tinggi BUMN (APERTI BUMN)",
    kategori: "BUMN & Korporasi",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full UKT / SPP + Tunjangan",
    ringkasanManfaat:
      "Skema Beasiswa Penuh (100% biaya kuliah sampai lulus maksimal 8 semester S1/D3–D4) atau Beasiswa Parsial (potongan uang pangkal/SPP) di 1 kampus anggota BUMN pilihan, plus akses magang ekosistem BUMN.",
    syaratUtama: [
      "Lulusan SMA/SMK/MA maksimal 2 tahun terakhir dengan unggah nilai rapor Semester 1–5.",
      "Hanya boleh memilih 1 (satu) perguruan tinggi anggota APERTI BUMN dalam satu periode seleksi.",
    ],
    dokumenWajib: [
      "Scan rapor Semester 1–5",
      "Sertifikat prestasi akademik/non-akademik (nilai tambah kuat)",
      "Berkas pendaftaran online di portal PMB 1 kampus anggota APERTI BUMN",
    ],
    estimasiJadwal: "Mei – Juni (tahunan)",
    bisaDobel: false,
    catatanPenting:
      "Kampus BUMN strategis dari Indramayu/Jabar antara lain Telkom University (Bandung), ULBI (Bandung), Universitas Pertamina (Jakarta), dan IT-PLN (Jakarta).",
    portalResmiUrl: "https://smb.telkomuniversity.ac.id",
    cocokUntuk: ["Prestasi / Nilai Tinggi", "PTS", "Siap Kerja / Vokasi"],
  },
  {
    id: "tanoto-teladan",
    nama: "Program TELADAN Tanoto Foundation (Semester 1 PTN Mitra)",
    penyelenggara: "Tanoto Foundation",
    kategori: "BUMN & Korporasi",
    tahap: "Mahasiswa Baru (Sem 1)",
    sifatJaminan: "Full UKT / SPP + Tunjangan",
    ringkasanManfaat:
      "Bantuan biaya kuliah (UKT/SPP) + tunjangan biaya hidup bulanan + pelatihan kepemimpinan berjenjang selama kuliah bagi mahasiswa baru S1 di PTN mitra (UI, ITB, IPB, UGM, UNDIP, UB, USU, dll.).",
    syaratUtama: [
      "WNI mahasiswa tahun pertama (Semester 1) S1 reguler di universitas mitra Tanoto Foundation.",
      "Rekam jejak prestasi akademik, aktif organisasi/ekstrakurikuler SMA, dan potensi kepemimpinan kuat.",
    ],
    dokumenWajib: [
      "Bukti mahasiswa baru Sem 1 di PTN mitra",
      "Rapor SMA & portofolio kepemimpinan/organisasi",
      "Esai & seleksi asesmen wawancara",
    ],
    estimasiJadwal: "Juli – September (setelah resmi terdaftar sebagai mahasiswa baru Semester 1)",
    bisaDobel: false,
    catatanPenting:
      "Alternatif bergengsi bila siswa sudah dinyatakan diterima di UI, ITB, IPB, UGM, UNDIP, UB, atau USU dan siap aktif di organisasi kemahasiswaan.",
    portalResmiUrl: "https://www.tanotofoundation.org",
    cocokUntuk: ["Prestasi / Nilai Tinggi", "SNBP", "SNBT"],
  },
  {
    id: "djarum-beasiswa-plus",
    nama: "Djarum Beasiswa Plus (Mahasiswa Aktif Semester 4)",
    penyelenggara: "Djarum Foundation",
    kategori: "BUMN & Korporasi",
    tahap: "Mahasiswa Aktif (Sem 2–5)",
    sifatJaminan: "Subsidi UKT / Dana Stimulan",
    ringkasanManfaat:
      "Tunjangan dana beasiswa sebesar Rp1.000.000/bulan selama 1 tahun (12 bulan = Rp12 jt) + pelatihan soft skills kepemimpinan intensif (Nation Building, Character Building, Leadership Development).",
    syaratUtama: [
      "Mahasiswa aktif S1/D4 Semester IV di perguruan tinggi mitra Djarum Foundation dengan IPK minimal 3,00 pada Semester III.",
      "Aktif berorganisasi di dalam atau luar kampus dan tidak sedang menerima beasiswa lain.",
    ],
    dokumenWajib: [
      "Transkrip nilai Semester I–III (IPK ≥ 3,00)",
      "Surat keterangan aktif organisasi & surat keterangan kampus",
    ],
    estimasiJadwal: "April – Juni (saat mahasiswa berada di Semester IV)",
    bisaDobel: false,
    catatanPenting:
      "Penting dicatat: TIDAK untuk pendaftar SMA/Sem 1. Dirancang agar siswa punya peta beasiswa lanjutan setelah menginjak Semester 4 kuliah.",
    portalResmiUrl: "https://djarumbeasiswaplus.org",
    cocokUntuk: ["Prestasi / Nilai Tinggi"],
  },
  {
    id: "kse-dan-genbi-bi",
    nama: "Beasiswa Bank Indonesia (GenBI) & Karya Salemba Empat (KSE)",
    penyelenggara: "Bank Indonesia / Yayasan Karya Salemba Empat",
    kategori: "BUMN & Korporasi",
    tahap: "Mahasiswa Aktif (Sem 2–5)",
    sifatJaminan: "Subsidi UKT / Dana Stimulan",
    ringkasanManfaat:
      "KSE (mulai Sem 2 di PTN mitra): tunjangan biaya hidup ±Rp750 rb–1,5 jt/bulan + pembinaan. Bank Indonesia/GenBI (min. Sem 3–4): tunjangan ±Rp1–1,5 jt/bulan + jejaring GenBI.",
    syaratUtama: [
      "KSE: mahasiswa S1 PTN mitra membutuhkan dukungan ekonomi, aktif organisasi, tidak menerima beasiswa penuh lain.",
      "GenBI BI: usia maks. 23 thn, IPK min. 3,00 (PTN) / 3,25 (PTS), diutamakan ekonomi menengah ke bawah.",
    ],
    dokumenWajib: [
      "KHS / Transkrip nilai IPK sesuai ketentuan",
      "Surat keterangan tidak mampu / penghasilan orang tua",
      "Motivation letter & rekomendasi Kemahasiswaan kampus",
    ],
    estimasiJadwal: "Semester 2–4 melalui portal kemahasiswaan PTN/PTS mitra & beasiswa.or.id",
    bisaDobel: false,
    catatanPenting:
      "Penyelenggara kredibel resmi yang dapat diandalkan mahasiswa mulai tahun pertama/kedua kuliah jika belum tercover KIP-K.",
    portalResmiUrl: "https://beasiswa.or.id",
    cocokUntuk: ["Ekonomi / DTKS", "Prestasi / Nilai Tinggi"],
  },
  {
    id: "pertamina-sobat-bumi",
    nama: "Beasiswa Pertamina Sobat Bumi (Pertamina Foundation)",
    penyelenggara: "Pertamina Foundation",
    kategori: "BUMN & Korporasi",
    tahap: "Mahasiswa Aktif (Sem 2–5)",
    sifatJaminan: "Full UKT / SPP + Tunjangan",
    ringkasanManfaat:
      "Bantuan UKT/SPP + tunjangan biaya hidup bulanan + dukungan pendanaan Aksi Sobat Bumi dan proyek pelestarian lingkungan/energi berkelanjutan.",
    syaratUtama: [
      "Mahasiswa S1 aktif (min. Semester 2 / Semester 4 sesuai kategori tahun berjalan) di perguruan tinggi mitra Pertamina Foundation.",
      "IPK minimal 3,00, aktif organisasi/sosial-lingkungan, serta menulis karya tulis bertema lingkungan/energi bersih.",
    ],
    dokumenWajib: [
      "Transkrip nilai (IPK ≥ 3,00)",
      "Esai aksi lingkungan & bukti keaktifan sosial",
    ],
    estimasiJadwal: "Umumnya kuartal I–II tahun berjalan di portal resmi Pertamina Foundation",
    bisaDobel: false,
    catatanPenting:
      "Cocok untuk siswa yang memilih teknik, energi, lingkungan, maupun sains sosial yang peduli isu keberlanjutan di PTN mitra.",
    portalResmiUrl: "https://pertaminafoundation.org",
    cocokUntuk: ["Prestasi / Nilai Tinggi", "Ekonomi / DTKS"],
  },

  // ================= D. LUAR NEGERI RESMI PEMERINTAH ASING =================
  {
    id: "mext-gakubu-jepang",
    nama: "MEXT Scholarship — Jalur S1 (Gakubu) Pemerintah Jepang",
    penyelenggara: "Kementerian Pendidikan Jepang (MEXT) & Kedubes Jepang RI",
    kategori: "Luar Negeri",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Biaya kuliah penuh (termasuk 1 tahun sekolah persiapan bahasa & akademik di Jepang), tunjangan hidup ±¥117.000/bulan, tiket pesawat PP Indonesia–Jepang, bebas biaya visa, dan tanpa ikatan dinas.",
    syaratUtama: [
      "Lulusan SMA/SMK/MA sederajat usia di bawah 25 tahun (batas umum ~24 tahun) dengan nilai akademik kuat (Matematika, B. Inggris, IPA/IPS sesuai bidang).",
      "Lulus ujian tulis (Matematika, B. Inggris, Fisika/Kimia/Biologi atau Jepang) serta wawancara Kedutaan Besar Jepang.",
    ],
    dokumenWajib: [
      "Formulir MEXT & transkrip nilai resmi berbahasa Inggris",
      "Surat rekomendasi Kepala Sekolah & sertifikat kesehatan",
      "Persiapan ujian tulis Matematika & Bahasa Inggris",
    ],
    estimasiJadwal: "April – Mei setiap tahun untuk keberangkatan tahun ajaran berikutnya",
    bisaDobel: false,
    catatanPenting:
      "Program pemerintah resmi tanpa agen perantara berbayar. Seluruh pendaftaran melalui situs resmi Kedutaan Besar Jepang di Indonesia.",
    portalResmiUrl: "https://www.id.emb-japan.go.jp",
    cocokUntuk: ["Target Luar Negeri", "Prestasi / Nilai Tinggi"],
  },
  {
    id: "cgs-gks-turkiye-ln",
    nama: "Beasiswa Pemerintah Asing S1: Tiongkok (CGS/CSC), Türkiye Bursları, & Korea (GKS-U)",
    penyelenggara: "CSC China · YTB Turki · NIIED Korea Selatan",
    kategori: "Luar Negeri",
    tahap: "Kelas XII / Camaba",
    sifatJaminan: "Full Funding (UKT + Biaya Hidup)",
    ringkasanManfaat:
      "Full tuition + asrama gratis + asuransi + tunjangan hidup bulanan (CGS Tiongkok ±CNY 2.500/bln; GKS Korea ±KRW 900.000/bln + tiket PP; Türkiye Bursları + tiket PP & kursus bahasa 1 tahun).",
    syaratUtama: [
      "Lulusan SMA/MA dengan terjemahan tersumpah rapor & ijazah berbahasa Inggris/negara tujuan.",
      "Türkiye Bursları: rata-rata nilai min. 70–75% & usia < 21 thn. GKS-U & CGS: sesuai syarat Kedubes/kampus mitra (alumni SMA NU Kaplongan 2026 tercatat menembus beasiswa di Tiongkok).",
    ],
    dokumenWajib: [
      "Rapor & Ijazah terjemahan tersumpah Bahasa Inggris",
      "Study Plan / Statement of Purpose & 2 Surat Rekomendasi",
      "Paspor aktif & sertifikat bahasa (TOEFL/IELTS/HSK/TOPIK bila disyaratkan)",
    ],
    estimasiJadwal: "Türkiye Bursları: Jan–Feb · CGS China: Des–Apr · GKS Korea Embassy: Sep–Okt",
    bisaDobel: false,
    catatanPenting:
      "Hindari calo/agen berbayar yang menjanjikan kelulusan. Daftar langsung lewat portal pemerintah resmi masing-masing negara.",
    portalResmiUrl: "https://www.turkiyeburslari.gov.tr",
    cocokUntuk: ["Target Luar Negeri", "Prestasi / Nilai Tinggi"],
  },
];

export const PTS_MITRA_RESMI: PtsMitraResmi[] = [
  {
    id: "telkom",
    nama: "Telkom University (Bandung)",
    kota: "Bandung, Jawa Barat",
    klusterUnggulan: "Informatika, Rekayasa Perangkat Lunak, Teknik Telekomunikasi, Bisnis Digital, DKV, Kedokteran",
    terimaKipk: true,
    jalurBeasiswa: ["APERTI BUMN (Full/Parsial 8 Sem)", "KIP-Kuliah PTS (Jun–Jul)", "Beasiswa Pintar/UP3/SDP2 (JPA)"],
    jalurMasukResmi: ["Jalur Prestasi Akademik (JPA 1–2 Rapor S1–S5)", "Skor UTBK-SNBT", "CBT / USM & Kedokteran"],
    aturanKhusus: "PMB TA 2027/2028 JPA dibuka bertahap sejak akhir 2026. Anggota APERTI BUMN (pilih maks 1 PT anggota pada batch beasiswa APERTI).",
    jejakAlumniKaplongan: "Ada jejak alumni SMA NU Kaplongan",
    portalPmbUrl: "https://smb.telkomuniversity.ac.id",
  },
  {
    id: "up-pertamina",
    nama: "Universitas Pertamina (Jakarta)",
    kota: "DKI Jakarta",
    klusterUnggulan: "Teknik Perminyakan, Teknik Geologi/Geofisika, Manajemen, Komunikasi, Teknik Lingkungan",
    terimaKipk: true,
    jalurBeasiswa: ["APERTI BUMN", "KIP-Kuliah PTS", "Beasiswa Ekonomi / Prestasi UPER"],
    jalurMasukResmi: ["Rapor S1–S5 Tanpa Tes", "Nilai UTBK-SNBT", "Ujian Masuk CBT UPER"],
    aturanKhusus: "Anggota APERTI BUMN (pilih hanya 1 PT anggota saat mendaftar beasiswa APERTI).",
    jejakAlumniKaplongan: "Ada jejak alumni SMA NU Kaplongan",
    portalPmbUrl: "https://pmb.universitaspertamina.ac.id",
  },
  {
    id: "umy",
    nama: "Universitas Muhammadiyah Yogyakarta (UMY)",
    kota: "Yogyakarta",
    klusterUnggulan: "Kedokteran, Farmasi, Keperawatan, Hubungan Internasional, Ilmu Pemerintahan, Teknik",
    terimaKipk: true,
    jalurBeasiswa: ["Beasiswa Hafizh (min. 5 juz bebas biaya studi)", "KIP-Kuliah PTS", "Beasiswa Prestasi Rapor/Lomba"],
    jalurMasukResmi: ["JNR / PSB Rapor Tanpa Tes (buka bulanan sejak Sep)", "Skor UTBK-SNBT", "CBT Khusus Kedokteran & Reguler"],
    aturanKhusus: "Jalur rapor mensyaratkan rata-rata ≥ 7,0 (seleksi bulanan s.d. pertengahan 2027). Prodi FK wajib IPA murni, CBT sains, kesehatan, bebas buta warna & MMPI.",
    jejakAlumniKaplongan: "Ada jejak alumni SMA NU Kaplongan",
    portalPmbUrl: "https://admisi.umy.ac.id",
  },
  {
    id: "unpas",
    nama: "Universitas Pasundan (UNPAS Bandung)",
    kota: "Bandung, Jawa Barat",
    klusterUnggulan: "Kedokteran, Teknik Industri, Teknologi Pangan, Informatika, Hukum, Manajemen, Ilmu Komunikasi",
    terimaKipk: true,
    jalurBeasiswa: ["KIP-Kuliah Kemdiktisaintek (LLDIKTI IV)", "Potongan Early Bird / PMDK Rapor", "Beasiswa Yayasan & Tahfidz"],
    jalurMasukResmi: ["Early Bird / PMDK Rapor (Nov–Des & Gelombang Jan–Mei)", "Skor UTBK-SNBT", "USM / CBT Khusus Kedokteran"],
    aturanKhusus: "Gelombang Early Bird TA 2027/2028 dibuka sejak Nov–Des 2026 berlanjut ke gelombang reguler s.d. Mei 2027; FK mengikuti uji kesehatan & MMPI.",
    jejakAlumniKaplongan: "Ada jejak alumni SMA NU Kaplongan",
    portalPmbUrl: "https://pmb.unpas.ac.id",
  },
  {
    id: "uii",
    nama: "Universitas Islam Indonesia (UII Yogyakarta)",
    kota: "Yogyakarta",
    klusterUnggulan: "Hukum, Ekonomi & Akuntansi, Psikologi, Informatika, Arsitektur, Farmasi, Kedokteran",
    terimaKipk: true,
    jalurBeasiswa: ["KIP-Kuliah UII (Bebas UKA/UKK + Hidup)", "Beasiswa Hafiz/Santri Pondok", "Beasiswa Atlet & Seni"],
    jalurMasukResmi: ["PSB Rapor / Prestasi", "Skor UTBK-SNBT", "CBT Daring / Kampus"],
    aturanKhusus: "Prodi Kedokteran wajib jurusan sains/IPA, ujian CBT khusus FK, tes kesehatan & psikotes.",
    jejakAlumniKaplongan: "Ada jejak alumni SMA NU Kaplongan",
    portalPmbUrl: "https://pmb.uii.ac.id",
  },
  {
    id: "ugj",
    nama: "Universitas Swadaya Gunung Jati (UGJ Cirebon)",
    kota: "Cirebon, Jawa Barat",
    klusterUnggulan: "Kedokteran, Hukum, Manajemen, Akuntansi, Pendidikan Matematika/Bahasa, Teknik Sipil",
    terimaKipk: true,
    jalurBeasiswa: ["Beasiswa Tahfidz Qur'an (10–30 Juz)", "Beasiswa Prestasi Yayasan YPSGJ", "KIP-Kuliah (Kuota LLDIKTI IV)"],
    jalurMasukResmi: ["SPMB / PMDK Rapor S1–S5", "Skor UTBK-SNBT (Non-FK)", "CBT Mandiri Kampus"],
    aturanKhusus: "SPMB UGJ TA 2027/2028 dibuka bertahap online di spmb.ugj.ac.id. FK UGJ wajib peminatan IPA, CBT, bebas buta warna, MMPI & uji kesehatan KKI/LAM-PTKes.",
    jejakAlumniKaplongan: "Kampus mitra regional terdekat & banyak alumni",
    portalPmbUrl: "https://spmb.ugj.ac.id",
  },
  {
    id: "ubp-karawang",
    nama: "Universitas Buana Perjuangan (UBP Karawang)",
    kota: "Karawang, Jawa Barat",
    klusterUnggulan: "Teknik Industri, Informatika, Farmasi, Psikologi, Manajemen, Akuntansi, PGSD",
    terimaKipk: true,
    jalurBeasiswa: ["KIP-Kuliah Kemdiktisaintek (Kuota LLDIKTI IV)", "Beasiswa Mitra Industri & Program Internasional Jepang"],
    jalurMasukResmi: ["Jalur Rapor / Prestasi Gelombang Awal", "Reguler / Kelas Karyawan", "CBT / Seleksi Mandiri"],
    aturanKhusus: "Pastikan memilih prodi yang memiliki alokasi kuota KIP-Kuliah resmi pada portal PMB & LLDIKTI wilayah IV.",
    jejakAlumniKaplongan: "Ada jejak alumni SMA NU Kaplongan",
    portalPmbUrl: "https://pmb.ubpkarawang.ac.id",
  },
  {
    id: "itpb",
    nama: "ITPB (Institut Teknologi Petroleum Balongan)",
    kota: "Indramayu, Jawa Barat",
    klusterUnggulan: "Teknik Perminyakan, Keselamatan & Kesehatan Kerja (K3), Fire & Safety, Teknik Lingkungan",
    terimaKipk: true,
    jalurBeasiswa: ["KIP-Kuliah Kemdiktisaintek", "Beasiswa Internal Yayasan & Prestasi Lokal"],
    jalurMasukResmi: ["Jalur Rapor & Prestasi", "Tes Potensi Akademik / CBT"],
    jejakAlumniKaplongan: "Banyak alumni SMA NU Kaplongan di Indramayu",
    portalPmbUrl: "https://pmb.itpb.ac.id",
  },
  {
    id: "unwir",
    nama: "Universitas Wiralodra (UNWIR Indramayu)",
    kota: "Indramayu, Jawa Barat",
    klusterUnggulan: "Hukum, Manajemen, Kesehatan Masyarakat, Keguruan/FKIP, Teknik, Pertanian",
    terimaKipk: true,
    jalurBeasiswa: ["KIP-Kuliah Kemdiktisaintek", "Beasiswa Ranking Kelas, Tahfidz, Anak Guru, & Potongan DPP Jalur Undangan"],
    jalurMasukResmi: ["Jalur Undangan Prestasi (Nov–Apr, bebas daftar / potong DPP)", "Skor UTBK", "Tes Masuk Reguler"],
    jejakAlumniKaplongan: "Banyak alumni SMA NU Kaplongan",
    portalPmbUrl: "https://pmb.unwir.ac.id",
  },
  {
    id: "stikes-indramayu",
    nama: "STIKES Indramayu",
    kota: "Indramayu, Jawa Barat",
    klusterUnggulan: "Ilmu Keperawatan, Profesi Ners, Kebidanan, Kesehatan Masyarakat",
    terimaKipk: true,
    jalurBeasiswa: ["KIP-Kuliah Kesehatan", "Potongan Prestasi Rapor & Tahfidz"],
    jalurMasukResmi: ["Jalur PMDP Rapor", "CBT & Tes Kesehatan/Bebas Buta Warna/Tinggi Badan Keperawatan"],
    jejakAlumniKaplongan: "Banyak alumni jalur kesehatan di Indramayu",
    portalPmbUrl: "https://stikesindramayu.ac.id",
  },
];

/** Bulan pembukaan umum (1–12) per beasiswa agar status siklus tahunan bergulir otomatis setiap tahun. */
export const BEASISWA_OPEN_MONTHS: Record<string, number[]> = {
  "kip-k-kemdiktisaintek": [2, 3, 4, 5, 6, 7, 8, 9, 10],
  "kip-k-kemenag": [7, 8, 9],
  "beasiswa-garuda": [1, 2, 3, 4, 5, 6, 11, 12],
  "bib-kemenag-santri": [4, 5],
  "beasiswa-unggulan-kemendikdasmen": [7, 8],
  "jfls-jabar": [6, 7],
  "baznas-santri-persiapan": [9, 10, 11, 12],
  "nu-scholarship-pbnu": [3, 4, 5, 6],
  "baznas-pemda-indramayu": [7, 8, 9],
  "baznas-cendekia-bcb": [8, 9],
  "beasiswa-bca-ppbp-ppti": [4, 5, 6, 7, 8, 9, 10],
  "aperti-bumn": [5, 6],
  "tanoto-teladan": [7, 8, 9],
  "djarum-beasiswa-plus": [4, 5, 6],
  "kse-dan-genbi-bi": [2, 3, 11],
  "pertamina-sobat-bumi": [2, 3, 4],
  "mext-gakubu-jepang": [4, 5],
  "cgs-gks-turkiye-ln": [1, 2, 3, 4, 9, 10, 12],
};

function labelStatusBeasiswa(status: ResolvedBeasiswa["statusTerbaru"], isOverride: boolean): string {
  switch (status) {
    case "dibuka":
      return isOverride ? "Dibuka Resmi (Terverifikasi)" : "Jadwal Buka Bulan Ini";
    case "segera":
      return "Segera Dibuka (≤1 Bulan)";
    case "tutup":
      return "Periode Lewat · Tunggu Siklus Baru";
    default:
      return "Masa Persiapan · Pantau Portal";
  }
}

/**
 * Menggabungkan direktori dasar terverifikasi, penambahan beasiswa kustom, pembaruan real-time Firestore,
 * serta hasil probe langsung portal resmi (.go.id / .or.id / .ac.id) menjadi daftar dinamis sesuai tanggal hari ini.
 */
export function resolveBeasiswaResmiList(params?: {
  overrides?: Map<string, BeasiswaDynamicOverride> | Record<string, BeasiswaDynamicOverride>;
  customItems?: BeasiswaResmi[];
  probeMap?: Record<string, LivePortalProbeResult>;
  now?: Date;
}): ResolvedBeasiswa[] {
  const now = params?.now ?? new Date();
  const todayStr = formatLocalISODate(now);
  const currentMonth = now.getMonth() + 1;
  const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
  const { tahunPelajaran, startYear, endYear } = getActiveCycleYears(now);
  const siklusLabel = `Siklus ${tahunPelajaran}`;

  const ovMap =
    params?.overrides instanceof Map
      ? params.overrides
      : new Map(Object.entries(params?.overrides ?? {}));

  const combined = [...(params?.customItems ?? []), ...BEASISWA_RESMI];

  return combined.map((base) => {
    const ov = ovMap.get(base.id);
    const probe = params?.probeMap?.[base.id];
    const openMonths = base.openMonths ?? BEASISWA_OPEN_MONTHS[base.id] ?? [];

    let statusTerbaru: ResolvedBeasiswa["statusTerbaru"] = "pantau";
    let isExplicit = false;

    if (ov?.mulaiISO && ov?.selesaiISO) {
      isExplicit = true;
      if (todayStr > ov.selesaiISO) statusTerbaru = "tutup";
      else if (todayStr >= ov.mulaiISO) statusTerbaru = "dibuka";
      else statusTerbaru = "segera";
    } else if (ov?.statusPendaftaran) {
      isExplicit = true;
      statusTerbaru = ov.statusPendaftaran;
    } else if (probe?.reachable && (probe.statusHint === "dibuka" || probe.statusHint === "segera")) {
      statusTerbaru = probe.statusHint;
    } else if (openMonths.includes(currentMonth)) {
      statusTerbaru = "dibuka";
    } else if (openMonths.includes(nextMonth)) {
      statusTerbaru = "segera";
    }

    // Perbarui teks tahun statis agar otomatis menyesuaikan siklus aktif jika belum di-override manual
    const jadwalAsli = ov?.estimasiJadwalBaru?.trim() || base.estimasiJadwal;
    const jadwalDinamis = jadwalAsli.includes("202")
      ? jadwalAsli
      : `${jadwalAsli} · ${siklusLabel} (${startYear}/${endYear})`;

    return {
      ...base,
      estimasiJadwal: jadwalDinamis,
      ringkasanManfaat: ov?.ringkasanManfaatBaru?.trim() || base.ringkasanManfaat,
      portalResmiUrl: ov?.portalResmiUrlBaru?.trim() || base.portalResmiUrl,
      openMonths,
      siklusLabel,
      statusTerbaru,
      statusBadgeLabel: labelStatusBeasiswa(statusTerbaru, isExplicit),
      mulaiISO: ov?.mulaiISO,
      selesaiISO: ov?.selesaiISO,
      catatanPembaruan: ov?.catatanPembaruan,
      sumberVerifikasi: ov?.sumberVerifikasi,
      updatedAt: ov?.updatedAt,
      portalProbe: probe,
      adaPembaruanCloud: Boolean(ov),
    };
  });
}

/**
 * Mengurutkan beasiswa resmi (mendukung list dinamis) yang paling relevan bagi kondisi siswa & keluarga saat ini.
 */
export function rekomendasiBeasiswaUntukSiswa<T extends BeasiswaResmi & { statusTerbaru?: ResolvedBeasiswa["statusTerbaru"] }>(params: {
  hasKipk?: boolean;
  rataRapor?: number;
  isPtkinTarget?: boolean;
  isVokasiOrKerja?: boolean;
  isLuarNegeri?: boolean;
  list?: T[];
}): T[] {
  const { hasKipk, rataRapor = 0, isPtkinTarget, isVokasiOrKerja, isLuarNegeri, list } = params;
  const source = (list ?? (BEASISWA_RESMI as T[]));
  return [...source].sort((a, b) => {
    const score = (item: T) => {
      let s = 0;
      if (item.statusTerbaru === "dibuka") s += 3;
      else if (item.statusTerbaru === "segera") s += 2;
      else if (item.statusTerbaru === "tutup") s -= 4;
      if (item.tahap === "Kelas XII / Camaba" || item.tahap === "Persiapan PTN (Kelas XI–XII)") s += 3;
      if (hasKipk && item.cocokUntuk.includes("Ekonomi / DTKS")) s += 4;
      if (rataRapor >= 80 && item.cocokUntuk.includes("Prestasi / Nilai Tinggi")) s += 3;
      if (item.cocokUntuk.includes("KTP Jawa Barat")) s += 3;
      if (item.cocokUntuk.includes("Santri / NU")) s += 2;
      if (isPtkinTarget && item.cocokUntuk.includes("PTKIN")) s += 4;
      if (isVokasiOrKerja && item.cocokUntuk.includes("Siap Kerja / Vokasi")) s += 4;
      if (isLuarNegeri && item.cocokUntuk.includes("Target Luar Negeri")) s += 5;
      return s;
    };
    return score(b) - score(a);
  });
}
