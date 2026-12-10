// Lapisan Pembiayaan Kampus (UKT, IPI, KIP-K, Biaya Hidup) & Validator SNPMB SNBT 2027 (v3.0).
import type { JurusanPTN, PTN } from "./data";
import { klusterOf } from "./analysis";
import type { PtnProdiFinance, SnbtStrategyChoice, SubtesSnbtKey } from "@/types/v3";

const BIAYA_HIDUP_PROVINSI: Record<string, number> = {
  "DKI Jakarta": 2_800_000,
  "Jakarta Raya": 2_800_000,
  "Jawa Barat": 1_850_000,
  Banten: 2_100_000,
  "DI Yogyakarta": 1_650_000,
  Yogyakarta: 1_650_000,
  "Jawa Tengah": 1_550_000,
  "Jawa Timur": 1_750_000,
};

export function estimasiBiayaHidupBulanan(ptn?: PTN): number {
  if (!ptn) return 1_800_000;
  if (/indramayu|cirebon|polindra|syekh nurjati/i.test(ptn.nama + " " + ptn.singkatan)) {
    return 1_250_000;
  }
  return BIAYA_HIDUP_PROVINSI[ptn.provinsi] ?? 1_900_000;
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
  const kluster = klusterOf(prodi.nama);
  const isPtnbh = Boolean(ptn?.isPtnbh);
  const isPtkin = ptn?.jenis === "PTKIN";
  const isPoltek = ptn?.jenis === "Politeknik";
  const isKedokteran = /kedokteran|gigi|farmasi/i.test(prodi.nama);
  const isTeknik = kluster === "Teknik Rekayasa & Manufaktur" || kluster === "Informatika & Komputer";

  let uktMin = 500_000;
  let uktMax = 6_500_000;
  let ipiMandiriMin = 10_000_000;
  let ipiMandiriMax = 25_000_000;

  if (isKedokteran) {
    uktMax = isPtnbh ? 20_000_000 : 15_000_000;
    ipiMandiriMin = 45_000_000;
    ipiMandiriMax = 150_000_000;
  } else if (isTeknik) {
    uktMax = isPtnbh ? 11_000_000 : 8_000_000;
    ipiMandiriMin = 15_000_000;
    ipiMandiriMax = 45_000_000;
  } else if (isPtkin) {
    uktMin = 400_000;
    uktMax = 4_500_000;
    ipiMandiriMin = 0;
    ipiMandiriMax = 6_000_000;
  } else if (isPoltek) {
    uktMax = 5_500_000;
    ipiMandiriMin = 0;
    ipiMandiriMax = 10_000_000;
  } else if (isPtnbh) {
    uktMax = 9_500_000;
    ipiMandiriMin = 15_000_000;
    ipiMandiriMax = 40_000_000;
  }

  return {
    prodiId: prodi.id,
    uktMin,
    uktMax,
    ipiMandiriMin,
    ipiMandiriMax,
    acceptsKipk: ptn?.jenis !== "Kedinasan",
    estimatedMonthlyLivingCost: estimasiBiayaHidupBulanan(ptn),
    riasecProfile,
    lastSyncedAt: "2026-12-01T00:00:00.000Z",
    dataSource: "Kalibrasi Referensi SNPMB & PTN 2026",
  };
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
  if (n === 3 && vokasiCount < 1) {
    alasan.push("Jika memilih 3 prodi, minimal 1 harus program Vokasi (D4 atau D3).");
  }
  if (n === 4 && (vokasiCount < 2 || d3Count < 1)) {
    alasan.push("Jika memilih 4 prodi, maksimal 2 S1 dan wajib menyertakan minimal 1 program D3.");
  }

  for (const c of choices) {
    if (c.order === 1 && c.riasecCongruence > 0 && c.riasecCongruence < 75) {
      saranSlot.push(`Pilihan 1 idealnya berkongruensi ≥ 75% (saat ini ${c.riasecCongruence}%).`);
    }
    if ((c.order === 3 || c.order === 4) && c.riasecCongruence > 0 && c.riasecCongruence < 65) {
      saranSlot.push(`Pilihan ${c.order} (${c.prodiNama ?? c.prodiId}) punya kongruensi ${c.riasecCongruence}% (< 65%); pertimbangkan vokasi yang lebih cocok minat.`);
    }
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
