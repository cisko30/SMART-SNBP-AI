// Data jadwal penting pendaftaran PTN (SNPMB, PTKIN, KIP-K, Mandiri) & PTS
export type KategoriJadwal =
  | "SNBP"
  | "SNBT"
  | "PTKIN"
  | "KIP-K"
  | "Mandiri PTN"
  | "PTS";

export interface ItemJadwal {
  id: string;
  kategori: KategoriJadwal;
  judul: string;
  periodeLabel: string;
  mulaiISO?: string;
  selesaiISO?: string;
  fleksibel?: boolean;
  penting?: boolean;
  penyelenggara: string;
  sasaran: string;
  catatan: string;
  portalUrl?: string;
}

export const JADWAL_PTN_PTS: ItemJadwal[] = [
  // ================= SNBP 2026 =================
  {
    id: "snbp-kuota",
    kategori: "SNBP",
    judul: "Pengumuman Kuota Sekolah SNBP",
    periodeLabel: "29 Desember 2025",
    mulaiISO: "2025-12-29",
    selesaiISO: "2025-12-29",
    penyelenggara: "SNPMB BPPP",
    sasaran: "Sekolah (Akreditasi A: 40% Terbaik)",
    catatan: "Penetapan kuota siswa eligible SMA NU Kaplongan berdasarkan akreditasi A.",
    portalUrl: "https://snpmb.id",
  },
  {
    id: "snbp-sanggah",
    kategori: "SNBP",
    judul: "Masa Sanggah Kuota Sekolah",
    periodeLabel: "29 Des 2025 – 15 Jan 2026",
    mulaiISO: "2025-12-29",
    selesaiISO: "2026-01-15",
    penyelenggara: "SNPMB BPPP",
    sasaran: "Operator Sekolah / BK",
    catatan: "Batas pengajuan perbaikan jika jumlah siswa/akreditasi di Dapodik belum sesuai.",
    portalUrl: "https://snpmb.id",
  },
  {
    id: "snbp-akun-sekolah",
    kategori: "SNBP",
    judul: "Registrasi Akun SNPMB Sekolah",
    periodeLabel: "5 – 26 Januari 2026",
    mulaiISO: "2026-01-05",
    selesaiISO: "2026-01-26",
    penting: true,
    penyelenggara: "SNPMB BPPP",
    sasaran: "Operator Sekolah",
    catatan: "Wajib dilakukan sebelum pengisian data nilai rapor di PDSS.",
    portalUrl: "https://portal.snpmb.id",
  },
  {
    id: "snbp-pdss",
    kategori: "SNBP",
    judul: "Pengisian & Finalisasi PDSS oleh Sekolah",
    periodeLabel: "5 Januari – 2 Februari 2026",
    mulaiISO: "2026-01-05",
    selesaiISO: "2026-02-02",
    penting: true,
    penyelenggara: "SNPMB BPPP",
    sasaran: "Sekolah / Kurikulum / BK",
    catatan: "Input nilai rapor semester 1–5 siswa eligible dan daftar siswa peringkat terbaik.",
    portalUrl: "https://portal.snpmb.id",
  },
  {
    id: "snbp-akun-siswa",
    kategori: "SNBP",
    judul: "Registrasi Akun SNPMB Siswa (SNBP)",
    periodeLabel: "12 Januari – 18 Februari 2026",
    mulaiISO: "2026-01-12",
    selesaiISO: "2026-02-18",
    penting: true,
    penyelenggara: "SNPMB BPPP",
    sasaran: "Seluruh Siswa Kelas XII",
    catatan: "Siswa wajib melakukan simpan permanen akun sebelum mendaftar SNBP.",
    portalUrl: "https://portal.snpmb.id",
  },
  {
    id: "snbp-daftar",
    kategori: "SNBP",
    judul: "Pendaftaran & Pemilihan Prodi SNBP",
    periodeLabel: "3 – 18 Februari 2026",
    mulaiISO: "2026-02-03",
    selesaiISO: "2026-02-18",
    penting: true,
    penyelenggara: "SNPMB BPPP",
    sasaran: "Siswa Eligible SNBP",
    catatan: "Pilih maks 2 prodi; jika 2 PTN, salah satu wajib di Jawa Barat. Finalisasi tidak dapat diubah.",
    portalUrl: "https://portal.snpmb.id",
  },
  {
    id: "snbp-pengumuman",
    kategori: "SNBP",
    judul: "Pengumuman Hasil Seleksi SNBP",
    periodeLabel: "31 Maret 2026 (15.00 WIB)",
    mulaiISO: "2026-03-31",
    selesaiISO: "2026-03-31",
    penting: true,
    penyelenggara: "SNPMB BPPP",
    sasaran: "Peserta SNBP",
    catatan: "Siswa yang dinyatakan lulus SNBP terkunci permanen (tidak boleh daftar SNBT & Mandiri).",
    portalUrl: "https://snpmb.id",
  },

  // ================= UTBK-SNBT 2026 =================
  {
    id: "snbt-akun-siswa",
    kategori: "SNBT",
    judul: "Registrasi Akun SNPMB Siswa (UTBK-SNBT)",
    periodeLabel: "12 Januari – 7 April 2026",
    mulaiISO: "2026-01-12",
    selesaiISO: "2026-04-07",
    penyelenggara: "SNPMB BPPP",
    sasaran: "Siswa Kelas XII & Alumni",
    catatan: "Wajib simpan permanen akun bagi peserta yang belum melakukan saat SNBP.",
    portalUrl: "https://portal.snpmb.id",
  },
  {
    id: "snbt-daftar",
    kategori: "SNBT",
    judul: "Pendaftaran UTBK-SNBT",
    periodeLabel: "25 Maret – 7 April 2026",
    mulaiISO: "2026-03-25",
    selesaiISO: "2026-04-07",
    penting: true,
    penyelenggara: "SNPMB BPPP",
    sasaran: "Siswa Belum Lolos SNBP / Non-Eligible",
    catatan: "Dapat memilih hingga 4 prodi (kombinasi Akademik S1 dan Vokasi D3/D4).",
    portalUrl: "https://portal.snpmb.id",
  },
  {
    id: "snbt-bayar",
    kategori: "SNBT",
    judul: "Pembayaran Biaya Pendaftaran UTBK",
    periodeLabel: "25 Maret – 8 April 2026",
    mulaiISO: "2026-03-25",
    selesaiISO: "2026-04-08",
    penyelenggara: "SNPMB / Bank Mitra",
    sasaran: "Peserta Non-KIP Kuliah",
    catatan: "Peserta pemilik KIP-Kuliah terverifikasi dibebaskan dari biaya UTBK.",
    portalUrl: "https://snpmb.id",
  },
  {
    id: "snbt-ujian",
    kategori: "SNBT",
    judul: "Pelaksanaan Ujian UTBK-SNBT",
    periodeLabel: "21 – 30 April 2026",
    mulaiISO: "2026-04-21",
    selesaiISO: "2026-04-30",
    penting: true,
    penyelenggara: "SNPMB / Pusat UTBK PTN",
    sasaran: "Peserta UTBK-SNBT",
    catatan: "Siapkan kartu peserta, KTP/Kartu Pelajar, dan dokumen kelulusan/surat keterangan kelas XII.",
    portalUrl: "https://snpmb.id",
  },
  {
    id: "snbt-pengumuman",
    kategori: "SNBT",
    judul: "Pengumuman Hasil UTBK-SNBT",
    periodeLabel: "25 Mei 2026 (15.00 WIB)",
    mulaiISO: "2026-05-25",
    selesaiISO: "2026-05-25",
    penting: true,
    penyelenggara: "SNPMB BPPP",
    sasaran: "Peserta UTBK-SNBT",
    catatan: "Segera cek jadwal daftar ulang PTN tujuan atau unduh sertifikat UTBK untuk jalur Mandiri.",
    portalUrl: "https://snpmb.id",
  },
  {
    id: "snbt-sertifikat",
    kategori: "SNBT",
    judul: "Masa Unduh Sertifikat UTBK",
    periodeLabel: "2 Juni – 31 Juli 2026",
    mulaiISO: "2026-06-02",
    selesaiISO: "2026-07-31",
    penyelenggara: "SNPMB BPPP",
    sasaran: "Peserta UTBK-SNBT",
    catatan: "Sertifikat skor UTBK sering menjadi syarat pendaftaran Jalur Mandiri PTN & Beasiswa PTS.",
    portalUrl: "https://portal.snpmb.id",
  },

  // ================= SPAN & UM-PTKIN 2026 =================
  {
    id: "span-pdss",
    kategori: "PTKIN",
    judul: "Pendaftaran & Pengisian PDSS SPAN-PTKIN",
    periodeLabel: "5 Januari – 9 Februari 2026",
    mulaiISO: "2026-01-05",
    selesaiISO: "2026-02-09",
    penyelenggara: "Panitia PMB PTKIN (Kemenag)",
    sasaran: "Sekolah / BK",
    catatan: "Jalur prestasi rapor tanpa ujian masuk UIN/IAIN/STAIN (misal UIN Bandung, UIN Siber Cirebon).",
    portalUrl: "https://span.ptkin.ac.id",
  },
  {
    id: "span-siswa",
    kategori: "PTKIN",
    judul: "Pendaftaran Siswa & Finalisasi SPAN-PTKIN",
    periodeLabel: "11 Februari – 4 Maret 2026",
    mulaiISO: "2026-02-11",
    selesaiISO: "2026-03-04",
    penting: true,
    penyelenggara: "Panitia PMB PTKIN",
    sasaran: "Siswa Kelas XII",
    catatan: "Bebas biaya pendaftaran. Bisa memilih 2 PTKIN dengan masing-masing 2 prodi.",
    portalUrl: "https://siswa.ptkin.ac.id",
  },
  {
    id: "span-pengumuman",
    kategori: "PTKIN",
    judul: "Pengumuman Hasil SPAN-PTKIN",
    periodeLabel: "7 April 2026",
    mulaiISO: "2026-04-07",
    selesaiISO: "2026-04-07",
    penting: true,
    penyelenggara: "Panitia PMB PTKIN",
    sasaran: "Peserta SPAN-PTKIN",
    catatan: "Hasil diumumkan melalui laman resmi SPAN-PTKIN.",
    portalUrl: "https://pengumuman-span.ptkin.ac.id",
  },
  {
    id: "umptkin-daftar",
    kategori: "PTKIN",
    judul: "Pendaftaran & Pembayaran UM-PTKIN",
    periodeLabel: "13 April – 30 Mei 2026",
    mulaiISO: "2026-04-13",
    selesaiISO: "2026-05-30",
    penyelenggara: "Panitia PMB PTKIN",
    sasaran: "Siswa Kelas XII & Alumni",
    catatan: "Jalur tes tulis berbasis Sistem Seleksi Elektronik (SSE) untuk UIN/IAIN/STAIN.",
    portalUrl: "https://um.ptkin.ac.id",
  },
  {
    id: "umptkin-ujian",
    kategori: "PTKIN",
    judul: "Pelaksanaan Ujian SSE UM-PTKIN & Pengumuman",
    periodeLabel: "Ujian 8–14 Jun · Hasil 30 Jun 2026",
    mulaiISO: "2026-06-08",
    selesaiISO: "2026-06-30",
    penyelenggara: "Panitia PMB PTKIN",
    sasaran: "Peserta UM-PTKIN",
    catatan: "Ujian dilaksanakan 8–14 Juni 2026 dan hasil diumumkan 30 Juni 2026.",
    portalUrl: "https://um.ptkin.ac.id",
  },

  // ================= KIP KULIAH 2026 =================
  {
    id: "kipk-akun",
    kategori: "KIP-K",
    judul: "Pendaftaran Akun Siswa KIP-Kuliah Nasional",
    periodeLabel: "3 Februari – 31 Oktober 2026",
    mulaiISO: "2026-02-03",
    selesaiISO: "2026-10-31",
    penting: true,
    penyelenggara: "Kemdiktisaintek",
    sasaran: "Siswa Kurang Mampu Berprestasi",
    catatan: "Wajib sinkronisasi sesuai jadwal jalur masuk (SNBP 3–18 Feb, SNBT 25 Mar–7 Apr, atau Mandiri/PTS).",
    portalUrl: "https://kip-kuliah.kemdiktisaintek.go.id",
  },

  // ================= MANDIRI PTN =================
  {
    id: "mandiri-ptn",
    kategori: "Mandiri PTN",
    judul: "Seleksi Jalur Mandiri PTN (SMPTN / Ujian Mandiri)",
    periodeLabel: "Mei – Agustus 2026 (Menyesuaikan Tiap PTN)",
    fleksibel: true,
    penting: true,
    penyelenggara: "Masing-masing PTN / Konsorsium",
    sasaran: "Lulusan SMA/MA (Tidak Lolos SNBP)",
    catatan: "Meliputi SMUP UNPAD, SM UPI, SPMB Mandiri UNSOED, SIMAK UI, SM ITB, UMPN Politeknik. Banyak yang memakai skor UTBK atau tes mandiri kampus.",
  },

  // ================= PMB PTS (SWASTA) =================
  {
    id: "pts-gel-1",
    kategori: "PTS",
    judul: "PMB PTS Gelombang 1 (Jalur Rapor & Beasiswa Dini)",
    periodeLabel: "Oktober – Februari (Siklus Tahunan)",
    fleksibel: true,
    penting: true,
    penyelenggara: "Masing-masing PTS",
    sasaran: "Siswa Kelas XII (Jalur Prestasi / Tanpa Tes)",
    catatan: "Waktu terbaik mengunci beasiswa awal & potongan biaya gedung. Cek pmb.[kampus].ac.id (mis. Telkom Univ, UII, UMS, Binus, UAD, serta PTS wilayah Cirebon/Jabar).",
  },
  {
    id: "pts-gel-2",
    kategori: "PTS",
    judul: "PMB PTS Gelombang 2 (Reguler / Pra-Kelulusan)",
    periodeLabel: "Februari – Mei (Siklus Tahunan)",
    fleksibel: true,
    penyelenggara: "Masing-masing PTS",
    sasaran: "Siswa Menunggu Kelulusan / Hasil SNBP",
    catatan: "Sebagian PTS membuka seleksi memakai rapor S1–S5 atau tes CBT daring; kuota prodi favorit biasanya masih cukup longgar.",
  },
  {
    id: "pts-gel-3",
    kategori: "PTS",
    judul: "PMB PTS Gelombang 3 (Akhir / Pasca-SNBT)",
    periodeLabel: "Juni – September (Siklus Tahunan)",
    fleksibel: true,
    penting: true,
    penyelenggara: "Masing-masing PTS",
    sasaran: "Pendaftar Pasca-SNBT & Mandiri",
    catatan: "Banyak PTS menerima pendaftaran memakai nilai sertifikat UTBK-SNBT tanpa tes tambahan selama kuota program studi masih tersedia.",
  },
];

export type StatusJadwal =
  | "Sedang Berlangsung"
  | "Akan Datang"
  | "Selesai"
  | "Fleksibel / Gelombang";

export function evaluateStatusJadwal(
  item: ItemJadwal,
  now = new Date(),
): { status: StatusJadwal; infoWaktu: string } {
  if (item.fleksibel || !item.mulaiISO || !item.selesaiISO) {
    return { status: "Fleksibel / Gelombang", infoWaktu: "Jadwal menyesuaikan tiap kampus" };
  }

  const todayStr = now.toISOString().slice(0, 10);
  if (todayStr < item.mulaiISO) {
    const diffDays = Math.ceil(
      (new Date(item.mulaiISO).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24),
    );
    return {
      status: "Akan Datang",
      infoWaktu: diffDays <= 30 ? `${diffDays} hari lagi` : "Terjadwal",
    };
  }
  if (todayStr <= item.selesaiISO) {
    const sisa = Math.ceil(
      (new Date(item.selesaiISO).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24),
    );
    return {
      status: "Sedang Berlangsung",
      infoWaktu: sisa === 0 ? "Hari terakhir" : `Sisa ${sisa} hari`,
    };
  }
  return { status: "Selesai", infoWaktu: "Periode 2026 berakhir" };
}
