// Basis Pengetahuan Resmi, Strategi Pengerjaan, & Mesin Perencanaan UTBK-SNBT
// Mengacu pada kerangka resmi SNPMB BPPP Kemdiktisaintek (160 soal · 195 menit · 7 subtes IRT),
// Permendikbudristek tentang Seleksi Nasional, serta metode belajar berbasis riset kognitif.
import { PRODI_LIST, ptnById, type JurusanPTN, type PTN } from "@/lib/data";
import { klusterOf } from "@/lib/analysis";
import { skorKongruensi } from "@/lib/riasec";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import { deteksiJenjangProdi, resolveFinanceOfProdi, targetIrtOfProdi } from "@/lib/ptn-finance";
import { PORTOFOLIO_BIDANG_LIST } from "@/data/regulasi-snpmb";
import type { KodeProdiOverride } from "@/lib/riasec-firestore";
import type {
  ParentAlignment,
  PtnProdiFinance,
  SnbtStrategyChoice,
  SnbtStrategyPlan,
  SubtesSnbtKey,
} from "@/types/v3";

export interface UtbkSubtestSpec {
  key: SubtesSnbtKey;
  kelompok: "TPS" | "Literasi";
  nama: string;
  jumlahSoal: number;
  durasiMenit: number;
  detikPerSoal: number;
  subBlokInfo?: string;
  bentukSoal: string[];
  fokusUji: string;
  taktikHariH: string;
  jebakanUmum: string;
  peranRumpun: Record<"Saintek" | "Soshum", "Pengerek Utama" | "Penopang Penting" | "Kunci Stabilitas">;
  microHabits: string[];
}

export const UTBK_SUBTEST_SPECS: UtbkSubtestSpec[] = [
  {
    key: "PU",
    kelompok: "TPS",
    nama: "Penalaran Umum",
    jumlahSoal: 30,
    durasiMenit: 30,
    detikPerSoal: 60,
    subBlokInfo: "Terbagi 3 sub-blok terkunci terpisah (@10 soal / 10 menit): Induktif, Deduktif, & Kuantitatif.",
    bentukSoal: ["Pilihan Ganda (5 opsi)", "Pilihan Majemuk Kompleks (Benar/Salah · Memperlemah/Memperkuat)"],
    fokusUji: "Kesesuaian kesimpulan logis, analisis kecukupan argumen (memperkuat/memperlemah), silogisme, dan deret/perbandingan kuantitatif.",
    taktikHariH:
      "Waspadai sistem kunci per 10 menit: selesaikan cepat blok Induktif & Deduktif agar sisa 2 menit terakhir bisa dipakai mengecek ulang sebelum pindah paksa ke blok berikutnya.",
    jebakanUmum: "Menggunakan asumsi atau pengetahuan pribadi di luar teks premis saat menarik kesimpulan silogisme.",
    peranRumpun: { Saintek: "Pengerek Utama", Soshum: "Pengerek Utama" },
    microHabits: [
      "15 soal penalaran deduktif & induktif harian bertimer 15 menit (target ≤55 detik/soal)",
      "Latih pemetaan premis silogisme (P→Q, ~Q→~P) & negasi kuantor tanpa asumsi luar teks",
      "Uji 10 soal pola deret, rasio tabel, & interpretasi grafik dalam 10 menit persis format sub-blok",
      "Catat soal logika yang mengecoh ke Error Log dan uji ulang di hari ke-3 (Spaced Repetition)",
    ],
  },
  {
    key: "PPU",
    kelompok: "TPS",
    nama: "Pengetahuan & Pemahaman Umum",
    jumlahSoal: 20,
    durasiMenit: 15,
    detikPerSoal: 45,
    subBlokInfo: "Subtes dengan tempo terpadat di UTBK (rata-rata hanya 45 detik per soal).",
    bentukSoal: ["Pilihan Ganda (5 opsi)", "Pilihan Majemuk Kompleks"],
    fokusUji: "Makna kata kontekstual, relasi antarparagraf, kepaduan wacana, implikasi makna, dan pembentukan kata/afiksasi.",
    taktikHariH:
      "Gunakan metode skimming langsung ke kalimat yang ditanyakan. Jangan membaca seluruh teks dari awal jika soal hanya menanyakan makna frasa di paragraf tertentu.",
    jebakanUmum: "Terlalu lama menimbang dua opsi bermakna mirip hingga waktu 15 menit habis di nomor 12.",
    peranRumpun: { Saintek: "Kunci Stabilitas", Soshum: "Pengerek Utama" },
    microHabits: [
      "Latihan sprint 20 soal PPU bertimer ketat 14 menit untuk membiasakan ritme ≤42 detik/soal",
      "Bedah makna imbuhan, kata baku KBBI, dan asosiasi semantik dari 1 artikel opini tiap hari",
      "Terapkan teknik Pass 1: lewati soal hubungan antarparagraf yang panjang jika butuh >50 detik",
      "Rekam kata asing/serapan baru dari latihan ke bank kosakata Active Recall harian",
    ],
  },
  {
    key: "PBM",
    kelompok: "TPS",
    nama: "Pemahaman Bacaan & Menulis",
    jumlahSoal: 20,
    durasiMenit: 25,
    detikPerSoal: 75,
    bentukSoal: ["Pilihan Ganda (5 opsi)", "Isian Singkat (perbaikan kata/imbuhan)"],
    fokusUji: "Kaidah EYD V (ejaan, tanda baca koma/hubung/petik), kalimat efektif (S-P-O-K), penyuntingan kata hubung, dan judul baku.",
    taktikHariH:
      "Cek struktur Subjek-Predikat terlebih dahulu pada soal kalimat efektif, lalu periksa kesejajaran bentuk kata dan fungsi konjungsi intrakalimat vs antarkalimat.",
    jebakanUmum: "Mengandalkan 'terdengar enak dibaca' alih-alih aturan baku EYD V tentang tanda baca & penulisan unsur serapan.",
    peranRumpun: { Saintek: "Kunci Stabilitas", Soshum: "Penopang Penting" },
    microHabits: [
      "Koreksi EYD V (huruf kapital, miring, tanda koma, konjungsi antarkalimat) pada 2 paragraf harian",
      "Latih pemecahan kalimat majemuk bertingkat & deteksi kalimat tidak bersubjek (jebakan preposisi awal)",
      "Kerjakan 1 paket 20 soal PBM bertimer 22 menit lalu kategorikan salah di Error Log",
      "Hafalkan pasangan konjungsi korelatif baku (tidak hanya... tetapi juga, bukan... melainkan) via Active Recall",
    ],
  },
  {
    key: "PK",
    kelompok: "TPS",
    nama: "Pengetahuan Kuantitatif",
    jumlahSoal: 20,
    durasiMenit: 20,
    detikPerSoal: 60,
    bentukSoal: ["Pilihan Ganda (5 opsi)", "Hubungan Kuantitatif P vs Q", "Kecukupan Pernyataan (1) & (2)", "Isian Singkat"],
    fokusUji: "Aljabar, bilangan, geometri bidang/ruang, statistika dasar, peluang, himpunan, serta analisis kecukupan data.",
    taktikHariH:
      "Pada tipe soal kecukupan (1) dan (2), berhenti menghitung begitu tahu kondisi cukup/tidak cukup! Gunakan substitusi angka uji sederhana (0, 1, -1, 1/2) untuk soal perbandingan P dan Q.",
    jebakanUmum: "Menganggap persamaan kuadrat x² = 9 hanya punya x = 3 (melupakan akar negatif x = -3) pada soal P vs Q.",
    peranRumpun: { Saintek: "Pengerek Utama", Soshum: "Penopang Penting" },
    microHabits: [
      "Drill 12 soal PK (wajib sertakan tipe P vs Q & kecukupan data) tanpa kalkulator tiap hari",
      "Review 5 konsep dasar paling sering keluar (aljabar, garis-sudut, eksponen, fungsi, peluang) via Spaced Repetition",
      "Gunakan teknik substitusi nilai ekstrem (-2, 0, 1/2, 2) saat menguji pernyataan kecukupan data",
      "Wajib isi semua soal isian singkat PK dengan angka eksak terverifikasi (hindari menebak nol jika masih ada pola)",
    ],
  },
  {
    key: "LBI",
    kelompok: "Literasi",
    nama: "Literasi Ilmu Pengetahuan",
    jumlahSoal: 30,
    durasiMenit: 42.5,
    detikPerSoal: 85,
    subBlokInfo:
      "Resmi berganti nama dari 'Literasi dalam Bahasa Indonesia' mulai UTBK-SNBT 2027 (Permendiktisaintek No. 3/2026); skor dilaporkan dalam kategori Saintek & Soshum.",
    bentukSoal: ["Pilihan Ganda (5 opsi)", "Pilihan Majemuk Kompleks (Benar/Salah dari Teks)"],
    fokusUji: "Literasi sains (Saintek) & sosial humaniora (Soshum) dalam bahasa Indonesia: wacana ilmiah populer, kebijakan publik, inferensi tersirat, perbandingan klaim dua teks, dan validasi data.",
    taktikHariH:
      "Baca batang soal terlebih dahulu sebelum memindai teks panjang (700+ kata). Untuk soal Benar/Salah 4–5 pernyataan, cari bukti kata kunci eksplisit satu per satu di paragraf target.",
    jebakanUmum: "Memilih pernyataan yang benar menurut fakta umum dunia nyata padahal tidak tercantum di dalam teks bacaan.",
    peranRumpun: { Saintek: "Penopang Penting", Soshum: "Pengerek Utama" },
    microHabits: [
      "Bedah 2 bacaan panjang (sains populer + sosial) & uji inferensi tersirat bertimer 15 menit",
      "Latih membandingkan fokus utama Teks 1 vs Teks 2 (setuju, memperluas, atau membantah klaim)",
      "Biasakan verifikasi berbasis bukti teks: beri penanda paragraf untuk tiap pernyataan Majemuk Kompleks",
      "Rangkum gagasan pokok tiap paragraf dalam 1 kalimat dengan Active Recall setelah membaca",
    ],
  },
  {
    key: "LBE",
    kelompok: "Literasi",
    nama: "Literasi dalam Bahasa Inggris",
    jumlahSoal: 20,
    durasiMenit: 20,
    detikPerSoal: 60,
    bentukSoal: ["Pilihan Ganda (5 opsi)", "Pilihan Majemuk Kompleks"],
    fokusUji: "Author's tone/attitude, main idea, detailed information, vocabulary in context, inference, serta sintesis dua thread/passage singkat.",
    taktikHariH:
      "Identifikasi pertanyaan spesifik (vocab, pronoun reference, stated detail) untuk dijawab di Pass 1 dalam 25–40 detik, baru kerjakan pertanyaan sintesis dua teks atau kesimpulan global di Pass 2.",
    jebakanUmum: "Memilih arti kamus paling umum untuk kata bahasa Inggris tanpa mengecek konteks kalimat dan nada penulis (tone).",
    peranRumpun: { Saintek: "Penopang Penting", Soshum: "Pengerek Utama" },
    microHabits: [
      "Baca 1–2 short academic passage/artikel berita Inggris harian & catat 8 kosakata konteks baru",
      "Latih klasifikasi author's attitude (objective, skeptical, supportive, cautionary) dalam 10 soal bertimer",
      "Kerjakan paket 20 soal LBE maksimal 19 menit agar tersisa 1 menit verifikasi soal bertanda",
      "Ulang daftar phrasal verbs, transition markers (however, whereas, nonetheless) via Spaced Repetition",
    ],
  },
  {
    key: "PM",
    kelompok: "Literasi",
    nama: "Penalaran Matematika",
    jumlahSoal: 20,
    durasiMenit: 42.5,
    detikPerSoal: 127.5,
    subBlokInfo: "Waktu per soal paling longgar (2 menit 7 detik/soal), namun soal berbalut narasi konteks nyata & tabel.",
    bentukSoal: ["Pilihan Ganda (5 opsi)", "Pilihan Majemuk Kompleks (Tabel)", "Isian Singkat Numerik"],
    fokusUji: "Memodelkan situasi dunia nyata (keuangan, debit, jarak-kecepatan, peluang, geometri terapan, grafik/tabel) menjadi persamaan matematika.",
    taktikHariH:
      "Ringkas variabel & satuan dari cerita panjang ke coretan kertas sebelum mulai menghitung. Jika 1 konteks dipakai untuk 3–4 nomor, hitung nilai dasar sekali pakai untuk menjawab paket nomor tersebut sekaligus.",
    jebakanUmum: "Salah mengonversi satuan (menit ke jam, cm ke meter, persen diskon bertingkat) atau membaca skala sumbu grafik.",
    peranRumpun: { Saintek: "Pengerek Utama", Soshum: "Penopang Penting" },
    microHabits: [
      "Kerjakan 4–5 soal cerita Penalaran Matematika harian: wajib tulis model matematis & satuannya di kertas buram",
      "Latih konversi multi-satuan, bunga/diskon, perbandingan berbalik nilai, grafik fungsi, dan statistika tabel",
      "Biasakan format Isian Singkat numerik agar tidak bingung pembulatan atau penulisan desimal/pecahan",
      "Review kesalahan pemodelan soal cerita di Error Log setelah jeda 3 & 7 hari (Spaced Repetition)",
    ],
  },
];

export const UTBK_TOTAL_SOAL = UTBK_SUBTEST_SPECS.reduce((acc, s) => acc + s.jumlahSoal, 0); // 160
export const UTBK_TOTAL_MENIT = UTBK_SUBTEST_SPECS.reduce((acc, s) => acc + s.durasiMenit, 0); // 195

export interface SnbtOfficialFact {
  id: string;
  judul: string;
  inti: string;
  dampakStrategis: string;
}

export const SNBT_OFFICIAL_FACTS: SnbtOfficialFact[] = [
  {
    id: "no-official-subtest-weight",
    judul: "Fakta Resmi Pembobotan Subtes",
    inti: "Panitia SNPMB tidak menerbitkan persentase bobot resmi per prodi. Ketujuh subtes diolah nasional dengan skala IRT dan hasilnya diranking pada daya tampung masing-masing prodi.",
    dampakStrategis:
      "Jangan mengabaikan subtes mana pun. Kejar kestabilan di seluruh 7 subtes, lalu maksimalkan PM/PK/PU (Saintek) atau LBI/PPU/LBE/PU (Soshum) sebagai pembeda peringkat.",
  },
  {
    id: "irt-no-minus",
    judul: "Mekanisme IRT 3-PL & Nol Penalti",
    inti: "Bobot nilai bergantung pada tingkat kesulitan butir (difficulty b), daya pembeda (a), dan pengendalian tebakan (c). Menjawab salah tidak mengurangi poin (tidak ada sistem minus).",
    dampakStrategis:
      "Wajib mengisi 100% soal di setiap subtes sebelum timer habis. Gunakan 30 detik terakhir tiap blok untuk eliminasi 2–3 opsi dan educated guess.",
  },
  {
    id: "sequential-priority",
    judul: "Evaluasi Berurutan Pilihan 1 → 4",
    inti: "Sistem seleksi mengevaluasi skor UTBK peserta mulai dari Pilihan 1. Jika tidak lolos di Pilihan 1, sistem mengevaluasi Pilihan 2, lalu 3, hingga 4 tanpa memotong skor peserta.",
    dampakStrategis:
      "Gunakan formasi Piramida Terbalik: Pilihan 1 Impian → Pilihan 2 Rasional → Pilihan 3 Jaring Pengaman Vokasi → Pilihan 4 Jangkar Aman D3 yang siap diambil.",
  },
  {
    id: "snbp-lock-rule",
    judul: "Aturan Kunci Lulus SNBP, Kedinasan, Poltekkes, & PTS",
    inti: "Sesuai Permendiktisaintek No. 3/2026, siswa yang lulus SNBP 2027 dikunci sistem dari UTBK-SNBT dan Seleksi Mandiri seluruh PTN. Mayoritas Sekolah Kedinasan BKN (STAN, IPDN, STIS, STMKG, SSN) memakai SKD CAT BKN (bukan lagi skor UTBK; 1 akun maks 1 instansi), sedangkan Poltekkes Kemenkes lewat PMDP/CBT. Pengumuman SNBP dijadwalkan 30 Maret (15.00 WIB).",
    dampakStrategis:
      "Siswa eligible berpeluang ketat wajib tetap menyiapkan akun SNPMB & 7 subtes sejak dini. Lulusan SNBP masih dapat mendaftar PTS (wajib undur diri resmi PTN jika pindah agar tidak ganda PDDikti).",
  },
  {
    id: "fee-and-kipk",
    judul: "Biaya UTBK Rp200.000 & Bebas KIP-K (Permendiktisaintek 2/2026)",
    inti: "Biaya pendaftaran UTBK-SNBT ditetapkan Rp200.000 via bank mitra (Mandiri, BNI, BRI, BTN, BSI). Peserta pemegang KIP-Kuliah DTSEN Desil 1–4 yang sinkron & terverifikasi bebas biaya UTBK, bebas pungutan tambahan kuliah, & berlaku pula di PTS mitra.",
    dampakStrategis:
      "Pastikan sinkronisasi nomor pendaftaran KIP-Kuliah (serta cek status desil di dtsen-form.bps.go.id bila perlu) sebelum mengunci pendaftaran UTBK di portal SNPMB.",
  },
];

export const PORTOFOLIO_BIDANG = PORTOFOLIO_BIDANG_LIST;

export interface SnbtClusterBenchmark {
  tier: string;
  rentangAman: string;
  contohKampusProdi: string;
  targetTaktis: string;
}

export const SNBT_CLUSTER_BENCHMARKS: SnbtClusterBenchmark[] = [
  {
    tier: "Klaster Top Tier Sangat Kompetitif",
    rentangAman: "680 – 750+ IRT",
    contohKampusProdi: "UI, ITB, UGM, ITS, Kedokteran/Informatika/Aktuaria/Hukum favorit",
    targetTaktis: "Tidak ada subtes di bawah 600; 3 subtes pengerek utama wajib menembus 700+ dan konsistensi TO tinggi.",
  },
  {
    tier: "Klaster Menengah Populer",
    rentangAman: "600 – 680 IRT",
    contohKampusProdi: "Unpad, Undip, IPB, UPI, UB, UNS, Unsoed & prodi populer kedua",
    targetTaktis: "Maksimalkan akurasi klaster bahasa (PPU/PBM/LBI/LBE ≥ 640) sambil mengangkat soal kategori sedang PK/PM.",
  },
  {
    tier: "Klaster Strategis & Vokasi Aman",
    rentangAman: "520 – 600 IRT",
    contohKampusProdi: "UNSIL, Polindra, Polban, UNSIKA, PTN regional & prodi D4/D3 daya tampung luas",
    targetTaktis: "Amankan 100% butir kesulitan rendah–sedang (Pass 1) serta hindari jawaban kosong di blok terkunci.",
  },
];

export interface StudyPhaseSpec {
  id: string;
  faseLabel: string;
  periode: string;
  fokusUtama: string;
  targetOutput: string;
  aksiKonkret: string[];
}

export const STUDY_SPRINT_ROADMAPS: Record<SnbtStrategyPlan["sprintMode"], StudyPhaseSpec[]> = {
  regular_12w: [
    {
      id: "reg-f1",
      faseLabel: "Fase 1 · Diagnostik Baseline & Kunci Strategi",
      periode: "Minggu 1–2",
      fokusUtama: "Mengukur posisi awal 7 subtes IRT & menyusun formasi 4 pilihan SNPMB yang sah.",
      targetOutput: "1 skor Try Out awal + buku Error Log aktif + draf 4 pilihan prodi tervalidasi.",
      aksiKonkret: [
        "Ikuti 1 Try Out diagnostik penuh (160 soal · 195 menit tanpa jeda) sebagai baseline objektif.",
        "Tentukan 3 subtes terlemah di menu Analisis Try Out & cek keselarasan UKT bersama orang tua.",
        "Kunci akun SNPMB siswa permanen dan cek kelayakan KIP-Kuliah bila memenuhi syarat ekonomi.",
      ],
    },
    {
      id: "reg-f2",
      faseLabel: "Fase 2 · Konstruksi Konsep & Active Recall",
      periode: "Minggu 3–8",
      fokusUtama: "Menutup celah konsep dasar TPS & Literasi tanpa belajar pasif.",
      targetOutput: "Selesai bedah seluruh topik inti 7 subtes + kenaikan ≥50 poin pada TO evaluasi berkala.",
      aksiKonkret: [
        "Terapkan blok Pomodoro (50 menit latihan fokus / 10 menit jeda) maksimal 2–3 blok per hari kerja.",
        "Setelah belajar 1 topik, tutup catatan dan tulis ulang konsep/rumus di kertas kosong (Active Recall).",
        "Ikuti Try Out kalibrasi setiap 2 minggu sekali & kelompokkan tiap kesalahan ke Error Log 4 kategori.",
      ],
    },
    {
      id: "reg-f3",
      faseLabel: "Fase 3 · Interleaving, Spaced Repetition & Kecepatan",
      periode: "Minggu 9–12",
      fokusUtama: "Membiasakan perpindahan otak antar-subtes (interleaving) & mengejar batas waktu ketat PPU/PK.",
      targetOutput: "Skor proyeksi TO menyentuh rentang aman Pilihan 2 (±25 poin).",
      aksiKonkret: [
        "Campur 2–3 subtes berbeda dalam satu sesi belajar (misal PU + PPU + PM) agar otak adaptif saat hari-H.",
        "Ulangi soal dari Error Log pada jeda H+1, H+3, H+7, dan H+14 (Spaced Repetition) sampai tuntas.",
        "Latih format Majemuk Kompleks & Isian Singkat agar tidak gugup saat antarmuka komputer muncul.",
      ],
    },
    {
      id: "reg-f4",
      faseLabel: "Fase 4 · Simulasi Penuh 195 Menit & Finalisasi",
      periode: "Minggu 13–16",
      fokusUtama: "Stamina mental 3 jam 15 menit, ketepatan Two-Pass System, dan tapering H-3.",
      targetOutput: "Kartu Peserta UTBK terunduh, 4 pilihan terkunci mantap, dan performa stabil.",
      aksiKonkret: [
        "Simulasi penuh 1–2× seminggu di jam pagi/siang persis sesi ujian dengan teknik Two-Pass System.",
        "Finalisasi pilihan 1–4 SNPMB, unggah portofolio resmi (jika Seni/Olahraga), dan pilih Pusat UTBK terdekat.",
        "H-3 sebelum UTBK hentikan materi berat; cukup review ringkasan Error Log dan jaga kualitas tidur.",
      ],
    },
  ],
  emergency_4w: [
    {
      id: "emg-f1",
      faseLabel: "Fase 1 · Transisi Cepat & Penguncian Jalur",
      periode: "Hari 1–4 Pasca-SNBP",
      fokusUtama: "Menjaga kesehatan mental, mengaudit celah TO terakhir, & memastikan pendaftaran UTBK tidak terlewat.",
      targetOutput: "Mode Rapid Transition aktif + pendaftaran UTBK & formasi 4 pilihan siap.",
      aksiKonkret: [
        "Manfaatkan profil RIASEC & target rumpun yang sudah divalidasi (tidak perlu cari jurusan dari nol).",
        "Susun Piramida 4 Pilihan SNBT realistis: pertahankan Pilihan 1 impian, pasang jaring aman D4/D3 di Pilihan 3–4.",
        "Selesaikan registrasi UTBK, sinkron KIP-Kuliah/pembayaran Rp200 rb, dan cetak kartu tepat waktu.",
      ],
    },
    {
      id: "emg-f2",
      faseLabel: "Fase 2 · Triage 80/20 (3 Subtes Daya Ungkit Tertinggi)",
      periode: "Minggu 1–2",
      fokusUtama: "Mengejar poin tercepat naik pada 3 subtes prioritas tanpa memaksakan seluruh materi SMA.",
      targetOutput: "Penguasaan pola berulang pada 3 subtes lemah + Error Log harian berjalan.",
      aksiKonkret: [
        "Alokasikan 60% waktu latihan ke 3 subtes terlemah/pengerek utama dan 40% menjaga 4 subtes lainnya.",
        "Fokus pada soal berbobot pola cepat naik (PU silogisme, PK kecukupan data, PPU/PBM kaidah berulang).",
        "Gunakan blok Pomodoro 50/10 dan selesaikan pembahasan Error Log dengan porsi waktu 2× durasi pengerjaan.",
      ],
    },
    {
      id: "emg-f3",
      faseLabel: "Fase 3 · Simulasi Locked-Time & Two-Pass Intensif",
      periode: "Minggu 3–4",
      fokusUtama: "Membentuk refleks manajemen waktu per blok subtes yang terkunci otomatis.",
      targetOutput: "Zero soal kosong & stamina penuh 195 menit tanpa panik.",
      aksiKonkret: [
        "Ambil simulasi Try Out penuh minimal 2× per minggu dengan timer per subtes terkunci.",
        "Disiplinkan Pass 1 (ambil soal 10–45 detik) agar tidak tersandera 1 soal PM/PU panjang.",
        "Setiap akhir minggu, kerjakan ulang seluruh soal Error Log minggu berjalan (Spaced Repetition kilat).",
      ],
    },
    {
      id: "emg-f4",
      faseLabel: "Fase 4 · Kalibrasi Final, Survei Lokasi & Tapering",
      periode: "H-7 s.d. Hari-H",
      fokusUtama: "Menstabilkan emosi, mengecek logistik Pusat UTBK, dan kesiapan jalur cadangan Mandiri/PTKIN.",
      targetOutput: "Kesiapan fisik-mental 100% di hari ujian.",
      aksiKonkret: [
        "Cek rute menuju Pusat UTBK & siapkan dokumen wajib (Kartu Peserta, KTP/Kartu Pelajar, Surat Ket. Kelas XII/SKL).",
        "H-2 turunkan intensitas latihan ke review ringan Error Log dan pola soal jebakan.",
        "Siapkan paralel rencana cadangan di /jalur-alternatif (UM-PTKIN / Mandiri Skor UTBK / Beasiswa PTS) agar bebas cemas.",
      ],
    },
  ],
};

export const ERROR_LOG_CATEGORIES = [
  {
    kode: "K",
    nama: "Salah Konsep / Rumus",
    tindakan: "Buka ulang definisi inti, tulis ringkasan dengan Active Recall, lalu kerjakan 3 soal sejenis di H+3.",
  },
  {
    kode: "T",
    nama: "Kurang Teliti / Salah Baca",
    tindakan: "Biasakan menggarisbawahi kata kunci negatif ('KECUALI', 'TIDAK tepat', konversi satuan) saat membaca soal.",
  },
  {
    kode: "W",
    nama: "Kehabisan Waktu / Lambat",
    tindakan: "Latih identifikasi soal >90 detik untuk dilewati di Pass 1 dan diselesaikan di Pass 2.",
  },
  {
    kode: "J",
    nama: "Terkecoh Pengecoh / Tebakan",
    tindakan: "Analisis alasan opsi pengecoh terlihat benar dan catat pola distraktor di catatan Error Log.",
  },
] as const;

export const TWO_PASS_PROTOCOL = [
  {
    tahap: "Putaran 1 (60% Waktu Subtes)",
    judul: "Sapu Soal Cepat & Pasti",
    detail:
      "Kerjakan berurutan semua soal yang langsung terlihat polanya dalam 10–45 detik. Jika ragu atau teks/hitungan terasa >90 detik, pilih jawaban sementara terkuat lalu tandai/lewati.",
  },
  {
    tahap: "Putaran 2 (35% Waktu Subtes)",
    judul: "Bedah Soal Bertanda",
    detail:
      "Kembali ke soal-soal yang ditandai (biasanya soal tabel Majemuk Kompleks, kecukupan data PK, atau pemodelan PM bernarasi panjang) dengan fokus penuh.",
  },
  {
    tahap: "30 Detik Terakhir (Final 5%)",
    judul: "Wajib 100% Terisi (No Minus)",
    detail:
      "Pastikan tidak ada satu nomor pun kosong sebelum layar berpindah otomatis ke subtes berikutnya. Eliminasi opsi yang jelas keliru dan kunci educated guess.",
  },
] as const;

export interface UtbkAdminStep {
  id: string;
  urutan: number;
  judul: string;
  ringkas: string;
  syaratPenting: string;
}

export const UTBK_ADMIN_STEPS: UtbkAdminStep[] = [
  {
    id: "adm-1-akun",
    urutan: 1,
    judul: "Registrasi & Simpan Permanen Akun SNPMB Siswa",
    ringkas: "Login ke portal.snpmb.id menggunakan NISN, NPSN (20216200), dan tanggal lahir. Pastikan email aktif dan lakukan Simpan Permanen Akun.",
    syaratPenting: "Siswa kelas XII SMA/SMK/MA tidak dibatasi usia; peserta/lulusan Paket C maksimal usia 25 tahun per 1 Juli tahun berjalan.",
  },
  {
    id: "adm-2-biodata",
    urutan: 2,
    judul: "Verifikasi Biodata & Sinkronisasi KIP-Kuliah (DTSEN)",
    ringkas: "Pilih menu Pendaftaran UTBK-SNBT, lengkapi data diri/orang tua/tanggungan, lalu cek status KIP-Kuliah berbasis DTSEN Desil 1–4 (jika mendaftar) sebelum Simpan Permanen Biodata.",
    syaratPenting: "Peserta KIP-Kuliah (Permendiktisaintek No. 2/2026) yang terdata & tersinkronisasi dibebaskan dari biaya pendaftaran UTBK Rp200.000.",
  },
  {
    id: "adm-3-prodi",
    urutan: 3,
    judul: "Kunci 1–4 Pilihan Prodi & Unggah Portofolio Resmi",
    ringkas: "Masukkan urutan prioritas pilihan 1 sampai 4 sesuai aturan S1/D4/D3 SNPMB dan centang pernyataan kesanggupan UKT.",
    syaratPenting: "Prodi Seni/Olahraga wajib unggah portofolio menggunakan template resmi snpmb.id (bisa pakai portofolio SNBP jika relevan).",
  },
  {
    id: "adm-4-pusat",
    urutan: 4,
    judul: "Pilih Kota / Pusat UTBK Terdekat & Simpan Permanen",
    ringkas: "Pilih wilayah Pusat UTBK terdekat dari domisili Indramayu/Jawa Barat. Periksa seluruh pratinjau lalu klik Simpan Permanen Pendaftaran.",
    syaratPenting: "Setelah Simpan Permanen Pendaftaran diklik, pilihan prodi, portofolio, dan Pusat UTBK tidak dapat diubah dengan alasan apa pun.",
  },
  {
    id: "adm-5-bayar",
    urutan: 5,
    judul: "Pembayaran Biaya UTBK Rp200.000 di Bank Mitra",
    ringkas: "Untuk peserta non-KIP-K, unduh slip Kode Pembayaran dan lunasi melalui Bank Mandiri, BNI, BRI, BTN, atau BSI sebelum masa berlaku slip habis.",
    syaratPenting: "Periksa struk/notifikasi transaksi berhasil sebelum kembali ke portal SNPMB.",
  },
  {
    id: "adm-6-kartu",
    urutan: 6,
    judul: "Unduh & Cetak Kartu Peserta + Cek Lokasi H-1",
    ringkas: "Login kembali ke portal.snpmb.id untuk mengunduh dan mencetak Kartu Peserta UTBK (memuat sesi, hari, dan alamat ruang ujian).",
    syaratPenting: "Kartu wajib dibawa fisik saat ujian UTBK bersama KTP/Kartu Pelajar dan Surat Keterangan Kelas XII/SKL; simpan hingga daftar ulang.",
  },
];

export interface PusatUtbkRef {
  id: string;
  nama: string;
  wilayah: string;
  estimasiDariIndramayu: string;
  catatan: string;
  url: string;
}

export const PUSAT_UTBK_JABAR: PusatUtbkRef[] = [
  {
    id: "unsika",
    nama: "Pusat UTBK UNSIKA (dengan jejaring mitra Pantura / Polindra Indramayu)",
    wilayah: "Karawang · Sub-pusat wilayah Pantura/Indramayu",
    estimasiDariIndramayu: "Sub-pusat lokal Indramayu (±15–30 mnt) / Karawang (±2,5–3 jam)",
    catatan: "Prioritas terdekat bagi siswa SMA NU Kaplongan bila titik lokasi sub-pusat Indramayu/Karawang tersedia di portal SNPMB.",
    url: "https://pmb.unsika.ac.id",
  },
  {
    id: "unpad",
    nama: "Pusat UTBK Universitas Padjadjaran (UNPAD)",
    wilayah: "Jatinangor, Kab. Sumedang",
    estimasiDariIndramayu: "±1,5 – 2 jam via Tol Cisumdawu",
    catatan: "Pusat UTBK besar di Jawa Barat dengan akses cepat via Tol Cisumdawu dari wilayah Indramayu/Cirebon.",
    url: "https://smup.unpad.ac.id",
  },
  {
    id: "itb-upi",
    nama: "Pusat UTBK ITB & UPI",
    wilayah: "Kota Bandung (serta kampus daerah UPI Sumedang/Purwakarta/Tasikmalaya)",
    estimasiDariIndramayu: "±2 – 2,5 jam via Tol Cisumdawu / Cipali",
    catatan: "Pastikan memilih sub-lokasi/kampus daerah terdekat yang tercantum di Kartu UTBK dan survei ruang H-1.",
    url: "https://pmb.upi.edu",
  },
  {
    id: "unsil",
    nama: "Pusat UTBK Universitas Siliwangi (UNSIL)",
    wilayah: "Tasikmalaya, Jawa Barat",
    estimasiDariIndramayu: "±3 – 3,5 jam jalur timur Jawa Barat",
    catatan: "Alternatif wilayah Priangan Timur; ideal bila berdomisili atau menginap di keluarga wilayah Tasikmalaya.",
    url: "https://pmb.unsil.ac.id",
  },
];

/**
 * Estimasi skor baseline IRT (skala 200-800) saat siswa belum pernah mengikuti Try Out.
 * Hanya digunakan sebagai jangkar diagnostik awal agar celah target & rekomendasi pilihan tetap terbaca.
 */
export function estimasiBaselineNonTo(
  skorRapor: number,
  rataTka?: number | null,
): { estimasiIrt: number; sumberLabel: string; klasterSaran: string } {
  const raporClamp = Math.max(65, Math.min(99, skorRapor || 80));
  const dariRapor = 300 + (raporClamp - 70) * 12;
  const tkaKomponen =
    rataTka != null && rataTka > 0
      ? rataTka > 100
        ? Math.max(360, Math.min(760, rataTka))
        : 320 + Math.max(0, rataTka - 40) * 5.2
      : null;
  const blended =
    tkaKomponen !== null
      ? Math.round(dariRapor * 0.55 + tkaKomponen * 0.45)
      : Math.round(dariRapor);
  const estimasiIrt = Math.round(Math.max(410, Math.min(750, blended)));
  const klasterSaran =
    estimasiIrt >= 650
      ? "Berpotensi bersaing di Klaster Menengah–Top Tier (perlu verifikasi TO asli)"
      : estimasiIrt >= 560
        ? "Cocok menargetkan Klaster Menengah & Vokasi D4/D3 strategis"
        : "Prioritaskan jaring aman Vokasi D4/D3 & kejar kenaikan TO lewat Fase 2–3";
  return {
    estimasiIrt,
    sumberLabel: rataTka != null && rataTka > 0 ? "Estimasi Awal (Rapor + TKA)" : "Estimasi Awal (Rapor · Belum TO)",
    klasterSaran,
  };
}

/** Menghitung alokasi waktu mingguan (%) untuk 3 subtes prioritas vs 4 subtes pemeliharaan. */
export function hitungDistribusiWaktuMingguan(
  sprintMode: SnbtStrategyPlan["sprintMode"],
  prioritySubtests: SubtesSnbtKey[],
): {
  totalJamMingguan: string;
  porsiPrioritasPersen: number;
  porsiPemeliharaanPersen: number;
  porsiSimulasiErrorLogPersen: number;
  fokusPrioritasText: string;
} {
  const isEmergency = sprintMode === "emergency_4w";
  return {
    totalJamMingguan: isEmergency ? "18–24 jam/minggu (Sprint 4–6 Mg)" : "10–14 jam/minggu (Reguler 12–16 Mg)",
    porsiPrioritasPersen: isEmergency ? 55 : 45,
    porsiPemeliharaanPersen: isEmergency ? 20 : 35,
    porsiSimulasiErrorLogPersen: isEmergency ? 25 : 20,
    fokusPrioritasText: prioritySubtests.length
      ? `${prioritySubtests.join(", ")} mendapat 55–65% sesi drill & bedah Error Log`
      : "Fokus seimbang pada 3 subtes terlemah setelah TO perdana",
  };
}

/** Label peran taktis tiap slot urutan pilihan 1–4 SNBT (pola Piramida Terbalik). */
export function labelPeranSlotSnbt(order: 1 | 2 | 3 | 4, jenjang: "S1" | "D4" | "D3"): string {
  if (order === 1) return "Pilihan 1 · Target Impian";
  if (order === 2) return jenjang === "S1" ? "Pilihan 2 · Target Rasional" : "Pilihan 2 · Rasional Vokasi";
  if (order === 3) return "Pilihan 3 · Jaring Pengaman";
  return jenjang === "D3" ? "Pilihan 4 · Jangkar Aman D3" : "Pilihan 4 · Cadangan Akhir";
}

/** Menyusun rekomendasi formasi 4 pilihan SNBT yang sah menurut regulasi SNPMB (2 S1 + 1 D4 + 1 D3). */
export function rekomendasikanStrategi4Pilihan(params: {
  jurusanSiswa: "IPA" | "IPS";
  kodeRiasec?: string | null;
  proyeksiSkorIrt: number;
  pilihan1SaatIniProdiId?: string | null;
  kodeOverrides: Map<string, KodeProdiOverride>;
  financeMap: Map<string, PtnProdiFinance>;
  parentAlign?: ParentAlignment;
}): SnbtStrategyChoice[] {
  const { jurusanSiswa, kodeRiasec, proyeksiSkorIrt, pilihan1SaatIniProdiId, kodeOverrides, financeMap, parentAlign } =
    params;

  const toChoice = (
    pr: JurusanPTN,
    ptn: PTN | undefined,
    order: 1 | 2 | 3 | 4,
  ): SnbtStrategyChoice => {
    const kodeP = kodeOverrides.get(pr.id)?.kodeRiasec ?? tebakKodeProdi(pr.nama);
    const kong = kodeRiasec && kodeP ? Math.round((skorKongruensi(kodeRiasec, kodeP) / 3) * 100) : 0;
    const fin = resolveFinanceOfProdi(financeMap, pr, ptn, kodeP ?? "");
    return {
      order,
      prodiId: pr.id,
      prodiNama: pr.nama,
      ptnSingkatan: ptn?.singkatan ?? pr.ptnId.toUpperCase(),
      jenjang: deteksiJenjangProdi(pr),
      riasecCongruence: kong,
      targetIrtScore: targetIrtOfProdi(pr, ptn),
      requiresPortfolio: Boolean(pr.portofolio),
      acceptsKipk: fin.acceptsKipk,
    };
  };

  const preferredRumpun: "Saintek" | "Soshum" = jurusanSiswa === "IPS" ? "Soshum" : "Saintek";

  // Siapkan pool beranotasi agar pemilihan tiap slot cepat & terkalibrasi
  const scoredPool = PRODI_LIST.map((pr) => {
    const ptn = ptnById(pr.ptnId);
    const jenjang = deteksiJenjangProdi(pr);
    const kodeP = kodeOverrides.get(pr.id)?.kodeRiasec ?? tebakKodeProdi(pr.nama);
    const kong = kodeRiasec && kodeP ? Math.round((skorKongruensi(kodeRiasec, kodeP) / 3) * 100) : 55;
    const targetIrt = targetIrtOfProdi(pr, ptn);
    const fin = resolveFinanceOfProdi(financeMap, pr, ptn, kodeP ?? "");
    const isJabar = ptn?.provinsi === "Jawa Barat";
    const uktOk =
      !parentAlign ||
      parentAlign.hasKipkEligibility ||
      parentAlign.maxAffordableUkt <= 0 ||
      fin.uktMax <= parentAlign.maxAffordableUkt * 1.35;
    const kipkOk = !parentAlign?.hasKipkEligibility || fin.acceptsKipk;
    const isLinear = pr.rumpun === preferredRumpun;
    const baseScore =
      kong * 1.4 +
      (isLinear ? 22 : 0) +
      (isJabar ? 18 : 0) +
      (uktOk ? 16 : -20) +
      (kipkOk ? 12 : -25);
    return { pr, ptn, jenjang, kodeP, kong, targetIrt, fin, isJabar, baseScore };
  });

  // Slot 1: pakai pilihan existing/AI Prediksi jika S1 (atau pilih S1 terbaik yang aspirasional)
  let p1Obj = pilihan1SaatIniProdiId ? scoredPool.find((x) => x.pr.id === pilihan1SaatIniProdiId) : undefined;
  if (!p1Obj) {
    p1Obj = scoredPool
      .filter((x) => x.jenjang === "S1" && x.targetIrt >= proyeksiSkorIrt - 10 && x.targetIrt <= proyeksiSkorIrt + 115)
      .sort((a, b) => b.baseScore - a.baseScore)[0];
    p1Obj ??= scoredPool.filter((x) => x.jenjang === "S1").sort((a, b) => b.baseScore - a.baseScore)[0];
  }
  if (!p1Obj) return [];

  const klusterP1 = klusterOf(p1Obj.pr.nama);
  const usedIds = new Set([p1Obj.pr.id]);

  // Slot 2: Realistis (wajib S1 jika Pilihan 1 bukan S1 agar syarat min 1 S1 untuk 4 pilihan terpenuhi)
  const p2NeedS1 = p1Obj.jenjang !== "S1";
  const p2Pool = scoredPool.filter(
    (x) => !usedIds.has(x.pr.id) && (p2NeedS1 ? x.jenjang === "S1" : x.jenjang === "S1" || x.jenjang === "D4"),
  );
  const p2Candidates = p2Pool
    .filter((x) => x.targetIrt <= p1Obj!.targetIrt - 10 && x.targetIrt >= proyeksiSkorIrt - 80)
    .sort((a, b) => {
      const aMatch = (klusterOf(a.pr.nama) === klusterP1 ? 35 : 0) + a.baseScore - Math.abs(a.targetIrt - proyeksiSkorIrt) * 0.4;
      const bMatch = (klusterOf(b.pr.nama) === klusterP1 ? 35 : 0) + b.baseScore - Math.abs(b.targetIrt - proyeksiSkorIrt) * 0.4;
      return bMatch - aMatch;
    });
  const p2Obj =
    p2Candidates[0] ??
    p2Pool.sort(
      (a, b) =>
        b.baseScore - Math.abs(b.targetIrt - proyeksiSkorIrt) * 0.5 - (a.baseScore - Math.abs(a.targetIrt - proyeksiSkorIrt) * 0.5),
    )[0];
  if (p2Obj) usedIds.add(p2Obj.pr.id);

  // Slot 3: Jaring Pengaman Vokasi (prioritaskan D4 agar 2 S1 + 1 D4 + 1 D3 seimbang, kecuali P1/P2 sudah vokasi)
  const ceilingP2 = p2Obj ? p2Obj.targetIrt : p1Obj.targetIrt;
  const p3Candidates = scoredPool
    .filter((x) => !usedIds.has(x.pr.id) && (x.jenjang === "D4" || x.jenjang === "D3") && x.targetIrt <= ceilingP2)
    .sort((a, b) => {
      const aScore = (a.jenjang === "D4" ? 18 : 0) + (klusterOf(a.pr.nama) === klusterP1 ? 28 : 0) + a.baseScore;
      const bScore = (b.jenjang === "D4" ? 18 : 0) + (klusterOf(b.pr.nama) === klusterP1 ? 28 : 0) + b.baseScore;
      return bScore - aScore;
    });
  const p3Obj =
    p3Candidates[0] ??
    scoredPool
      .filter((x) => !usedIds.has(x.pr.id) && (x.jenjang === "D4" || x.jenjang === "D3"))
      .sort((a, b) => b.baseScore - a.baseScore)[0];
  if (p3Obj) usedIds.add(p3Obj.pr.id);

  // Slot 4: Jangkar Aman WAJIB D3 (memenuhi syarat minimal 1 D3 untuk 4 pilihan SNBT)
  const p4Candidates = scoredPool
    .filter((x) => !usedIds.has(x.pr.id) && x.jenjang === "D3")
    .sort((a, b) => {
      const aSafety = (a.targetIrt <= proyeksiSkorIrt + 15 ? 28 : 0) + (klusterOf(a.pr.nama) === klusterP1 ? 24 : 0) + a.baseScore;
      const bSafety = (b.targetIrt <= proyeksiSkorIrt + 15 ? 28 : 0) + (klusterOf(b.pr.nama) === klusterP1 ? 24 : 0) + b.baseScore;
      return bSafety - aSafety;
    });
  const p4Obj = p4Candidates[0];

  const out: SnbtStrategyChoice[] = [toChoice(p1Obj.pr, p1Obj.ptn, 1)];
  if (p2Obj) out.push(toChoice(p2Obj.pr, p2Obj.ptn, 2));
  if (p3Obj) out.push(toChoice(p3Obj.pr, p3Obj.ptn, 3));
  if (p4Obj) out.push(toChoice(p4Obj.pr, p4Obj.ptn, 4));
  return out;
}
