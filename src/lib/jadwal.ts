// Data jadwal penting pendaftaran PTN (SNPMB, PTKIN, KIP-K, Mandiri) & PTS
// Mendukung pembaruan siklus tahunan otomatis, jadwal kustom (sinkron Firebase),
// dan penghapusan otomatis untuk tanggal yang sudah terlewat.

export type KategoriJadwal =
  | "SNBP"
  | "SNBT"
  | "PTKIN"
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
      periodeLabel: `29 Desember ${startYear}`,
      mulaiISO: `${startYear}-12-29`,
      selesaiISO: `${startYear}-12-29`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Sekolah (Akreditasi A: 40% Terbaik)",
      catatan: "Penetapan kuota siswa eligible SMA NU Kaplongan berdasarkan akreditasi A.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbp-sanggah-${endYear}`,
      kategori: "SNBP",
      judul: `Masa Sanggah Kuota Sekolah ${endYear}`,
      periodeLabel: `29 Des ${startYear} – 15 Jan ${endYear}`,
      mulaiISO: `${startYear}-12-29`,
      selesaiISO: `${endYear}-01-15`,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Operator Sekolah / BK",
      catatan: "Batas pengajuan perbaikan jika jumlah siswa atau akreditasi di Dapodik belum sesuai.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbp-akun-sekolah-${endYear}`,
      kategori: "SNBP",
      judul: `Registrasi Akun SNPMB Sekolah ${endYear}`,
      periodeLabel: `5 – 26 Januari ${endYear}`,
      mulaiISO: `${endYear}-01-05`,
      selesaiISO: `${endYear}-01-26`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Operator Sekolah",
      catatan: "Wajib dilakukan sebelum pengisian data nilai rapor di PDSS.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-pdss-${endYear}`,
      kategori: "SNBP",
      judul: `Pengisian & Finalisasi PDSS oleh Sekolah`,
      periodeLabel: `5 Januari – 2 Februari ${endYear}`,
      mulaiISO: `${endYear}-01-05`,
      selesaiISO: `${endYear}-02-02`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Sekolah / Kurikulum / BK",
      catatan: "Input nilai rapor semester 1–5 siswa eligible dan daftar siswa peringkat terbaik.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-akun-siswa-${endYear}`,
      kategori: "SNBP",
      judul: `Registrasi Akun SNPMB Siswa (SNBP ${endYear})`,
      periodeLabel: `12 Januari – 18 Februari ${endYear}`,
      mulaiISO: `${endYear}-01-12`,
      selesaiISO: `${endYear}-02-18`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Seluruh Siswa Kelas XII",
      catatan: "Siswa wajib melakukan simpan permanen akun sebelum mendaftar SNBP.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-daftar-${endYear}`,
      kategori: "SNBP",
      judul: `Pendaftaran & Pemilihan Prodi SNBP ${endYear}`,
      periodeLabel: `3 – 18 Februari ${endYear}`,
      mulaiISO: `${endYear}-02-03`,
      selesaiISO: `${endYear}-02-18`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Siswa Eligible SNBP",
      catatan: "Pilih maks 2 prodi; jika 2 PTN, salah satu wajib di Jawa Barat. Finalisasi tidak dapat diubah.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbp-pengumuman-${endYear}`,
      kategori: "SNBP",
      judul: `Pengumuman Hasil Seleksi SNBP ${endYear}`,
      periodeLabel: `31 Maret ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-03-31`,
      selesaiISO: `${endYear}-03-31`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Peserta SNBP",
      catatan: "Siswa yang dinyatakan lulus SNBP terkunci permanen (tidak boleh daftar SNBT & Mandiri).",
      portalUrl: "https://snpmb.id",
    },

    // ================= UTBK-SNBT =================
    {
      id: `snbt-akun-siswa-${endYear}`,
      kategori: "SNBT",
      judul: `Registrasi Akun SNPMB Siswa (UTBK-SNBT ${endYear})`,
      periodeLabel: `12 Januari – 7 April ${endYear}`,
      mulaiISO: `${endYear}-01-12`,
      selesaiISO: `${endYear}-04-07`,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Siswa Kelas XII & Alumni",
      catatan: "Wajib simpan permanen akun bagi peserta yang belum melakukan saat SNBP.",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbt-daftar-${endYear}`,
      kategori: "SNBT",
      judul: `Pendaftaran UTBK-SNBT ${endYear}`,
      periodeLabel: `25 Maret – 7 April ${endYear}`,
      mulaiISO: `${endYear}-03-25`,
      selesaiISO: `${endYear}-04-07`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Siswa Belum Lolos SNBP / Non-Eligible",
      catatan: "Dapat memilih hingga 4 prodi (kombinasi Akademik S1 dan Vokasi D3/D4).",
      portalUrl: "https://portal.snpmb.id",
    },
    {
      id: `snbt-bayar-${endYear}`,
      kategori: "SNBT",
      judul: `Pembayaran Biaya Pendaftaran UTBK ${endYear}`,
      periodeLabel: `25 Maret – 8 April ${endYear}`,
      mulaiISO: `${endYear}-03-25`,
      selesaiISO: `${endYear}-04-08`,
      penyelenggara: "SNPMB / Bank Mitra",
      sasaran: "Peserta Non-KIP Kuliah",
      catatan: "Peserta pemilik KIP-Kuliah terverifikasi dibebaskan dari biaya UTBK.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbt-ujian-${endYear}`,
      kategori: "SNBT",
      judul: `Pelaksanaan Ujian UTBK-SNBT ${endYear}`,
      periodeLabel: `21 – 30 April ${endYear}`,
      mulaiISO: `${endYear}-04-21`,
      selesaiISO: `${endYear}-04-30`,
      penting: true,
      penyelenggara: "SNPMB / Pusat UTBK PTN",
      sasaran: "Peserta UTBK-SNBT",
      catatan: "Siapkan kartu peserta, KTP/Kartu Pelajar, dan dokumen kelulusan/surat keterangan kelas XII.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbt-pengumuman-${endYear}`,
      kategori: "SNBT",
      judul: `Pengumuman Hasil UTBK-SNBT ${endYear}`,
      periodeLabel: `25 Mei ${endYear} (15.00 WIB)`,
      mulaiISO: `${endYear}-05-25`,
      selesaiISO: `${endYear}-05-25`,
      penting: true,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Peserta UTBK-SNBT",
      catatan: "Segera cek jadwal daftar ulang PTN tujuan atau unduh sertifikat UTBK untuk jalur Mandiri.",
      portalUrl: "https://snpmb.id",
    },
    {
      id: `snbt-sertifikat-${endYear}`,
      kategori: "SNBT",
      judul: `Masa Unduh Sertifikat UTBK ${endYear}`,
      periodeLabel: `2 Juni – 31 Juli ${endYear}`,
      mulaiISO: `${endYear}-06-02`,
      selesaiISO: `${endYear}-07-31`,
      penyelenggara: "SNPMB BPPP",
      sasaran: "Peserta UTBK-SNBT",
      catatan: "Sertifikat skor UTBK sering menjadi syarat pendaftaran Jalur Mandiri PTN & Beasiswa PTS.",
      portalUrl: "https://portal.snpmb.id",
    },

    // ================= SPAN & UM-PTKIN =================
    {
      id: `span-pdss-${endYear}`,
      kategori: "PTKIN",
      judul: `Pendaftaran & Pengisian PDSS SPAN-PTKIN ${endYear}`,
      periodeLabel: `5 Januari – 9 Februari ${endYear}`,
      mulaiISO: `${endYear}-01-05`,
      selesaiISO: `${endYear}-02-09`,
      penyelenggara: "Panitia PMB PTKIN (Kemenag)",
      sasaran: "Sekolah / BK",
      catatan: "Jalur prestasi rapor tanpa ujian masuk UIN/IAIN/STAIN (misal UIN Bandung, UIN Siber Cirebon).",
      portalUrl: "https://span.ptkin.ac.id",
    },
    {
      id: `span-siswa-${endYear}`,
      kategori: "PTKIN",
      judul: `Pendaftaran Siswa & Finalisasi SPAN-PTKIN ${endYear}`,
      periodeLabel: `11 Februari – 4 Maret ${endYear}`,
      mulaiISO: `${endYear}-02-11`,
      selesaiISO: `${endYear}-03-04`,
      penting: true,
      penyelenggara: "Panitia PMB PTKIN",
      sasaran: "Siswa Kelas XII",
      catatan: "Bebas biaya pendaftaran. Bisa memilih 2 PTKIN dengan masing-masing 2 prodi.",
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
      catatan: "Hasil diumumkan melalui laman resmi SPAN-PTKIN.",
      portalUrl: "https://pengumuman-span.ptkin.ac.id",
    },
    {
      id: `umptkin-daftar-${endYear}`,
      kategori: "PTKIN",
      judul: `Pendaftaran & Pembayaran UM-PTKIN ${endYear}`,
      periodeLabel: `13 April – 30 Mei ${endYear}`,
      mulaiISO: `${endYear}-04-13`,
      selesaiISO: `${endYear}-05-30`,
      penyelenggara: "Panitia PMB PTKIN",
      sasaran: "Siswa Kelas XII & Alumni",
      catatan: "Jalur tes tulis berbasis Sistem Seleksi Elektronik (SSE) untuk UIN/IAIN/STAIN.",
      portalUrl: "https://um.ptkin.ac.id",
    },
    {
      id: `umptkin-ujian-${endYear}`,
      kategori: "PTKIN",
      judul: `Pelaksanaan Ujian SSE UM-PTKIN & Pengumuman ${endYear}`,
      periodeLabel: `Ujian 8–14 Jun · Hasil 30 Jun ${endYear}`,
      mulaiISO: `${endYear}-06-08`,
      selesaiISO: `${endYear}-06-30`,
      penyelenggara: "Panitia PMB PTKIN",
      sasaran: "Peserta UM-PTKIN",
      catatan: `Ujian dilaksanakan 8–14 Juni ${endYear} dan hasil diumumkan 30 Juni ${endYear}.`,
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
      sasaran: "Siswa Kurang Mampu Berprestasi",
      catatan: "Bebas UKT + bantuan biaya hidup 5 klaster BPS (Rp800 rb–Rp1,4 jt/bln). Wajib sinkron SNBP, SNBT, Mandiri, maupun PTS.",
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
      catatan: "Meliputi SMUP UNPAD, SM UPI, SPMB Mandiri UNSOED, SIMAK UI, SM ITB, UMPN Politeknik. Banyak yang memakai skor UTBK atau tes mandiri kampus.",
    },

    // ================= PMB PTS (SWASTA) =================
    {
      id: `pts-gel-1-${endYear}`,
      kategori: "PTS",
      judul: `PMB PTS Gelombang 1 (Jalur Rapor & Beasiswa Dini)`,
      periodeLabel: `1 Oktober ${startYear} – 28 Februari ${endYear}`,
      mulaiISO: `${startYear}-10-01`,
      selesaiISO: `${endYear}-02-28`,
      penting: true,
      penyelenggara: "Masing-masing PTS",
      sasaran: "Siswa Kelas XII (Jalur Prestasi / Tanpa Tes)",
      catatan: "Waktu terbaik mengunci beasiswa awal & potongan biaya gedung. Cek pmb.[kampus].ac.id (mis. Telkom Univ, UII, UMS, Binus, UAD, serta PTS wilayah Cirebon/Jabar).",
    },
    {
      id: `pts-gel-2-${endYear}`,
      kategori: "PTS",
      judul: `PMB PTS Gelombang 2 (Reguler / Pra-Kelulusan)`,
      periodeLabel: `1 Februari – 31 Mei ${endYear}`,
      mulaiISO: `${endYear}-02-01`,
      selesaiISO: `${endYear}-05-31`,
      penyelenggara: "Masing-masing PTS",
      sasaran: "Siswa Menunggu Kelulusan / Hasil SNBP",
      catatan: "Sebagian PTS membuka seleksi memakai rapor S1–S5 atau tes CBT daring; kuota prodi favorit biasanya masih cukup longgar.",
    },
    {
      id: `pts-gel-3-${endYear}`,
      kategori: "PTS",
      judul: `PMB PTS Gelombang 3 (Akhir / Pasca-SNBT)`,
      periodeLabel: `1 Juni – 30 September ${endYear}`,
      mulaiISO: `${endYear}-06-01`,
      selesaiISO: `${endYear}-09-30`,
      penting: true,
      penyelenggara: "Masing-masing PTS",
      sasaran: "Pendaftar Pasca-SNBT & Mandiri",
      catatan: "Banyak PTS menerima pendaftaran memakai nilai sertifikat UTBK-SNBT tanpa tes tambahan selama kuota program studi masih tersedia.",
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
