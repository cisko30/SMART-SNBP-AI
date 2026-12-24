// Lapisan Pembiayaan Kampus Resmi (SK Rektor, KMA 368/2024, Kepmendikbudristek 54/P/2024, KIP-K, PDDikti)
// & Validator SNPMB SNBT 2027 (v3.1).
import type { JurusanPTN, PTN } from "./data";
import {
  getCampusStatusLabel,
  getKipkAndLivingProfile,
  getPddiktiUrlForPtn,
  KIPK_PORTAL_URL,
  lookupOfficialCampusFinance,
  normalizeWebsiteUrl,
  OFFICIAL_PTN_PROFILES,
  PDDIKTI_PORTAL_URL,
} from "@/data/ptn-official-finance";
import type { PtnProdiFinance, SnbtStrategyChoice, SubtesSnbtKey } from "@/types/v3";

export { KIPK_PORTAL_URL, PDDIKTI_PORTAL_URL, getCampusStatusLabel, getKipkAndLivingProfile, getPddiktiUrlForPtn, normalizeWebsiteUrl, OFFICIAL_PTN_PROFILES };

export function estimasiBiayaHidupBulanan(ptn?: PTN, prodiNama = ""): number {
  return getKipkAndLivingProfile(ptn, prodiNama).estimatedMonthlyLivingCost;
}

export function deteksiJenjangProdi(prodi: JurusanPTN): "S1" | "D4" | "D3" {
  const j = (prodi.jenjang ?? "").toUpperCase();
  const n = prodi.nama.toUpperCase();
  if (j.includes("D3") || /\bD3\b|DIPLOMA\s*(III|3)/.test(n)) return "D3";
  if (j.includes("D4") || /\bD4\b|SARJANA TERAPAN|DIPLOMA\s*(IV|4)/.test(n)) return "D4";
  return "S1";
}

export function defaultFinanceOfProdi(
  prodi: JurusanPTN,
  ptn?: PTN,
  riasecProfile = "",
): PtnProdiFinance {
  return lookupOfficialCampusFinance(prodi, ptn, riasecProfile);
}

/**
 * Menggabungkan dokumen Firestore `ptn_prodi_finance` (jika ada penyesuaian manual/staging BK)
 * dengan metadata resmi kampus (SK Rektor, link resmi, klaster KIP-K, link PDDikti).
 */
export function resolveFinanceOfProdi(
  financeMap: Map<string, PtnProdiFinance>,
  prodi: JurusanPTN,
  ptn?: PTN,
  riasecProfile = "",
): PtnProdiFinance {
  const base = defaultFinanceOfProdi(prodi, ptn, riasecProfile);
  const ov = financeMap.get(prodi.id);
  if (!ov) return base;
  return {
    ...base,
    ...ov,
    golonganUktCount: ov.golonganUktCount ?? base.golonganUktCount,
    skRektorRef: ov.skRektorRef ?? base.skRektorRef,
    officialFeeUrl: ov.officialFeeUrl ?? base.officialFeeUrl,
    pddiktiSearchUrl: ov.pddiktiSearchUrl ?? base.pddiktiSearchUrl,
    kipkLivingCluster: ov.kipkLivingCluster ?? base.kipkLivingCluster,
    kipkLivingAllowanceMonthly: ov.kipkLivingAllowanceMonthly ?? base.kipkLivingAllowanceMonthly,
    campusStatusLabel: ov.campusStatusLabel ?? base.campusStatusLabel,
    verificationTier: ov.verificationTier ?? base.verificationTier,
    bktNote: ov.bktNote ?? base.bktNote,
    riasecProfile: ov.riasecProfile || base.riasecProfile,
  };
}

export function formatUktRingkas(fin: PtnProdiFinance): string {
  if (fin.verificationTier === "ikatan_dinas_apbn" || (fin.uktMin === 0 && fin.uktMax === 0)) {
    return "Gratis Kuliah (APBN)";
  }
  return `${formatRupiahJuta(fin.uktMin)} – ${formatRupiahJuta(fin.uktMax)}`;
}

export function formatIpiRingkas(fin: PtnProdiFinance): string {
  if (fin.verificationTier === "ikatan_dinas_apbn") return "Gratis (Ikatan Dinas)";
  const min = fin.ipiMandiriMin ?? 0;
  const max = fin.ipiMandiriMax ?? 0;
  if (min === 0 && max === 0) return "Tanpa Uang Pangkal (Rp 0)";
  if (min === max) return formatRupiahJuta(max);
  return `${min === 0 ? "Rp 0" : formatRupiahJuta(min)} – ${formatRupiahJuta(max)}`;
}

export function labelSumberResmi(fin: PtnProdiFinance): string {
  switch (fin.verificationTier) {
    case "sk_kampus_prodi":
      return "SK Rektor (Spesifik Prodi)";
    case "sk_kampus_klaster":
      return "SK Rektor / KMA (Klaster Kampus)";
    case "ikatan_dinas_apbn":
      return "APBN Ikatan Dinas & BKN";
    case "manual_bk":
      return "Validasi Guru BK";
    default:
      return "Kepmendikbudristek 54/P/2024";
  }
}

export function formatRupiah(nominal?: number | null): string {
  if (nominal == null || !Number.isFinite(nominal)) return "—";
  if (nominal === 0) return "Rp 0";
  return `Rp ${Math.round(nominal).toLocaleString("id-ID")}`;
}

export function formatRupiahJuta(nominal?: number | null): string {
  if (nominal == null || !Number.isFinite(nominal)) return "—";
  if (nominal === 0) return "Gratis / Bebas IPI";
  if (nominal >= 1_000_000) {
    const jt = nominal / 1_000_000;
    return `Rp ${Number.isInteger(jt) ? jt : jt.toFixed(1).replace(".", ",")} jt`;
  }
  return formatRupiah(nominal);
}

/** Estimasi target skor IRT UTBK berbasis keketatan & grade prodi (skala 400–800). */
export function targetIrtOfProdi(prodi: JurusanPTN, ptn?: PTN): number {
  const grade = prodi.gradeSekarang || prodi.minAlumni || 85;
  const rasio = prodi.keketatanSekarang || prodi.peminat / Math.max(1, prodi.diterima);
  const base = 470 + Math.max(0, grade - 80) * 11 + Math.min(80, Math.log1p(rasio) * 24);
  const ptnBonus = ptn?.isPtnbh ? 18 : 0;
  return Math.round(Math.max(460, Math.min(765, base + ptnBonus)));
}

/** Validasi aturan resmi SNPMB pemilihan 1–4 prodi UTBK-SNBT. */
export function validasiKomposisiSnbt(choices: SnbtStrategyChoice[]): {
  valid: boolean;
  s1Count: number;
  d4Count: number;
  d3Count: number;
  alasan: string[];
  saranSlot: string[];
} {
  const n = choices.length;
  const s1Count = choices.filter((c) => c.jenjang === "S1").length;
  const d4Count = choices.filter((c) => c.jenjang === "D4").length;
  const d3Count = choices.filter((c) => c.jenjang === "D3").length;
  const vokasiCount = d4Count + d3Count;
  const alasan: string[] = [];
  const saranSlot: string[] = [];

  if (n === 0) {
    alasan.push("Pilih minimal 1 program studi untuk menyusun strategi SNBT.");
  }
  if (n > 4) {
    alasan.push("Maksimal 4 program studi sesuai regulasi UTBK-SNBT.");
  }
  if (s1Count > 2) {
    alasan.push(`Maksimal 2 program Sarjana (S1); saat ini terpilih ${s1Count} prodi S1.`);
  }
  if (n === 3) {
    if (vokasiCount < 1) {
      alasan.push("Jika memilih 3 prodi, minimal 1 harus program Vokasi (D4 atau D3).");
    } else if (s1Count === 0 && d3Count < 1) {
      alasan.push("Jika memilih 3 prodi Vokasi semua, wajib menyertakan minimal 1 program D3 (tidak boleh 3 D4 semuanya).");
    }
  }
  if (n === 4) {
    if (s1Count < 1) {
      alasan.push("Jika memilih 4 prodi, wajib menyertakan minimal 1 program Sarjana (S1) — tidak boleh 4 Vokasi semuanya.");
    }
    if (vokasiCount < 2 || d3Count < 1) {
      alasan.push("Jika memilih 4 prodi, maksimal 2 S1 serta wajib minimal 2 Vokasi (dengan minimal 1 program D3).");
    }
  }

  const p1TargetIrt = choices[0]?.targetIrtScore ?? 0;
  let portfolioCount = 0;

  for (const c of choices) {
    if (c.requiresPortfolio) portfolioCount += 1;
    if (c.order === 1 && c.riasecCongruence > 0 && c.riasecCongruence < 75) {
      saranSlot.push(`Pilihan 1 idealnya berkongruensi ≥ 75% (saat ini ${c.riasecCongruence}%).`);
    }
    if ((c.order === 3 || c.order === 4) && c.riasecCongruence > 0 && c.riasecCongruence < 65) {
      saranSlot.push(`Pilihan ${c.order} (${c.prodiNama ?? c.prodiId}) punya kongruensi ${c.riasecCongruence}% (< 65%); pertimbangkan vokasi yang lebih cocok minat.`);
    }
    if (c.order > 1 && p1TargetIrt > 0 && c.targetIrtScore > p1TargetIrt + 20) {
      saranSlot.push(
        `Urutan terbalik pada Pilihan ${c.order} (Target ${c.targetIrtScore} IRT > Pilihan 1 ${p1TargetIrt} IRT): seleksi mengecek Pilihan 1 dulu, tukar urutan agar formasi Piramida Terbalik efektif.`,
      );
    }
  }

  if (portfolioCount >= 2) {
    saranSlot.push(
      `Ada ${portfolioCount} pilihan wajib portofolio Seni/Olahraga: jika bidangnya berbeda, wajib unggah file template resmi snpmb.id untuk masing-masing bidang.`,
    );
  }

  return {
    valid: n > 0 && n <= 4 && alasan.length === 0,
    s1Count,
    d4Count,
    d3Count,
    alasan,
    saranSlot,
  };
}

export function hitungPrioritasSubtesSnbt(
  skorTO: Partial<Record<SubtesSnbtKey, number>> | undefined,
  rumpun: "Saintek" | "Soshum",
): SubtesSnbtKey[] {
  const keys: SubtesSnbtKey[] = ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"];
  if (!skorTO || Object.keys(skorTO).length === 0) {
    return rumpun === "Saintek" ? ["PM", "PK", "PU"] : ["LBI", "PPU", "PU"];
  }
  return [...keys]
    .sort((a, b) => (skorTO[a] ?? 0) - (skorTO[b] ?? 0))
    .slice(0, 3);
}
