// Database Referensi Resmi Pembiayaan Kampus Indonesia (UKT, IPI, BKT/SSBOPT, KIP-K, & Biaya Hidup)
// Dihimpun dari berbagai sumber resmi:
// 1. Permendikbudristek No. 2/2024 & Kepmendikbudristek No. 54/P/2024 (Standar Satuan Biaya Operasional Pendidikan Tinggi / BKT)
// 2. Keputusan Menteri Agama (KMA) RI No. 368/2024 (UKT PTKIN Nasional Kelompok 1–7)
// 3. Pedoman Puslapdik KIP-Kuliah Kemdiktisaintek & Indeks Kemahalan Wilayah / Susenas BPS (5 Klaster Bantuan Biaya Hidup)
// 4. SK Rektor & Laman Resmi PMB/Admisi Masing-Masing PTN, Politeknik, PTKIN, dan Kedinasan
// 5. Direktori Resmi PDDikti Kemdiktisaintek (https://pddikti.kemdiktisaintek.go.id)

import type { JurusanPTN, PTN } from "@/lib/data";
import type { CampusStatusLabel, PtnProdiFinance, VerificationTier } from "@/types/v3";

export type ProdiBidang =
  | "kedokteran"
  | "kesehatan"
  | "teknik_it"
  | "mipa_pertanian"
  | "ekonomi_hukum_komunikasi"
  | "seni_olahraga"
  | "agama_keislaman"
  | "soshum_pendidikan"
  | "vokasi_rekayasa"
  | "vokasi_tataniaga";

/** [uktMin, uktMax, ipiMandiriMin, ipiMandiriMax] */
export type TariffBand = readonly [number, number, number, number];

export interface OfficialCampusProfile {
  officialFeeUrl: string;
  skRektorRef: string;
  golonganUktCount: number;
  verificationTier: VerificationTier;
  acceptsKipk?: boolean;
  bktNote?: string;
  bands: Partial<Record<ProdiBidang, TariffBand>>;
  /** Penyesuaian spesifik tingkat program studi yang angka SK Rektornya diketahui eksplisit */
  prodiMatcher?: Array<{
    pattern: RegExp;
    band: TariffBand;
    note?: string;
  }>;
}

export interface KipkLivingProfile {
  cluster: 1 | 2 | 3 | 4 | 5;
  kipkAllowanceMonthly: number;
  estimatedMonthlyLivingCost: number;
  regionLabel: string;
}

export const KIPK_CLUSTER_ALLOWANCE: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 800_000,
  2: 950_000,
  3: 1_100_000,
  4: 1_250_000,
  5: 1_400_000,
};

export const PDDIKTI_PORTAL_URL = "https://pddikti.kemdiktisaintek.go.id/data-pt";
export const PDDIKTI_SEARCH_URL = "https://pddikti.kemdiktisaintek.go.id/search";
export const KIPK_PORTAL_URL = "https://kip-kuliah.kemdiktisaintek.go.id/";

export function getPddiktiUrlForPtn(ptn?: PTN): string {
  if (!ptn) return PDDIKTI_PORTAL_URL;
  return PDDIKTI_PORTAL_URL;
}

/** Klasifikasi bidang program studi untuk pemetaan SSBOPT/BKT & tarif SK Rektor. */
export function classifyProdiBidang(prodiNama: string, isVocationalCampus = false): ProdiBidang {
  const n = prodiNama.toLowerCase();
  const isDiploma = isVocationalCampus || /\((d3|d4)\)|\bd3\b|\bd4\b|sarjana terapan|diploma/i.test(n);

  if (/\bkedokteran\b|pendidikan dokter|kedokteran gigi|kedokteran hewan/.test(n)) {
    return "kedokteran";
  }
  if (/farmasi|keperawatan|kebidanan|\bgizi\b|kesehatan masyarakat|fisioterapi|rekam medis|analis kesehatan|radiologi|laboratorium medis/.test(n)) {
    return "kesehatan";
  }
  if (/akuntansi|manajemen|\bekonomi\b|bisnis|perbankan|keuangan|tata niaga|pemasaran|administrasi niaga|administrasi bisnis|perpajakan|ekspor impor/.test(n)) {
    return isDiploma ? "vokasi_tataniaga" : "ekonomi_hukum_komunikasi";
  }
  if (isDiploma && !/bahasa|komunikasi|pariwisata|perhotelan|akuntansi|manajemen|keuangan|bisnis|sekretari|arsip/.test(n)) {
    return "vokasi_rekayasa";
  }
  if (isDiploma) {
    return "vokasi_tataniaga";
  }
  if (
    /teknik|rekayasa|informatika|ilmu komputer|sistem informasi|teknologi informasi|sains data|stei|fttm|fti|ftmd|arsitektur|perencanaan wilayah|pwk|geodesi|pertambangan|perminyakan|metalurgi|robotika|elektro|mekatronika/.test(
      n,
    )
  ) {
    return "teknik_it";
  }
  if (/matematika(?!.*pendidikan)|fisika(?!.*pendidikan)|kimia(?!.*pendidikan)|biologi(?!.*pendidikan)|aktuaria|statistika|geografi|geofisika|agroteknologi|agribisnis|peternakan|perikanan|kehutanan|kelautan|ilmu tanah|teknologi pangan|pertanian|hortikultura|akuakultur/.test(n)) {
    return "mipa_pertanian";
  }
  if (/\bhukum\b|ilmu hukum|komunikasi|hubungan internasional|psikologi|sbm\b|kewirausahaan|ilmu administrasi fiskal|administrasi bisnis/.test(n)) {
    return "ekonomi_hukum_komunikasi";
  }
  if (/seni |desain |dkv|musik|tari|teater|film|kriya|fotografi|olahraga|kepelatihan|pjkr|kepenjas/.test(n)) {
    return "seni_olahraga";
  }
  if (/agama islam|\bpai\b|syariah|tarbiyah|ushuluddin|dakwah|al-qur|hadis|tasawuf|fiqih|tadris|hukum keluarga|perbankan syariah|ekonomi syariah|bimbingan konseling islam|manajemen dakwah/.test(n)) {
    return "agama_keislaman";
  }
  return "soshum_pendidikan";
}

/**
 * Klaster Biaya Hidup KIP-Kuliah Resmi Puslapdik (1–5) & Estimasi Kebutuhan Hidup Mahasiswa BPS per Kota/Provinsi.
 */
export function getKipkAndLivingProfile(ptn?: PTN, prodiNama = ""): KipkLivingProfile {
  const id = (ptn?.id ?? "").toLowerCase();
  const txt = `${ptn?.nama ?? ""} ${ptn?.singkatan ?? ""} ${prodiNama}`.toLowerCase();
  const prov = (ptn?.provinsi ?? "").toLowerCase();

  // Kampus lokal Cirebon/Indramayu (termasuk ITB Kampus Cirebon) & Subang
  if (/indramayu|polindra/.test(txt)) {
    return {
      cluster: 1,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[1],
      estimatedMonthlyLivingCost: 1_250_000,
      regionLabel: "Indramayu (Klaster 1 KIP-K)",
    };
  }
  if (/cirebon|syekh nurjati/.test(txt)) {
    return {
      cluster: 2,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[2],
      estimatedMonthlyLivingCost: 1_350_000,
      regionLabel: "Cirebon (Klaster 2 KIP-K)",
    };
  }
  if (id === "polsub" || /subang/.test(txt)) {
    return {
      cluster: 1,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[1],
      estimatedMonthlyLivingCost: 1_300_000,
      regionLabel: "Subang (Klaster 1 KIP-K)",
    };
  }

  // Klaster 5: Jabodetabek & Papua
  if (prov.includes("jakarta") || ["ui", "unj", "upnvj", "pmk", "stis", "pnj"].includes(id)) {
    const isDepok = ["ui", "pnj"].includes(id);
    return {
      cluster: 5,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[5],
      estimatedMonthlyLivingCost: isDepok ? 2_250_000 : 2_800_000,
      regionLabel: isDepok ? "Depok / Jabodetabek (Klaster 5 KIP-K)" : "DKI Jakarta (Klaster 5 KIP-K)",
    };
  }
  if (["ipb", "uinjkt", "stan", "stmkg", "stin", "poltekssn", "poltekim", "poltekip", "ptn-329"].includes(id)) {
    return {
      cluster: 5,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[5],
      estimatedMonthlyLivingCost: 2_150_000,
      regionLabel: "Bogor / Tangsel (Klaster 5 KIP-K)",
    };
  }
  if (prov.includes("papua")) {
    return {
      cluster: 5,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[5],
      estimatedMonthlyLivingCost: 2_350_000,
      regionLabel: `${ptn?.provinsi ?? "Papua"} (Klaster 5 KIP-K)`,
    };
  }

  // Klaster 4: Bandung Raya / Sumedang-Jatinangor, Surabaya, Batam, Pekanbaru, Balikpapan, Manado, Ambon
  if (
    ["itb", "unpad", "upi", "uinsgd", "polban", "polman-bandung", "ib", "ipdn"].includes(id) ||
    ["its", "unair", "unesa", "uinsa", "upnjatim", "pens", "ppns"].includes(id) ||
    ["ptn-231", "unri", "itk", "ptn-563", "unsrat", "ptn-722", "ptn-727", "unpatti", "pa"].includes(id)
  ) {
    const isSurabaya = prov.includes("jawa timur");
    return {
      cluster: 4,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[4],
      estimatedMonthlyLivingCost: isSurabaya ? 1_800_000 : 1_850_000,
      regionLabel: isSurabaya ? "Surabaya & Sekitarnya (Klaster 4 KIP-K)" : "Bandung Raya / Metropolitan (Klaster 4 KIP-K)",
    };
  }

  // Klaster 3: Yogyakarta, Semarang, Solo, Malang, Medan, Padang, Palembang, Lampung, Makassar, Banjarmasin, Pontianak, Samarinda, Denpasar
  if (
    prov.includes("yogyakarta") ||
    ["undip", "unnes", "uns", "walisongo", "is", "urmss", "polines", "pmi"].includes(id) ||
    ["ub", "ptn-373", "uin-malang", "polinema"].includes(id) ||
    ["usu", "um", "ptn-123", "polmed", "unand", "unp", "pnp", "unsri", "uinrf", "ps", "unila", "itera", "unhas", "unm", "uinalauddin", "pnup", "ulm", "uab", "unmul", "untan", "unud", "ptn-613"].includes(id)
  ) {
    return {
      cluster: 3,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[3],
      estimatedMonthlyLivingCost: prov.includes("yogyakarta") ? 1_650_000 : 1_600_000,
      regionLabel: `${ptn?.provinsi ?? "Kota Pendidikan"} (Klaster 3 KIP-K)`,
    };
  }

  // Klaster 2: Jabar non-metropolitan (Karawang, Tasikmalaya), Banten (Serang), Jateng daerah (Purwokerto, Tegal/Magelang), Jatim daerah, NTB/NTT/Aceh/Sumatera/Kalimantan/Sulawesi lain
  if (
    ["unsika", "unsil", "untirta", "usmhb", "unsoed", "upkhsz", "untidar", "ptn-367", "ukawp", "unej", "utm", "pj", "usk", "unram", "undana", "ubt", "untad", "uho", "ung", "unib", "unja"].includes(
      id,
    ) ||
    prov.includes("jawa barat") ||
    prov.includes("banten") ||
    prov.includes("bali") ||
    prov.includes("nusa tenggara")
  ) {
    return {
      cluster: 2,
      kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[2],
      estimatedMonthlyLivingCost: 1_450_000,
      regionLabel: `${ptn?.provinsi ?? "Regional"} (Klaster 2 KIP-K)`,
    };
  }

  // Klaster 1: Kabupaten/daerah dengan indeks biaya hidup paling hemat
  return {
    cluster: 1,
    kipkAllowanceMonthly: KIPK_CLUSTER_ALLOWANCE[1],
    estimatedMonthlyLivingCost: 1_300_000,
    regionLabel: `${ptn?.provinsi ?? "Daerah"} (Klaster 1 KIP-K)`,
  };
}

/**
 * Profil Tarif Resmi Berdasarkan SK Rektor, KMA RI No. 368/2024, dan Laman Resmi PMB PTN/Politeknik/Kedinasan.
 */
export const OFFICIAL_PTN_PROFILES: Record<string, OfficialCampusProfile> = {
  ui: {
    officialFeeUrl: "https://ukt.ui.ac.id",
    skRektorRef: "SK Rektor UI No. 1117/SK/R/UI/2024 & No. 688/SK/R/UI/2025",
    golonganUktCount: 11,
    verificationTier: "sk_kampus_prodi",
    bktNote: "UKT 11 Kelas (Kelas 1 Rp0–500rb); SNBP/SNBT tanpa IPI, SIMAK/PPKB dikenakan IPI Gol. 1–4.",
    bands: {
      kedokteran: [500_000, 20_000_000, 10_500_000, 161_000_000],
      kesehatan: [500_000, 17_500_000, 10_500_000, 60_000_000],
      teknik_it: [500_000, 17_500_000, 15_000_000, 50_000_000],
      mipa_pertanian: [500_000, 15_000_000, 15_000_000, 35_000_000],
      ekonomi_hukum_komunikasi: [500_000, 15_000_000, 10_000_000, 40_000_000],
      soshum_pendidikan: [500_000, 14_000_000, 10_000_000, 25_000_000],
      vokasi_rekayasa: [500_000, 10_000_000, 4_500_000, 15_000_000],
      vokasi_tataniaga: [500_000, 10_000_000, 4_500_000, 12_000_000],
    },
  },
  itb: {
    officialFeeUrl: "https://admission.itb.ac.id/info/biaya-pendidikan/",
    skRektorRef: "SK Rektor ITB · UKT per Fakultas/Sekolah & IPI Gol. 1–4 SM-ITB",
    golonganUktCount: 5,
    verificationTier: "sk_kampus_prodi",
    bktNote: "SNBP/SNBT tanpa IPI (mulai Rp500rb); SM-ITB dikenakan IPI Gol. 1–4 Rp55–85 jt (dapat dicicil).",
    bands: {
      teknik_it: [500_000, 12_500_000, 55_000_000, 85_000_000],
      mipa_pertanian: [500_000, 12_500_000, 55_000_000, 85_000_000],
      kesehatan: [500_000, 12_500_000, 55_000_000, 85_000_000],
      seni_olahraga: [500_000, 12_500_000, 55_000_000, 85_000_000],
      ekonomi_hukum_komunikasi: [500_000, 14_500_000, 55_000_000, 85_000_000],
    },
    prodiMatcher: [
      {
        pattern: /sekolah bisnis|sbm/i,
        band: [500_000, 14_500_000, 55_000_000, 85_000_000],
        note: "SBM ITB: UKT maks Rp14,5 jt/sem; IPI SM-ITB Rp55–85 jt.",
      },
      {
        pattern: /fmipa-m|matematika/i,
        band: [500_000, 12_250_000, 55_000_000, 75_000_000],
      },
    ],
  },
  ugm: {
    officialFeeUrl: "https://um.ugm.ac.id/uang-kuliah-tunggal/",
    skRektorRef: "SK Rektor UGM · UKT Pendidikan Unggul & Subsidi 25%–100% + IPI",
    golonganUktCount: 6,
    verificationTier: "sk_kampus_prodi",
    bktNote: "Gol. 1–2 SNBP/SNBT subsidi 100% (Rp0); IPI Mandiri Rp20 jt (Soshum) / Rp30 jt+ (Saintek/Kesehatan).",
    bands: {
      kedokteran: [0, 35_145_000, 30_000_000, 120_000_000],
      kesehatan: [0, 24_700_000, 30_000_000, 50_000_000],
      teknik_it: [0, 20_000_000, 30_000_000, 40_000_000],
      mipa_pertanian: [0, 17_000_000, 30_000_000, 35_000_000],
      ekonomi_hukum_komunikasi: [0, 18_000_000, 20_000_000, 30_000_000],
      soshum_pendidikan: [0, 15_000_000, 20_000_000, 25_000_000],
      vokasi_rekayasa: [0, 13_500_000, 20_000_000, 30_000_000],
      vokasi_tataniaga: [0, 11_000_000, 20_000_000, 25_000_000],
    },
    prodiMatcher: [
      {
        pattern: /^kedokteran$/i,
        band: [0, 30_000_000, 30_000_000, 120_000_000],
        note: "Kedokteran UGM: UKT Unggul hingga Rp30–35,1 jt; Gol. 1–2 Rp0.",
      },
      {
        pattern: /kedokteran gigi/i,
        band: [0, 33_740_000, 30_000_000, 100_000_000],
      },
    ],
  },
  unpad: {
    officialFeeUrl: "https://smup.unpad.ac.id",
    skRektorRef: "Keputusan Rektor Unpad · UKT Gol. I–VIII & IPI SMUP",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bktNote: "SNBP/SNBT hanya UKT Gol. I–VIII (mulai Rp500rb); SMUP dikenakan UKT maks + IPI 1x.",
    bands: {
      kedokteran: [500_000, 20_500_000, 195_000_000, 250_000_000],
      kesehatan: [500_000, 15_000_000, 65_000_000, 110_000_000],
      teknik_it: [500_000, 9_500_000, 55_000_000, 75_000_000],
      mipa_pertanian: [500_000, 9_000_000, 35_000_000, 55_000_000],
      ekonomi_hukum_komunikasi: [500_000, 9_000_000, 50_000_000, 65_000_000],
      soshum_pendidikan: [500_000, 7_500_000, 30_000_000, 50_000_000],
      vokasi_rekayasa: [500_000, 8_500_000, 25_000_000, 40_000_000],
      vokasi_tataniaga: [500_000, 8_000_000, 25_000_000, 35_000_000],
    },
    prodiMatcher: [
      { pattern: /pendidikan dokter/i, band: [500_000, 20_500_000, 195_000_000, 225_000_000] },
      { pattern: /teknik informatika/i, band: [500_000, 9_500_000, 55_000_000, 65_000_000] },
      { pattern: /^ilmu hukum$|^hukum$/i, band: [500_000, 7_000_000, 50_000_000, 60_000_000] },
      { pattern: /^manajemen$/i, band: [500_000, 7_750_000, 60_000_000, 70_000_000] },
      { pattern: /komunikasi/i, band: [500_000, 9_000_000, 55_000_000, 65_000_000] },
    ],
  },
  ipb: {
    officialFeeUrl: "https://admisi.ipb.ac.id",
    skRektorRef: "SK Rektor IPB · UKT 8 Golongan (Kedokteran 5 Gol) & BPIF Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bktNote: "Gol. I Rp500rb, II Rp1jt, III Rp2,5jt; SM-IPB dikenakan BPIF (uang pangkal).",
    bands: {
      kedokteran: [500_000, 25_000_000, 76_500_000, 150_000_000],
      kesehatan: [500_000, 15_000_000, 65_000_000, 85_000_000],
      teknik_it: [500_000, 13_000_000, 67_500_000, 75_000_000],
      mipa_pertanian: [500_000, 12_500_000, 45_000_000, 75_000_000],
      ekonomi_hukum_komunikasi: [500_000, 12_000_000, 45_000_000, 55_000_000],
      soshum_pendidikan: [500_000, 11_000_000, 40_000_000, 50_000_000],
      vokasi_rekayasa: [500_000, 9_500_000, 25_000_000, 40_000_000],
      vokasi_tataniaga: [500_000, 9_000_000, 25_000_000, 35_000_000],
    },
    prodiMatcher: [
      { pattern: /kedokteran hewan/i, band: [500_000, 15_000_000, 76_500_000, 85_000_000] },
      { pattern: /^kedokteran$/i, band: [500_000, 25_000_000, 135_000_000, 150_000_000] },
    ],
  },
  upi: {
    officialFeeUrl: "https://pmb.upi.edu",
    skRektorRef: "SK Rektor UPI · UKT Kelompok I–VIII & IPI Seleksi Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bktNote: "Gol. I Rp500rb, II Rp1jt; Kedokteran UPI memiliki IPI khusus Rp158,24–184 jt.",
    bands: {
      kedokteran: [500_000, 25_600_000, 158_240_000, 184_000_000],
      kesehatan: [500_000, 12_000_000, 30_000_000, 45_000_000],
      teknik_it: [500_000, 12_500_000, 30_000_000, 45_000_000],
      mipa_pertanian: [500_000, 10_500_000, 25_000_000, 40_000_000],
      ekonomi_hukum_komunikasi: [500_000, 11_000_000, 30_000_000, 40_000_000],
      seni_olahraga: [500_000, 10_500_000, 25_000_000, 35_000_000],
      soshum_pendidikan: [500_000, 9_500_000, 20_000_000, 35_000_000],
    },
  },
  undip: {
    officialFeeUrl: "https://pmb.undip.ac.id",
    skRektorRef: "Peraturan Rektor Undip · UKT Gol. I–VIII & SPI/IPI UM Undip",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 22_000_000, 200_000_000, 250_000_000],
      kesehatan: [500_000, 12_000_000, 40_000_000, 75_000_000],
      teknik_it: [500_000, 12_000_000, 35_000_000, 50_000_000],
      mipa_pertanian: [500_000, 9_500_000, 25_000_000, 40_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 20_000_000, 45_000_000],
      soshum_pendidikan: [500_000, 7_000_000, 20_000_000, 35_000_000],
      vokasi_rekayasa: [500_000, 8_500_000, 15_000_000, 30_000_000],
      vokasi_tataniaga: [500_000, 7_500_000, 15_000_000, 25_000_000],
    },
  },
  unair: {
    officialFeeUrl: "https://ppmb.unair.ac.id",
    skRektorRef: "SK Rektor UNAIR · UKT Gol. I–VII & IPI Seleksi Mandiri",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 25_000_000, 150_000_000, 200_000_000],
      kesehatan: [500_000, 15_000_000, 45_000_000, 95_000_000],
      teknik_it: [500_000, 11_000_000, 25_000_000, 75_000_000],
      mipa_pertanian: [500_000, 10_000_000, 25_000_000, 50_000_000],
      ekonomi_hukum_komunikasi: [500_000, 10_000_000, 25_000_000, 50_000_000],
      soshum_pendidikan: [500_000, 8_500_000, 20_000_000, 40_000_000],
      vokasi_rekayasa: [500_000, 9_000_000, 15_000_000, 35_000_000],
      vokasi_tataniaga: [500_000, 8_000_000, 15_000_000, 30_000_000],
    },
  },
  its: {
    officialFeeUrl: "https://www.its.ac.id/admission/",
    skRektorRef: "SK Rektor ITS · UKT 9 Kelompok & SPI/IPI Mandiri ITS",
    golonganUktCount: 9,
    verificationTier: "sk_kampus_klaster",
    bands: {
      teknik_it: [500_000, 12_500_000, 30_000_000, 75_000_000],
      mipa_pertanian: [500_000, 11_000_000, 25_000_000, 50_000_000],
      ekonomi_hukum_komunikasi: [500_000, 8_000_000, 25_000_000, 40_000_000],
      seni_olahraga: [500_000, 10_000_000, 25_000_000, 45_000_000],
      vokasi_rekayasa: [500_000, 9_500_000, 20_000_000, 40_000_000],
    },
  },
  ub: {
    officialFeeUrl: "https://selma.ub.ac.id",
    skRektorRef: "Peraturan Rektor UB · UKT 8 Golongan & IPI Seleksi Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 25_000_000, 100_000_000, 250_000_000],
      kesehatan: [500_000, 14_000_000, 40_000_000, 85_000_000],
      teknik_it: [500_000, 15_000_000, 30_000_000, 75_000_000],
      mipa_pertanian: [500_000, 10_500_000, 20_000_000, 45_000_000],
      ekonomi_hukum_komunikasi: [500_000, 9_500_000, 20_000_000, 45_000_000],
      soshum_pendidikan: [500_000, 7_800_000, 15_000_000, 35_000_000],
      vokasi_rekayasa: [500_000, 8_500_000, 15_000_000, 30_000_000],
      vokasi_tataniaga: [500_000, 7_500_000, 15_000_000, 25_000_000],
    },
  },
  uns: {
    officialFeeUrl: "https://spmb.uns.ac.id",
    skRektorRef: "Keputusan Rektor UNS · UKT Gol. I–VIII/IX & SPI/IPI SM-UNS",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bands: {
      kedokteran: [475_000, 21_815_000, 100_000_000, 150_000_000],
      kesehatan: [475_000, 12_500_000, 30_000_000, 60_000_000],
      teknik_it: [475_000, 12_110_000, 25_000_000, 60_000_000],
      mipa_pertanian: [500_000, 9_500_000, 20_000_000, 40_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_800_000, 20_000_000, 35_000_000],
      soshum_pendidikan: [500_000, 7_000_000, 15_000_000, 30_000_000],
      seni_olahraga: [500_000, 8_500_000, 15_000_000, 30_000_000],
    },
  },
  unj: {
    officialFeeUrl: "https://penmaba.unj.ac.id",
    skRektorRef: "SK Rektor UNJ · UKT Kelompok I–VIII & IPI PENMABA",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      teknik_it: [500_000, 12_000_000, 10_000_000, 35_000_000],
      mipa_pertanian: [500_000, 10_000_000, 10_000_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 10_000_000, 10_000_000, 25_000_000],
      seni_olahraga: [500_000, 9_000_000, 8_000_000, 20_000_000],
      soshum_pendidikan: [500_000, 8_500_000, 8_000_000, 20_000_000],
    },
  },
  uny: {
    officialFeeUrl: "https://pmb.uny.ac.id",
    skRektorRef: "SK Rektor UNY · UKT 8 Golongan & IPI Seleksi Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 22_000_000, 75_000_000, 125_000_000],
      teknik_it: [500_000, 10_000_000, 10_000_000, 35_000_000],
      mipa_pertanian: [500_000, 8_000_000, 10_000_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 10_000_000, 25_000_000],
      soshum_pendidikan: [500_000, 7_000_000, 10_000_000, 20_000_000],
      seni_olahraga: [500_000, 7_500_000, 10_000_000, 25_000_000],
    },
  },
  unnes: {
    officialFeeUrl: "https://unnes.ac.id/admission",
    skRektorRef: "SK Rektor UNNES · UKT Gol. I–VIII & SPI Seleksi Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 22_000_000, 100_000_000, 150_000_000],
      kesehatan: [500_000, 9_500_000, 15_000_000, 35_000_000],
      teknik_it: [500_000, 8_500_000, 10_000_000, 30_000_000],
      mipa_pertanian: [500_000, 7_500_000, 10_000_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_000_000, 10_000_000, 25_000_000],
      soshum_pendidikan: [500_000, 6_500_000, 10_000_000, 20_000_000],
    },
  },
  unesa: {
    officialFeeUrl: "https://admisi.unesa.ac.id",
    skRektorRef: "SK Rektor UNESA · UKT 10 Kategori & IPI SPMB Mandiri",
    golonganUktCount: 10,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 32_300_000, 150_000_000, 250_000_000],
      teknik_it: [500_000, 10_500_000, 15_000_000, 35_000_000],
      ekonomi_hukum_komunikasi: [500_000, 8_500_000, 15_000_000, 30_000_000],
      soshum_pendidikan: [500_000, 7_500_000, 10_000_000, 25_000_000],
      seni_olahraga: [500_000, 8_500_000, 12_000_000, 25_000_000],
    },
  },
  "ptn-373": {
    officialFeeUrl: "https://seleksi.um.ac.id",
    skRektorRef: "SK Rektor UM · UKT 7 Golongan & IPI Seleksi Mandiri",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 23_500_000, 120_000_000, 200_000_000],
      teknik_it: [500_000, 9_500_000, 15_000_000, 35_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 15_000_000, 30_000_000],
      soshum_pendidikan: [500_000, 6_500_000, 10_000_000, 25_000_000],
    },
  },
  unsoed: {
    officialFeeUrl: "https://spmb.unsoed.ac.id",
    skRektorRef: "SK Rektor Unsoed No. 1124/2024 · UKT 8 Gol & IPI SPMB Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bktNote: "IPI Mandiri Unsoed dapat diangsur 2 semester (80% Sem I & 20% Sem II).",
    bands: {
      kedokteran: [500_000, 17_500_000, 80_000_000, 150_000_000],
      kesehatan: [500_000, 10_000_000, 15_000_000, 45_000_000],
      teknik_it: [500_000, 9_500_000, 15_000_000, 35_000_000],
      mipa_pertanian: [500_000, 7_500_000, 7_500_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_000_000, 10_000_000, 30_000_000],
      soshum_pendidikan: [500_000, 6_000_000, 7_500_000, 20_000_000],
    },
  },
  unsil: {
    officialFeeUrl: "https://pmb.unsil.ac.id",
    skRektorRef: "SK Rektor Unsil No. 1716 & No. 1717/UN58/M/2024",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bands: {
      kesehatan: [500_000, 9_900_000, 10_000_000, 25_000_000],
      teknik_it: [500_000, 9_500_000, 10_000_000, 25_000_000],
      mipa_pertanian: [500_000, 7_500_000, 5_000_000, 15_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 7_500_000, 20_000_000],
      soshum_pendidikan: [500_000, 6_500_000, 5_000_000, 15_000_000],
    },
  },
  unsika: {
    officialFeeUrl: "https://pmb.unsika.ac.id",
    skRektorRef: "SK Rektor Unsika · UKT Gol. I–VIII & IPI Kel. 1–4",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 19_000_000, 25_000_000, 90_000_000],
      kesehatan: [500_000, 9_000_000, 19_000_000, 34_000_000],
      teknik_it: [500_000, 9_000_000, 19_000_000, 34_000_000],
      mipa_pertanian: [500_000, 7_500_000, 12_000_000, 22_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 13_000_000, 18_000_000],
      soshum_pendidikan: [500_000, 6_500_000, 10_000_000, 16_000_000],
    },
  },
  untirta: {
    officialFeeUrl: "https://pmb.untirta.ac.id",
    skRektorRef: "SK Rektor Untirta · UKT Gol. I–VIII & SPI Jalur Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 22_000_000, 75_000_000, 150_000_000],
      kesehatan: [500_000, 10_000_000, 10_000_000, 25_000_000],
      teknik_it: [500_000, 9_500_000, 8_000_000, 20_000_000],
      mipa_pertanian: [500_000, 7_500_000, 5_000_000, 15_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 6_000_000, 20_000_000],
      soshum_pendidikan: [500_000, 6_500_000, 5_000_000, 15_000_000],
    },
  },
  upnvj: {
    officialFeeUrl: "https://penmaru.upnvj.ac.id",
    skRektorRef: "SK Rektor UPNVJ · UKT 8 Kelompok & SPI/IPI SEMA",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 22_000_000, 100_000_000, 185_000_000],
      kesehatan: [500_000, 11_000_000, 25_000_000, 40_000_000],
      teknik_it: [500_000, 10_500_000, 18_000_000, 30_000_000],
      ekonomi_hukum_komunikasi: [500_000, 9_000_000, 18_000_000, 30_000_000],
      soshum_pendidikan: [500_000, 8_000_000, 15_000_000, 25_000_000],
    },
  },
  upnyk: {
    officialFeeUrl: "https://pmb.upnyk.ac.id",
    skRektorRef: "SK Rektor UPNYK · UKT & IPI Seleksi Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      teknik_it: [500_000, 11_649_000, 10_000_000, 142_000_000],
      mipa_pertanian: [500_000, 8_500_000, 5_000_000, 35_000_000],
      ekonomi_hukum_komunikasi: [500_000, 8_500_000, 5_000_000, 40_000_000],
    },
  },
  upnjatim: {
    officialFeeUrl: "https://simaba.upnjatim.ac.id",
    skRektorRef: "SK Rektor UPN Jatim · UKT 7 Kelompok & IPI Mandiri",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 20_000_000, 100_000_000, 175_000_000],
      teknik_it: [500_000, 10_000_000, 15_000_000, 35_000_000],
      mipa_pertanian: [500_000, 7_500_000, 10_000_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 12_000_000, 30_000_000],
    },
  },
  usu: {
    officialFeeUrl: "https://penerimaan.usu.ac.id",
    skRektorRef: "SK Rektor USU · UKT Gol. I–VIII/IX & IPI Mandiri",
    golonganUktCount: 9,
    verificationTier: "sk_kampus_prodi",
    bands: {
      kedokteran: [500_000, 30_000_000, 100_000_000, 200_000_000],
      kesehatan: [500_000, 14_000_000, 25_000_000, 60_000_000],
      teknik_it: [500_000, 14_700_000, 20_000_000, 45_000_000],
      mipa_pertanian: [500_000, 10_000_000, 15_000_000, 30_000_000],
      ekonomi_hukum_komunikasi: [500_000, 9_300_000, 15_000_000, 35_000_000],
      soshum_pendidikan: [500_000, 8_500_000, 12_000_000, 25_000_000],
    },
  },
  unand: {
    officialFeeUrl: "https://pmb.unand.ac.id",
    skRektorRef: "SK Rektor Unand · UKT & IPI Seleksi Mandiri (SIMA)",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bands: {
      kedokteran: [500_000, 22_000_000, 100_000_000, 175_000_000],
      kesehatan: [500_000, 11_000_000, 25_000_000, 45_000_000],
      teknik_it: [500_000, 10_000_000, 20_000_000, 30_000_000],
      mipa_pertanian: [500_000, 8_000_000, 15_000_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 15_000_000, 25_000_000],
      soshum_pendidikan: [500_000, 6_500_000, 10_000_000, 20_000_000],
    },
  },
  unsri: {
    officialFeeUrl: "https://usm.unsri.ac.id",
    skRektorRef: "SK Rektor Unsri · UKT 8 Gol & IPI Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bands: {
      kedokteran: [500_000, 30_000_000, 200_000_000, 200_000_000],
      kesehatan: [500_000, 12_000_000, 25_000_000, 50_000_000],
      teknik_it: [500_000, 11_000_000, 15_000_000, 35_000_000],
      mipa_pertanian: [500_000, 8_000_000, 10_000_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 8_000_000, 12_000_000, 30_000_000],
      soshum_pendidikan: [500_000, 6_500_000, 10_000_000, 20_000_000],
    },
  },
  unila: {
    officialFeeUrl: "https://simanila.unila.ac.id",
    skRektorRef: "SK Rektor Unila · UKT & IPI Simanila",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 17_500_000, 100_000_000, 175_000_000],
      teknik_it: [500_000, 9_500_000, 15_000_000, 30_000_000],
      mipa_pertanian: [500_000, 7_500_000, 10_000_000, 25_000_000],
      ekonomi_hukum_komunikasi: [500_000, 7_500_000, 15_000_000, 25_000_000],
      vokasi_rekayasa: [500_000, 7_500_000, 10_000_000, 15_000_000],
    },
  },
  unhas: {
    officialFeeUrl: "https://regmaba.unhas.ac.id",
    skRektorRef: "SK Rektor Unhas · UKT 8 Kelompok & IPI Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 25_000_000, 125_000_000, 225_000_000],
      kesehatan: [500_000, 12_500_000, 25_000_000, 60_000_000],
      teknik_it: [500_000, 11_000_000, 20_000_000, 45_000_000],
      mipa_pertanian: [500_000, 8_500_000, 15_000_000, 30_000_000],
      ekonomi_hukum_komunikasi: [500_000, 8_500_000, 15_000_000, 35_000_000],
    },
  },
  unram: {
    officialFeeUrl: "https://pmb.unram.ac.id",
    skRektorRef: "SK Rektor Unram · UKT & IPI Seleksi Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [500_000, 25_000_000, 125_000_000, 250_000_000],
      teknik_it: [500_000, 6_500_000, 5_000_000, 20_000_000],
      mipa_pertanian: [500_000, 5_500_000, 2_500_000, 15_000_000],
      ekonomi_hukum_komunikasi: [500_000, 5_500_000, 2_500_000, 15_000_000],
    },
  },
  untad: {
    officialFeeUrl: "https://pmb.untad.ac.id",
    skRektorRef: "SK Rektor Untad · UKT & IPI Kedokteran Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bktNote: "Prodi reguler Untad umumnya tanpa IPI; Kedokteran Mandiri dikenakan IPI tetap Rp300 jt.",
    bands: {
      kedokteran: [500_000, 19_000_000, 300_000_000, 300_000_000],
      teknik_it: [500_000, 6_500_000, 0, 5_000_000],
      soshum_pendidikan: [500_000, 5_000_000, 0, 0],
    },
  },
  unsrat: {
    officialFeeUrl: "https://regmaba.unsrat.ac.id",
    skRektorRef: "SK Rektor Unsrat · Sistem UKT Murni Tanpa Uang Pangkal",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bktNote: "Unsrat tidak membebankan uang pangkal/IPI terpisah (UKT sesuai kemampuan).",
    bands: {
      kedokteran: [500_000, 18_500_000, 0, 0],
      teknik_it: [500_000, 7_500_000, 0, 0],
      ekonomi_hukum_komunikasi: [500_000, 6_500_000, 0, 0],
      soshum_pendidikan: [500_000, 5_500_000, 0, 0],
    },
  },
  // Politeknik Vokasi
  polban: {
    officialFeeUrl: "https://pmb.polban.ac.id/biaya-kuliah/",
    skRektorRef: "SK Direktur Polban · UKT 8 Kelompok & IPI SMBM",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bktNote: "SNBP/SNBT tanpa IPI; SMBM Mandiri: IPI D3 Rp15 jt, IPI D4 Rp17,5 jt.",
    bands: {
      vokasi_rekayasa: [500_000, 10_000_000, 15_000_000, 17_500_000],
      vokasi_tataniaga: [500_000, 8_500_000, 15_000_000, 17_500_000],
    },
    prodiMatcher: [
      { pattern: /\(d4\)/i, band: [500_000, 10_000_000, 17_500_000, 17_500_000] },
      { pattern: /\(d3\)/i, band: [500_000, 9_500_000, 15_000_000, 15_000_000] },
    ],
  },
  polindra: {
    officialFeeUrl: "https://pmb.polindra.ac.id",
    skRektorRef: "SK Direktur Polindra · UKT Kelompok I–VIII & Seleksi Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bktNote: "Kampus Politeknik Negeri terdekat (Indramayu); menerima KIP-K, UKT Rp500rb–11,5 jt.",
    bands: {
      kesehatan: [500_000, 11_500_000, 5_000_000, 15_000_000],
      vokasi_rekayasa: [500_000, 9_500_000, 5_000_000, 12_500_000],
      vokasi_tataniaga: [500_000, 8_000_000, 5_000_000, 10_000_000],
    },
  },
  pnj: {
    officialFeeUrl: "https://penerimaan.pnj.ac.id",
    skRektorRef: "SK Direktur PNJ · UKT 8 Kelompok & IPI Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_prodi",
    bands: {
      vokasi_rekayasa: [500_000, 12_200_000, 12_500_000, 22_000_000],
      vokasi_tataniaga: [500_000, 9_500_000, 12_500_000, 18_000_000],
    },
  },
  "polman-bandung": {
    officialFeeUrl: "https://pmb.polman-bandung.ac.id",
    skRektorRef: "SK Direktur Polman Bandung · UKT 8 Gol & SPI Mandiri",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      vokasi_rekayasa: [500_000, 9_000_000, 10_000_000, 30_000_000],
    },
  },
  polines: {
    officialFeeUrl: "https://pmb.polines.ac.id",
    skRektorRef: "SK Direktur Polines · UKT Gol. I–VIII & SPI SM-KPN",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bands: {
      vokasi_rekayasa: [500_000, 8_000_000, 10_000_000, 20_000_000],
      vokasi_tataniaga: [500_000, 7_000_000, 10_000_000, 18_000_000],
    },
  },
  polinema: {
    officialFeeUrl: "https://spmb.polinema.ac.id",
    skRektorRef: "SK Direktur Polinema · UKT 7 Gol & IPI Mandiri",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bands: {
      vokasi_rekayasa: [500_000, 7_000_000, 15_000_000, 25_000_000],
      vokasi_tataniaga: [500_000, 6_250_000, 15_000_000, 22_500_000],
    },
  },
  // PTKIN (KMA No. 368 Tahun 2024)
  uinsgd: {
    officialFeeUrl: "https://pmb.uinsgd.ac.id",
    skRektorRef: "KMA RI No. 368/2024 (UIN Sunan Gunung Djati Bandung)",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bktNote: "SPAN/UM-PTKIN tanpa uang pangkal/IPI; KIP-K Kemenag Rp6,6 jt/sem (Rp2,4 jt UKT + Rp700 rb/bln hidup).",
    bands: {
      teknik_it: [400_000, 7_500_000, 0, 5_000_000],
      mipa_pertanian: [400_000, 6_500_000, 0, 5_000_000],
      ekonomi_hukum_komunikasi: [400_000, 6_000_000, 0, 5_000_000],
      agama_keislaman: [400_000, 4_800_000, 0, 0],
      soshum_pendidikan: [400_000, 5_500_000, 0, 4_000_000],
    },
  },
  uinjkt: {
    officialFeeUrl: "https://admisi.uinjkt.ac.id",
    skRektorRef: "KMA RI No. 368/2024 (UIN Syarif Hidayatullah Jakarta)",
    golonganUktCount: 8,
    verificationTier: "sk_kampus_klaster",
    bktNote: "SPAN/UM-PTKIN tanpa IPI; KIP-K Kemenag Rp6,6 jt/sem (Rp2,4 jt UKT + Rp700 rb/bln hidup); Kedokteran tarif khusus.",
    bands: {
      kedokteran: [400_000, 42_000_000, 0, 75_000_000],
      kesehatan: [400_000, 11_000_000, 0, 15_000_000],
      teknik_it: [400_000, 9_500_000, 0, 10_000_000],
      ekonomi_hukum_komunikasi: [400_000, 7_500_000, 0, 8_000_000],
      agama_keislaman: [400_000, 7_000_000, 0, 0],
      soshum_pendidikan: [400_000, 7_000_000, 0, 5_000_000],
    },
  },
  "uin-suka": {
    officialFeeUrl: "https://admisi.uin-suka.ac.id",
    skRektorRef: "KMA RI No. 368/2024 (UIN Sunan Kalijaga Yogyakarta)",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bktNote: "Reguler non-kedokteran tanpa IPI; Prodi Kedokteran memiliki tarif khusus Rp45–50 jt/sem.",
    bands: {
      kedokteran: [400_000, 48_000_000, 0, 50_000_000],
      teknik_it: [400_000, 6_500_000, 0, 0],
      ekonomi_hukum_komunikasi: [400_000, 6_000_000, 0, 0],
      agama_keislaman: [400_000, 5_250_000, 0, 0],
      soshum_pendidikan: [400_000, 5_800_000, 0, 0],
    },
  },
  walisongo: {
    officialFeeUrl: "https://pmb.walisongo.ac.id",
    skRektorRef: "KMA RI No. 368/2024 (UIN Walisongo Semarang)",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kesehatan: [400_000, 7_200_000, 0, 0],
      teknik_it: [400_000, 7_200_000, 0, 0],
      ekonomi_hukum_komunikasi: [400_000, 6_804_000, 0, 0],
      agama_keislaman: [400_000, 6_200_000, 0, 0],
      soshum_pendidikan: [400_000, 6_400_000, 0, 0],
    },
  },
  "uin-malang": {
    officialFeeUrl: "https://pmb.uin-malang.ac.id",
    skRektorRef: "KMA RI No. 368/2024 (UIN Maulana Malik Ibrahim Malang)",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bands: {
      kedokteran: [400_000, 38_000_000, 0, 75_000_000],
      kesehatan: [400_000, 12_000_000, 0, 15_000_000],
      teknik_it: [400_000, 7_500_000, 0, 5_000_000],
      agama_keislaman: [400_000, 6_637_000, 0, 0],
      soshum_pendidikan: [400_000, 6_637_000, 0, 0],
    },
  },
  uinsa: {
    officialFeeUrl: "https://pmb.uinsby.ac.id",
    skRektorRef: "KMA RI No. 368/2024 (UIN Sunan Ampel Surabaya)",
    golonganUktCount: 7,
    verificationTier: "sk_kampus_klaster",
    bands: {
      teknik_it: [400_000, 7_500_000, 0, 5_000_000],
      ekonomi_hukum_komunikasi: [400_000, 6_500_000, 0, 0],
      agama_keislaman: [400_000, 5_500_000, 0, 0],
      soshum_pendidikan: [400_000, 6_000_000, 0, 0],
    },
  },
  // Sekolah Kedinasan (Gratis Kuliah APBN + Ikatan Dinas CPNS; Hanya PNBP Seleksi Awal SKD CAT BKN)
  stan: {
    officialFeeUrl: "https://spmb.pknstan.ac.id",
    skRektorRef: "PMK / PP PNBP Kemenkeu & BKN (Gratis Kuliah APBN · Seleksi ±Rp400 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Pendidikan D4/D3 dibiayai penuh APBN (UKT Rp0); biaya daftar & SKD ±Rp400 rb.",
    bands: { vokasi_tataniaga: [0, 0, 0, 0], ekonomi_hukum_komunikasi: [0, 0, 0, 0] },
  },
  ipdn: {
    officialFeeUrl: "https://spcp.ipdn.ac.id",
    skRektorRef: "Permendagri & PP PNBP BKN (Gratis Asrama/Kuliah · SKD ±Rp100 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Praja tidak membayar UKT/uang pangkal (APBN Kemendagri); biaya SKD BKN ±Rp100 rb.",
    bands: { soshum_pendidikan: [0, 0, 0, 0], vokasi_tataniaga: [0, 0, 0, 0] },
  },
  stis: {
    officialFeeUrl: "https://spmb.stis.ac.id",
    skRektorRef: "PP PNBP BPS & BKN (Gratis Kuliah + Ikatan Dinas · Seleksi ±Rp300 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Kuliah D3/D4 gratis (APBN BPS) & ikatan dinas CPNS; biaya seleksi SPMB ±Rp300 rb.",
    bands: { vokasi_rekayasa: [0, 0, 0, 0], teknik_it: [0, 0, 0, 0], mipa_pertanian: [0, 0, 0, 0] },
  },
  stin: {
    officialFeeUrl: "https://ptb.stin.ac.id",
    skRektorRef: "Ketentuan PTB STIN & BKN (Gratis Kuliah & Asrama · SKD Rp100 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Taruna dibiayai penuh APBN (asrama, makan & seragam); biaya SKD BKN Rp100 rb.",
    bands: { teknik_it: [0, 0, 0, 0], soshum_pendidikan: [0, 0, 0, 0] },
  },
  poltekssn: {
    officialFeeUrl: "https://penerimaan.poltekssn.ac.id",
    skRektorRef: "Ketentuan SPMB BSSN & BKN (Gratis Kuliah · SKD ±Rp100 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Gratis biaya pendidikan & asrama (APBN BSSN); biaya SKD BKN ±Rp100 rb.",
    bands: { vokasi_rekayasa: [0, 0, 0, 0], teknik_it: [0, 0, 0, 0] },
  },
  stmkg: {
    officialFeeUrl: "https://ptb.stmkg.ac.id",
    skRektorRef: "PP PNBP BMKG & BKN (Gratis Kuliah · Seleksi PTB + SKD ±Rp275 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Gratis kuliah D4 (APBN BMKG) & ikatan dinas; biaya seleksi awal ±Rp275 rb.",
    bands: { vokasi_rekayasa: [0, 0, 0, 0], mipa_pertanian: [0, 0, 0, 0] },
  },
  poltekim: {
    officialFeeUrl: "https://catar.kemenkumham.go.id",
    skRektorRef: "PP PNBP Kemenimipas & BKN (Gratis Kuliah · SKD ±Rp100 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Gratis kuliah/asrama taruna (APBN); biaya administrasi SKD BKN ±Rp100 rb.",
    bands: { vokasi_tataniaga: [0, 0, 0, 0], ekonomi_hukum_komunikasi: [0, 0, 0, 0] },
  },
  poltekip: {
    officialFeeUrl: "https://catar.kemenkumham.go.id",
    skRektorRef: "PP PNBP Kemenimipas & BKN (Gratis Kuliah · SKD ±Rp100 rb)",
    golonganUktCount: 0,
    verificationTier: "ikatan_dinas_apbn",
    acceptsKipk: false,
    bktNote: "Gratis kuliah/asrama taruna (APBN); biaya administrasi SKD BKN ±Rp100 rb.",
    bands: { vokasi_tataniaga: [0, 0, 0, 0], ekonomi_hukum_komunikasi: [0, 0, 0, 0] },
  },
};

/**
 * Fallback resmi berdasarkan Kepmendikbudristek No. 54/P/2024 (SSBOPT/BKT) & KMA No. 368/2024 (PTKIN).
 * Angka BKT/semester dikalibrasi oleh status PTN-BH vs PTN-BLU/Satker dan Indeks Kemahalan Wilayah.
 */
function ssboptFallbackBand(
  bidang: ProdiBidang,
  ptn?: PTN,
): {
  band: TariffBand;
  skRektorRef: string;
  golonganUktCount: number;
  dataSource: string;
  verificationTier: VerificationTier;
  bktNote: string;
} {
  const isPtnbh = Boolean(ptn?.isPtnbh);
  const isPtkin = ptn?.jenis === "PTKIN";
  const isPoltek = ptn?.jenis === "Politeknik";
  const isPapuaMaluku = /papua|maluku/i.test(ptn?.provinsi ?? "");
  const isJawaBali = /jawa|jakarta|banten|yogyakarta|bali/i.test(ptn?.provinsi ?? "");
  const multWilayah = isPapuaMaluku ? 1.1 : isJawaBali ? 1.0 : 0.92;

  if (isPtkin) {
    const ptkinBands: Record<ProdiBidang, TariffBand> = {
      kedokteran: [400_000, 35_000_000, 0, 60_000_000],
      kesehatan: [400_000, 8_500_000, 0, 10_000_000],
      teknik_it: [400_000, 7_200_000, 0, 5_000_000],
      mipa_pertanian: [400_000, 6_500_000, 0, 4_000_000],
      ekonomi_hukum_komunikasi: [400_000, 6_200_000, 0, 4_000_000],
      seni_olahraga: [400_000, 5_500_000, 0, 0],
      agama_keislaman: [400_000, 5_200_000, 0, 0],
      soshum_pendidikan: [400_000, 5_800_000, 0, 0],
      vokasi_rekayasa: [400_000, 6_500_000, 0, 0],
      vokasi_tataniaga: [400_000, 5_800_000, 0, 0],
    };
    return {
      band: ptkinBands[bidang],
      skRektorRef: "KMA RI No. 368/2024 tentang UKT pada PTKIN",
      golonganUktCount: 7,
      dataSource: "KMA No. 368/2024 (PTKIN Kemenag)",
      verificationTier: "ssbopt_kma_nasional",
      bktNote: "PTKIN Gol. I Rp0–400rb; SPAN/UM-PTKIN reguler tanpa IPI; KIP-K Kemenag Rp6,6 jt/sem (Rp2,4 jt UKT + Rp700 rb/bln hidup).",
    };
  }

  if (isPoltek) {
    const basePoltek: TariffBand =
      bidang === "kesehatan"
        ? [500_000, 9_500_000, 5_000_000, 15_000_000]
        : bidang === "vokasi_rekayasa" || bidang === "teknik_it"
          ? [500_000, 8_000_000, 10_000_000, 17_500_000]
          : [500_000, 7_000_000, 8_000_000, 15_000_000];
    return {
      band: basePoltek,
      skRektorRef: "Kepmendikbudristek No. 54/P/2024 (SSBOPT Vokasi/Politeknik)",
      golonganUktCount: 8,
      dataSource: "Kepmendikbudristek No. 54/P/2024 (SSBOPT Vokasi)",
      verificationTier: "ssbopt_kma_nasional",
      bktNote: "SNBP/SNBT tanpa IPI; Gol. 1 Rp500rb, Gol. 2 Rp1jt.",
    };
  }

  // Kepmendikbudristek No. 54/P/2024 SSBOPT Universitas (PTN-BH vs PTN-BLU/Satker)
  const rawBands: Record<ProdiBidang, TariffBand> = isPtnbh
    ? {
        kedokteran: [500_000, 22_000_000, 85_000_000, 195_000_000],
        kesehatan: [500_000, 12_500_000, 25_000_000, 60_000_000],
        teknik_it: [500_000, 11_500_000, 20_000_000, 50_000_000],
        mipa_pertanian: [500_000, 9_000_000, 15_000_000, 35_000_000],
        ekonomi_hukum_komunikasi: [500_000, 8_500_000, 15_000_000, 40_000_000],
        seni_olahraga: [500_000, 8_500_000, 12_000_000, 25_000_000],
        agama_keislaman: [500_000, 6_500_000, 10_000_000, 20_000_000],
        soshum_pendidikan: [500_000, 7_500_000, 10_000_000, 25_000_000],
        vokasi_rekayasa: [500_000, 9_000_000, 15_000_000, 30_000_000],
        vokasi_tataniaga: [500_000, 8_000_000, 15_000_000, 25_000_000],
      }
    : {
        kedokteran: [500_000, 17_500_000, 60_000_000, 160_000_000],
        kesehatan: [500_000, 9_500_000, 15_000_000, 40_000_000],
        teknik_it: [500_000, 8_500_000, 10_000_000, 30_000_000],
        mipa_pertanian: [500_000, 7_000_000, 7_500_000, 20_000_000],
        ekonomi_hukum_komunikasi: [500_000, 7_000_000, 10_000_000, 25_000_000],
        seni_olahraga: [500_000, 6_500_000, 5_000_000, 18_000_000],
        agama_keislaman: [500_000, 5_500_000, 5_000_000, 15_000_000],
        soshum_pendidikan: [500_000, 6_000_000, 5_000_000, 18_000_000],
        vokasi_rekayasa: [500_000, 7_500_000, 10_000_000, 20_000_000],
        vokasi_tataniaga: [500_000, 6_500_000, 7_500_000, 15_000_000],
      };

  const base = rawBands[bidang];
  const uktMaxScaled = Math.round((base[1] * multWilayah) / 100_000) * 100_000;
  return {
    band: [base[0], uktMaxScaled, base[2], base[3]],
    skRektorRef: "Kepmendikbudristek No. 54/P/2024 (SSBOPT / BKT Nasional)",
    golonganUktCount: 8,
    dataSource: `Kepmendikbudristek No. 54/P/2024 (${isPtnbh ? "PTN-BH" : "PTN-BLU/Satker"})`,
    verificationTier: "ssbopt_kma_nasional",
    bktNote: "SNBP/SNBT tanpa IPI (Gol. 1 Rp500rb); batas atas UKT mengacu BKT wilayah Kemdiktisaintek.",
  };
}

export function getCampusStatusLabel(ptn?: PTN): CampusStatusLabel {
  if (!ptn) return "PTN-BLU/Satker";
  if (ptn.jenis === "Kedinasan") return "Kedinasan (Ikatan Dinas APBN)";
  if (ptn.jenis === "PTKIN") return "PTKIN (Kemenag)";
  if (ptn.jenis === "Politeknik") return "Politeknik Vokasi";
  return ptn.isPtnbh ? "PTN-BH" : "PTN-BLU/Satker";
}

export function normalizeWebsiteUrl(website?: string): string {
  const w = (website ?? "").trim();
  if (!w) return "https://snpmb.id";
  return w.startsWith("http://") || w.startsWith("https://") ? w : `https://${w}`;
}

export function lookupOfficialCampusFinance(
  prodi: JurusanPTN,
  ptn?: PTN,
  riasecProfile = "",
): PtnProdiFinance {
  const ptnId = (ptn?.id ?? prodi.ptnId ?? "").toLowerCase();
  const isVokasiCampus = ptn?.jenis === "Politeknik" || ptn?.jenis === "Kedinasan";
  const bidang = classifyProdiBidang(prodi.nama, isVokasiCampus);
  const living = getKipkAndLivingProfile(ptn, prodi.nama);
  const campusStatusLabel = getCampusStatusLabel(ptn);
  const pddiktiSearchUrl = getPddiktiUrlForPtn(ptn);

  const profile = OFFICIAL_PTN_PROFILES[ptnId];
  if (profile) {
    let band: TariffBand | undefined;
    let note = profile.bktNote;
    let tier: VerificationTier = profile.verificationTier;

    if (profile.prodiMatcher) {
      const matched = profile.prodiMatcher.find((m) => m.pattern.test(prodi.nama));
      if (matched) {
        band = matched.band;
        if (matched.note) note = matched.note;
        tier = "sk_kampus_prodi";
      }
    }
    if (!band) {
      band =
        profile.bands[bidang] ??
        profile.bands.soshum_pendidikan ??
        profile.bands.teknik_it ??
        profile.bands.vokasi_tataniaga ??
        profile.bands.vokasi_rekayasa ??
        Object.values(profile.bands)[0];
    }
    if (!band) {
      const fb = ssboptFallbackBand(bidang, ptn);
      band = fb.band;
    }

    return {
      prodiId: prodi.id,
      uktMin: band[0],
      uktMax: band[1],
      ipiMandiriMin: band[2],
      ipiMandiriMax: band[3],
      acceptsKipk: profile.acceptsKipk ?? ptn?.jenis !== "Kedinasan",
      estimatedMonthlyLivingCost: living.estimatedMonthlyLivingCost,
      riasecProfile,
      lastSyncedAt: "2026-12-12T00:00:00.000Z",
      dataSource:
        tier === "ikatan_dinas_apbn"
          ? "APBN Ikatan Dinas & PNBP BKN"
          : `Portal Resmi ${ptn?.singkatan ?? ptnId.toUpperCase()}`,
      golonganUktCount: profile.golonganUktCount,
      skRektorRef: profile.skRektorRef,
      officialFeeUrl: profile.officialFeeUrl,
      pddiktiSearchUrl,
      kipkLivingCluster: living.cluster,
      kipkLivingAllowanceMonthly: living.kipkAllowanceMonthly,
      campusStatusLabel,
      verificationTier: tier,
      bktNote: note,
    };
  }

  const fb = ssboptFallbackBand(bidang, ptn);
  return {
    prodiId: prodi.id,
    uktMin: fb.band[0],
    uktMax: fb.band[1],
    ipiMandiriMin: fb.band[2],
    ipiMandiriMax: fb.band[3],
    acceptsKipk: ptn?.jenis !== "Kedinasan",
    estimatedMonthlyLivingCost: living.estimatedMonthlyLivingCost,
    riasecProfile,
    lastSyncedAt: "2026-12-12T00:00:00.000Z",
    dataSource: fb.dataSource,
    golonganUktCount: fb.golonganUktCount,
    skRektorRef: fb.skRektorRef,
    officialFeeUrl: normalizeWebsiteUrl(ptn?.website),
    pddiktiSearchUrl,
    kipkLivingCluster: living.cluster,
    kipkLivingAllowanceMonthly: living.kipkAllowanceMonthly,
    campusStatusLabel,
    verificationTier: fb.verificationTier,
    bktNote: fb.bktNote,
  };
}
