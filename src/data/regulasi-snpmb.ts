// Basis Pengetahuan Regulasi Resmi SNPMB 2026/2027, PTN, PTKIN, KIP-Kuliah, & PTS
// Single Source of Truth agar seluruh modul analisis, kalender, TKA, SNBP, SNBT, PTN, & PTS konsisten.

export interface BidangPortofolioSpec {
  id: string;
  nama: string;
  contohProdi: string;
  pattern: RegExp;
}

/** 11 Bidang Portofolio Resmi SNPMB (wajib pada SNBP & SNBT sesuai template snpmb.id). */
export const PORTOFOLIO_SNPMB_SPECS: readonly BidangPortofolioSpec[] = [
  {
    id: "olahraga",
    nama: "Olahraga",
    contohProdi: "Ilmu Keolahragaan, Pendidikan Jasmani (PJOK), Kepelatihan Fisik Olahraga, PKO",
    pattern: /olahraga|jasmani|penjas|pjok|kepelatihan/i,
  },
  {
    id: "seni-rupa-desain-kriya",
    nama: "Seni Rupa, Desain, dan Kriya",
    contohProdi: "Seni Rupa, Seni Murni, Kriya, Desain Interior, DKV, Desain Produk",
    pattern: /seni rupa|seni murni|kriya|desain interior|desain komunikasi visual|\bdkv\b|desain produk/i,
  },
  {
    id: "seni-tari",
    nama: "Seni Tari",
    contohProdi: "Seni Tari, Pendidikan Seni Tari",
    pattern: /\bseni tari\b|pendidikan tari/i,
  },
  {
    id: "seni-musik",
    nama: "Seni Musik",
    contohProdi: "Seni Musik, Pendidikan Seni Musik",
    pattern: /\bseni musik\b|pendidikan musik/i,
  },
  {
    id: "seni-karawitan",
    nama: "Seni Karawitan",
    contohProdi: "Seni Karawitan, Pendidikan Seni Karawitan",
    pattern: /karawitan/i,
  },
  {
    id: "etnomusikologi",
    nama: "Etnomusikologi",
    contohProdi: "Etnomusikologi",
    pattern: /etnomusikologi/i,
  },
  {
    id: "teater",
    nama: "Teater",
    contohProdi: "Seni Teater, Pemeranan, Tata Artistik Teater",
    pattern: /\bteater\b/i,
  },
  {
    id: "fotografi",
    nama: "Fotografi",
    contohProdi: "Fotografi, Seni Fotografi",
    pattern: /fotografi/i,
  },
  {
    id: "film-tv",
    nama: "Film dan Televisi",
    contohProdi: "Film dan Televisi, Produksi Film dan TV",
    pattern: /film dan televisi|\bfilm\b.*\btv\b|televisi dan film/i,
  },
  {
    id: "seni-pedalangan",
    nama: "Seni Pedalangan",
    contohProdi: "Seni Pedalangan",
    pattern: /pedalangan/i,
  },
  {
    id: "sendratasik",
    nama: "Sendratasik",
    contohProdi: "Sendratasik, Pendidikan Sendratasik, Seni Pertunjukan",
    pattern: /sendratasik|seni pertunjukan/i,
  },
];

export const PORTOFOLIO_BIDANG_LIST = PORTOFOLIO_SNPMB_SPECS.map((b) => b.nama);

/** Mendeteksi apakah nama program studi termasuk dalam 11 bidang wajib portofolio resmi SNPMB. */
export function deteksiBidangPortofolio(prodiNama: string): string | null {
  const clean = prodiNama.trim();
  if (!clean) return null;
  for (const spec of PORTOFOLIO_SNPMB_SPECS) {
    if (spec.pattern.test(clean)) return spec.nama;
  }
  return null;
}

export interface RegulasiPoint {
  id: string;
  judul: string;
  rujukan: string;
  ringkasan: string;
}

/** Aturan pokok SNPMB 2026/2027 (Permendiktisaintek No. 3/2026: SNBP, PDSS Hybrid, TKA Validator, & SNBT). */
export const ATURAN_RESMI_SNPMB_2027: readonly RegulasiPoint[] = [
  {
    id: "kuota-erapor",
    judul: "Kuota Sekolah Naik, Bonus +5% e-Rapor, & PDSS Hybrid",
    rujukan: "Permendiktisaintek No. 3/2026 & snpmb.id",
    ringkasan:
      "Kuota eligible berdasarkan akreditasi: A (40%), B (naik jadi 30%), C (naik jadi 20%). Pengisian PDSS berbasis e-Rapor lengkap mendapat tambahan kuota +5% (Akreditasi A menjadi 45%). Tersedia pula Metode PDSS Hybrid (tarik e-Rapor sekaligus melengkapi mapel manual) serta Masa Sanggah Kuota.",
  },
  {
    id: "tka-validator",
    judul: "TKA Wajib Lengkap sebagai Validator Rapor SNBP",
    rujukan: "Permendikdasmen No. 9/2025 & SNPMB 2027",
    ringkasan:
      "Meskipun TKA bersifat sukarela secara umum, siswa eligible yang mendaftar SNBP WAJIB memiliki nilai TKA lengkap dari Kemendikdasmen (3 mapel wajib: Bahasa Indonesia, Matematika, Bahasa Inggris + 2 mapel pilihan linier prodi) untuk memvalidasi objektivitas rapor lintas sekolah.",
  },
  {
    id: "mapel-pendukung-102",
    judul: "Komponen Nilai & Mapel Pendukung Baru",
    rujukan: "Kepmendikdasmen No. 102/M/2025 (pengganti 345/M/2022)",
    ringkasan:
      "Penilaian SNBP memadukan rata-rata nilai rapor seluruh mapel (bobot minimal 50%) dan maksimal 2 mata pelajaran pendukung prodi + prestasi + portofolio (maksimal 50%). Kepmendikdasmen 102/M/2025 menjadi rujukan resmi 59 kelompok prodi dan pilihan TKA.",
  },
  {
    id: "pilihan-snbp",
    judul: "Aturan 1–2 Pilihan Prodi & Domisili Provinsi SNBP",
    rujukan: "Pedoman SNBP SNPMB 2027",
    ringkasan:
      "Peserta dapat memilih maksimal 2 prodi S1/D4/D3 dari 1 atau 2 PTN. Jika memilih 1 prodi: bebas memilih PTN di provinsi mana pun. Jika memilih 2 prodi: salah satu PTN WAJIB berada pada provinsi yang sama dengan sekolah asal (Jawa Barat). Evaluasi berurutan Pilihan 1 lalu Pilihan 2; seluruh jadwal dibuka/ditutup 15.00 WIB.",
  },
  {
    id: "pilihan-snbt",
    judul: "Subtes Literasi Ilmu Pengetahuan, 4 Pilihan, & Sanggah UTBK",
    rujukan: "Permendiktisaintek No. 3/2026 & UTBK-SNBT 2027",
    ringkasan:
      "Mulai 2027, subtes Literasi Bahasa Indonesia berganti nama menjadi Literasi Ilmu Pengetahuan (30 soal Saintek & Soshum). Pilihan 1–2 bebas; 3 wajib min 1 vokasi; 4 wajib min 1 S1 (maks 2 S1) + min 2 vokasi (min 1 D3). Biaya Rp200.000 (gratis KIP-K DTSEN Desil 1–4) + Masa Sanggah Keikutsertaan UTBK (7–11 Mei 2027).",
  },
];

export interface LintasJalurRule {
  jalur: string;
  statusSetelahLolosSnbp: "Diblokir Sistem" | "Terkendala Skor UTBK" | "Wajib Pilih Salah Satu" | "Diperbolehkan";
  tone: "danger" | "warning" | "info" | "success";
  penjelasan: string;
}

/** Matriks dampak kelulusan SNBP terhadap jalur seleksi PTN, PTKIN, Kedinasan, dan PTS. */
export const MATRIKS_LINTAS_JALUR_LULUS_SNBP: readonly LintasJalurRule[] = [
  {
    jalur: "UTBK-SNBT (PTN Akademik & Vokasi)",
    statusSetelahLolosSnbp: "Diblokir Sistem",
    tone: "danger",
    penjelasan:
      "Siswa yang dinyatakan lulus SNBP (tahun berjalan maupun ketentuan multi-tahun SNPMB) otomatis dikunci oleh portal.snpmb.id dan tidak dapat mendaftar UTBK-SNBT.",
  },
  {
    jalur: "Seleksi Jalur Mandiri PTN & PTN-BH",
    statusSetelahLolosSnbp: "Diblokir Sistem",
    tone: "danger",
    penjelasan:
      "Seluruh PTN di Indonesia memblokir peserta yang sudah dinyatakan lulus jalur SNBP (aturan nasional pemerataan kuota negeri).",
  },
  {
    jalur: "Sekolah Kedinasan BKN (STAN, IPDN, STIS, STMKG, SSN, Kemenhub)",
    statusSetelahLolosSnbp: "Wajib Pilih Salah Satu",
    tone: "warning",
    penjelasan:
      "Mayoritas Sekolah Kedinasan tidak lagi memakai skor UTBK-SNBT, melainkan SKD CAT BKN (1 akun hanya boleh daftar 1 instansi di dikdin.bkn.go.id). Namun pendaftar yang sudah lulus SNBP tetap berisiko jika melepas kursi SNBP (menurunkan indeks sekolah & status PDDikti) serta wajib cek syarat instansi.",
  },
  {
    jalur: "SPAN-PTKIN & UM-PTKIN (UIN / IAIN / STAIN Kemenag)",
    statusSetelahLolosSnbp: "Wajib Pilih Salah Satu",
    tone: "info",
    penjelasan:
      "Pendaftaran awal di sistem Kemenag terpisah dari SNPMB, namun jika lolos keduanya WAJIB memilih satu sebelum daftar ulang. Melepas kelulusan SNBP setelah finalisasi berisiko menurunkan indeks sekolah di PTN dan memicu status ganda PDDikti.",
  },
  {
    jalur: "SPMB Poltekkes Kemenkes (Jalur PMDP / Bersama CBT / Mandiri)",
    statusSetelahLolosSnbp: "Wajib Pilih Salah Satu",
    tone: "info",
    penjelasan:
      "Dikelola Kementerian Kesehatan (spmb-poltekkes.kemkes.go.id) dan bukan ikatan dinas. Bila sudah lolos SNBP lalu memilih Poltekkes sebelum daftar ulang atau sesudahnya, hindari status registrasi ganda di PDDikti; wajib memenuhi syarat sehat & bebas buta warna.",
  },
  {
    jalur: "Perguruan Tinggi Swasta (PTS / LLDIKTI)",
    statusSetelahLolosSnbp: "Diperbolehkan",
    tone: "success",
    penjelasan:
      "Aturan larangan SNPMB tidak mengikat PTS. Namun bila sudah terlanjur daftar ulang di PTN SNBP lalu memilih pindah ke PTS, wajib mengurus surat pengunduran diri resmi di PTN agar data mahasiswa aktif tidak ganda di PDDikti.",
  },
];

export interface InstitutionalRuleSpec {
  id: string;
  kategori: "PTN" | "PTKIN" | "KIP-K" | "Kedinasan/Poltekkes" | "PTS";
  judul: string;
  aturanInti: string;
  implikasiSiswa: string;
}

/** Rujukan aturan lengkap PTN (Permendiktisaintek 3/2026), KIP-K (Permendiktisaintek 2/2026), PTKIN, Kedinasan/Poltekkes, & PTS (LLDIKTI 2027/2028). */
export const ATURAN_PTN_PTKIN_PTS: readonly InstitutionalRuleSpec[] = [
  {
    id: "ptn-kuota-mandiri",
    kategori: "PTN",
    judul: "Permendiktisaintek 3/2026: Kuota Mandiri PTN-BH (Maks 50%) vs BLU/Satker (30%)",
    aturanInti:
      "Sesuai Permendiktisaintek No. 3 Tahun 2026 (mencabut aturan PMB sebelumnya), PTN-BH (seperti UI, ITB, UGM, UNPAD, IPB, UPI) diberi fleksibilitas kuota Mandiri maksimal 50%, sedangkan PTN Satker/BLU (seperti UNSOED, UNSIL, Polindra, UNNES) maksimal 30% dengan prinsip transparan & non-komersial.",
    implikasiSiswa:
      "Kampus PTN-BH membuka porsi kursi Mandiri lebih besar dibanding PTN BLU/Satker, dan besaran UKT/IPI wajib diumumkan transparan sebelum pendaftaran.",
  },
  {
    id: "ptn-skema-mandiri",
    kategori: "PTN",
    judul: "3 Skema Seleksi Mandiri PTN (Skor UTBK, Rapor, CBT) & Bebas IPI SNBP/SNBT",
    aturanInti:
      "Jalur Mandiri PTN membuka jalur Skor UTBK (tanpa tes tulis), Jalur Rapor/Prestasi (beberapa PTN mengecualikan Fakultas Kedokteran dari rapor murni), atau CBT kampus. Pungutan IPI hanya boleh pada Jalur Mandiri, sedangkan SNBP & SNBT Rp 0 IPI.",
    implikasiSiswa:
      "Walaupun tidak lolos SNBT, sertifikat skor UTBK 2027 tetap krusial dipakai mendaftar jalur Mandiri PTN tanpa perlu mengikuti banyak ujian CBT lokal.",
  },
  {
    id: "kipk-dtsen-desil4",
    kategori: "KIP-K",
    judul: "Permendiktisaintek 2/2026 & Inpres 4/2025: KIP-K Berbasis DTSEN (Desil 1–4)",
    aturanInti:
      "KIP-Kuliah Kemdiktisaintek berlandaskan Permendiktisaintek No. 2 Tahun 2026 memakai acuan DTSEN maksimal Desil 1–4 BPS (pendaftar Desil 5+ yang merasa tidak sesuai dapat mengecek/sanggah melalui dtsen-form.bps.go.id atau menyertakan SKTM & verifikasi kampus). Penerima KIP-K bebas pungutan UTS/UAS, praktikum, skripsi, IPI, serta menerima biaya hidup utuh tanpa potongan.",
    implikasiSiswa:
      "Berlaku untuk lulusan maks. 2 tahun terakhir (2025–2027) di PTN (SNBP, SNBT, Mandiri) serta prodi terakreditasi PTS lewat LLDIKTI. Untuk UIN/IAIN/STAIN gunakan kip-kuliah.kemenag.go.id.",
  },
  {
    id: "ptkin-span-um",
    kategori: "PTKIN",
    judul: "Aturan Resmi SPAN-PTKIN (Maks 3 PTKIN) & UM-PTKIN 2027 (Lulusan 2025–2027)",
    aturanInti:
      "SPAN-PTKIN (gratis) memperbolehkan memilih maksimal 3 PTKIN dengan minimal 1 prodi per PTKIN memakai rapor kelas X S1–S2, XI S1–S2, & XII S1. Sementara UM-PTKIN memakai ujian SSE luring (biaya Rp200.000) bagi lulusan 2025–2027 maksimal 3 prodi (materi TPA, Penalaran Matematika, Literasi Membaca & Ajaran Islam).",
    implikasiSiswa:
      "Siswa SMA/MA jalur reguler dapat mengamankan jalur prestasi Islam negeri lewat SPAN-PTKIN (gratis) tanpa mengurangi kuota pilihan SNBP.",
  },
  {
    id: "kedinasan-poltekkes",
    kategori: "Kedinasan/Poltekkes",
    judul: "Aturan DIKDIN BKN (1 Akun = 1 Instansi, SKD CAT) & SPMB Poltekkes Kemenkes",
    aturanInti:
      "Pendaftaran Sekolah Kedinasan terpusat di dikdin.bkn.go.id (1 akun hanya boleh daftar 1 instansi: STAN, IPDN, STIS, STMKG, SSN, Kemenhub; seleksi awal SKD CAT BKN). Sedangkan Poltekkes Kemenkes (non-ikatan dinas) dibuka di spmb-poltekkes.kemkes.go.id lewat jalur PMDP rapor, Jalur Bersama CBT (2–3 prodi di Poltekkes terdekat), & Mandiri dengan syarat bebas buta warna.",
    implikasiSiswa:
      "Periksa syarat tinggi badan, bebas buta warna total/parsial, serta rentang usia sejak awal semester 5 sebelum memilih Kedinasan atau Poltekkes.",
  },
  {
    id: "pts-jalur-seleksi",
    kategori: "PTS",
    judul: "Jalur Masuk PTS 2027/2028 (Early Bird Rapor, Skor UTBK, CBT, & KIP-K PTS)",
    aturanInti:
      "PTS binaan LLDIKTI membuka Jalur Prestasi/Early Bird Rapor S1–S4/S5 tanpa tes (seperti Telkom JPA, UMY PSB/JNR, UNPAS Early Bird, UGJ PMDK, UBP Karawang, UNWIR Undangan), Jalur Skor UTBK-SNBT, CBT, dan KIP-Kuliah Seleksi Mandiri PTS pada prodi terakreditasi (wajib validasi NISN/NIK/NPSN Dapodik).",
    implikasiSiswa:
      "Mengikuti UTBK-SNBT tetap menguntungkan walau membidik PTS, karena sertifikat UTBK sering membebaskan tes CBT sekaligus memberi potongan biaya pengembangan.",
  },
  {
    id: "pts-aperti-dan-fk",
    kategori: "PTS",
    judul: "Aturan Khusus Beasiswa APERTI BUMN & Fakultas Kedokteran (FK) PTS",
    aturanInti:
      "Pendaftar Beasiswa APERTI BUMN (Telkom Univ, UPER, IT-PLN, ULBI, UISI) HANYA boleh memilih 1 perguruan tinggi anggota dalam 1 periode. Sementara seleksi FK PTS tunduk pada standar LAM-PTKes/KKI: lulusan peminatan IPA/sains murni (maks 1–3 tahun terakhir), CBT sains, tes kesehatan, bebas buta warna, dan MMPI/psikotes.",
    implikasiSiswa:
      "Jangan mendaftar lebih dari 1 kampus pada batch APERTI BUMN yang sama agar berkas tidak tereliminasi; siapkan syarat klinis bila menargetkan Kedokteran Swasta.",
  },
];
