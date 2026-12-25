// Data jadwal penting pendaftaran PTN (SNPMB, PTKIN, KIP-K, Mandiri) & PTS
// Mendukung pembaruan siklus tahunan otomatis, jadwal kustom (sinkron Firebase),
// dan penghapusan otomatis untuk tanggal yang sudah terlewat.

export type KategoriJadwal =
  | "SNBP"
  | "SNBT"
  | "PTKIN"
  | "Kedinasan"
  | "Poltekkes"
  | "KIP-K"
  | "Beasiswa"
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
  isCustom?: boolean;
}

const CUSTOM_JADWAL_KEY = "smartsnbp.jadwal_custom.v1";

let customItems: ItemJadwal[] = [];
let customLoaded = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeJadwal(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Mengambil tanggal lokal YYYY-MM-DD (mengikuti waktu perangkat/WIB, bukan UTC). */
export function formatLocalISODate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Menentukan tahun siklus penerimaan mahasiswa baru aktif.
 * Siklus tahun pelajaran Y / Y+1 berjalan dari Oktober Y hingga September Y+1.
 */
export function getActiveCycleYears(now = new Date()): {
  startYear: number;
  endYear: number;
  tahunPelajaran: string;
} {
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-11 (9 = Oktober)
  const startYear = month >= 9 ? year : year - 1;
  const endYear = startYear + 1;
  return {
    startYear,
    endYear,
    tahunPelajaran: `${startYear}/${endYear}`,
  };
}

function purgeExpiredCustom(items: ItemJadwal[], now = new Date()): {
  active: ItemJadwal[];
  removed: number;
} {
  const todayStr = formatLocalISODate(now);
  const active = items.filter((item) => !item.selesaiISO || item.selesaiISO >= todayStr);
  return { active, removed: items.length - active.length };
}

function persistCustom() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOM_JADWAL_KEY, JSON.stringify(customItems));
    import("./firebase-sync")
      .then((m) => {
        m.pushCloudSync("jadwal_custom", { items: customItems });
      })
      .catch(() => {});
  } catch {
    // ignore storage errors
  }
}

export function loadCustomJadwal(now = new Date()): ItemJadwal[] {
  if (customLoaded) return customItems;
  customLoaded = true;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(CUSTOM_JADWAL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ItemJadwal[];
        if (Array.isArray(parsed)) {
          const { active, removed } = purgeExpiredCustom(parsed, now);
          customItems = active.map((item) => ({ ...item, isCustom: true }));
          if (removed > 0) {
            window.localStorage.setItem(CUSTOM_JADWAL_KEY, JSON.stringify(customItems));
          }
        }
      }
    } catch {
      customItems = [];
    }
  }
  return customItems;
}

export function applyCloudJadwalCustom(items: ItemJadwal[], now = new Date()) {
  if (!Array.isArray(items)) return;
  const { active } = purgeExpiredCustom(items, now);
  customItems = active.map((item) => ({ ...item, isCustom: true }));
  customLoaded = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CUSTOM_JADWAL_KEY, JSON.stringify(customItems));
    } catch {
      // ignore
    }
  }
  notify();
}

export function getCustomJadwal(): ItemJadwal[] {
  if (!customLoaded) loadCustomJadwal();
  return [...customItems];
}

export function addCustomJadwal(
  input: Omit<ItemJadwal, "id" | "isCustom">,
  now = new Date(),
): ItemJadwal {
  if (!customLoaded) loadCustomJadwal(now);
  const { active } = purgeExpiredCustom(customItems, now);
  const item: ItemJadwal = {
    ...input,
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    isCustom: true,
  };
  customItems = [item, ...active];
  persistCustom();
  notify();
  return item;
}

export function removeCustomJadwal(id: string) {
  if (!customLoaded) loadCustomJadwal();
  customItems = customItems.filter((item) => item.id !== id);
  persistCustom();
  notify();
}

/**
 * Membangun kalender seleksi nasional PTN & gelombang PMB PTS
 * secara dinamis mengikuti tahun siklus aktif (mis. 2026/2027 -> SNPMB 2027).
 */
export function buildCycleJadwal(now = new Date()): ItemJadwal[] {
  const { startYear, endYear } = getActiveCycleYears(now);

  return [
    // ================= SNBP =================
    {
      id: `snbp-kuota-${endYear}`,
      kategori: "SNBP",
      judul: `Pengumuman Kuota Sekolah SNBP ${endYear}`,
      periodeLabel: `29 Desember ${startYear} (15.00 WIB)`,
      mulaiISO: `${startYear}-12-29`,
      selesaiISO: `${startYear}-12-29`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Sekolah (A: 40% · B: 30% · C: 20% + 5% e-Rapor)",
      catatan: "Penetapan kuota siswa eligible berdasarkan akreditasi sekolah (A 40%, B 30%, C 20%), ditambah bonus +5% jika pengisian PDSS memakai e-Rapor lengkap.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbp-sanggah-${endYear}`,
      kategori: "SNBP",
      judul: `Masa Sanggah Kuota Sekolah ${endYear}`,
      periodeLabel: `29 Des ${startYear} – 15 Jan ${endYear} (15.00 WIB)`,
      mulaiISO: `${startYear}-12-29`,
      selesaiISO: `${endYear}-01-15`,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Operator Sekolah / BK",
      catatan: "Perbaikan data siswa/jurusan diajukan via Dapodik/EMIS, sedangkan perbaikan akreditasi via helpdesk BAN-PDM lalu sinkronisasi ulang di PDSS.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbp-akun-sekolah-${endYear}`,
      kategori: "SNBP",
      judul: `Registrasi Akun SNPMB Sekolah ${endYear}`,
      periodeLabel: `4 – 22 Januari ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-01-04`,
      selesaiISO: `${endYear}-01-22`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Operator Sekolah",
      catatan: "Wajib dilakukan sebelum pengisian data nilai rapor siswa eligible di PDSS.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-pdss-${endYear}`,
      kategori: "SNBP",
      judul: `Pengisian & Finalisasi PDSS oleh Sekolah`,
      periodeLabel: `4 Januari – 1 Februari ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-01-04`,
      selesaiISO: `${endYear}-02-01`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Sekolah / Kurikulum / BK",
      catatan: "Input nilai rapor S1–S5 & daftar eligible. Mendukung metode e-Rapor (+5% kuota) maupun Metode Hybrid (tarik e-Rapor + lengkapi manual). Wajib TKA lengkap.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-akun-siswa-${endYear}`,
      kategori: "SNBP",
      judul: `Registrasi Akun SNPMB Siswa (SNBP ${endYear})`,
      periodeLabel: `13 Januari – 16 Februari ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-01-13`,
      selesaiISO: `${endYear}-02-16`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Seluruh Siswa Kelas XII",
      catatan: "Siswa wajib melakukan Simpan Permanen Akun di portal.snpmb.id sebelum mendaftar SNBP.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-daftar-${endYear}`,
      kategori: "SNBP",
      judul: `Pendaftaran & Pemilihan Prodi SNBP ${endYear}`,
      periodeLabel: `2 – 16 Februari ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-02-02`,
      selesaiISO: `${endYear}-02-16`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Siswa Eligible SNBP (Wajib Nilai TKA Lengkap)",
      catatan: "Pilih maks 2 prodi; jika 2 PTN, salah satu wajib di Jawa Barat. Prodi Seni/Olahraga wajib unggah template portofolio resmi. Finalisasi tidak dapat diubah.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-kartu-${endYear}`,
      kategori: "SNBP",
      judul: `Masa Unduh Kartu Peserta SNBP ${endYear}`,
      periodeLabel: `2 Februari – 30 April ${endYear}`,
      mulaiISO: `${endYear}-02-02`,
      selesaiISO: `${endYear}-04-30`,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Peserta SNBP Terfinalisasi",
      catatan: "Simpan kartu peserta SNBP dalam format PDF/cetak untuk verifikasi daftar ulang bila dinyatakan lolos.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-pengumuman-${endYear}`,
      kategori: "SNBP",
      judul: `Pengumuman Hasil Seleksi SNBP ${endYear}`,
      periodeLabel: `30 Maret ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-03-30`,
      selesaiISO: `${endYear}-03-30`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Peserta SNBP",
      catatan: "Siswa yang dinyatakan lulus SNBP dikunci permanen sistem (tidak dapat mendaftar UTBK-SNBT & Jalur Mandiri PTN mana pun).",
      portalUrl: "https://snpmb.id",
    },

    // ================= UTBK-SNBT =================
    {
      id: `snbt-akun-siswa-${endYear}`,
      kategori: "SNBT",
      judul: `Registrasi Akun SNPMB Siswa (UTBK-SNBT ${endYear})`,
      periodeLabel: `13 Januari – 5 April ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-01-13`,
      selesaiISO: `${endYear}-04-05`,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Siswa Kelas XII & Alumni (2 Tahun Terakhir)",
      catatan: "Wajib Simpan Permanen Akun bagi peserta yang belum menyimpan akun saat periode SNBP.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbt-daftar-${endYear}`,
      kategori: "SNBT",
      judul: `Pendaftaran UTBK-SNBT ${endYear}`,
      periodeLabel: `29 Maret – 5 April ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-03-29`,
      selesaiISO: `${endYear}-04-05`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Siswa Belum Lolos SNBP / Non-Eligible",
      catatan: "Maksimal 4 prodi (kombinasi S1, D4, & min. 1 D3 jika ambil 4 pilihan). Prodi Seni/Olahraga wajib portofolio resmi snpmb.id.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbt-bayar-${endYear}`,
      kategori: "SNBT",
      judul: `Pembayaran Biaya Pendaftaran UTBK ${endYear} (Rp200.000)`,
      periodeLabel: `29 Maret – 6 April ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-03-29`,
      selesaiISO: `${endYear}-04-06`,
      penyelenggara: "SNPMB / Bank Mitra (Mandiri, BNI, BRI, BTN, BSI)",
      sasaran: "Peserta Non-KIP Kuliah",
      catatan: "Biaya Rp200.000 (non-refundable). Pemilik KIP-Kuliah DTSEN Desil 1–4 yang terverifikasi & sinkron dibebaskan biaya UTBK.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbt-kartu-${endYear}`,
      kategori: "SNBT",
      judul: `Unduh Kartu Peserta UTBK-SNBT ${endYear}`,
      periodeLabel: `11 – 14 April ${endYear}`,
      mulaiISO: `${endYear}-04-11`,
      selesaiISO: `${endYear}-04-14`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Peserta Terdaftar UTBK-SNBT",
      catatan: "Cetak kartu peserta yang mencantumkan sesi, lokasi Pusat UTBK, dan jadwal ujian.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbt-ujian-${endYear}`,
      kategori: "SNBT",
      judul: `Pelaksanaan Ujian UTBK-SNBT ${endYear}`,
      periodeLabel: `20 – 29 April ${endYear}`,
      mulaiISO: `${endYear}-04-20`,
      selesaiISO: `${endYear}-04-29`,
      penting: true,
      penyelenggara: "SNPMB / Pusat UTBK PTN",
      sasaran: "Peserta UTBK-SNBT",
      catatan: "160 soal · 195 menit · 7 subtes IRT no minus (Literasi Bahasa Indonesia kini bernama Literasi Ilmu Pengetahuan 30 soal). Bawa Kartu, KTP/Kartu Pelajar & SKL.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbt-sanggah-${endYear}`,
      kategori: "SNBT",
      judul: `Masa Sanggah Keikutsertaan UTBK ${endYear}`,
      periodeLabel: `7 – 11 Mei ${endYear}`,
      mulaiISO: `${endYear}-05-07`,
      selesaiISO: `${endYear}-05-11`,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Peserta UTBK yang Mengalami Kendala Kehadiran/Sesi",
      catatan: "Masa pengajuan sanggah resmi apabila terjadi kendala teknis/status keikutsertaan pada pelaksanaan UTBK.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbt-pengumuman-${endYear}`,
      kategori: "SNBT",
      judul: `Pengumuman Hasil UTBK-SNBT ${endYear}`,
      periodeLabel: `1 Juni ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-06-01`,
      selesaiISO: `${endYear}-06-01`,
      penting: true,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Peserta UTBK-SNBT",
      catatan: "Segera cek jadwal daftar ulang PTN tujuan atau unduh sertifikat UTBK untuk Jalur Mandiri PTN & Beasiswa/Jalur UTBK PTS.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbt-sertifikat-${endYear}`,
      kategori: "SNBT",
      judul: `Masa Unduh Sertifikat UTBK ${endYear}`,
      periodeLabel: `1 Juni – 23 Juli ${endYear}`,
      mulaiISO: `${endYear}-06-01`,
      selesaiISO: `${endYear}-07-23`,
      penyelenggara: "SNPMB Kemdiktisaintek",
      sasaran: "Peserta UTBK-SNBT",
      catatan: "Sertifikat skor UTBK dipakai untuk pendaftaran Jalur Mandiri Skor UTBK di PTN, Sekolah Kedinasan tertentu, dan Jalur Bebas Tes PTS.",
      portalUrl: "https://portal.snpmb.id",
    },

    // ================= SPAN & UM-PTKIN =================
    {
      id: `span-akun-sekolah-${endYear}`,
      kategori: "PTKIN",
      judul: `Registrasi Akun Sekolah SPAN-PTKIN ${endYear}`,
      periodeLabel: `1 Desember ${startYear} – 31 Januari ${endYear}`,
      mulaiISO: `${startYear}-12-01`,
      selesaiISO: `${endYear}-01-31`,
      penting: true,
      penyelenggara: "Panitia PMB PTKIN (Kemenag)",
      sasaran: "Operator Sekolah / Kurikulum / BK",
      catatan: "Pendaftaran akun sekolah PDSS SPAN-PTKIN resmi dibuka sejak 1 Desember; siapkan verval data & NPSN sebelum pengisian nilai rapor dimulai 4 Januari.",
      portalUrl: "https://pdss.ptkin.ac.id",
    },
    {
      id: `span-pdss-${endYear}`,
      kategori: "PTKIN",
      judul: `Pengisian & Finalisasi PDSS SPAN-PTKIN ${endYear}`,
      periodeLabel: `4 – 31 Januari ${endYear}`,
      mulaiISO: `${endYear}-01-04`,
      selesaiISO: `${endYear}-01-31`,
      penyelenggara: "Panitia PMB PTKIN (Kemenag)",
      sasaran: "Sekolah / BK",
      catatan: "Pengisian PDSS nilai rapor kelas X S1–S2, XI S1–S2, dan XII S1 serta KKTP untuk UIN/IAIN/STAIN tanpa ujian tulis.",
      portalUrl: "https://pdss.ptkin.ac.id",
    },
    {
      id: `span-siswa-${endYear}`,
      kategori: "PTKIN",
      judul: `Pendaftaran Akun & Finalisasi Pilihan SPAN-PTKIN ${endYear}`,
      periodeLabel: `4 Jan – 28 Feb ${endYear} (Finalisasi 1 – 28 Feb)`,
      mulaiISO: `${endYear}-01-04`,
      selesaiISO: `${endYear}-02-28`,
      penting: true,
      penyelenggara: "Panitia PMB PTKIN (Kemenag)",
      sasaran: "Siswa Kelas XII (Gratis Biaya Daftar)",
      catatan: "Bebas biaya pendaftaran. Aturan terbaru: memilih maksimal 3 PTKIN dengan minimal 1 program studi di masing-masing PTKIN sesuai prioritas.",
      portalUrl: "https://siswa.ptkin.ac.id",
    },
    {
      id: `span-pengumuman-${endYear}`,
      kategori: "PTKIN",
      judul: `Pengumuman Hasil SPAN-PTKIN ${endYear}`,
      periodeLabel: `7 April ${endYear}`,
      mulaiISO: `${endYear}-04-07`,
      selesaiISO: `${endYear}-04-07`,
      penting: true,
      penyelenggara: "Panitia PMB PTKIN",
      sasaran: "Peserta SPAN-PTKIN",
      catatan: "Jika juga lolos SNBP, wajib memilih salah satu sebelum daftar ulang untuk menjaga status PDDikti & indeks sekolah.",
      portalUrl: "https://pengumuman-span.ptkin.ac.id",
    },
    {
      id: `umptkin-daftar-${endYear}`,
      kategori: "PTKIN",
      judul: `Pendaftaran, Pembayaran, & Finalisasi UM-PTKIN ${endYear}`,
      periodeLabel: `13 April – 4 Juni ${endYear} (15.00 WIB · Finalisasi 7 Jun)`,
      mulaiISO: `${endYear}-04-13`,
      selesaiISO: `${endYear}-06-07`,
      penyelenggara: "Panitia PMB PTKIN (Kemenag)",
      sasaran: "Lulusan MA/SMA/SMK 3 Tahun Terakhir",
      catatan: "Jalur ujian tulis Sistem Seleksi Elektronik (SSE) maksimal 3 prodi di UIN/IAIN/STAIN. Pembayaran hingga 4 Jun; cetak kartu mulai 8 Jun.",
      portalUrl: "https://um.ptkin.ac.id",
    },
    {
      id: `umptkin-ujian-${endYear}`,
      kategori: "PTKIN",
      judul: `Pelaksanaan Ujian SSE UM-PTKIN & Pengumuman ${endYear}`,
      periodeLabel: `Ujian 14–20 Jun · Hasil 30 Jun ${endYear}`,
      mulaiISO: `${endYear}-06-14`,
      selesaiISO: `${endYear}-06-30`,
      penyelenggara: "Panitia PMB PTKIN",
      sasaran: "Peserta UM-PTKIN",
      catatan: `Ujian SSE dilaksanakan 14–20 Juni ${endYear} dan pengumuman kelulusan pada 30 Juni ${endYear}.`,
      portalUrl: "https://um.ptkin.ac.id",
    },

    // ================= KIP KULIAH & BEASISWA RESMI =================
    {
      id: `kipk-akun-${endYear}`,
      kategori: "KIP-K",
      judul: `Pendaftaran Akun Siswa KIP-Kuliah Kemdiktisaintek ${endYear}`,
      periodeLabel: `3 Februari – 31 Oktober ${endYear}`,
      mulaiISO: `${endYear}-02-03`,
      selesaiISO: `${endYear}-10-31`,
      penting: true,
      penyelenggara: "Kemdiktisaintek RI / Puslapdik",
      sasaran: "Siswa PTN & PTS (Permendiktisaintek 2/2026 · DTSEN Desil 1–4)",
      catatan: "Prioritas DTSEN Desil 1–4 BPS (cek/sanggah di dtsen-form.bps.go.id atau SKTM kampus). Bebas biaya UTS/UAS/skripsi + uang hidup Rp800 rb–1,4 jt/bln untuk PTN & PTS terakreditasi.",
      portalUrl: "https://kip-kuliah.kemdiktisaintek.go.id",
    },
    {
      id: `kipk-kemenag-${endYear}`,
      kategori: "KIP-K",
      judul: `Pendaftaran KIP-Kuliah Kemenag RI ${endYear} (PTKIN / PTKIS)`,
      periodeLabel: `Juli – September ${endYear}`,
      mulaiISO: `${endYear}-07-01`,
      selesaiISO: `${endYear}-09-30`,
      penting: true,
      penyelenggara: "Puspenma Setjen Kemenag RI",
      sasaran: "Mahasiswa Baru SPAN / UM-PTKIN & Mandiri PTKIN",
      catatan: "Total Rp6,6 jt/sem (Rp2,4 jt biaya pendidikan + Rp700 rb/bln biaya hidup). Dikelola lewat kampus UIN/IAIN tujuan.",
      portalUrl: "https://kip-kuliah.kemenag.go.id",
    },
    {
      id: `beasiswa-garuda-${endYear}`,
      kategori: "Beasiswa",
      judul: `Beasiswa Garuda Kemdiktisaintek × LPDP (S1/D4 Luar Negeri & Joint Degree)`,
      periodeLabel: `Gelombang I–II · Nov ${startYear} – Jun ${endYear}`,
      mulaiISO: `${startYear}-11-01`,
      selesaiISO: `${endYear}-06-30`,
      penting: true,
      penyelenggara: "Kemdiktisaintek RI & LPDP",
      sasaran: "Siswa Kelas XII / Lulusan Baru Berprestasi",
      catatan: "Beasiswa penuh luar negeri & joint degree bidang strategis nasional. Cek jadwal tiap gelombang resmi di portal Garuda.",
      portalUrl: "https://beasiswagaruda.kemdiktisaintek.go.id",
    },
    {
      id: `bib-kemenag-${endYear}`,
      kategori: "Beasiswa",
      judul: `Beasiswa Indonesia Bangkit (BIB) Kemenag–LPDP · Jalur Santri / PBSB ${endYear}`,
      periodeLabel: `Estimasi April – Mei ${endYear}`,
      mulaiISO: `${endYear}-04-01`,
      selesaiISO: `${endYear}-05-31`,
      penting: true,
      penyelenggara: "Kementerian Agama RI & LPDP",
      sasaran: "Santri Pesantren (NSPP Resmi) / Lulusan MA-SMA Pesantren",
      catatan: "Full scholarship S1 dalam/luar negeri (UKT, biaya hidup, buku, riset, tiket) untuk lulusan pesantren ber-NSPP & jalur umum Kemenag.",
      portalUrl: "https://beasiswa.kemenag.go.id",
    },
    {
      id: `beasiswa-bca-${endYear}`,
      kategori: "Beasiswa",
      judul: `Beasiswa BCA (PPBP Bisnis Perbankan & PPTI Informatika) ${endYear}`,
      periodeLabel: `Batch Tahunan · Apr – Okt ${endYear}`,
      mulaiISO: `${endYear}-04-01`,
      selesaiISO: `${endYear}-10-15`,
      penting: true,
      penyelenggara: "PT Bank Central Asia Tbk (BCA)",
      sasaran: "Siswa SMA/SMK Kelas XII (Usia ≤ 19 thn, MTK & Rapor ≥ 75)",
      catatan: "Gratis 2,5 tahun di Sentul + uang saku + asrama + laptop (PPTI) + peluang penempatan karyawan tetap BCA.",
      portalUrl: "https://karir.bca.co.id/beasiswa-bca",
    },
    {
      id: `aperti-bumn-${endYear}`,
      kategori: "Beasiswa",
      judul: `Beasiswa APERTI BUMN ${endYear} (Telkom Univ · UPER · IT-PLN · ULBI)`,
      periodeLabel: `Estimasi Mei – Juni ${endYear}`,
      mulaiISO: `${endYear}-05-01`,
      selesaiISO: `${endYear}-06-30`,
      penting: true,
      penyelenggara: "Aliansi Perguruan Tinggi BUMN (APERTI)",
      sasaran: "Lulusan SMA/SMK/MA (Rapor Sem 1–5)",
      catatan: "Beasiswa penuh hingga 8 semester / parsial. Pendaftar hanya boleh memilih 1 PT anggota APERTI BUMN dalam 1 periode.",
      portalUrl: "https://smb.telkomuniversity.ac.id",
    },
    {
      id: `jfls-jabar-${endYear}`,
      kategori: "Beasiswa",
      judul: `Jabar Future Leaders Scholarship (JFLS) Disdik Jawa Barat ${endYear}`,
      periodeLabel: `Estimasi Juni – Juli ${endYear}`,
      mulaiISO: `${endYear}-06-01`,
      selesaiISO: `${endYear}-07-31`,
      penting: true,
      penyelenggara: "Dinas Pendidikan Pemprov Jawa Barat",
      sasaran: "Warga KTP/KK Jawa Barat (Nilai rata-rata ≥ 80 / Non-Akademik)",
      catatan: "Jalur Akademik penuh 4 thn PTN/PTS mitra JFLS (s/d ±Rp50 jt) & Jalur Tahfidz/Olahraga/Seni/Aktivis (±Rp8 jt/tahun).",
      portalUrl: "https://beasiswa-jfl.disdik.jabarprov.go.id",
    },
    {
      id: `unggulan-kemendikdasmen-${endYear}`,
      kategori: "Beasiswa",
      judul: `Beasiswa Unggulan Kemendikdasmen ${endYear} (S1 Dalam Negeri)`,
      periodeLabel: `Estimasi Juli – Agustus ${endYear}`,
      mulaiISO: `${endYear}-07-01`,
      selesaiISO: `${endYear}-08-31`,
      penting: true,
      penyelenggara: "Puslapdik Kemendikdasmen RI",
      sasaran: "Camaba ber-LoA Unconditional / Mhs Aktif ≤ Sem 3",
      catatan: "Full UKT + uang saku + buku. Wajib sertifikat UKBI Paket 1 & diutamakan prestasi nasional/internasional.",
      portalUrl: "https://beasiswaunggulan.kemendikdasmen.go.id",
    },
    {
      id: `beasiswa-ln-${endYear}`,
      kategori: "Beasiswa",
      judul: `Beasiswa Pemerintah Asing S1: Türkiye Bursları, CGS Tiongkok & MEXT Jepang`,
      periodeLabel: `Jan – Mei ${endYear} (Sesuai Negara Tujuan)`,
      mulaiISO: `${endYear}-01-10`,
      selesaiISO: `${endYear}-05-31`,
      penting: false,
      penyelenggara: "YTB Turki · CSC China · MEXT Jepang",
      sasaran: "Lulusan SMA/MA Target Studi S1 Luar Negeri",
      catatan: "Türkiye Bursları (Jan–Feb), CGS China (Des–Apr), MEXT Gakubu (Apr–Mei). Seluruh pendaftaran gratis via kedutaan/portal resmi.",
      portalUrl: "https://www.id.emb-japan.go.jp",
    },

    // ================= POLTEKKES KEMENKES & SEKOLAH KEDINASAN =================
    {
      id: `poltekkes-pmdp-${endYear}`,
      kategori: "Poltekkes",
      judul: `SPMB Poltekkes Kemenkes — Jalur Prestasi / PMDP ${endYear}`,
      periodeLabel: `Estimasi 15 Januari – 20 Februari ${endYear}`,
      mulaiISO: `${endYear}-01-15`,
      selesaiISO: `${endYear}-02-20`,
      penting: true,
      penyelenggara: "Kementerian Kesehatan RI (Poltekkes)",
      sasaran: "Siswa Kelas XII (Rapor & Bebas Buta Warna)",
      catatan: "Jalur prestasi tanpa ujian tulis (bukan ikatan dinas). Wajib sehat, tidak buta warna total/parsial, serta memenuhi syarat tinggi badan di prodi keperawatan/kebidanan tertentu.",
      portalUrl: "https://spmb-poltekkes.kemkes.go.id",
    },
    {
      id: `poltekkes-bersama-${endYear}`,
      kategori: "Poltekkes",
      judul: `SPMB Poltekkes Kemenkes — Jalur Bersama CBT (SIMAMA) ${endYear}`,
      periodeLabel: `Estimasi 25 Februari – 15 April ${endYear}`,
      mulaiISO: `${endYear}-02-25`,
      selesaiISO: `${endYear}-04-15`,
      penyelenggara: "Kementerian Kesehatan RI (Poltekkes)",
      sasaran: "Siswa SMA/MA/SMK Lulusan 3 Thn Terakhir",
      catatan: "Seleksi CBT serentak (boleh memilih 2–3 prodi Poltekkes se-Indonesia & ujian CBT di Poltekkes domisili terdekat). Materi TPA, B. Inggris, Matematika, IPA Kesehatan.",
      portalUrl: "https://spmb-poltekkes.kemkes.go.id",
    },
    {
      id: `poltekkes-mandiri-${endYear}`,
      kategori: "Poltekkes",
      judul: `SPMB Poltekkes Kemenkes — Jalur Mandiri ${endYear}`,
      periodeLabel: `Estimasi 1 Juni – 25 Juli ${endYear}`,
      mulaiISO: `${endYear}-06-01`,
      selesaiISO: `${endYear}-07-25`,
      penyelenggara: "Masing-masing Satker Poltekkes Kemenkes",
      sasaran: "Pendaftar Jalur Mandiri Kesehatan",
      catatan: "Dibuka oleh masing-masing Poltekkes (mis. Tasikmalaya Kampus Cirebon, Bandung, Semarang, Jakarta). Cek jadwal & ketentuan uji kesehatan lokal.",
      portalUrl: "https://spmb-poltekkes.kemkes.go.id",
    },
    {
      id: `kedinasan-dikdin-${endYear}`,
      kategori: "Kedinasan",
      judul: `Seleksi Sekolah Kedinasan BKN (SSCASN-DIKDIN ${endYear})`,
      periodeLabel: `Estimasi Mei – Juni ${endYear}`,
      mulaiISO: `${endYear}-05-01`,
      selesaiISO: `${endYear}-06-15`,
      penting: true,
      penyelenggara: "BKN & Kementerian PANRB (STAN, IPDN, STIS, STMKG, SSN, Kemenhub)",
      sasaran: "Lulusan SMA/MA (1 Akun Hanya Boleh Pilih 1 Instansi)",
      catatan: "Pendaftaran terpusat lewat dikdin.bkn.go.id. Mayoritas seleksi awal memakai SKD CAT BKN (bukan UTBK), diikuti psikotes, kesehatan, & kesamaptaan.",
      portalUrl: "https://dikdin.bkn.go.id",
    },

    // ================= MANDIRI PTN =================
    {
      id: `mandiri-ptn-${endYear}`,
      kategori: "Mandiri PTN",
      judul: `Seleksi Jalur Mandiri PTN ${endYear} (SMPTN / Ujian Mandiri)`,
      periodeLabel: `1 Mei – 31 Agustus ${endYear}`,
      mulaiISO: `${endYear}-05-01`,
      selesaiISO: `${endYear}-08-31`,
      penting: true,
      penyelenggara: "Masing-masing PTN / Konsorsium",
      sasaran: "Lulusan SMA/MA (Tidak Lolos SNBP)",
      catatan: "Meliputi SMUP UNPAD, SM UPI, SPMB Mandiri UNSOED, SIMAK UI, SM ITB, SPMB POLINDRA. Sesuai Permendiktisaintek 3/2026: PTN-BH maks 50%, BLU/Satker maks 30%.",
    },

    // ================= PMB PTS (SWASTA) =================
    {
      id: `pts-gel-1-${endYear}`,
      kategori: "PTS",
      judul: `PMB PTS Gelombang 1 / Early Bird (Telkom JPA · UMY · UNPAS · UGJ · UBP · UNWIR)`,
      periodeLabel: `1 Oktober ${startYear} – 28 Februari ${endYear}`,
      mulaiISO: `${startYear}-10-01`,
      selesaiISO: `${endYear}-02-28`,
      penting: true,
      penyelenggara: "PTS Mitra LLDIKTI & APERTI BUMN",
      sasaran: "Siswa Kelas XII (Jalur Rapor / Undangan / Beasiswa Dini)",
      catatan: "Telkom Univ (JPA 1 Rapor), UMY (JNR/PSB sejak Sep), UNPAS (Early Bird Nov–Des), UNWIR Indramayu (Undangan Prestasi Nov–Apr potong DPP), UGJ Cirebon, & UBP Karawang sudah buka untuk TA 2027/2028.",
      portalUrl: "https://smb.telkomuniversity.ac.id",
    },
    {
      id: `pts-gel-2-${endYear}`,
      kategori: "PTS",
      judul: `PMB PTS Gelombang 2 (Jalur Rapor S1–S5 & CBT Daring)`,
      periodeLabel: `1 Februari – 31 Mei ${endYear}`,
      mulaiISO: `${endYear}-02-01`,
      selesaiISO: `${endYear}-05-31`,
      penyelenggara: "Masing-masing PTS (LLDIKTI)",
      sasaran: "Siswa Menunggu Kelulusan / Hasil SNBP",
      catatan: "Seleksi memakai rapor S1–S4/S5 atau tes CBT daring; kuota prodi favorit dan beasiswa yayasan/tahfidz umumnya masih tersedia.",
    },
    {
      id: `pts-gel-3-${endYear}`,
      kategori: "PTS",
      judul: `PMB PTS Gelombang 3 (Jalur Skor UTBK-SNBT & KIP-Kuliah PTS)`,
      periodeLabel: `1 Juni – 30 September ${endYear}`,
      mulaiISO: `${endYear}-06-01`,
      selesaiISO: `${endYear}-09-30`,
      penting: true,
      penyelenggara: "PTS Mitra Kemdiktisaintek & LLDIKTI",
      sasaran: "Pendaftar Pasca-SNBT, Mandiri & Penerima KIP-K PTS",
      catatan: "Banyak PTS membebaskan tes CBT dengan sertifikat UTBK-SNBT dan membuka kuota KIP-Kuliah Seleksi Mandiri PTS bagi prodi terakreditasi resmi.",
      portalUrl: "https://kip-kuliah.kemdiktisaintek.go.id",
    },
  ];
}

export const JADWAL_PTN_PTS: ItemJadwal[] = buildCycleJadwal(new Date());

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

  const todayStr = formatLocalISODate(now);
  if (todayStr < item.mulaiISO) {
    const diffDays = Math.ceil(
      (new Date(`${item.mulaiISO}T00:00:00`).getTime() - new Date(`${todayStr}T00:00:00`).getTime()) /
        (1000 * 60 * 60 * 24),
    );
    return {
      status: "Akan Datang",
      infoWaktu: diffDays <= 30 ? `${diffDays} hari lagi` : "Terjadwal",
    };
  }
  if (todayStr <= item.selesaiISO) {
    const sisa = Math.ceil(
      (new Date(`${item.selesaiISO}T00:00:00`).getTime() - new Date(`${todayStr}T00:00:00`).getTime()) /
        (1000 * 60 * 60 * 24),
    );
    return {
      status: "Sedang Berlangsung",
      infoWaktu: sisa === 0 ? "Hari terakhir" : `Sisa ${sisa} hari`,
    };
  }
  return { status: "Selesai", infoWaktu: "Sudah berakhir" };
}

/**
 * Mengembalikan seluruh jadwal aktif (nasional + kustom BK) yang belum melewati tanggal selesai.
 * Agenda yang tanggalnya sudah terlewat otomatis dihapus dari daftar.
 */
export function getActiveJadwal(now = new Date()): {
  items: ItemJadwal[];
  expiredCount: number;
  cycleLabel: string;
} {
  if (!customLoaded) loadCustomJadwal(now);
  const todayStr = formatLocalISODate(now);
  const { tahunPelajaran } = getActiveCycleYears(now);

  // Bersihkan juga custom item yang sudah kedaluwarsa saat runtime
  const beforeCustom = customItems.length;
  const { active: activeCustom } = purgeExpiredCustom(customItems, now);
  if (activeCustom.length !== beforeCustom) {
    customItems = activeCustom;
    persistCustom();
  }

  const all = [...activeCustom, ...buildCycleJadwal(now)];
  const activeItems = all.filter((item) => !item.selesaiISO || item.selesaiISO >= todayStr);
  const expiredCount = all.length - activeItems.length;

  // Urutkan: Sedang Berlangsung (sisa terpendek) -> Akan Datang (mulai terdekat) -> Fleksibel
  const priority = (item: ItemJadwal) => {
    const st = evaluateStatusJadwal(item, now).status;
    if (st === "Sedang Berlangsung") return 0;
    if (st === "Akan Datang") return 1;
    return 2;
  };

  activeItems.sort((a, b) => {
    const pa = priority(a);
    const pb = priority(b);
    if (pa !== pb) return pa - pb;
    if (pa === 0) {
      return (a.selesaiISO ?? "9999-12-31").localeCompare(b.selesaiISO ?? "9999-12-31");
    }
    return (a.mulaiISO ?? "9999-12-31").localeCompare(b.mulaiISO ?? "9999-12-31");
  });

  return {
    items: activeItems,
    expiredCount,
    cycleLabel: tahunPelajaran,
  };
}
