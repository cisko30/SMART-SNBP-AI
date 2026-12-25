// Analisis Try Out (TO) UTBK — mengukur kesiapan siswa menuju PTN & prodi impian.
// Skor mengikuti skala UTBK berbasis IRT: 0-1000 per subtes, rerata nasional ~500, SD ~100.
import { ALUMNI, PRODI_LIST, PTN_LIST, SISWA, ptnById, type JurusanPTN, type PTN } from "./data";
import { klusterOf, skorAkademik } from "./analysis";

const KEY = "smartsnbp.tryout.v2";

export const SUBTES = [
  { key: "PU", nama: "Penalaran Umum" },
  { key: "PPU", nama: "Pengetahuan & Pemahaman Umum" },
  { key: "PBM", nama: "Pemahaman Bacaan & Menulis" },
  { key: "PK", nama: "Pengetahuan Kuantitatif" },
  { key: "LBI", nama: "Literasi Ilmu Pengetahuan" },
  { key: "LBE", nama: "Literasi B. Inggris" },
  { key: "PM", nama: "Penalaran Matematika" },
] as const;

export type SubtesKey = (typeof SUBTES)[number]["key"];

export interface TryOut {
  id: string;
  nama: string;
  tanggal: string; // YYYY-MM-DD
  skor: Record<string, number>; // per subtes 0-1000
}

export type DataTryOut = Record<string, TryOut[]>;

let data: DataTryOut = {};
let loaded = false;
let version = 0;
const listeners = new Set<() => void>();

export function subscribeTO(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function getTOVersion() {
  return version;
}
function notify() {
  version += 1;
  listeners.forEach((fn) => fn());
}
function persist(changedSiswaId?: string) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify(data));
    import("./firebase-sync")
      .then((m) => {
        if (changedSiswaId) {
          void m.pushTryOutDoc(changedSiswaId, data[changedSiswaId] ?? []);
        } else {
          m.pushCloudSync("tryout", data);
        }
      })
      .catch(() => {});
  }
}

export function getTryOutSnapshot(): DataTryOut {
  if (!loaded) loadTO();
  return JSON.parse(JSON.stringify(data)) as DataTryOut;
}

export function applyCloudTryOut(nextData: DataTryOut) {
  if (!nextData || typeof nextData !== "object") return;
  data = nextData;
  loaded = true;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  }
  notify();
}

export function applyCloudSingleTryOut(siswaId: string, items: TryOut[]) {
  if (!siswaId) return;
  if (Array.isArray(items) && items.length > 0) {
    data[siswaId] = items;
  } else {
    delete data[siswaId];
  }
  loaded = true;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  }
  notify();
}

// ---------- data demo deterministik ----------
function rng(seed: number) {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TANGGAL_TO = ["2025-08-16", "2025-09-20", "2025-10-18", "2025-11-15", "2025-12-13", "2026-01-17"];

function demoTryOut(): DataTryOut {
  const hasil: DataTryOut = {};
  SISWA.forEach((s, idx) => {
    const rand = rng(9137 + idx * 71);
    const banyak = 2 + Math.floor(rand() * 5); // 2-6 kali TO
    // basis kemampuan dikaitkan dengan skor rapor (80 → ~470, 95 → ~640)
    const basis = 300 + (skorAkademik(s) - 70) * 12 + (rand() - 0.5) * 60;
    const laju = (rand() - 0.35) * 16; // kenaikan rata-rata tiap TO
    const list: TryOut[] = [];
    for (let i = 0; i < banyak; i++) {
      const skor: Record<string, number> = {};
      SUBTES.forEach((sub, j) => {
        const bakat = (rng(idx * 13 + j * 7)() - 0.5) * 70;
        const nilai = basis + laju * i + bakat + (rand() - 0.5) * 55;
        skor[sub.key] = Math.round(Math.max(180, Math.min(950, nilai)));
      });
      list.push({
        id: `${s.id}-to${i + 1}`,
        nama: `TO ${i + 1} ${i % 2 === 0 ? "Sekolah" : "Nasional"}`,
        tanggal: TANGGAL_TO[i] ?? TANGGAL_TO[TANGGAL_TO.length - 1],
        skor,
      });
    }
    hasil[s.id] = list;
  });
  return hasil;
}

export function loadTO() {
  if (loaded) return;
  loaded = true;
  data = {}; // Nilai try out dikosongkan karena belum dimasukkan oleh guru
  if (typeof window !== "undefined") {
    try {
      // Hapus cache demo lama v1 jika ada
      window.localStorage.removeItem("smartsnbp.tryout.v1");
      const raw = window.localStorage.getItem(KEY);
      if (raw) data = JSON.parse(raw) as DataTryOut;
    } catch {
      data = {};
    }
  }
  notify();
}

export function getTO(siswaId: string): TryOut[] {
  if (!loaded) loadTO();
  return [...(data[siswaId] ?? [])].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
}

export function tambahTO(siswaId: string, to: Omit<TryOut, "id">) {
  data[siswaId] = [...(data[siswaId] ?? []), { ...to, id: `${siswaId}-${Date.now()}` }];
  persist(siswaId);
  notify();
}

export function hapusTO(siswaId: string, id: string) {
  data[siswaId] = (data[siswaId] ?? []).filter((t) => t.id !== id);
  persist(siswaId);
  notify();
}

export function skorTotal(to: TryOut) {
  const vals = SUBTES.map((s) => to.skor[s.key]).filter((v): v is number => typeof v === "number");
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
}

// ---------- rekap per siswa ----------
export interface RekapTO {
  jumlah: number;
  rata: number;
  terbaik: number;
  terakhir: number;
  slope: number; // kenaikan rata-rata per TO (regresi linear)
  konsistensi: number; // 0-100
  proyeksi: number; // perkiraan skor saat UTBK (2 TO ke depan)
  perSubtes: { key: string; nama: string; nilai: number }[];
  terkuat: { key: string; nama: string; nilai: number } | null;
  terlemah: { key: string; nama: string; nilai: number } | null;
  frekuensiLabel: "Sangat Rutin" | "Rutin" | "Jarang" | "Belum Pernah";
}

export function rekapTO(siswaId: string): RekapTO {
  const list = getTO(siswaId);
  const totals = list.map(skorTotal);
  const n = totals.length;
  const rata = n ? Math.round(totals.reduce((a, b) => a + b, 0) / n) : 0;
  const sd = n ? Math.sqrt(totals.reduce((a, b) => a + (b - rata) ** 2, 0) / n) : 0;

  // regresi linear sederhana terhadap urutan TO
  let slope = 0;
  if (n >= 2) {
    const mx = (n - 1) / 2;
    let num = 0;
    let den = 0;
    totals.forEach((y, i) => {
      num += (i - mx) * (y - rata);
      den += (i - mx) ** 2;
    });
    slope = den ? num / den : 0;
  }

  const perSubtes = SUBTES.map((sub) => {
    const vals = list.map((t) => t.skor[sub.key]).filter((v): v is number => typeof v === "number");
    return {
      key: sub.key,
      nama: sub.nama,
      nilai: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0,
    };
  });
  const urut = [...perSubtes].sort((a, b) => b.nilai - a.nilai);

  const terakhir = n ? totals[n - 1] : 0;
  return {
    jumlah: n,
    rata,
    terbaik: n ? Math.max(...totals) : 0,
    terakhir,
    slope: Math.round(slope * 10) / 10,
    konsistensi: n ? Math.max(0, Math.round(100 - sd / 1.6)) : 0,
    proyeksi: n ? Math.round(Math.max(200, Math.min(980, terakhir + slope * 2))) : 0,
    perSubtes,
    terkuat: n ? urut[0] : null,
    terlemah: n ? urut[urut.length - 1] : null,
    frekuensiLabel: n >= 5 ? "Sangat Rutin" : n >= 3 ? "Rutin" : n >= 1 ? "Jarang" : "Belum Pernah",
  };
}

/** Siswa yang paling sering ikut TO, diurutkan frekuensi lalu skor. */
export function peringkatFrekuensiTO(limit = 10) {
  return SISWA.map((s) => ({ siswa: s, rekap: rekapTO(s.id) }))
    .filter((item) => item.rekap.jumlah > 0)
    .sort((a, b) => b.rekap.jumlah - a.rekap.jumlah || b.rekap.rata - a.rekap.rata)
    .slice(0, limit);
}

// ---------- teori penskoran & ambang prodi ----------
/**
 * Estimasi nilai ambang (passing grade) UTBK prodi.
 * Dasar teori: skor UTBK diolah dengan Item Response Theory — skor bukan jumlah
 * benar, tetapi hasil kalibrasi tingkat kesulitan butir, dengan rerata nasional
 * ±500 dan simpangan baku ±100. PTN mengurutkan pendaftar per prodi lalu memotong
 * pada daya tampung, sehingga ambang = skor peserta terakhir yang diterima dan
 * naik seiring rasio keketatan (peminat : diterima) dan reputasi/akreditasi PTN.
 */
export function ambangProdi(prodi: JurusanPTN) {
  const ptn = PTN_LIST.find((p) => p.id === prodi.ptnId);
  const rasio = prodi.peminat / Math.max(1, prodi.diterima);
  const prestise = ptn?.akreditasi === "Unggul" ? 45 : ptn?.akreditasi === "A" ? 22 : 0;
  const dariAlumni = (prodi.minAlumni - 80) * 7;
  const dariKeketatan = Math.min(210, Math.log2(rasio + 1) * 62);
  const skor = 430 + prestise + dariAlumni + dariKeketatan;
  return Math.round(Math.max(430, Math.min(830, skor)));
}

/** Persentil nasional pendekatan distribusi normal (μ=500, σ=100). */
export function persentilNasional(skor: number) {
  const z = (skor - 500) / 100;
  const cdf = 1 / (1 + Math.exp(-1.702 * z)); // aproksimasi logistik terhadap normal
  return Math.round(cdf * 1000) / 10;
}

export type StatusTO =
  | "Belum Ada Data"
  | "Sangat Aman"
  | "Aman"
  | "Berpeluang"
  | "Waspada"
  | "Perlu Kerja Keras";

export interface AnalisisTO {
  rekap: RekapTO;
  ambang: number;
  gap: number; // proyeksi - ambang
  gapSekarang: number; // skor terakhir - ambang
  status: StatusTO;
  tone: "success" | "warning" | "danger" | "info";
  persentilSiswa: number;
  persentilAmbang: number;
  rasio: number;
  keterangan: string;
  targetSubtes: { key: string; nama: string; sekarang: number; target: number; selisih: number }[];
  langkah: string[];
  motivasi: string;
  teori: string[];
  estimasiBulan: number;
}

export function analisisTO(siswaId: string, prodi: JurusanPTN): AnalisisTO {
  const rekap = rekapTO(siswaId);
  const ambang = ambangProdi(prodi);
  const rasio = Math.round((prodi.peminat / Math.max(1, prodi.diterima)) * 10) / 10;

  if (rekap.jumlah === 0) {
    return {
      rekap,
      ambang,
      gap: 0,
      gapSekarang: 0,
      status: "Belum Ada Data",
      tone: "info",
      persentilSiswa: 0,
      persentilAmbang: persentilNasional(ambang),
      rasio,
      keterangan: `Siswa ini belum memiliki riwayat nilai try out. Silakan input hasil try out di bawah untuk melihat estimasi peluang dan analisis UTBK prodi ${prodi.nama}.`,
      targetSubtes: rekap.perSubtes.map((s) => ({
        ...s,
        sekarang: 0,
        target: Math.round(ambang),
        selisih: Math.round(ambang),
      })),
      langkah: [
        "Siswa belum mengikuti simulasi try out UTBK / SNBT.",
        "Jadwalkan dan ikuti Try Out UTBK perdana untuk mengukur kemampuan awal.",
        "Input skor per subtes pada formulir di bawah untuk menghasilkan analisis kesiapan otomatis.",
      ],
      motivasi: "Setiap pencapaian besar dimulai dari langkah awal. Ikuti try out untuk memetakan posisimu!",
      teori: [
        "Skor UTBK dihitung menggunakan teori Item Response Theory (IRT).",
        "Ambang prodi ditentukan dari keketatan dan akreditasi PTN.",
      ],
      estimasiBulan: 0,
    };
  }

  const gap = rekap.proyeksi - ambang;
  const gapSekarang = rekap.terakhir - ambang;

  const status: StatusTO =
    gap >= 60
      ? "Sangat Aman"
      : gap >= 0
        ? "Aman"
        : gap >= -60
          ? "Berpeluang"
          : gap >= -140
            ? "Waspada"
            : "Perlu Kerja Keras";
  const tone =
    status === "Sangat Aman" || status === "Aman"
      ? "success"
      : status === "Berpeluang"
        ? "info"
        : status === "Waspada"
          ? "warning"
          : "danger";

  const butuh = Math.max(0, ambang - rekap.terakhir);
  // subtes prioritas: yang paling jauh di bawah rata-rata pribadi mendapat target lebih tinggi
  const targetSubtes = rekap.perSubtes
    .map((s) => {
      const bobot = s.nilai < rekap.rata ? 1.55 : 0.6;
      const target = Math.round(Math.min(950, s.nilai + butuh * bobot + (butuh ? 15 : 0)));
      return { ...s, sekarang: s.nilai, target, selisih: target - s.nilai };
    })
    .sort((a, b) => b.selisih - a.selisih);

  const lajuBulanan = Math.max(6, rekap.slope * 1.5);
  const estimasiBulan = butuh ? Math.ceil(butuh / lajuBulanan) : 0;

  const keterangan = butuh
    ? `Skor TO terakhir ${rekap.terakhir} masih ${butuh} poin di bawah estimasi nilai ambang ${prodi.nama} (${ambang}). Dengan tren ${rekap.slope > 0 ? "naik" : "stagnan/turun"} ${rekap.slope} poin per TO, proyeksi skor saat UTBK ${rekap.proyeksi} — status ${status.toLowerCase()}.`
    : `Skor TO terakhir ${rekap.terakhir} sudah ${Math.abs(gapSekarang)} poin di atas estimasi ambang ${prodi.nama} (${ambang}). Status ${status.toLowerCase()}: pertahankan ritme belajar dan jaga konsistensi (${rekap.konsistensi}%).`;

  const langkah = butuh
    ? [
        `Prioritaskan subtes ${targetSubtes[0]?.nama} (rata-rata ${targetSubtes[0]?.sekarang} → target ${targetSubtes[0]?.target}) dan ${targetSubtes[1]?.nama}; dua subtes ini menyumbang kenaikan terbesar karena skor IRT paling responsif pada butir yang belum dikuasai.`,
        `Kejar kenaikan ±${Math.round(lajuBulanan)} poin per bulan selama ${estimasiBulan} bulan: 5 hari/minggu × 60 menit drill soal + 1 sesi pembahasan tuntas kesalahan.`,
        `Ikuti TO minimal 2× per bulan untuk kalibrasi; frekuensi TO siswa ini saat ini ${rekap.frekuensiLabel.toLowerCase()} (${rekap.jumlah} kali).`,
        `Analisis error log: catat setiap butir salah, kelompokkan penyebab (konsep, teliti, waktu), dan ulang tipe soal itu 3 hari kemudian (spaced repetition).`,
        `Siapkan pilihan kedua dengan ambang ±${Math.max(0, ambang - 80)} sebagai pengaman, tanpa menurunkan target utama.`,
      ]
    : [
        "Pertahankan volume latihan dan fokus pada kecepatan-akurasi agar skor tidak turun menjelang hari-H.",
        "Latih simulasi penuh dengan timer agar stamina fokus 195 menit terjaga.",
        `Gunakan surplus ${Math.abs(gapSekarang)} poin untuk mempertimbangkan prodi/PTN dengan ambang lebih tinggi bila diminati.`,
      ];

  const motivasi = butuh
    ? `Selisih ${butuh} poin itu setara ±${Math.ceil(butuh / 12)} soal benar tambahan tiap subtes — bukan jarak yang mustahil. Siswa dengan tren ${rekap.slope > 0 ? `naik ${rekap.slope}` : "datar"} poin/TO dan konsistensi ${rekap.konsistensi}% punya modal cukup asal latihan terarah, bukan sekadar banyak.`
    : `Kamu sudah berada di zona aman ${prodi.nama}. Tugas berikutnya bukan mengejar, tapi menjaga: konsistensi adalah pembeda antara skor TO dan skor UTBK sesungguhnya.`;

  const teori = [
    "Penskoran UTBK memakai Item Response Theory (IRT): skor tidak dihitung dari jumlah benar, melainkan dari tingkat kesulitan butir yang berhasil dijawab, sehingga menjawab benar soal sulit bernilai jauh lebih besar.",
    "Skor akhir distandarkan pada skala ±0-1000 dengan rerata nasional sekitar 500 dan simpangan baku ±100; posisi relatif terhadap peserta lain menentukan nilai, bukan persentase benar.",
    `Skor ini setara persentil ±${persentilNasional(rekap.proyeksi)} nasional, sedangkan ambang ${prodi.nama} berada di persentil ±${persentilNasional(ambang)}.`,
    `PTN memeringkat seluruh pendaftar satu prodi lalu memotong tepat pada daya tampung (${prodi.kuotaSnbt} kursi SNBT, rasio keketatan ${rasio}:1), sehingga nilai ambang = skor peserta terakhir yang lolos dan bergeser tiap tahun.`,
    "Karena skor bersifat relatif, strategi paling efisien adalah menaikkan subtes terlemah: kenaikan pada area lemah menggeser posisi peringkat lebih jauh daripada menambah poin di subtes yang sudah kuat.",
  ];

  return {
    rekap,
    ambang,
    gap,
    gapSekarang,
    status,
    tone,
    persentilSiswa: persentilNasional(rekap.proyeksi),
    persentilAmbang: persentilNasional(ambang),
    rasio,
    keterangan,
    targetSubtes,
    langkah,
    motivasi,
    teori,
    estimasiBulan,
  };
}

export function prodiById(id: string) {
  return PRODI_LIST.find((p) => p.id === id);
}

export interface RekomendasiSNBT {
  prodi: JurusanPTN;
  ptn: PTN;
  ambang: number;
  gap: number;
  status: StatusTO;
  tone: "success" | "warning" | "danger" | "info";
  alasan: string;
  adaAlumni: boolean;
  jumlahAlumni: number;
}

export function rekomendasiTargetAman(
  siswaId: string,
  prodiTarget: JurusanPTN,
  limit = 4,
): RekomendasiSNBT[] {
  const rekap = rekapTO(siswaId);
  const targetSkor = rekap.proyeksi;
  const klusterAsal = klusterOf(prodiTarget.nama);

  const candidatePool = PRODI_LIST.filter((p) => {
    if (p.id === prodiTarget.id) return false;
    if (p.ptnId === prodiTarget.ptnId) return true;
    const ptn = ptnById(p.ptnId);
    if (!ptn) return false;
    if (klusterOf(p.nama) === klusterAsal) return true;
    if (
      ["polindra", "unpad", "itb", "ipb", "upi", "uinsgd", "uinsiber", "unsoed", "undip", "uns", "polban"].includes(
        p.ptnId.toLowerCase(),
      )
    ) {
      return true;
    }
    return ptn.provinsi === "Jawa Barat";
  }).slice(0, 80);

  const candidates = candidatePool.map((p) => {
    const ptn = ptnById(p.ptnId)!;
    const ambang = ambangProdi(p);
    const gap = targetSkor - ambang;
    const samaKluster = klusterOf(p.nama) === klusterAsal;
    const isJabar = ptn.provinsi === "Jawa Barat";
    const alumniList = ALUMNI.filter(
      (a) =>
        a.ptn.toLowerCase() === ptn.singkatan.toLowerCase() ||
        a.ptn.toLowerCase() === ptn.nama.toLowerCase() ||
        a.ptn.toLowerCase() === ptn.id.toLowerCase(),
    );
    const adaAlumni = alumniList.length > 0;

    let status: StatusTO = "Perlu Kerja Keras";
    let tone: "success" | "warning" | "danger" | "info" = "danger";
    if (gap >= 60) {
      status = "Sangat Aman";
      tone = "success";
    } else if (gap >= 0) {
      status = "Aman";
      tone = "success";
    } else if (gap >= -60) {
      status = "Berpeluang";
      tone = "info";
    } else if (gap >= -140) {
      status = "Waspada";
      tone = "warning";
    }

    let alasan = "";
    if (gap >= 0) {
      alasan = `Skor proyeksi kamu (${targetSkor}) melampaui ambang prodi ini (${ambang}). Sangat aman sebagai Pilihan 2 SNBT`;
    } else if (gap >= -60) {
      alasan = `Berpeluang kompetitif (selisih hanya ${Math.abs(gap)} poin) dengan kuota SNBT ${p.kuotaSnbt} kursi`;
    } else {
      alasan = `Ambang ${ambang} · Keketatan ${(p.peminat / p.diterima).toFixed(1)}:1`;
    }

    const skorPrioritas =
      (gap >= 0 ? 50 : 20) +
      (samaKluster ? 30 : 0) +
      (isJabar ? 25 : 0) +
      alumniList.length * 6 -
      Math.abs(gap - 20);

    return {
      prodi: p,
      ptn,
      ambang,
      gap,
      status,
      tone,
      alasan,
      adaAlumni,
      jumlahAlumni: alumniList.length,
      skorPrioritas,
    };
  });

  // Diversifikasi kampus
  const perPtn = new Map<string, (typeof candidates)[number]>();
  const sorted = candidates.sort((a, b) => b.skorPrioritas - a.skorPrioritas);
  for (const c of sorted) {
    if (!perPtn.has(c.ptn.id)) {
      perPtn.set(c.ptn.id, c);
    }
  }

  return [...perPtn.values()].slice(0, limit);
}
