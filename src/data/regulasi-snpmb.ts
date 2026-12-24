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

/** Aturan pokok SNPMB 2026/2027 (SNBP + TKA Validator + SNBT). */
export const ATURAN_RESMI_SNPMB_2027: readonly RegulasiPoint[] = [
  {
    id: "kuota-erapor",
    judul: "Kuota Sekolah & Bonus +5% e-Rapor",
    rujukan: "Pedoman Resmi SNPMB (snpmb.id)",
    ringkasan:
      "Kuota eligible berdasarkan akreditasi: A (40%), B (30%), C (20%). Sekolah yang mengisi PDSS dengan sistem e-Rapor lengkap memperoleh tambahan kuota +5% (Akreditasi A dapat menjadi 45%). Tersedia Masa Sanggah Kuota untuk perbaikan Dapodik/EMIS & akreditasi BAN-PDM.",
  },
  {
    id: "tka-validator",
    judul: "TKA Wajib Lengkap sebagai Validator Rapor SNBP",
    rujukan: "Permendikdasmen No. 9/2025 & Aturan SNPMB 2026/2027",
    ringkasan:
      "Meskipun TKA bersifat sukarela secara umum, siswa eligible yang mendaftar SNBP WAJIB memiliki nilai TKA lengkap dari Kemendikdasmen (3 mapel wajib: Bahasa Indonesia, Matematika, Bahasa Inggris + 2 mapel pilihan yang linier dengan prodi target) untuk memvalidasi objektivitas rapor lintas sekolah.",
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
    rujukan: "Pedoman SNBP SNPMB",
    ringkasan:
      "Peserta dapat memilih maksimal 2 prodi S1/D4/D3 dari 1 atau 2 PTN. Jika memilih 1 prodi: bebas memilih PTN di provinsi mana pun. Jika memilih 2 prodi: salah satu PTN WAJIB berada pada provinsi yang sama dengan sekolah asal (Jawa Barat). Evaluasi dilakukan berurutan Pilihan 1 lalu Pilihan 2.",
  },
  {
    id: "pilihan-snbt",
    judul: "Aturan 1–4 Pilihan Prodi, Biaya, & Sanggah UTBK-SNBT",
    rujukan: "Pedoman UTBK-SNBT SNPMB",
    ringkasan:
      "Maksimal 4 prodi: 1–2 pilihan bebas jenjang; 3 pilihan wajib melibatkan vokasi (maks 2 S1 + min 1 vokasi, atau 3 vokasi dengan min 1 D3); 4 pilihan wajib min 1 S1 (maks 2 S1) + min 2 vokasi (dengan min 1 D3). Biaya UTBK Rp200.000 via bank mitra (gratis untuk KIP-K terverifikasi). Seluruh tahapan SNPMB dibuka & ditutup pukul 15.00 WIB.",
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
    jalur: "Sekolah Kedinasan (STAN, STIS, IPDN, STMKG, dll.)",
    statusSetelahLolosSnbp: "Terkendala Skor UTBK",
    tone: "warning",
    penjelasan:
      "Sebagian besar Sekolah Kedinasan mensyaratkan sertifikat skor UTBK-SNBT pada seleksi administrasi. Karena lulus SNBP tertutup dari UTBK, peluang mendaftar otomatis gugur kecuali instansi non-UTBK (tetap berisiko jika melepas kursi SNBP).",
  },
  {
    jalur: "SPAN-PTKIN & UM-PTKIN (UIN / IAIN / STAIN Kemenag)",
    statusSetelahLolosSnbp: "Wajib Pilih Salah Satu",
    tone: "info",
    penjelasan:
      "Pendaftaran awal di sistem Kemenag terpisah dari SNPMB, namun jika lolos keduanya WAJIB memilih satu sebelum daftar ulang. Melepas kelulusan SNBP setelah finalisasi berisiko menurunkan indeks sekolah di PTN dan memicu status ganda PDDikti.",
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
  kategori: "PTN" | "PTKIN" | "KIP-K" | "PTS";
  judul: string;
  aturanInti: string;
  implikasiSiswa: string;
}

/** Rujukan aturan lengkap PTN (Mandiri, PTN-BH/BLU, KIP-K DTSEN), PTKIN, dan PTS (LLDIKTI, APERTI, FK PTS). */
export const ATURAN_PTN_PTKIN_PTS: readonly InstitutionalRuleSpec[] = [
  {
    id: "ptn-kuota-mandiri",
    kategori: "PTN",
    judul: "Kuota Mandiri PTN-BH (Maks 50%) vs PTN BLU/Satker (Maks 30%)",
    aturanInti:
      "Sesuai regulasi Kemdiktisaintek, PTN-BH (seperti UI, ITB, UGM, UNPAD, IPB, UPI) diberi fleksibilitas kuota Mandiri maksimal 50%, sedangkan PTN Satker/BLU (seperti UNSOED, UNSIL, Polindra, UNNES) maksimal 30%. Seleksi Mandiri bersifat akademis & dilarang dikomersialisasikan.",
    implikasiSiswa:
      "Kampus PTN-BH membuka porsi kursi Mandiri lebih besar dibanding PTN BLU/Satker, tetapi IPI (uang pangkal) tetap wajib transparan di awal sebelum seleksi.",
  },
  {
    id: "ptn-skema-mandiri",
    kategori: "PTN",
    judul: "3 Skema Seleksi Mandiri PTN (Skor UTBK, Rapor, CBT) & Bebas IPI SNBP/SNBT",
    aturanInti:
      "Jalur Mandiri PTN umumnya membuka jalur Skor UTBK (tanpa tes tulis lagi), Jalur Rapor/Prestasi (beberapa PTN mengecualikan Fakultas Kedokteran dari jalur rapor murni), atau CBT kampus. Pungutan IPI hanya boleh dikenakan pada Jalur Mandiri, sedangkan SNBP/SNBT Rp 0 IPI.",
    implikasiSiswa:
      "Walaupun gagal SNBT, skor sertifikat UTBK sangat krusial dipakai mendaftar jalur Mandiri PTN tanpa perlu mengikuti banyak ujian CBT lokal.",
  },
  {
    id: "kipk-dtsen-desil4",
    kategori: "KIP-K",
    judul: "Aturan Baru KIP-Kuliah Berbasis DTSEN (Desil 1–4 BPS) & UTBK Gratis",
    aturanInti:
      "Prioritas penerima KIP-Kuliah Kemdiktisaintek mengacu Data Tunggal Sosial dan Ekonomi Nasional (DTSEN) maksimal Desil 4 BPS (atau bukti pendapatan gabungan orang tua maksimal setara UMP / ≤ Rp4 jt/bln & SKTM sesuai verifikasi kampus). Pemegang KIP-K tersinkron bebas biaya UTBK Rp200.000.",
    implikasiSiswa:
      "KIP-K berlaku untuk SNBP, SNBT, Mandiri PTN (cek kuota masing-masing PTN), serta PTS terakreditasi. Untuk kampus UIN/IAIN/STAIN gunakan portal terpisah kip-kuliah.kemenag.go.id.",
  },
  {
    id: "ptkin-span-um",
    kategori: "PTKIN",
    judul: "Aturan Terbaru SPAN-PTKIN (Maks 3 PTKIN) & UM-PTKIN (Lulusan 3 Tahun)",
    aturanInti:
      "Ketentuan SPAN-PTKIN saat ini memperbolehkan memilih maksimal 3 PTKIN (masing-masing minimal 1 prodi, gratis biaya daftar). Sedangkan UM-PTKIN memakai ujian SSE bagi lulusan 3 tahun terakhir dengan maksimal 3 pilihan prodi.",
    implikasiSiswa:
      "Siswa SMA/MA jalur reguler dapat mengamankan jalur prestasi Islam negeri lewat SPAN-PTKIN (gratis) tanpa mengurangi jatah kuota pilihan SNBP.",
  },
  {
    id: "pts-jalur-seleksi",
    kategori: "PTS",
    judul: "Jalur Masuk PTS Resmi (Rapor S1–S5, Skor UTBK-SNBT, CBT, & KIP-K PTS)",
    aturanInti:
      "PTS di bawah koordinasi LLDIKTI membuka Jalur Prestasi Rapor S1–S5 tanpa tes, Jalur Nilai UTBK-SNBT (cukup lampirkan sertifikat tanpa tes tulis), dan CBT internal. PTS dan prodi terakreditasi mitra Kemdiktisaintek juga menerima mahasiswa jalur KIP-Kuliah.",
    implikasiSiswa:
      "Mengikuti UTBK-SNBT tetap menguntungkan walau target cadangan adalah PTS, karena skor UTBK sering memberi bebas tes sekaligus potongan uang gedung.",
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
