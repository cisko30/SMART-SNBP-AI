// Mesin Riset Terpadu SMART SNBP AI v3.0 — menggabungkan data v1, v2, dan v3 secara anonim (tanpa Nama/NIS/NISN).
import { ALUMNI, MAPEL_UMUM, PRODI_LIST, ptnById, type AlumniItem } from "./data";
import type { BarisPemantauan } from "./pemantauan-filter";
import type { SiswaSumber } from "./pemantauan-data";
import {
  TIPE,
  NAMA_TIPE,
  skorKongruensi,
  type Skor,
  type Tipe,
  type KategoriKongruensi,
} from "./riasec";
import { BUTIR_RIASEC } from "./riasec-items";
import type { PersetujuanDoc, PsikotesDoc, RiasecHasilDoc } from "./riasec-firestore";
import { toMillisSafe } from "./riasec-firestore";
import { resolveFinanceOfProdi } from "./ptn-finance";
import { getPilihanTargetMap } from "./adapter-v1";
import type {
  AlternativePathway,
  ParentAlignment,
  PsikotesRecord,
  PtnProdiFinance,
  SnbtStrategyPlan,
  WellbeingCheckin,
} from "@/types/v3";
import {
  benjaminiHochberg,
  chiSquare,
  cronbachAlpha,
  kruskalWallis,
  kuartil,
  mannWhitney,
  rata,
  regresiLinear,
  simpanganBaku,
  spearman,
  spearmanUji,
  type HasilUji,
} from "./riset-stats";

export type ModeKelompokRiset = "eligible" | "jurusan" | "gender";

export interface FilterRiset {
  angkatan: string[];
  jurusan: ("IPA" | "IPS")[];
  hanyaSetuju: boolean;
  modeKelompok: ModeKelompokRiset;
  sertakanProyeksiEligible: boolean;
}

export interface RecordRisetAnonim {
  kodeAnonim: string;
  angkatan: string;
  rombel: string;
  jurusan: "IPA" | "IPS";
  jk: "L" | "P";
  subKelompok: "A" | "B1" | "B2" | "B3" | "C";
  kelompokLabel: string;
  kelompokKunci: "G1" | "G2" | "Lain";
  sumberStatus: "tersimpan" | "manual" | "proyeksi";
  rataRapor: number | null;
  perSemester: Record<number, number>;
  dataLengkap5Sem: boolean;
  trendRapor: number | null;
  trendLabel: string | null;
  konsistensiRapor: number | null;
  peringkatParalel: number | null;
  peringkatSekolah: number | null;
  jumlahPrestasi: number;
  poinPrestasi: number;
  statusSP: string;
  adaSP: boolean;
  rataTKA: number | null;
  jumlahMapelTKA: number;
  rataTO: number | null;
  subtesTerlemah: string | null;
  kapasitasIntelektual: number | null;
  // v3 psikotes, care, parent alignment, snbt & pembiayaan
  gayaBelajar: "Visual" | "Auditori" | "Kinestetik" | "Campuran" | null;
  iqCategory: string | null;
  bakatDominan: string[];
  moodTerakhir: number | null;
  meanMood: number | null;
  selfEfficacy: number | null;
  stresorUtama: string | null;
  expectationGap: "aligned" | "moderate_gap" | "high_gap" | null;
  firstGen: boolean | null;
  hasKipk: boolean | null;
  maxUktOrtuJuta: number | null;
  uktP1Juta: number | null;
  mismatchBiaya: boolean | null;
  jalurPascaSnbp: string | null;
  targetIrtSnbt: number | null;
  // psikometrik
  skorRiasec: Skor | null;
  kodeRiasec: string | null;
  hurufPertama: Tipe | null;
  diferensiasi: number | null;
  profilDatar: boolean | null;
  konsistensiRiasec: string | null;
  durasiTesDetik: number | null;
  kodeX: string | null;
  kodeXI: string | null;
  kodeXII: string | null;
  rhoXkeXI: number | null;
  rhoXIkeXII: number | null;
  rhoXkeXII: number | null;
  hurufPertamaBerubahXkeXI: boolean | null;
  ptnP1: string | null;
  prodiP1: string | null;
  rumpunP1: "Saintek" | "Soshum" | null;
  klusterP1: string | null;
  kodeRiasecP1: string | null;
  skorKongruensiP1: number | null;
  kongruensiP1: KategoriKongruensi | null;
  peluangP1: number | null;
  keketatanP1: number | null;
  alumniSnbpP1: number | null;
  totalAlumniP1: number | null;
  ptnP2: string | null;
  prodiP2: string | null;
  kodeRiasecP2: string | null;
  skorKongruensiP2: number | null;
  kongruensiP2: KategoriKongruensi | null;
  peluangP2: number | null;
  peluangKumulatif: number | null;
  lintasJurusan: "Linear" | "IPA ke Soshum" | "IPS ke Saintek" | null;
  regulasiWilayahValid: boolean | null;
  auditHierarkiStatus: string | null;
  jalurRencana: string[];
  pemetaanSnbp: boolean;
  pemetaanSpan: boolean;
  tahap: string;
  statusKonseling: string;
  jumlahKonseling: number;
  skorRisiko: number;
  tingkatRisiko: string;
  pembiayaan: string;
  persetujuanRiset: boolean;
  hasilAkhir: string | null;
  diterimaSeleksi: boolean | null;
  variabelNumerik: Record<string, number>;
  historyRiasec: RiasecHasilDoc[];
}

export interface AuditKelengkapanRiset {
  populasiXII: number;
  terfilter: number;
  raporLengkap5Sem: number;
  raporTerisi: number;
  adaPrestasi: number;
  adaSP: number;
  adaRiasec: number;
  adaLongitudinalRiasec: number;
  adaTargetPTN: number;
  adaTryOut: number;
  adaTKA: number;
  adaPsikotes: number;
  adaWellbeing: number;
  adaParentAlign: number;
  adaSnbtAtauAlternatif: number;
  adaKonseling: number;
  adaPersetujuanRiset: number;
}

export interface DeskriptifVariabel {
  variabel: string;
  n1: number;
  mean1: number;
  sd1: number;
  median1: number;
  iqr1: number;
  n2: number;
  mean2: number;
  sd2: number;
  median2: number;
  iqr2: number;
  mw: HasilUji;
  kw?: HasilUji;
}

export type KategoriVariabelKorelasi =
  | "SNBP & Seleksi"
  | "Mapel Rapor"
  | "UTBK, TKA & Psikotes"
  | "Care, Ortu & Finansial";

export interface SelKorelasi {
  varPsikometrik: string;
  varTarget: string;
  kategoriTarget: KategoriVariabelKorelasi;
  n: number;
  rho: number;
  p: number;
  qFdr: number;
}

export interface RingkasVariabelKorelasi {
  kunci: string;
  label: string;
  kategori: KategoriVariabelKorelasi;
  nTersedia: number;
}

export interface KlasterKuadranItem {
  id: "kuadran1" | "kuadran2" | "kuadran3" | "kuadran4";
  judul: string;
  deskripsi: string;
  jumlah: number;
  persen: number;
  rekomendasiBK: string;
  filterPemantauan: Record<string, string[]>;
}

export interface RingkasanAlumniRiset {
  totalAlumni: number;
  perTahun: { tahun: number; total: number; snbp: number; snbt: number; ptkin: number; pts: number; lainnya: number }[];
  topPtnAlumni: { ptn: string; total: number; snbp: number; dipetakanSiswaSekarang: number }[];
  persenTargetPunyaJejakAlumni: number;
  nSiswaPunyaTarget: number;
  jalurSiswaSekarang: { jalur: string; jumlah: number }[];
}

export interface ReliabilitasDimensi {
  tipe: Tipe;
  nama: string;
  alpha: number;
  nResponden: number;
  nButir: number;
}

export interface HasilRegresiRiset {
  label: string;
  xLabel: string;
  yLabel: string;
  slope: number;
  intercept: number;
  r2: number;
  p: number;
  n: number;
}

export interface LaporanRisetLengkap {
  filter: FilterRiset;
  labelG1: string;
  labelG2: string;
  audit: AuditKelengkapanRiset;
  records: RecordRisetAnonim[];
  sampelRiasec: RecordRisetAnonim[];
  reliabilitasInstrumen: ReliabilitasDimensi[];
  regresiUtama: HasilRegresiRiset[];
  // RQ1
  rataSkorG1: Skor;
  rataSkorG2: Skor;
  komparasiRiasec: DeskriptifVariabel[];
  komparasiAkademik: DeskriptifVariabel[];
  tabelHuruf: number[][];
  chiHuruf: ReturnType<typeof chiSquare>;
  // RQ2
  tabelKongruensiP1: number[][];
  chiKongruensiP1: ReturnType<typeof chiSquare>;
  perbandinganP1vsP2: {
    nKeduanya: number;
    meanKongP1: number;
    meanKongP2: number;
    meanPeluangP1: number;
    meanPeluangP2: number;
    patuhJabar: number;
    tidakPatuhJabar: number;
    hierarkiIdeal: number;
    hierarkiBlunder: number;
  };
  tabelLintasJurusan: { kategori: string; g1: number; g2: number; total: number }[];
  chiLintas: ReturnType<typeof chiSquare>;
  klusterVsRiasec: { kluster: string; total: number; topHuruf: string; rataKongruensi: number }[];
  // RQ3
  stabilitas: {
    xKeXi: { n: number; medianRho: number; berubah: number; mwG1vsG2: HasilUji; nG1: number; nG2: number; medG1: number; medG2: number };
    xiKeXii: { n: number; medianRho: number; berubah: number };
    xKeXii: { n: number; medianRho: number; berubah: number };
  };
  // RQ4
  variabelKorelasi: RingkasVariabelKorelasi[];
  barisPsikometrikKorelasi: { kunci: string; label: string }[];
  selKorelasi: SelKorelasi[];
  korelasiSignifikanTop: SelKorelasi[];
  // RQ5
  diferensiasiRisiko: {
    tabelDatarVsKelompok: number[][];
    chiDatar: ReturnType<typeof chiSquare>;
    ujiRisikoDatarVsTerarah: HasilUji;
    ujiRaporDatarVsTerarah: HasilUji;
    ujiKongruensiDatarVsTerarah: HasilUji;
    medianRisikoDatar: number;
    medianRisikoTerarah: number;
    ujiRaporSP: HasilUji;
  };
  // RQ6
  alumniDanHasil: RingkasanAlumniRiset & {
    nFinal: number;
    tabelHasilKongruensi: number[][];
    chiHasilKongruensi: ReturnType<typeof chiSquare>;
  };
  // RQ7
  kuadranIntervensi: KlasterKuadranItem[];
  ambangAkademikKuadran: number;
  // RQ8 (Psikotes: IQ, Bakat & Gaya Belajar)
  psikotesRiset: {
    nPsikotes: number;
    gayaBelajarRingkas: { gaya: string; n: number; medianRapor: number; medianTO: number; medianRisiko: number; hurufTerbanyak: string }[];
    kwGayaVsRapor: HasilUji;
    kwGayaVsRisiko: HasilUji;
    iqVsRapor: { n: number; rho: number; p: number };
  };
  // RQ9 (Well-Being Mood, Self-Efficacy & Parent Expectation Gap)
  careDanOrtuRiset: {
    nWellbeing: number;
    nParent: number;
    meanMood: number;
    meanEfficacy: number;
    distribusiGap: { aligned: number; moderate_gap: number; high_gap: number };
    ujiRisikoGapVsAligned: HasilUji;
    ujiMoodGapVsAligned: HasilUji;
    stresorFrekuensi: { stresor: string; n: number }[];
  };
  // RQ10 (Finansial UKT, KIP-K, First-Gen & Jalur Pasca-SNBP)
  finansialRiset: {
    nFirstGen: number;
    nKipk: number;
    meanMaxUktOrtuJuta: number;
    meanUktP1Juta: number;
    nMismatchBiaya: number;
    chiKipkKelompok: ReturnType<typeof chiSquare>;
    jalurPascaSnbpDist: { jalur: string; n: number }[];
  };
}

const SUBTES = ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"] as const;
const LOLOS = new Set(["Lolos SNBP", "Lolos SNBT"]);

function angkaDariPsikotes(val: number | string | null | undefined): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const m = val.match(/\d+(?:[.,]\d+)?/);
    if (m) {
      const n = Number(m[0].replace(",", "."));
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

function ptnMatch(a: string, b: string): boolean {
  const x = a.toLowerCase().trim();
  const y = b.toLowerCase().trim();
  return x === y || x.includes(y) || y.includes(x);
}

export function bangunLaporanRiset(params: {
  baris: BarisPemantauan[];
  siswa: SiswaSumber[];
  hasil: RiasecHasilDoc[];
  persetujuan: Map<string, PersetujuanDoc>;
  psikotes?: Map<string, PsikotesDoc>;
  psikotesRecords?: Map<string, PsikotesRecord>;
  parentAlignments?: Map<string, ParentAlignment>;
  wellbeingBk?: WellbeingCheckin[];
  snbtPlans?: Map<string, SnbtStrategyPlan>;
  altPathways?: Map<string, AlternativePathway>;
  prodiFinance?: Map<string, PtnProdiFinance>;
  filter: FilterRiset;
  alumni?: AlumniItem[];
}): LaporanRisetLengkap {
  const {
    baris,
    siswa,
    hasil,
    persetujuan,
    psikotes,
    psikotesRecords,
    parentAlignments,
    wellbeingBk,
    snbtPlans,
    altPathways,
    prodiFinance,
    filter,
    alumni = ALUMNI,
  } = params;
  const sumberMap = new Map(siswa.map((s) => [s.siswaId, s]));
  const targetMap = getPilihanTargetMap();
  const prodiById = new Map(PRODI_LIST.map((p) => [p.id, p]));

  const hasilPer = new Map<string, RiasecHasilDoc[]>();
  for (const h of hasil) {
    if (h.flagTesUlang) continue;
    hasilPer.set(h.siswaId, [...(hasilPer.get(h.siswaId) ?? []), h]);
  }

  const wbPer = new Map<string, WellbeingCheckin[]>();
  for (const w of wellbeingBk ?? []) {
    wbPer.set(w.siswaId, [...(wbPer.get(w.siswaId) ?? []), w]);
  }

  const selAngkatan = filter.angkatan.length
    ? filter.angkatan
    : [...new Set(baris.map((b) => b.angkatan))].sort();

  const populasiXII = baris.filter(
    (b) =>
      b.tingkat === "XII" &&
      selAngkatan.includes(b.angkatan) &&
      (filter.jurusan.length === 0 || filter.jurusan.includes(b.jurusan)),
  );

  const kandidat = populasiXII.filter((b) => {
    if (!filter.sertakanProyeksiEligible && b.sumberStatus === "proyeksi") return false;
    if (filter.modeKelompok === "eligible" && b.subKelompok === "C") return false;
    const p = persetujuan.get(b.siswaId);
    if (filter.hanyaSetuju && !(p?.ortuSetuju && p.cakupan.includes("riset"))) return false;
    return true;
  });

  const labelG1 =
    filter.modeKelompok === "eligible"
      ? "Kelompok A (Eligible)"
      : filter.modeKelompok === "jurusan"
        ? "Jurusan IPA"
        : "Laki-laki (L)";
  const labelG2 =
    filter.modeKelompok === "eligible"
      ? "Kelompok B (Tidak Eligible)"
      : filter.modeKelompok === "jurusan"
        ? "Jurusan IPS"
        : "Perempuan (P)";

  const records: RecordRisetAnonim[] = kandidat.map((b, i) => {
    const s = sumberMap.get(b.siswaId);
    const hs = (hasilPer.get(b.siswaId) ?? []).sort(
      (x, y) => toMillisSafe(x.tanggal) - toMillisSafe(y.tanggal),
    );
    const terakhir = hs.at(-1);
    const hX = hs.find((h) => h.tingkat === "X");
    const hXI = hs.find((h) => h.tingkat === "XI");
    const hXII = hs.find((h) => h.tingkat === "XII");
    const rhoXkeXI =
      hX && hXI ? spearman(TIPE.map((t) => hX.skor[t]), TIPE.map((t) => hXI.skor[t])) : null;
    const rhoXIkeXII =
      hXI && hXII ? spearman(TIPE.map((t) => hXI.skor[t]), TIPE.map((t) => hXII.skor[t])) : null;
    const rhoXkeXII =
      hX && hXII ? spearman(TIPE.map((t) => hX.skor[t]), TIPE.map((t) => hXII.skor[t])) : null;

    const kodeP1 = s?.pilihan1?.kodeRiasec ?? b.kodeRiasecPilihan1 ?? null;
    const kodeP2 = s?.pilihan2?.kodeRiasec ?? b.kodeRiasecPilihan2 ?? null;
    const skorKongP1 =
      b.kodeRiasec && kodeP1 ? skorKongruensi(b.kodeRiasec, kodeP1) : null;
    const skorKongP2 =
      b.kodeRiasec && kodeP2 ? skorKongruensi(b.kodeRiasec, kodeP2) : null;

    const psLegacy = psikotes?.get(b.siswaId);
    const psV3 = psikotesRecords?.get(b.siswaId);
    const kapasitasIntelektual =
      psV3?.iqScore ?? b.iqScore ?? angkaDariPsikotes(psLegacy?.kapasitasIntelektual);
    const gayaBelajar = psV3?.learningStyle ?? b.gayaBelajar ?? null;
    const iqCategory = psV3?.iqCategory ?? b.iqCategory ?? null;

    const wbArr = wbPer.get(b.siswaId) ?? [];
    const moodTerakhir = wbArr[0]?.moodLevel ?? b.wellbeingMoodTerakhir ?? null;
    const meanMood = wbArr.length ? rata(wbArr.map((w) => w.moodLevel)) : moodTerakhir;
    const selfEfficacy = wbArr[0]?.selfEfficacyScore ?? b.selfEfficacyTerakhir ?? null;
    const stresorUtama = wbArr[0]?.primaryStressor ?? b.stresorUtama ?? null;

    const par = parentAlignments?.get(b.siswaId);
    const expectationGap = par?.expectationGapLevel ?? b.expectationGap ?? null;
    const firstGen = par ? par.isFirstGenCollege : (b.firstGen ?? null);
    const hasKipk = par ? par.hasKipkEligibility : b.pembiayaan !== "Tidak ada data" ? true : null;
    const maxUktOrtuJuta =
      par?.maxAffordableUkt != null
        ? Math.round((par.maxAffordableUkt / 1_000_000) * 10) / 10
        : b.maxUktOrtu != null
          ? Math.round((b.maxUktOrtu / 1_000_000) * 10) / 10
          : null;

    const tP1Id = s?.pilihan1?.prodiId ?? targetMap[b.siswaId]?.p1ProdiId;
    const tProdiObj = tP1Id ? prodiById.get(tP1Id) : undefined;
    const finObj = tProdiObj
      ? prodiFinance
        ? resolveFinanceOfProdi(prodiFinance, tProdiObj, ptnById(tProdiObj.ptnId))
        : resolveFinanceOfProdi(new Map(), tProdiObj, ptnById(tProdiObj.ptnId))
      : undefined;
    const uktP1Juta = finObj ? Math.round((finObj.uktMax / 1_000_000) * 10) / 10 : null;
    const mismatchBiaya =
      maxUktOrtuJuta != null && uktP1Juta != null && !hasKipk
        ? uktP1Juta > maxUktOrtuJuta * 1.25
        : null;

    const snbt = snbtPlans?.get(b.siswaId);
    const alt = altPathways?.get(b.siswaId);
    const jalurPascaSnbp = alt?.primaryPath ?? (snbt ? "SNBT" : b.jalurUtamaV3 ?? null);
    const targetIrtSnbt = snbt?.choices?.[0]?.targetIrtScore ?? null;

    const toTerakhir = s?.skorTO.at(-1);
    const varNum: Record<string, number> = {};
    if (b.rataRapor != null) varNum.rataRapor = b.rataRapor;
    for (const sem of [1, 2, 3, 4, 5]) {
      const val = s?.perSemester?.[sem];
      if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        varNum[`sem_${sem}`] = val;
      }
    }
    if (b.trendRapor != null) varNum.trendRapor = b.trendRapor;
    if (b.konsistensiRapor != null) varNum.konsistensiRapor = b.konsistensiRapor;
    if ((b.poinPrestasi ?? s?.poinPrestasi) != null) {
      varNum.poinPrestasi = b.poinPrestasi ?? s?.poinPrestasi ?? 0;
    }
    if (s?.pilihan1?.peluang != null) varNum.peluangP1 = s.pilihan1.peluang;
    if (s?.pilihan1?.rasioKeketatan != null) varNum.keketatanP1 = s.pilihan1.rasioKeketatan;
    if (skorKongP1 != null) varNum.skorKongruensiP1 = skorKongP1;
    varNum.skorRisiko = b.risiko.skor;

    if (s?.nilaiMapel) {
      for (const [m, v] of Object.entries(s.nilaiMapel)) {
        if (Number.isFinite(v) && v > 0) varNum[`mapel_${m}`] = v;
      }
    }
    if (b.rataTO != null) varNum.rataTO = b.rataTO;
    if (toTerakhir) {
      for (const sub of SUBTES) {
        if (Number.isFinite(toTerakhir[sub]) && toTerakhir[sub] > 0) {
          varNum[`to_${sub}`] = toTerakhir[sub];
        }
      }
    }
    if (b.rataTKA != null) varNum.rataTKA = b.rataTKA;
    if (kapasitasIntelektual != null) varNum.kapasitasIntelektual = kapasitasIntelektual;
    if (moodTerakhir != null) varNum.moodTerakhir = moodTerakhir;
    if (selfEfficacy != null) varNum.selfEfficacy = selfEfficacy;
    if (maxUktOrtuJuta != null) varNum.maxUktOrtuJuta = maxUktOrtuJuta;
    if (uktP1Juta != null) varNum.uktP1Juta = uktP1Juta;
    if (targetIrtSnbt != null) varNum.targetIrtSnbt = targetIrtSnbt;

    if (terakhir) {
      for (const t of TIPE) varNum[`riasec_${t}`] = terakhir.skor[t];
      varNum.diferensiasi = b.diferensiasi ?? terakhir.diferensiasi;
    }

    const kelompokKunci: RecordRisetAnonim["kelompokKunci"] =
      filter.modeKelompok === "eligible"
        ? b.subKelompok === "A"
          ? "G1"
          : b.subKelompok === "C"
            ? "Lain"
            : "G2"
        : filter.modeKelompok === "jurusan"
          ? b.jurusan === "IPA"
            ? "G1"
            : "G2"
          : b.jenisKelamin === "L"
            ? "G1"
            : "G2";

    const kelompokLabel =
      kelompokKunci === "G1" ? labelG1 : kelompokKunci === "G2" ? labelG2 : "Belum Ditentukan";

    const isFinal =
      b.tahap === "Status Akhir" ||
      LOLOS.has(b.tahap) ||
      b.tahap.startsWith("Tidak Lolos");

    return {
      kodeAnonim: `S${String(i + 1).padStart(3, "0")}`,
      angkatan: b.angkatan,
      rombel: b.rombel,
      jurusan: b.jurusan,
      jk: b.jenisKelamin,
      subKelompok: b.subKelompok,
      kelompokLabel,
      kelompokKunci,
      sumberStatus: b.sumberStatus ?? "proyeksi",
      rataRapor: b.rataRapor,
      perSemester: s?.perSemester ?? {},
      dataLengkap5Sem: Boolean(b.dataLengkap),
      trendRapor: b.trendRapor ?? null,
      trendLabel: b.trendLabel ?? null,
      konsistensiRapor: b.konsistensiRapor ?? null,
      peringkatParalel: b.peringkatParalel,
      peringkatSekolah: b.peringkatSekolah ?? null,
      jumlahPrestasi: b.jumlahPrestasi ?? 0,
      poinPrestasi: b.poinPrestasi ?? 0,
      statusSP: b.statusSP,
      adaSP: b.statusSP !== "Tidak Ada",
      rataTKA: b.rataTKA ?? null,
      jumlahMapelTKA: b.jumlahMapelTKA ?? 0,
      rataTO: b.rataTO,
      subtesTerlemah: b.subtesTerlemah,
      kapasitasIntelektual,
      gayaBelajar,
      iqCategory,
      bakatDominan: psV3?.dominantAptitudes ?? [],
      moodTerakhir,
      meanMood,
      selfEfficacy,
      stresorUtama,
      expectationGap,
      firstGen,
      hasKipk,
      maxUktOrtuJuta,
      uktP1Juta,
      mismatchBiaya,
      jalurPascaSnbp,
      targetIrtSnbt,
      skorRiasec: terakhir ? (terakhir.skor as Skor) : null,
      kodeRiasec: b.kodeRiasec,
      hurufPertama: (b.kodeRiasec?.[0] as Tipe) ?? null,
      diferensiasi: b.diferensiasi ?? terakhir?.diferensiasi ?? null,
      profilDatar: b.profilDatar,
      konsistensiRiasec: b.konsistensiRiasec ?? terakhir?.konsistensi ?? null,
      durasiTesDetik: terakhir?.durasiDetik ?? null,
      kodeX: hX?.kode ?? null,
      kodeXI: hXI?.kode ?? null,
      kodeXII: hXII?.kode ?? null,
      rhoXkeXI: rhoXkeXI != null && Number.isFinite(rhoXkeXI) ? rhoXkeXI : null,
      rhoXIkeXII: rhoXIkeXII != null && Number.isFinite(rhoXIkeXII) ? rhoXIkeXII : null,
      rhoXkeXII: rhoXkeXII != null && Number.isFinite(rhoXkeXII) ? rhoXkeXII : null,
      hurufPertamaBerubahXkeXI: hX && hXI ? hX.kode[0] !== hXI.kode[0] : null,
      ptnP1: s?.pilihan1?.ptnSingkatan ?? null,
      prodiP1: s?.pilihan1?.prodiNama ?? null,
      rumpunP1: s?.pilihan1?.rumpun ?? null,
      klusterP1: s?.pilihan1?.kluster ?? null,
      kodeRiasecP1: kodeP1,
      skorKongruensiP1: skorKongP1,
      kongruensiP1: b.kongruensi,
      peluangP1: s?.pilihan1?.peluang ?? null,
      keketatanP1: s?.pilihan1?.rasioKeketatan ?? null,
      alumniSnbpP1: s?.pilihan1?.jumlahAlumniSnbp ?? null,
      totalAlumniP1: s?.pilihan1?.totalAlumni ?? null,
      ptnP2: s?.pilihan2?.ptnSingkatan ?? null,
      prodiP2: s?.pilihan2?.prodiNama ?? null,
      kodeRiasecP2: kodeP2,
      skorKongruensiP2: skorKongP2,
      kongruensiP2: b.kongruensiPilihan2 ?? null,
      peluangP2: s?.pilihan2?.peluang ?? null,
      peluangKumulatif: b.peluangKumulatif ?? null,
      lintasJurusan: s?.pilihan1?.lintasJurusan ?? null,
      regulasiWilayahValid: b.regulasiWilayahValid ?? null,
      auditHierarkiStatus: b.auditHierarkiStatus ?? null,
      jalurRencana: b.jalurRencana,
      pemetaanSnbp: Boolean(b.pemetaanSnbp),
      pemetaanSpan: Boolean(b.pemetaanSpan),
      tahap: b.tahap,
      statusKonseling: b.statusKonseling,
      jumlahKonseling: b.jumlahKonseling ?? 0,
      skorRisiko: b.risiko.skor,
      tingkatRisiko: b.risiko.tingkat,
      pembiayaan: b.pembiayaan,
      persetujuanRiset: Boolean(b.persetujuanRiset),
      hasilAkhir: b.hasilAkhir ?? null,
      diterimaSeleksi: isFinal ? LOLOS.has(b.tahap) : null,
      variabelNumerik: varNum,
      historyRiasec: hs,
    };
  });

  const audit: AuditKelengkapanRiset = {
    populasiXII: populasiXII.length,
    terfilter: records.length,
    raporLengkap5Sem: populasiXII.filter((b) => b.dataLengkap).length,
    raporTerisi: populasiXII.filter((b) => b.rataRapor != null).length,
    adaPrestasi: populasiXII.filter((b) => (b.jumlahPrestasi ?? 0) > 0).length,
    adaSP: populasiXII.filter((b) => b.statusSP !== "Tidak Ada").length,
    adaRiasec: populasiXII.filter((b) => Boolean(b.kodeRiasec)).length,
    adaLongitudinalRiasec: populasiXII.filter((b) => (hasilPer.get(b.siswaId)?.length ?? 0) >= 2).length,
    adaTargetPTN: populasiXII.filter((b) => Boolean(b.pilihan1ProdiNama)).length,
    adaTryOut: populasiXII.filter((b) => b.rataTO != null).length,
    adaTKA: populasiXII.filter((b) => b.rataTKA != null).length,
    adaPsikotes: populasiXII.filter((b) => psikotes?.has(b.siswaId) || psikotesRecords?.has(b.siswaId) || b.gayaBelajar != null).length,
    adaWellbeing: populasiXII.filter((b) => wbPer.has(b.siswaId) || b.wellbeingMoodTerakhir != null).length,
    adaParentAlign: populasiXII.filter((b) => parentAlignments?.has(b.siswaId) || b.expectationGap != null).length,
    adaSnbtAtauAlternatif: populasiXII.filter((b) => snbtPlans?.has(b.siswaId) || altPathways?.has(b.siswaId) || b.jalurUtamaV3 != null).length,
    adaKonseling: populasiXII.filter((b) => (b.jumlahKonseling ?? 0) > 0).length,
    adaPersetujuanRiset: populasiXII.filter((b) => {
      const p = persetujuan.get(b.siswaId);
      return Boolean(p?.ortuSetuju && p.cakupan.includes("riset"));
    }).length,
  };

  // Reliabilitas Cronbach Alpha per dimensi RIASEC (dari jawaban aplikasi 60 butir)
  const hasilAppDenganButir = hasil.filter(
    (h) => !h.flagTesUlang && h.sumber === "aplikasi" && h.jawaban && Object.keys(h.jawaban).length >= 60,
  );
  const reliabilitasInstrumen: ReliabilitasDimensi[] = TIPE.map((t) => {
    const itemsT = BUTIR_RIASEC.filter((b) => b.tipe === t);
    const mat = hasilAppDenganButir.map((h) => itemsT.map((b) => Number(h.jawaban[b.id] ?? 3)));
    const { alpha, nResponden, nButir } = cronbachAlpha(mat);
    return { tipe: t, nama: NAMA_TIPE[t].nama, alpha, nResponden, nButir };
  });

  const sampelRiasec = records.filter((r) => r.skorRiasec !== null);
  const g1R = sampelRiasec.filter((r) => r.kelompokKunci === "G1");
  const g2R = sampelRiasec.filter((r) => r.kelompokKunci === "G2");
  const g1All = records.filter((r) => r.kelompokKunci === "G1");
  const g2All = records.filter((r) => r.kelompokKunci === "G2");

  const rataSkor = (arr: RecordRisetAnonim[]) =>
    Object.fromEntries(TIPE.map((t) => [t, rata(arr.map((r) => r.skorRiasec![t])) || 0])) as Skor;

  const buatDeskriptif = (
    label: string,
    ambil: (r: RecordRisetAnonim) => number | null | undefined,
    pool1: RecordRisetAnonim[],
    pool2: RecordRisetAnonim[],
    poolAll: RecordRisetAnonim[],
    denganKW = false,
  ): DeskriptifVariabel => {
    const x1 = pool1.map(ambil).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const x2 = pool2.map(ambil).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const q1 = kuartil(x1), q2 = kuartil(x2);
    const mw = mannWhitney(x1, x2);
    const kw =
      denganKW && filter.modeKelompok === "eligible"
        ? kruskalWallis(
            (["A", "B1", "B2", "B3"] as const).map((k) =>
              poolAll
                .filter((r) => r.subKelompok === k)
                .map(ambil)
                .filter((v): v is number => typeof v === "number" && Number.isFinite(v)),
            ),
          )
        : undefined;
    return {
      variabel: label,
      n1: x1.length,
      mean1: rata(x1),
      sd1: simpanganBaku(x1),
      median1: q1.median,
      iqr1: q1.iqr,
      n2: x2.length,
      mean2: rata(x2),
      sd2: simpanganBaku(x2),
      median2: q2.median,
      iqr2: q2.iqr,
      mw,
      kw,
    };
  };

  // RQ1
  const komparasiRiasec: DeskriptifVariabel[] = [
    ...TIPE.map((t) =>
      buatDeskriptif(
        `${t} · ${NAMA_TIPE[t].nama}`,
        (r) => r.skorRiasec?.[t],
        g1R,
        g2R,
        sampelRiasec,
        true,
      ),
    ),
    buatDeskriptif("Indeks Diferensiasi", (r) => r.diferensiasi, g1R, g2R, sampelRiasec, true),
  ];

  const komparasiAkademik: DeskriptifVariabel[] = [
    buatDeskriptif("Rata-rata Rapor (S1–S5)", (r) => r.rataRapor, g1All, g2All, records, true),
    buatDeskriptif("Tren Rapor (S5 - S1)", (r) => r.trendRapor, g1All, g2All, records, true),
    buatDeskriptif("Konsistensi Rapor (0–100)", (r) => r.konsistensiRapor, g1All, g2All, records, true),
    buatDeskriptif("Poin Prestasi", (r) => r.poinPrestasi, g1All, g2All, records, true),
    buatDeskriptif("Rata-rata TKA", (r) => r.rataTKA, g1All, g2All, records, true),
    buatDeskriptif("Rata-rata Try Out", (r) => r.rataTO, g1All, g2All, records, true),
    buatDeskriptif("Peluang SNBP P1 (%)", (r) => r.peluangP1, g1All, g2All, records, true),
    buatDeskriptif("Skor Risiko (0–10)", (r) => r.skorRisiko, g1All, g2All, records, true),
    buatDeskriptif("Self-Efficacy Well-Being (1–5)", (r) => r.selfEfficacy, g1All, g2All, records, true),
  ];

  const tabelHuruf = TIPE.map((t) => [
    g1R.filter((r) => r.hurufPertama === t).length,
    g2R.filter((r) => r.hurufPertama === t).length,
  ]);
  const chiHuruf = chiSquare(tabelHuruf);

  // RQ2
  const KAT = ["Tinggi", "Sedang", "Rendah"] as const;
  const tabelKongruensiP1 = KAT.map((k) => [
    g1R.filter((r) => r.kongruensiP1 === k).length,
    g2R.filter((r) => r.kongruensiP1 === k).length,
  ]);
  const chiKongruensiP1 = chiSquare(tabelKongruensiP1);

  const denganKeduaPilihan = records.filter((r) => r.peluangP1 != null && r.peluangP2 != null);
  const perbandinganP1vsP2 = {
    nKeduanya: denganKeduaPilihan.length,
    meanKongP1: rata(records.map((r) => r.skorKongruensiP1).filter((v): v is number => v != null)),
    meanKongP2: rata(records.map((r) => r.skorKongruensiP2).filter((v): v is number => v != null)),
    meanPeluangP1: rata(denganKeduaPilihan.map((r) => r.peluangP1!)),
    meanPeluangP2: rata(denganKeduaPilihan.map((r) => r.peluangP2!)),
    patuhJabar: records.filter((r) => r.regulasiWilayahValid === true).length,
    tidakPatuhJabar: records.filter((r) => r.regulasiWilayahValid === false).length,
    hierarkiIdeal: records.filter((r) => r.auditHierarkiStatus === "Sangat Ideal" || r.auditHierarkiStatus === "Seimbang").length,
    hierarkiBlunder: records.filter((r) => r.auditHierarkiStatus === "Blunder Strategi" || r.auditHierarkiStatus === "Berisiko").length,
  };

  const LINTAS = ["Linear", "IPA ke Soshum", "IPS ke Saintek"] as const;
  const tabelLintasJurusan = LINTAS.map((k) => {
    const g1 = g1All.filter((r) => r.lintasJurusan === k).length;
    const g2 = g2All.filter((r) => r.lintasJurusan === k).length;
    return { kategori: k, g1, g2, total: g1 + g2 };
  });
  const chiLintas = chiSquare(tabelLintasJurusan.map((x) => [x.g1, x.g2]));

  const klusterMap = new Map<string, RecordRisetAnonim[]>();
  for (const r of records) {
    if (!r.klusterP1) continue;
    klusterMap.set(r.klusterP1, [...(klusterMap.get(r.klusterP1) ?? []), r]);
  }
  const klusterVsRiasec = [...klusterMap.entries()]
    .map(([kluster, items]) => {
      const freq = new Map<string, number>();
      for (const it of items) {
        if (it.hurufPertama) freq.set(it.hurufPertama, (freq.get(it.hurufPertama) ?? 0) + 1);
      }
      const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
      const kongs = items.map((it) => it.skorKongruensiP1).filter((v): v is number => v != null);
      return { kluster, total: items.length, topHuruf: top, rataKongruensi: rata(kongs) };
    })
    .sort((a, b) => b.total - a.total);

  // RQ3
  const xx = sampelRiasec.filter((r) => r.rhoXkeXI != null);
  const xG1 = xx.filter((r) => r.kelompokKunci === "G1").map((r) => r.rhoXkeXI!);
  const xG2 = xx.filter((r) => r.kelompokKunci === "G2").map((r) => r.rhoXkeXI!);
  const xxi = sampelRiasec.filter((r) => r.rhoXIkeXII != null);
  const xxii = sampelRiasec.filter((r) => r.rhoXkeXII != null);
  const stabilitas = {
    xKeXi: {
      n: xx.length,
      medianRho: kuartil(xx.map((r) => r.rhoXkeXI!)).median,
      berubah: xx.filter((r) => r.hurufPertamaBerubahXkeXI).length,
      mwG1vsG2: mannWhitney(xG1, xG2),
      nG1: xG1.length,
      nG2: xG2.length,
      medG1: kuartil(xG1).median,
      medG2: kuartil(xG2).median,
    },
    xiKeXii: {
      n: xxi.length,
      medianRho: kuartil(xxi.map((r) => r.rhoXIkeXII!)).median,
      berubah: xxi.filter((r) => r.kodeXI?.[0] !== r.kodeXII?.[0]).length,
    },
    xKeXii: {
      n: xxii.length,
      medianRho: kuartil(xxii.map((r) => r.rhoXkeXII!)).median,
      berubah: xxii.filter((r) => r.kodeX?.[0] !== r.kodeXII?.[0]).length,
    },
  };

  // RQ4 — Matriks Korelasi Mendalam + Koreksi FDR
  const kandidatVariabelTarget: { kunci: string; label: string; kategori: KategoriVariabelKorelasi }[] = [
    { kunci: "rataRapor", label: "Skor Rapor Terbobot", kategori: "SNBP & Seleksi" },
    { kunci: "sem_1", label: "Rapor Semester 1", kategori: "SNBP & Seleksi" },
    { kunci: "sem_2", label: "Rapor Semester 2", kategori: "SNBP & Seleksi" },
    { kunci: "sem_3", label: "Rapor Semester 3", kategori: "SNBP & Seleksi" },
    { kunci: "sem_4", label: "Rapor Semester 4", kategori: "SNBP & Seleksi" },
    { kunci: "sem_5", label: "Rapor Semester 5", kategori: "SNBP & Seleksi" },
    { kunci: "trendRapor", label: "Tren Nilai (S5-S1)", kategori: "SNBP & Seleksi" },
    { kunci: "konsistensiRapor", label: "Konsistensi Rapor", kategori: "SNBP & Seleksi" },
    { kunci: "poinPrestasi", label: "Poin Prestasi", kategori: "SNBP & Seleksi" },
    { kunci: "peluangP1", label: "Peluang SNBP P1 (%)", kategori: "SNBP & Seleksi" },
    { kunci: "keketatanP1", label: "Keketatan Prodi P1", kategori: "SNBP & Seleksi" },
    { kunci: "skorRisiko", label: "Skor Risiko Early Warning", kategori: "SNBP & Seleksi" },
    ...MAPEL_UMUM.map((m) => ({
      kunci: `mapel_${m}`,
      label: m,
      kategori: "Mapel Rapor" as const,
    })),
    { kunci: "rataTO", label: "Rata-rata Try Out", kategori: "UTBK, TKA & Psikotes" },
    ...SUBTES.map((s) => ({
      kunci: `to_${s}`,
      label: `TO ${s}`,
      kategori: "UTBK, TKA & Psikotes" as const,
    })),
    { kunci: "rataTKA", label: "Rata-rata TKA", kategori: "UTBK, TKA & Psikotes" },
    { kunci: "kapasitasIntelektual", label: "Skor IQ (Psikotes)", kategori: "UTBK, TKA & Psikotes" },
    { kunci: "targetIrtSnbt", label: "Target IRT SNBT", kategori: "UTBK, TKA & Psikotes" },
    { kunci: "moodTerakhir", label: "Well-Being Mood (1–4)", kategori: "Care, Ortu & Finansial" },
    { kunci: "selfEfficacy", label: "Self-Efficacy (1–5)", kategori: "Care, Ortu & Finansial" },
    { kunci: "maxUktOrtuJuta", label: "Daya Bayar UKT Ortu (Jt)", kategori: "Care, Ortu & Finansial" },
    { kunci: "uktP1Juta", label: "Estimasi UKT P1 (Jt)", kategori: "Care, Ortu & Finansial" },
  ];

  const variabelKorelasi: RingkasVariabelKorelasi[] = [];
  for (const cand of kandidatVariabelTarget) {
    const vals = records
      .map((r) => r.variabelNumerik[cand.kunci])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (vals.length >= 5 && new Set(vals).size >= 3) {
      variabelKorelasi.push({ ...cand, nTersedia: vals.length });
    }
  }

  const barisPsikometrikKorelasi = [
    ...TIPE.map((t) => ({ kunci: `riasec_${t}`, label: `${t} (${NAMA_TIPE[t].nama})` })),
    { kunci: "diferensiasi", label: "Diferensiasi Minat" },
    { kunci: "skorKongruensiP1", label: "Skor Kongruensi P1" },
    { kunci: "selfEfficacy", label: "Self-Efficacy Well-Being" },
  ];

  const rawSel: Omit<SelKorelasi, "qFdr">[] = [];
  for (const rowVar of barisPsikometrikKorelasi) {
    for (const colVar of variabelKorelasi) {
      if (rowVar.kunci === colVar.kunci) continue;
      const pas = records.filter(
        (r) =>
          Number.isFinite(r.variabelNumerik[rowVar.kunci]) &&
          Number.isFinite(r.variabelNumerik[colVar.kunci]),
      );
      if (pas.length < 5) {
        rawSel.push({
          varPsikometrik: rowVar.kunci,
          varTarget: colVar.kunci,
          kategoriTarget: colVar.kategori,
          n: pas.length,
          rho: NaN,
          p: NaN,
        });
        continue;
      }
      const { rho, p } = spearmanUji(
        pas.map((r) => r.variabelNumerik[rowVar.kunci]),
        pas.map((r) => r.variabelNumerik[colVar.kunci]),
      );
      rawSel.push({
        varPsikometrik: rowVar.kunci,
        varTarget: colVar.kunci,
        kategoriTarget: colVar.kategori,
        n: pas.length,
        rho,
        p,
      });
    }
  }
  const qVals = benjaminiHochberg(rawSel.map((c) => c.p));
  const selKorelasi: SelKorelasi[] = rawSel.map((c, idx) => ({ ...c, qFdr: qVals[idx] }));
  const korelasiSignifikanTop = selKorelasi
    .filter((c) => Number.isFinite(c.rho) && Number.isFinite(c.p) && c.p < 0.05)
    .sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho))
    .slice(0, 12);

  // Regresi linear prediktor utama
  const hitungReg = (label: string, xLabel: string, yLabel: string, kx: string, ky: string): HasilRegresiRiset => {
    const pas = records.filter((r) => Number.isFinite(r.variabelNumerik[kx]) && Number.isFinite(r.variabelNumerik[ky]));
    const reg = regresiLinear(
      pas.map((r) => r.variabelNumerik[kx]),
      pas.map((r) => r.variabelNumerik[ky]),
    );
    return { label, xLabel, yLabel, ...reg };
  };
  const regresiUtama: HasilRegresiRiset[] = [
    hitungReg("Pengaruh Skor Rapor terhadap Estimasi Peluang P1", "Skor Rapor", "Peluang SNBP (%)", "rataRapor", "peluangP1"),
    hitungReg("Pengaruh Kongruensi RIASEC terhadap Skor Risiko", "Skor Kongruensi (0-3)", "Skor Risiko (0-10)", "skorKongruensiP1", "skorRisiko"),
    hitungReg("Pengaruh Self-Efficacy terhadap Rata-rata Rapor", "Self-Efficacy (1-5)", "Skor Rapor", "selfEfficacy", "rataRapor"),
  ];

  // RQ5
  const datar = sampelRiasec.filter((r) => r.profilDatar === true);
  const terarah = sampelRiasec.filter((r) => r.profilDatar === false);
  const tabelDatarVsKelompok = [
    [datar.filter((r) => r.kelompokKunci === "G1").length, datar.filter((r) => r.kelompokKunci === "G2").length],
    [terarah.filter((r) => r.kelompokKunci === "G1").length, terarah.filter((r) => r.kelompokKunci === "G2").length],
  ];
  const chiDatar = chiSquare(tabelDatarVsKelompok);
  const ujiRisikoDatarVsTerarah = mannWhitney(datar.map((r) => r.skorRisiko), terarah.map((r) => r.skorRisiko));
  const ujiRaporDatarVsTerarah = mannWhitney(
    datar.map((r) => r.rataRapor).filter((v): v is number => v != null),
    terarah.map((r) => r.rataRapor).filter((v): v is number => v != null),
  );
  const ujiKongruensiDatarVsTerarah = mannWhitney(
    datar.map((r) => r.skorKongruensiP1).filter((v): v is number => v != null),
    terarah.map((r) => r.skorKongruensiP1).filter((v): v is number => v != null),
  );
  const ujiRaporSP = mannWhitney(
    records.filter((r) => r.adaSP && r.rataRapor != null).map((r) => r.rataRapor!),
    records.filter((r) => !r.adaSP && r.rataRapor != null).map((r) => r.rataRapor!),
  );

  // RQ6
  const tahunSet = [...new Set(alumni.map((a) => a.tahun))].sort();
  const perTahun = tahunSet.map((t) => {
    const sub = alumni.filter((a) => a.tahun === t);
    const snbp = sub.filter((a) => a.jalur === "SNBP").length;
    const snbt = sub.filter((a) => a.jalur === "SNBT").length;
    const ptkin = sub.filter((a) => a.jalur === "SPAN-PTKIN" || a.jalur === "UM-PTKIN").length;
    const pts = sub.filter((a) => a.jalur.includes("PTS")).length;
    return { tahun: t, total: sub.length, snbp, snbt, ptkin, pts, lainnya: sub.length - snbp - snbt - ptkin - pts };
  });
  const ptnAlumniFreq = new Map<string, { total: number; snbp: number }>();
  for (const a of alumni) {
    const cur = ptnAlumniFreq.get(a.ptn) ?? { total: 0, snbp: 0 };
    cur.total += 1;
    if (a.jalur === "SNBP") cur.snbp += 1;
    ptnAlumniFreq.set(a.ptn, cur);
  }
  const topPtnAlumni = [...ptnAlumniFreq.entries()]
    .map(([ptn, info]) => ({
      ptn,
      total: info.total,
      snbp: info.snbp,
      dipetakanSiswaSekarang: records.filter((r) => r.ptnP1 && ptnMatch(r.ptnP1, ptn)).length,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);
  const punyaTarget = records.filter((r) => r.ptnP1);
  const punyaJejakAlumni = punyaTarget.filter((r) => (r.totalAlumniP1 ?? 0) > 0).length;
  const jalurCount = new Map<string, number>();
  for (const r of records) for (const j of r.jalurRencana) jalurCount.set(j, (jalurCount.get(j) ?? 0) + 1);
  const jalurSiswaSekarang = [...jalurCount.entries()].map(([jalur, jumlah]) => ({ jalur, jumlah })).sort((a, b) => b.jumlah - a.jumlah);
  const finalRecs = records.filter((r) => r.diterimaSeleksi !== null);
  const tabelHasilKongruensi = KAT.map((k) => [
    finalRecs.filter((r) => r.kongruensiP1 === k && r.diterimaSeleksi === true).length,
    finalRecs.filter((r) => r.kongruensiP1 === k && r.diterimaSeleksi === false).length,
  ]);
  const chiHasilKongruensi = chiSquare(tabelHasilKongruensi);

  // RQ7
  const rapors = records.map((r) => r.rataRapor).filter((v): v is number => v != null);
  const ambangAkademikKuadran = Number.isFinite(kuartil(rapors).median) ? kuartil(rapors).median : 85;
  const akadTinggi = (r: RecordRisetAnonim) => (r.rataRapor ?? 0) >= ambangAkademikKuadran;
  const minatSesuai = (r: RecordRisetAnonim) => (r.skorKongruensiP1 ?? 0) >= 1.5;
  const q1N = records.filter((r) => akadTinggi(r) && minatSesuai(r)).length;
  const q2N = records.filter((r) => akadTinggi(r) && !minatSesuai(r)).length;
  const q3N = records.filter((r) => !akadTinggi(r) && minatSesuai(r)).length;
  const q4N = records.filter((r) => !akadTinggi(r) && !minatSesuai(r)).length;
  const totalRec = Math.max(1, records.length);

  const kuadranIntervensi: KlasterKuadranItem[] = [
    {
      id: "kuadran1",
      judul: "Kuadran I · Akademik Kuat + Minat Selaras",
      deskripsi: "Nilai ≥ median & kongruensi Sedang/Tinggi.",
      jumlah: q1N,
      persen: Math.round((q1N / totalRec) * 100),
      rekomendasiBK: "Pertahankan tren rapor S5 & kunci portofolio PTN impian + pengaman.",
      filterPemantauan: { kongruensi: ["Tinggi", "Sedang"] },
    },
    {
      id: "kuadran2",
      judul: "Kuadran II · Akademik Kuat + Kongruensi Rendah / Belum Tes",
      deskripsi: "Nilai ≥ median namun pilihan PTN berjarak dari minat atau belum tes RIASEC.",
      jumlah: q2N,
      persen: Math.round((q2N / totalRec) * 100),
      rekomendasiBK: "Prioritas konseling penyelarasan prodi agar tidak salah jurusan setelah lolos SNBP.",
      filterPemantauan: { kongruensi: ["Rendah", "Belum ada"] },
    },
    {
      id: "kuadran3",
      judul: "Kuadran III · Akademik Moderat + Minat Selaras",
      deskripsi: "Minat dan prodi cocok, namun nilai di bawah median sekolah.",
      jumlah: q3N,
      persen: Math.round((q3N / totalRec) * 100),
      rekomendasiBK: "Arahkan ke prodi serumpun yang realistis atau fokus intensif UTBK-SNBT/SPAN.",
      filterPemantauan: { kongruensi: ["Tinggi", "Sedang"] },
    },
    {
      id: "kuadran4",
      judul: "Kuadran IV · Pendampingan Intensif Multi-Aspek",
      deskripsi: "Nilai di bawah median serta minat belum selaras/belum tes.",
      jumlah: q4N,
      persen: Math.round((q4N / totalRec) * 100),
      rekomendasiBK: "Jadwalkan konseling eksplorasi karir, bimbingan Try Out, & diversifikasi jalur.",
      filterPemantauan: { risiko: ["Tinggi", "Sedang"] },
    },
  ];

  // RQ8 — Psikotes (Gaya Belajar & IQ)
  const psiRecs = records.filter((r) => r.gayaBelajar != null);
  const STYLES = ["Visual", "Auditori", "Kinestetik", "Campuran"] as const;
  const gayaBelajarRingkas = STYLES.map((g) => {
    const sub = psiRecs.filter((r) => r.gayaBelajar === g);
    const freq = new Map<string, number>();
    for (const s of sub) if (s.hurufPertama) freq.set(s.hurufPertama, (freq.get(s.hurufPertama) ?? 0) + 1);
    const hurufTerbanyak = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
    return {
      gaya: g,
      n: sub.length,
      medianRapor: kuartil(sub.map((s) => s.rataRapor).filter((v): v is number => v != null)).median,
      medianTO: kuartil(sub.map((s) => s.rataTO).filter((v): v is number => v != null)).median,
      medianRisiko: kuartil(sub.map((s) => s.skorRisiko)).median,
      hurufTerbanyak,
    };
  });
  const kwGayaVsRapor = kruskalWallis(
    STYLES.map((g) => psiRecs.filter((r) => r.gayaBelajar === g && r.rataRapor != null).map((r) => r.rataRapor!)),
  );
  const kwGayaVsRisiko = kruskalWallis(
    STYLES.map((g) => psiRecs.filter((r) => r.gayaBelajar === g).map((r) => r.skorRisiko)),
  );
  const iqPas = records.filter((r) => r.kapasitasIntelektual != null && r.rataRapor != null);
  const iqVsRapor = spearmanUji(
    iqPas.map((r) => r.kapasitasIntelektual!),
    iqPas.map((r) => r.rataRapor!),
  );

  // RQ9 — Student Care & Parent Expectation Gap
  const wbRecs = records.filter((r) => r.moodTerakhir != null);
  const parRecs = records.filter((r) => r.expectationGap != null);
  const gapAligned = parRecs.filter((r) => r.expectationGap === "aligned");
  const gapBesar = parRecs.filter((r) => r.expectationGap === "moderate_gap" || r.expectationGap === "high_gap");
  const strFreq = new Map<string, number>();
  for (const r of wbRecs) {
    if (r.stresorUtama) strFreq.set(r.stresorUtama, (strFreq.get(r.stresorUtama) ?? 0) + 1);
  }
  const careDanOrtuRiset = {
    nWellbeing: wbRecs.length,
    nParent: parRecs.length,
    meanMood: rata(wbRecs.map((r) => r.moodTerakhir!)),
    meanEfficacy: rata(wbRecs.map((r) => r.selfEfficacy).filter((v): v is number => v != null)),
    distribusiGap: {
      aligned: gapAligned.length,
      moderate_gap: parRecs.filter((r) => r.expectationGap === "moderate_gap").length,
      high_gap: parRecs.filter((r) => r.expectationGap === "high_gap").length,
    },
    ujiRisikoGapVsAligned: mannWhitney(gapBesar.map((r) => r.skorRisiko), gapAligned.map((r) => r.skorRisiko)),
    ujiMoodGapVsAligned: mannWhitney(
      gapBesar.map((r) => r.moodTerakhir).filter((v): v is number => v != null),
      gapAligned.map((r) => r.moodTerakhir).filter((v): v is number => v != null),
    ),
    stresorFrekuensi: [...strFreq.entries()].map(([stresor, n]) => ({ stresor, n })).sort((a, b) => b.n - a.n),
  };

  // RQ10 — Finansial, KIP-K, First-Gen & Jalur Pasca-SNBP
  const chiKipkKelompok = chiSquare([
    [g1All.filter((r) => r.hasKipk).length, g2All.filter((r) => r.hasKipk).length],
    [g1All.filter((r) => !r.hasKipk).length, g2All.filter((r) => !r.hasKipk).length],
  ]);
  const jPascaMap = new Map<string, number>();
  for (const r of records) {
    if (r.jalurPascaSnbp) jPascaMap.set(r.jalurPascaSnbp, (jPascaMap.get(r.jalurPascaSnbp) ?? 0) + 1);
  }
  const finansialRiset = {
    nFirstGen: records.filter((r) => r.firstGen).length,
    nKipk: records.filter((r) => r.hasKipk).length,
    meanMaxUktOrtuJuta: rata(records.map((r) => r.maxUktOrtuJuta).filter((v): v is number => v != null)),
    meanUktP1Juta: rata(records.map((r) => r.uktP1Juta).filter((v): v is number => v != null)),
    nMismatchBiaya: records.filter((r) => r.mismatchBiaya === true).length,
    chiKipkKelompok,
    jalurPascaSnbpDist: [...jPascaMap.entries()].map(([jalur, n]) => ({ jalur, n })).sort((a, b) => b.n - a.n),
  };

  return {
    filter,
    labelG1,
    labelG2,
    audit,
    records,
    sampelRiasec,
    reliabilitasInstrumen,
    regresiUtama,
    rataSkorG1: rataSkor(g1R),
    rataSkorG2: rataSkor(g2R),
    komparasiRiasec,
    komparasiAkademik,
    tabelHuruf,
    chiHuruf,
    tabelKongruensiP1,
    chiKongruensiP1,
    perbandinganP1vsP2,
    tabelLintasJurusan,
    chiLintas,
    klusterVsRiasec,
    stabilitas,
    variabelKorelasi,
    barisPsikometrikKorelasi,
    selKorelasi,
    korelasiSignifikanTop,
    diferensiasiRisiko: {
      tabelDatarVsKelompok,
      chiDatar,
      ujiRisikoDatarVsTerarah,
      ujiRaporDatarVsTerarah,
      ujiKongruensiDatarVsTerarah,
      medianRisikoDatar: kuartil(datar.map((r) => r.skorRisiko)).median,
      medianRisikoTerarah: kuartil(terarah.map((r) => r.skorRisiko)).median,
      ujiRaporSP,
    },
    alumniDanHasil: {
      totalAlumni: alumni.length,
      perTahun,
      topPtnAlumni,
      persenTargetPunyaJejakAlumni: punyaTarget.length ? Math.round((punyaJejakAlumni / punyaTarget.length) * 100) : 0,
      nSiswaPunyaTarget: punyaTarget.length,
      jalurSiswaSekarang,
      nFinal: finalRecs.length,
      tabelHasilKongruensi,
      chiHasilKongruensi,
    },
    kuadranIntervensi,
    ambangAkademikKuadran,
    psikotesRiset: {
      nPsikotes: psiRecs.length,
      gayaBelajarRingkas,
      kwGayaVsRapor,
      kwGayaVsRisiko,
      iqVsRapor,
    },
    careDanOrtuRiset,
    finansialRiset,
  };
}

/** Menghasilkan seluruh sheet anonim siap ekspor SPSS/R/Excel tanpa Nama atau NISN. */
export function buatPaketEksporRiset(report: LaporanRisetLengkap) {
  const dataAnonim = report.records.map((r) => ({
    kode_anonim: r.kodeAnonim,
    angkatan: r.angkatan,
    jurusan: r.jurusan,
    jenis_kelamin: r.jk,
    sub_kelompok: r.subKelompok,
    kelompok_uji: r.kelompokLabel,
    sumber_status: r.sumberStatus,
    rata_rapor_terbobot: r.rataRapor ?? "",
    sem_1: r.perSemester[1] ?? "",
    sem_2: r.perSemester[2] ?? "",
    sem_3: r.perSemester[3] ?? "",
    sem_4: r.perSemester[4] ?? "",
    sem_5: r.perSemester[5] ?? "",
    data_5_sem_lengkap: r.dataLengkap5Sem ? 1 : 0,
    tren_rapor: r.trendRapor ?? "",
    konsistensi_rapor: r.konsistensiRapor ?? "",
    peringkat_paralel: r.peringkatParalel ?? "",
    jumlah_prestasi: r.jumlahPrestasi,
    poin_prestasi: r.poinPrestasi,
    ada_sp: r.adaSP ? 1 : 0,
    rata_tka: r.rataTKA ?? "",
    rata_tryout: r.rataTO ?? "",
    subtes_terlemah: r.subtesTerlemah ?? "",
    gaya_belajar: r.gayaBelajar ?? "",
    iq_kategori: r.iqCategory ?? "",
    iq_skor: r.kapasitasIntelektual ?? "",
    mood_wellbeing_terakhir: r.moodTerakhir ?? "",
    self_efficacy: r.selfEfficacy ?? "",
    stresor_utama: r.stresorUtama ?? "",
    parent_expectation_gap: r.expectationGap ?? "",
    first_gen_college: r.firstGen == null ? "" : r.firstGen ? 1 : 0,
    kipk_eligible: r.hasKipk == null ? "" : r.hasKipk ? 1 : 0,
    max_ukt_ortu_juta: r.maxUktOrtuJuta ?? "",
    estimasi_ukt_p1_juta: r.uktP1Juta ?? "",
    mismatch_biaya_target: r.mismatchBiaya == null ? "" : r.mismatchBiaya ? 1 : 0,
    jalur_pasca_snbp: r.jalurPascaSnbp ?? "",
    target_irt_snbt: r.targetIrtSnbt ?? "",
    skor_R: r.skorRiasec?.R ?? "",
    skor_I: r.skorRiasec?.I ?? "",
    skor_A: r.skorRiasec?.A ?? "",
    skor_S: r.skorRiasec?.S ?? "",
    skor_E: r.skorRiasec?.E ?? "",
    skor_C: r.skorRiasec?.C ?? "",
    kode_riasec: r.kodeRiasec ?? "",
    diferensiasi: r.diferensiasi ?? "",
    profil_datar: r.profilDatar == null ? "" : r.profilDatar ? 1 : 0,
    konsistensi_riasec: r.konsistensiRiasec ?? "",
    durasi_tes_detik: r.durasiTesDetik ?? "",
    kode_X: r.kodeX ?? "",
    kode_XI: r.kodeXI ?? "",
    kode_XII: r.kodeXII ?? "",
    spearman_X_XI: r.rhoXkeXI != null ? Number(r.rhoXkeXI.toFixed(3)) : "",
    kluster_prodi_P1: r.klusterP1 ?? "",
    rumpun_P1: r.rumpunP1 ?? "",
    kode_prodi_P1: r.kodeRiasecP1 ?? "",
    skor_kongruensi_P1: r.skorKongruensiP1 ?? "",
    kategori_kongruensi_P1: r.kongruensiP1 ?? "",
    peluang_snbp_P1_persen: r.peluangP1 ?? "",
    keketatan_P1: r.keketatanP1 ?? "",
    alumni_snbp_P1: r.alumniSnbpP1 ?? "",
    skor_kongruensi_P2: r.skorKongruensiP2 ?? "",
    peluang_snbp_P2_persen: r.peluangP2 ?? "",
    peluang_kumulatif_persen: r.peluangKumulatif ?? "",
    lintas_jurusan: r.lintasJurusan ?? "",
    patuh_regulasi_jabar: r.regulasiWilayahValid == null ? "" : r.regulasiWilayahValid ? 1 : 0,
    audit_hierarki: r.auditHierarkiStatus ?? "",
    jalur_rencana: r.jalurRencana.join("|"),
    jumlah_konseling: r.jumlahKonseling,
    skor_risiko: r.skorRisiko,
    tingkat_risiko: r.tingkatRisiko,
    hasil_akhir: r.hasilAkhir ?? "",
    ...Object.fromEntries(
      Object.entries(r.variabelNumerik)
        .filter(([k]) => k.startsWith("mapel_"))
        .map(([k, v]) => [k, v]),
    ),
  }));

  const korelasiSheet = report.selKorelasi
    .filter((c) => Number.isFinite(c.rho))
    .map((c) => ({
      variabel_psikometrik: c.varPsikometrik,
      variabel_akademik: c.varTarget,
      kategori: c.kategoriTarget,
      n: c.n,
      spearman_rho: Number(c.rho.toFixed(4)),
      p_value: Number.isFinite(c.p) ? Number(c.p.toFixed(5)) : "",
      q_fdr_bh: Number.isFinite(c.qFdr) ? Number(c.qFdr.toFixed(5)) : "",
      signifikan_p05: c.p < 0.05 ? "Ya" : "Tidak",
      signifikan_fdr05: c.qFdr < 0.05 ? "Ya" : "Tidak",
    }));

  const komparasiSheet = [...report.komparasiRiasec, ...report.komparasiAkademik].map((k) => ({
    variabel: k.variabel,
    kelompok_1: report.labelG1,
    n1: k.n1,
    mean1: Number.isFinite(k.mean1) ? Number(k.mean1.toFixed(2)) : "",
    sd1: Number.isFinite(k.sd1) ? Number(k.sd1.toFixed(2)) : "",
    median1: Number.isFinite(k.median1) ? Number(k.median1.toFixed(2)) : "",
    iqr1: Number.isFinite(k.iqr1) ? Number(k.iqr1.toFixed(2)) : "",
    kelompok_2: report.labelG2,
    n2: k.n2,
    mean2: Number.isFinite(k.mean2) ? Number(k.mean2.toFixed(2)) : "",
    sd2: Number.isFinite(k.sd2) ? Number(k.sd2.toFixed(2)) : "",
    median2: Number.isFinite(k.median2) ? Number(k.median2.toFixed(2)) : "",
    iqr2: Number.isFinite(k.iqr2) ? Number(k.iqr2.toFixed(2)) : "",
    mann_whitney_U: Number.isFinite(k.mw.statistik) ? Number(k.mw.statistik.toFixed(2)) : "",
    p_value_mw: Number.isFinite(k.mw.p) ? Number(k.mw.p.toFixed(4)) : "",
    efek_r: Number.isFinite(k.mw.efek) ? Number(k.mw.efek.toFixed(3)) : "",
    kruskal_wallis_H: k.kw && Number.isFinite(k.kw.statistik) ? Number(k.kw.statistik.toFixed(3)) : "",
    p_value_kw: k.kw && Number.isFinite(k.kw.p) ? Number(k.kw.p.toFixed(4)) : "",
  }));

  const alumniSheet = report.alumniDanHasil.perTahun.map((t) => ({
    tahun_masuk: t.tahun,
    total_tercatat: t.total,
    snbp: t.snbp,
    snbt: t.snbt,
    ptkin: t.ptkin,
    pts: t.pts,
    lainnya: t.lainnya,
  }));

  const psikometrikDanRegresiSheet = [
    ...report.reliabilitasInstrumen.map((rel) => ({
      analisis: "Reliabilitas Cronbach Alpha",
      dimensi_atau_model: `${rel.tipe} · ${rel.nama}`,
      nilai_utama: Number.isFinite(rel.alpha) ? Number(rel.alpha.toFixed(3)) : "",
      p_value: "",
      n: rel.nResponden,
      keterangan: `${rel.nButir} butir RIASEC`,
    })),
    ...report.regresiUtama.map((reg) => ({
      analisis: "Regresi Linear OLS",
      dimensi_atau_model: reg.label,
      nilai_utama: Number.isFinite(reg.r2) ? Number(reg.r2.toFixed(4)) : "",
      p_value: Number.isFinite(reg.p) ? Number(reg.p.toFixed(4)) : "",
      n: reg.n,
      keterangan: Number.isFinite(reg.slope) ? `y = ${reg.slope.toFixed(3)}x + ${reg.intercept.toFixed(3)}` : "Sampel belum cukup",
    })),
  ];

  const kamusVariabel = [
    { variabel: "kode_anonim", skala: "Nominal", keterangan: "ID acak berurutan tanpa identitas pribadi (S001..)" },
    { variabel: "sub_kelompok", skala: "Nominal", keterangan: "A=Eligible, B1=Di luar kuota, B2=SP/Disiplin, B3=Berkas belum lengkap, C=Belum ditentukan" },
    { variabel: "rata_rapor_terbobot", skala: "Rasio (0-100)", keterangan: "Skor akademik berbobot naik S1 (15%) hingga S5 (25%)" },
    { variabel: "gaya_belajar / iq_skor", skala: "Nominal / Rasio", keterangan: "Psikotes V/A/K & skor kapasitas intelektual" },
    { variabel: "mood_wellbeing / self_efficacy", skala: "Ordinal (1-4 / 1-5)", keterangan: "Indeks kesejahteraan emosional & keyakinan diri (anonim BK)" },
    { variabel: "parent_expectation_gap", skala: "Ordinal", keterangan: "aligned / moderate_gap / high_gap dari Parent Alignment Hub" },
    { variabel: "skor_R..skor_C", skala: "Interval (0-100)", keterangan: "Skor ternormalisasi 6 tipe kepribadian karir Holland" },
    { variabel: "skor_kongruensi_P1", skala: "Ordinal (0-3)", keterangan: "Kesesuaian kode 3-huruf siswa vs kode prodi Pilihan 1" },
    { variabel: "q_fdr_bh", skala: "Rasio (0-1)", keterangan: "p-value terkoreksi False Discovery Rate (Benjamini-Hochberg)" },
  ];

  return {
    dataAnonim,
    korelasiSheet,
    komparasiSheet,
    alumniSheet,
    psikometrikDanRegresiSheet,
    kamusVariabel,
  };
}
