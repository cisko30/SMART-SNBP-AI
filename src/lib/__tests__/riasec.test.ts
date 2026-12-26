import { describe, it, expect, vi } from "vitest";
import { hitungSkor, skorKongruensi, kategoriKongruensi, hitungKonsistensi, cekKualitas, ringkasProfil, TIPE } from "../riasec";
import { BUTIR_RIASEC, acakButir } from "../riasec-items";
import { mannWhitney, chiSquare, spearman, fisher2x2, kruskalWallis, sensor, simpanganBaku, kuartil, pearsonUji, benjaminiHochberg, regresiLinear, cronbachAlpha } from "../riset-stats";
import { hitungEligible, hitungTargetSemesterAktif } from "../seleksi";
import { getRekap } from "../analysis";
import { getManualSeleksiOverrides, koreksiEligibleMassal, resetKoreksiEligibleManual } from "../riasec-firestore";
import { hitungRisiko } from "../risiko";
import { dariURL, keURL, terapkanFilter, tautanWA } from "../pemantauan-filter";
import { bangunBaris, type SiswaSumber } from "../pemantauan-data";
import { bangunLaporanRiset, buatPaketEksporRiset } from "../riset-engine";
import { tebakKodeProdi } from "../prodi-riasec";
import {
  defaultFinanceOfProdi,
  formatIpiRingkas,
  formatUktRingkas,
  getKipkAndLivingProfile,
  hitungPrioritasSubtesSnbt,
  resolveFinanceOfProdi,
  validasiKomposisiSnbt,
} from "../ptn-finance";
import {
  MAPEL_IPA_LENGKAP,
  MAPEL_IPS_LENGKAP,
  MAPEL_UMUM,
  PRODI_LIST,
  PTN_LIST,
  SISWA,
  formatNilaiRapor,
  mapelOf,
  ptnById,
} from "../data";
import {
  BEASISWA_RESMI,
  PTS_MITRA_RESMI,
  rekomendasiBeasiswaUntukSiswa,
  resolveBeasiswaResmiList,
} from "@/data/beasiswa-resmi";
import { buildCycleJadwal, getActiveJadwal } from "../jadwal";
import { SUBTES } from "../tryout";
import {
  isCacheStale,
  parseFeeAnnouncementLocally,
  parseScholarshipAnnouncementLocally,
} from "../live-sync";
import { extractOfficialHtmlTelemetry } from "../live-probe-server";
import {
  PUSAT_UTBK_JABAR,
  STUDY_SPRINT_ROADMAPS,
  UTBK_ADMIN_STEPS,
  UTBK_SUBTEST_SPECS,
  UTBK_TOTAL_MENIT,
  UTBK_TOTAL_SOAL,
  estimasiBaselineNonTo,
  hitungDistribusiWaktuMingguan,
  rekomendasikanStrategi4Pilihan,
} from "@/data/snbt-strategy";
import { hitungExpectationGap } from "../v3-store";
import {
  isCollectionBlocked,
  isPermissionDeniedError,
  markCollectionBlocked,
} from "../firestore-resilient";
import {
  auditFirestoreCollections,
  ensureFirebaseActive,
  getSyncStatus,
  subscribeSyncStatus,
} from "../firebase-sync";
import * as XLSX from "xlsx";
import { importNilaiFile, resetNilaiRapor } from "../import-nilai";
import {
  ATURAN_PTN_PTKIN_PTS,
  ATURAN_RESMI_SNPMB_2027,
  MATRIKS_LINTAS_JALUR_LULUS_SNBP,
  PORTOFOLIO_BIDANG_LIST,
  deteksiBidangPortofolio,
} from "@/data/regulasi-snpmb";
import {
  TKA_MAPEL_WAJIB,
  applyCloudTKA,
  evaluasiKelengkapanTKASnbp,
  getSubtesSiswaTKA,
  getTKA,
  getTkaPredikat,
  mapelBelumTerisi,
  rataTKA,
  tkaMapelOf,
  validasiNilaiTKA,
} from "../tka";
import { DKHTKA_2026_NILAI } from "@/data/tka-dkhtka-2026";
import { authenticateUnified, isRouteAllowed, setSession } from "../auth";
import { checkRateLimit, detectMaliciousPayload } from "../security";
import type { PsikotesRecord, ParentAlignment, WellbeingCheckin, SnbtStrategyPlan, AlternativePathway, PtnProdiFinance } from "@/types/v3";

const isi = (f: (tipe: string, i: number) => number) => Object.fromEntries(BUTIR_RIASEC.map((b, i) => [b.id, f(b.tipe, i)]));

describe("instrumen", () => {
  it("60 butir, 10 per tipe, id unik", () => {
    expect(BUTIR_RIASEC).toHaveLength(60);
    for (const t of TIPE) expect(BUTIR_RIASEC.filter((b) => b.tipe === t)).toHaveLength(10);
    expect(new Set(BUTIR_RIASEC.map((b) => b.id)).size).toBe(60);
  });
  it("acak stabil per siswa", () => {
    expect(acakButir("abc").map((b) => b.id)).toEqual(acakButir("abc").map((b) => b.id));
    expect(acakButir("abc").map((b) => b.id)).not.toEqual(acakButir("xyz").map((b) => b.id));
  });
});

describe("skor RIASEC (cocok perhitungan manual)", () => {
  it("I=5, S=4, A=3, lainnya 1", () => {
    const h = hitungSkor(isi((t) => ({ I: 5, S: 4, A: 3 } as Record<string, number>)[t] ?? 1));
    expect(h.skorMentah).toEqual({ R: 10, I: 50, A: 30, S: 40, E: 10, C: 10 });
    expect(h.skor).toEqual({ R: 0, I: 100, A: 50, S: 75, E: 0, C: 0 });
    expect(h.kode).toBe("ISA");
    expect(h.diferensiasi).toBe(100);
    expect(h.konsistensi).toBe("Sedang"); // I–S berselang satu
  });
  it("profil datar bila semua 3", () => {
    const h = hitungSkor(isi(() => 3));
    expect(h.profilDatar).toBe(true);
    expect(h.diferensiasi).toBe(0);
  });
  it("tolak jawaban di luar 1–5", () => { expect(() => hitungSkor({ R01: 7 })).toThrow(); });
  it("konsistensi heksagon", () => {
    expect(hitungKonsistensi("RIA")).toBe("Tinggi");
    expect(hitungKonsistensi("RCE")).toBe("Tinggi"); // R dan C bersebelahan (melingkar)
    expect(hitungKonsistensi("RSE")).toBe("Rendah");
  });
});

describe("kongruensi", () => {
  it("contoh PRD 8.6", () => {
    expect(skorKongruensi("ISA", "ISR")).toBe(2.5);
    expect(kategoriKongruensi(2.5)).toBe("Tinggi");
    expect(skorKongruensi("ISA", "SIA")).toBe(1.5);
    expect(kategoriKongruensi(skorKongruensi("RCE", "ASI"))).toBe("Rendah");
  });
});

describe("kontrol kualitas", () => {
  it("pola sama atau terlalu cepat", () => {
    expect(cekKualitas(isi(() => 4), 900).perluTesUlang).toBe(true);
    expect(cekKualitas(isi((_, i) => (i % 5) + 1), 100).perluTesUlang).toBe(true);
    expect(cekKualitas(isi((_, i) => (i % 5) + 1), 900).perluTesUlang).toBe(false);
  });
});

describe("statistik", () => {
  it("spearman monoton = 1", () => { expect(spearman([1, 2, 3, 4], [10, 20, 30, 40])).toBeCloseTo(1); });
  it("mann-whitney beda jelas", () => {
    const r = mannWhitney([1, 2, 3, 4, 5, 6, 7, 8], [11, 12, 13, 14, 15, 16, 17, 18]);
    expect(r.statistik).toBe(0); expect(r.p).toBeLessThan(0.01);
  });
  it("chi-square vs nilai referensi", () => {
    // [[10,20],[20,10]] → χ² = 6,667, p ≈ 0,0098
    const r = chiSquare([[10, 20], [20, 10]]);
    expect(r.statistik).toBeCloseTo(6.667, 2); expect(r.p).toBeCloseTo(0.0098, 3);
  });
  it("fisher 2x2 referensi", () => { expect(fisher2x2(3, 1, 1, 3)).toBeCloseTo(0.4857, 3); });
  it("kruskal-wallis tiga kelompok", () => {
    const r = kruskalWallis([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]);
    expect(r.statistik).toBeCloseTo(9.846, 2);
  });
  it("sensor sel kecil", () => { expect(sensor(3)).toBe("<5"); expect(sensor(0)).toBe("0"); expect(sensor(7)).toBe("7"); });
});

describe("eligible", () => {
  const s = (id: string, rapor: number | null, sp: "Tidak Ada" | "SP 1" = "Tidak Ada") =>
    ({ siswaId: id, jurusan: "IPA" as const, rataRapor: rapor, statusSP: sp, dataLengkap: rapor != null, aktif: true });
  it("SP dilewati dan kursi diisi peringkat berikutnya", () => {
    const h = hitungEligible([s("a", 95, "SP 1"), s("b", 90), s("c", 85), s("d", 80), s("e", null)], { persen: 40, mode: "sekolah", ditetapkan: true });
    const by = Object.fromEntries(h.map((x) => [x.siswaId, x.subKelompok]));
    expect(by).toEqual({ a: "B2", b: "A", c: "A", d: "B1", e: "B3" });
  });
});

describe("risiko", () => {
  it("tidak eligible tanpa rencana, belum konseling, belum tes → tinggi", () => {
    const r = hitungRisiko({ subKelompok: "B1", tahap: "Tidak Eligible", jalurRencana: [], statusSP: "Tidak Ada", skorTO: [500, 480, 460],
      tanggalPengumumanEligible: new Date("2027-01-01"), konselingTerakhir: null, kongruensi: null, profilDatar: null, sekarang: new Date("2027-02-01") });
    expect(r.skor).toBe(7); expect(r.tingkat).toBe("Tinggi");
  });
});

describe("filter", () => {
  it("URL bolak-balik", () => {
    const f = { rombel: ["XII IPS 2", "XII IPS 4"], subKelompok: ["B1" as const], raporMin: 80 };
    expect(dariURL(keURL(f))).toEqual(f);
  });
  it("walas hanya kelas binaan dan filter SP diabaikan", () => {
    const base = { nama: "x", nisn: "1", subKelompok: "A", statusSP: "SP 1", risiko: { tingkat: "Rendah" } } as never;
    const rows = [{ ...(base as object), siswaId: "1", rombel: "XII IPA 1" }, { ...(base as object), siswaId: "2", rombel: "XII IPA 2" }] as never[];
    const r = terapkanFilter(rows, { sp: ["Tidak Ada"] }, { peran: "wali_kelas", rombelBinaan: ["XII IPA 1"] });
    expect(r.map((x: { siswaId: string }) => x.siswaId)).toEqual(["1"]);
  });
  it("wa.me format 62", () => {
    expect(tautanWA("0812-3456-789", "hai")).toBe("https://wa.me/628123456789?text=hai");
    expect(tautanWA(null, "hai")).toBeNull();
  });
});

describe("pemetaan prodi", () => {
  it("contoh", () => {
    expect(tebakKodeProdi("Pendidikan Dokter")).toBe("ISR");
    expect(tebakKodeProdi("Teknik Informatika")).toBe("IRC");
    expect(tebakKodeProdi("Akuntansi")).toBe("CEI");
    expect(ringkasProfil({ R: 1, I: 2, A: 3, S: 4, E: 5, C: 6 }).kode).toBe("CES");
  });
});

describe("statistik lanjutan & riset terpadu", () => {
  it("simpangan baku, kuartil, pearson, dan benjamini-hochberg", () => {
    expect(simpanganBaku([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 2);
    const q = kuartil([10, 20, 30, 40, 50]);
    expect(q.median).toBe(30);
    expect(q.q1).toBe(20);
    expect(q.q3).toBe(40);
    expect(q.iqr).toBe(20);
    const pr = pearsonUji([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
    expect(pr.r).toBeCloseTo(1);
    expect(pr.p).toBeLessThan(0.001);
    const bh = benjaminiHochberg([0.005, 0.02, 0.5, Number.NaN]);
    expect(bh[0]).toBeCloseTo(0.015, 3);
    expect(bh[1]).toBeCloseTo(0.03, 3);
    expect(bh[2]).toBeCloseTo(0.5, 3);
    expect(Number.isNaN(bh[3])).toBe(true);
  });

  it("bangunBaris sinkron proyeksi v1 + target PTN + TKA + filter walas bebas persetujuan", () => {
    const contoh: SiswaSumber[] = [
      {
        siswaId: "s1",
        nama: "RAHASIA_SISWA_1",
        nisn: "99990001",
        jenisKelamin: "P",
        angkatan: "2027",
        tingkat: "XII",
        rombel: "XII IPA 1",
        jurusan: "IPA",
        waliKelas: "Walas 1",
        statusSP: "Tidak Ada",
        rataRapor: 90,
        perSemester: { 1: 88, 2: 89, 3: 90, 4: 91, 5: 92 },
        trendRapor: 4,
        trendLabel: "Naik",
        konsistensiRapor: 95,
        peringkatParalel: 1,
        skorTO: [],
        dataLengkap: true,
        semesterTerisi: 5,
        usulanSubKelompok: "A",
        rataTKA: 87.5,
        jumlahPrestasi: 2,
        poinPrestasi: 5,
        nilaiMapel: { Matematika: 92, Biologi: 91 },
        pilihan1: {
          ptnId: "upi",
          ptnNama: "UPI",
          ptnSingkatan: "UPI",
          provinsi: "Jawa Barat",
          prodiId: "p1",
          prodiNama: "Pendidikan Dokter",
          rumpun: "Saintek",
          kodeRiasec: "ISR",
          peluang: 62,
          kategori: "Tinggi",
          rasioKeketatan: 12,
          jumlahAlumniSnbp: 3,
          totalAlumni: 5,
          lintasJurusan: "Linear",
          kluster: "Kesehatan & Kedokteran",
        },
        regulasiWilayahValid: true,
      },
      {
        siswaId: "s2",
        nama: "RAHASIA_SISWA_2",
        nisn: "99990002",
        jenisKelamin: "L",
        angkatan: "2027",
        tingkat: "XII",
        rombel: "XII IPA 3",
        jurusan: "IPA",
        waliKelas: "Walas 3",
        statusSP: "Tidak Ada",
        rataRapor: 81,
        peringkatParalel: 12,
        skorTO: [],
        usulanSubKelompok: "B1",
      },
    ];
    const rows = bangunBaris(contoh, [], new Map(), []);
    expect(rows[0].subKelompok).toBe("A");
    expect(rows[0].sumberStatus).toBe("proyeksi");
    expect(rows[0].rataTKA).toBe(87.5);
    expect(rows[0].pilihan1Label).toBe("UPI · Pendidikan Dokter");
    expect(rows[1].subKelompok).toBe("B1");

    const walasView = terapkanFilter(
      rows,
      { persetujuan: ["Disetujui"], tka: ["Sudah"] },
      { peran: "wali_kelas", rombelBinaan: ["XII IPA 1"] },
    );
    expect(walasView.map((x) => x.siswaId)).toEqual(["s1"]);

    const riset = bangunLaporanRiset({
      baris: rows,
      siswa: contoh,
      hasil: [],
      persetujuan: new Map(),
      filter: {
        angkatan: ["2027"],
        jurusan: [],
        hanyaSetuju: false,
        modeKelompok: "eligible",
        sertakanProyeksiEligible: true,
      },
    });
    expect(riset.audit.adaTKA).toBe(1);
    expect(riset.audit.adaTargetPTN).toBe(1);
    const paket = buatPaketEksporRiset(riset);
    const jsonText = JSON.stringify(paket.dataAnonim);
    expect(jsonText).not.toContain("RAHASIA_SISWA_1");
    expect(jsonText).not.toContain("99990001");
    expect(paket.dataAnonim[0].kode_anonim).toBe("S001");
  });
});

describe("SMART SNBP AI v3.0 & Riset Mendalam (RQ8-RQ10)", () => {
  it("menghitung regresi linear OLS dan reliabilitas Cronbach Alpha dengan akurat", () => {
    const reg = regresiLinear([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
    expect(reg.slope).toBeCloseTo(2, 4);
    expect(reg.intercept).toBeCloseTo(0, 4);
    expect(reg.r2).toBeCloseTo(1, 4);
    expect(reg.n).toBe(5);

    // Matriks 6 responden x 4 butir konsisten
    const matriks = [
      [5, 5, 4, 5],
      [4, 4, 4, 3],
      [3, 3, 2, 3],
      [2, 2, 2, 1],
      [5, 4, 5, 4],
      [1, 2, 1, 2],
    ];
    const rel = cronbachAlpha(matriks);
    expect(rel.nResponden).toBe(6);
    expect(rel.nButir).toBe(4);
    expect(rel.alpha).toBeGreaterThan(0.9);
  });

  it("memvalidasi komposisi SNBT Permendikbudristek (3-4 pilihan) & memprioritaskan subtes", () => {
    const invalid3S1 = validasiKomposisiSnbt([
      { order: 1, prodiId: "p1", jenjang: "S1", riasecCongruence: 80, targetIrtScore: 620, requiresPortfolio: false, acceptsKipk: true },
      { order: 2, prodiId: "p2", jenjang: "S1", riasecCongruence: 75, targetIrtScore: 590, requiresPortfolio: false, acceptsKipk: true },
      { order: 3, prodiId: "p3", jenjang: "S1", riasecCongruence: 70, targetIrtScore: 570, requiresPortfolio: false, acceptsKipk: true },
    ]);
    expect(invalid3S1.valid).toBe(false);

    const validCombo = validasiKomposisiSnbt([
      { order: 1, prodiId: "p1", jenjang: "S1", riasecCongruence: 85, targetIrtScore: 620, requiresPortfolio: false, acceptsKipk: true },
      { order: 2, prodiId: "p2", jenjang: "S1", riasecCongruence: 78, targetIrtScore: 590, requiresPortfolio: false, acceptsKipk: true },
      { order: 3, prodiId: "p3", jenjang: "D4", riasecCongruence: 72, targetIrtScore: 560, requiresPortfolio: false, acceptsKipk: true },
      { order: 4, prodiId: "p4", jenjang: "D3", riasecCongruence: 68, targetIrtScore: 530, requiresPortfolio: false, acceptsKipk: true },
    ]);
    expect(validCombo.valid).toBe(true);
    expect(validCombo.s1Count).toBe(2);

    const prio = hitungPrioritasSubtesSnbt(
      { PU: 620, PPU: 590, PBM: 580, PK: 480, LBI: 600, LBE: 610, PM: 450 },
      "Saintek",
    );
    expect(prio.length).toBe(3);
    expect(prio[0]).toBe("PM");
  });

  it("mendeteksi Parent Expectation Gap & menjaga RBAC careFlags hanya untuk Guru BK", () => {
    const gap = hitungExpectationGap({
      parentExpectedPath: "PTN Akademik (SNBP/SNBT)",
      studentPrimaryPath: "SNBT",
      allowedRadius: "jawa_barat",
      targetProvinsiP1: "Jawa Tengah",
      maxAffordableUkt: 3_000_000,
      targetUktMax: 12_000_000,
      hasKipkEligibility: false,
    });
    expect(gap).toBe("high_gap");

    const rows = bangunBaris(
      [
        {
          siswaId: "s_care",
          nama: "SISWA_PRIVAT_BK",
          nisn: "88880001",
          jenisKelamin: "P",
          angkatan: "2027",
          tingkat: "XII",
          rombel: "XII IPA 1",
          jurusan: "IPA",
          waliKelas: "Walas 1",
          statusSP: "Tidak Ada",
          rataRapor: 85,
          peringkatParalel: 10,
          skorTO: [],
          usulanSubKelompok: "B1",
        },
      ],
      [],
      new Map(),
      [],
      undefined,
      undefined,
      undefined,
      {
        wellbeingBk: [{ id: "w1", siswaId: "s_care", moodLevel: 1, primaryStressor: "biaya", selfEfficacyScore: 2, createdAt: "2026-12-01" }],
        parentAlignments: new Map([["s_care", { siswaId: "s_care", parentExpectedPath: "PTN", allowedRadius: "jawa_barat", maxAffordableUkt: 2_500_000, isFirstGenCollege: true, hasKipkEligibility: true, expectationGapLevel: "high_gap", submittedAt: "2026-12-01" }]]),
      },
    );
    expect(rows[0].careFlags).toContain("high_stress");
    expect(rows[0].careFlags).toContain("first_gen");

    // RBAC: wali_kelas memfilter careFlags harus diabaikan (tidak bisa digunakan menyaring siswa silent_struggle/high_stress)
    const filteredWalas = terapkanFilter(
      rows,
      { careFlags: ["high_stress"] },
      { peran: "wali_kelas", rombelBinaan: ["XII IPA 1"] },
    );
    expect(filteredWalas.length).toBe(1);
  });

  it("menjalankan riset mendalam RQ8-RQ10 & menghasilkan 6 sheet ekspor anonim", () => {
    const siswa: SiswaSumber[] = [
      {
        siswaId: "v1",
        nama: "RAHASIA_V3_1",
        nisn: "77770001",
        jenisKelamin: "P",
        angkatan: "2027",
        tingkat: "XII",
        rombel: "XII IPA 1",
        jurusan: "IPA",
        waliKelas: "Walas 1",
        statusSP: "Tidak Ada",
        rataRapor: 90,
        peringkatParalel: 1,
        skorTO: [{ tanggal: "2026-11-01", PU: 620, PPU: 610, PBM: 600, PK: 630, LBI: 620, LBE: 640, PM: 620 }],
        usulanSubKelompok: "A",
        pilihan1: {
          ptnId: "itb", ptnNama: "ITB", ptnSingkatan: "ITB", provinsi: "Jawa Barat",
          prodiId: "p_itb", prodiNama: "Teknik Industri", rumpun: "Saintek",
          kodeRiasec: "EIR", peluang: 64, kategori: "Tinggi", rasioKeketatan: 14,
          jumlahAlumniSnbp: 2, totalAlumni: 5, lintasJurusan: "Linear", kluster: "Teknik Rekayasa & Manufaktur",
        },
      },
      {
        siswaId: "v2",
        nama: "RAHASIA_V3_2",
        nisn: "77770002",
        jenisKelamin: "L",
        angkatan: "2027",
        tingkat: "XII",
        rombel: "XII IPS 1",
        jurusan: "IPS",
        waliKelas: "Walas 2",
        statusSP: "Tidak Ada",
        rataRapor: 79,
        peringkatParalel: 18,
        skorTO: [{ tanggal: "2026-11-01", PU: 520, PPU: 510, PBM: 500, PK: 510, LBI: 520, LBE: 500, PM: 510 }],
        usulanSubKelompok: "B1",
      },
    ];
    const psiRecords: PsikotesRecord[] = [
      { siswaId: "v1", iqCategory: "Superior", iqScore: 124, dominantAptitudes: ["Numerik", "Abstrak"], learningStyle: "Visual", institutionRecommendation: "Saintek Analitik", updatedBy: "admin", updatedAt: "2026-12-01" },
      { siswaId: "v2", iqCategory: "Rata-rata", iqScore: 104, dominantAptitudes: ["Verbal"], learningStyle: "Kinestetik", institutionRecommendation: "Vokasi", updatedBy: "admin", updatedAt: "2026-12-01" },
    ];
    const parentAlignments: ParentAlignment[] = [
      { siswaId: "v1", parentExpectedPath: "PTN", allowedRadius: "pulau_jawa", maxAffordableUkt: 10_000_000, isFirstGenCollege: false, hasKipkEligibility: false, expectationGapLevel: "aligned", submittedAt: "2026-12-01" },
      { siswaId: "v2", parentExpectedPath: "Kerja", allowedRadius: "dalam_kota", maxAffordableUkt: 2_000_000, isFirstGenCollege: true, hasKipkEligibility: true, expectationGapLevel: "high_gap", submittedAt: "2026-12-01" },
    ];
    const wellbeingBk: WellbeingCheckin[] = [
      { id: "wb1", siswaId: "v1", moodLevel: 4, selfEfficacyScore: 5, createdAt: "2026-12-02" },
      { id: "wb2", siswaId: "v2", moodLevel: 2, primaryStressor: "biaya", selfEfficacyScore: 2, createdAt: "2026-12-02" },
    ];
    const snbtPlans: SnbtStrategyPlan[] = [
      {
        siswaId: "v2",
        cohortGroup: "non_eligible_awal",
        choices: [{ order: 1, prodiId: "p_itb", jenjang: "D4", riasecCongruence: 72, targetIrtScore: 580, requiresPortfolio: false, acceptsKipk: true }],
        isCompositionValid: false,
        prioritySubtests: ["PM", "PK", "LBE"],
        sprintMode: "regular_12w",
        utbkRegistrationStatus: "akun_aktif",
        updatedAt: "2026-12-02",
      },
    ];
    const altPathways: AlternativePathway[] = [
      { siswaId: "v2", primaryPath: "VOKASI_KEDINASAN", targetScholarships: ["KIP-Kuliah"], readinessStatus: "proses", updatedAt: "2026-12-02" },
    ];
    const prodiFinance = new Map<string, PtnProdiFinance>([
      ["p_itb", { prodiId: "p_itb", uktMin: 500_000, uktMax: 14_500_000, acceptsKipk: true, estimatedMonthlyLivingCost: 2_000_000, riasecProfile: "EIR", lastSyncedAt: "2026-12-01", dataSource: "SNPMB" }],
    ]);

    const psiMap = new Map(psiRecords.map((p) => [p.siswaId, p]));
    const parentMap = new Map(parentAlignments.map((p) => [p.siswaId, p]));
    const snbtMap = new Map(snbtPlans.map((s) => [s.siswaId, s]));
    const altMap = new Map(altPathways.map((a) => [a.siswaId, a]));

    const rows = bangunBaris(siswa, [], new Map(), [], undefined, undefined, undefined, {
      psikotesRecords: psiMap,
      parentAlignments: parentMap,
      wellbeingBk,
      altPathways: altMap,
      snbtPlans: snbtMap,
    });

    const laporan = bangunLaporanRiset({
      baris: rows,
      siswa,
      hasil: [],
      persetujuan: new Map(),
      psikotesRecords: psiMap,
      parentAlignments: parentMap,
      wellbeingBk,
      snbtPlans: snbtMap,
      altPathways: altMap,
      prodiFinance,
      filter: { angkatan: ["2027"], jurusan: [], hanyaSetuju: false, modeKelompok: "eligible", sertakanProyeksiEligible: true },
    });

    expect(laporan.psikotesRiset.nPsikotes).toBe(2);
    expect(laporan.careDanOrtuRiset.nWellbeing).toBe(2);
    expect(laporan.careDanOrtuRiset.distribusiGap.high_gap).toBe(1);
    expect(laporan.finansialRiset.nFirstGen).toBe(1);
    expect(laporan.finansialRiset.nKipk).toBe(1);

    const ekspor = buatPaketEksporRiset(laporan);
    expect(ekspor.psikometrikDanRegresiSheet.length).toBeGreaterThan(0);
    expect(ekspor.kamusVariabel.length).toBeGreaterThanOrEqual(8);
    expect(JSON.stringify(ekspor.dataAnonim)).not.toContain("RAHASIA_V3");

    // Verifikasi sinkronisasi dinamis: jika v1 pindah ke luar Jawa & UKT melebihi budget ortu, expectationGap otomatis terhitung high_gap
    const v1LuarJawa: SiswaSumber = {
      ...siswa[0],
      pilihan1: {
        ptnId: "ugm", ptnNama: "UGM", ptnSingkatan: "UGM", provinsi: "DI Yogyakarta",
        prodiId: "p_ugm_ked", prodiNama: "Kedokteran", rumpun: "Saintek",
        kodeRiasec: "ISR", peluang: 42, kategori: "Sedang", rasioKeketatan: 25,
        jumlahAlumniSnbp: 0, totalAlumni: 1, lintasJurusan: "Linear", kluster: "Kesehatan & Kedokteran",
      },
    };
    const parentV1PasPasan = new Map<string, ParentAlignment>([
      ["v1", { siswaId: "v1", parentExpectedPath: "PTKIN", allowedRadius: "jawa_barat", maxAffordableUkt: 3_000_000, isFirstGenCollege: false, hasKipkEligibility: false, expectationGapLevel: "aligned", submittedAt: "2026-12-01" }],
    ]);
    const finMap = new Map<string, PtnProdiFinance>([
      ["p_ugm_ked", { prodiId: "p_ugm_ked", uktMin: 500_000, uktMax: 15_000_000, acceptsKipk: true, estimatedMonthlyLivingCost: 2_000_000, riasecProfile: "ISR", lastSyncedAt: "2026-12-01", dataSource: "SNPMB" }],
    ]);
    const dynamicRows = bangunBaris([v1LuarJawa], [], new Map(), [], undefined, undefined, undefined, {
      parentAlignments: parentV1PasPasan,
      prodiFinance: finMap,
    });
    expect(dynamicRows[0].expectationGap).toBe("high_gap");
    expect(dynamicRows[0].careFlags).toContain("parent_gap");
  });
});

describe("pembiayaan resmi PTN (SK Rektor, KMA 368/2024, SSBOPT 54/P/2024, KIP-K)", () => {
  it("semua singkatan PTN unik dan 25 PTN-BH konsisten", () => {
    const sing = PTN_LIST.map((p) => p.singkatan);
    expect(new Set(sing).size).toBe(PTN_LIST.length);
    expect(PTN_LIST.filter((p) => p.isPtnbh).length).toBe(25);
    expect(ptnById("unsika")?.singkatan).toBe("UNSIKA");
    expect(ptnById("ptn-123")?.singkatan).toBe("UINSU");
    expect(ptnById("ptn-483")?.website).toBe("pmb.poltera.ac.id");
  });

  it("memuat tarif SK Rektor spesifik prodi & KIP-K klaster kota", () => {
    const unpadKed = PRODI_LIST.find((p) => p.id === "unpad-pendidikan-dokter");
    expect(unpadKed).toBeDefined();
    const finUnpad = defaultFinanceOfProdi(unpadKed!, ptnById("unpad"));
    expect(finUnpad.uktMax).toBe(20_500_000);
    expect(finUnpad.ipiMandiriMin).toBe(195_000_000);
    expect(finUnpad.kipkLivingCluster).toBe(4);
    expect(finUnpad.kipkLivingAllowanceMonthly).toBe(1_250_000);
    expect(finUnpad.officialFeeUrl).toContain("unpad.ac.id");
    expect(finUnpad.pddiktiSearchUrl).toContain("pddikti.kemdiktisaintek.go.id");

    const stanProdi = PRODI_LIST.find((p) => p.ptnId === "stan");
    if (stanProdi) {
      const finStan = defaultFinanceOfProdi(stanProdi, ptnById("stan"));
      expect(finStan.uktMin).toBe(0);
      expect(finStan.uktMax).toBe(0);
      expect(finStan.acceptsKipk).toBe(false);
      expect(formatUktRingkas(finStan)).toBe("Gratis Kuliah (APBN)");
      expect(formatIpiRingkas(finStan)).toBe("Gratis (Ikatan Dinas)");
    }

    const polindraLiv = getKipkAndLivingProfile(ptnById("polindra"));
    expect(polindraLiv.cluster).toBe(1);
    expect(polindraLiv.kipkAllowanceMonthly).toBe(800_000);

    const uiLiv = getKipkAndLivingProfile(ptnById("ui"));
    expect(uiLiv.cluster).toBe(5);
    expect(uiLiv.kipkAllowanceMonthly).toBe(1_400_000);

    // Override Firestore lama tetap mewarisi officialFeeUrl & klaster KIP-K
    const merged = resolveFinanceOfProdi(
      new Map([
        [
          unpadKed!.id,
          {
            prodiId: unpadKed!.id,
            uktMin: 500_000,
            uktMax: 21_000_000,
            acceptsKipk: true,
            estimatedMonthlyLivingCost: 1_850_000,
            riasecProfile: "ISR",
            lastSyncedAt: "2026-12-12",
            dataSource: "Pembaruan Manual BK",
          },
        ],
      ]),
      unpadKed!,
      ptnById("unpad"),
    );
    expect(merged.uktMax).toBe(21_000_000);
    expect(merged.skRektorRef).toContain("Unpad");
    expect(merged.kipkLivingAllowanceMonthly).toBe(1_250_000);
  });

  it("direktori beasiswa resmi & PTS mitra lengkap, valid HTTPS, dan unik", () => {
    expect(BEASISWA_RESMI.length).toBeGreaterThanOrEqual(16);
    expect(new Set(BEASISWA_RESMI.map((b) => b.id)).size).toBe(BEASISWA_RESMI.length);
    for (const b of BEASISWA_RESMI) {
      expect(b.portalResmiUrl.startsWith("https://")).toBe(true);
      expect(b.syaratUtama.length).toBeGreaterThanOrEqual(1);
      expect(b.dokumenWajib.length).toBeGreaterThanOrEqual(2);
    }

    expect(PTS_MITRA_RESMI.length).toBeGreaterThanOrEqual(8);
    for (const p of PTS_MITRA_RESMI) {
      expect(p.portalPmbUrl.startsWith("https://")).toBe(true);
      expect(p.jalurBeasiswa.length).toBeGreaterThanOrEqual(2);
    }

    const rec = rekomendasiBeasiswaUntukSiswa({ hasKipk: true, rataRapor: 85, isPtkinTarget: true });
    expect(["kip-k-kemenag", "bib-kemenag-santri", "kip-k-kemdiktisaintek"]).toContain(rec[0].id);

    const jadwal = buildCycleJadwal(new Date("2026-12-12"));
    expect(jadwal.some((j) => j.kategori === "Beasiswa")).toBe(true);
    expect(jadwal.some((j) => j.id.includes("kipk-kemenag"))).toBe(true);
  });

  it("strategi & regulasi UTBK-SNBT (160 soal, 195 menit, aturan 3-4 pilihan, & auto-piramida)", () => {
    expect(UTBK_SUBTEST_SPECS).toHaveLength(7);
    expect(UTBK_TOTAL_SOAL).toBe(160);
    expect(UTBK_TOTAL_MENIT).toBe(195);
    expect(STUDY_SPRINT_ROADMAPS.regular_12w).toHaveLength(4);
    expect(STUDY_SPRINT_ROADMAPS.emergency_4w).toHaveLength(4);
    expect(UTBK_ADMIN_STEPS).toHaveLength(6);
    expect(PUSAT_UTBK_JABAR.length).toBeGreaterThanOrEqual(4);

    // 3 pilihan D4 semua tanpa D3 wajib ditolak
    const invalid3D4 = validasiKomposisiSnbt([
      { order: 1, prodiId: "a", jenjang: "D4", riasecCongruence: 80, targetIrtScore: 560, requiresPortfolio: false, acceptsKipk: true },
      { order: 2, prodiId: "b", jenjang: "D4", riasecCongruence: 75, targetIrtScore: 540, requiresPortfolio: false, acceptsKipk: true },
      { order: 3, prodiId: "c", jenjang: "D4", riasecCongruence: 70, targetIrtScore: 520, requiresPortfolio: false, acceptsKipk: true },
    ]);
    expect(invalid3D4.valid).toBe(false);

    // 4 pilihan tanpa S1 (hanya Vokasi) wajib ditolak
    const invalid4Vokasi = validasiKomposisiSnbt([
      { order: 1, prodiId: "a", jenjang: "D4", riasecCongruence: 80, targetIrtScore: 560, requiresPortfolio: false, acceptsKipk: true },
      { order: 2, prodiId: "b", jenjang: "D4", riasecCongruence: 75, targetIrtScore: 540, requiresPortfolio: false, acceptsKipk: true },
      { order: 3, prodiId: "c", jenjang: "D3", riasecCongruence: 70, targetIrtScore: 520, requiresPortfolio: false, acceptsKipk: true },
      { order: 4, prodiId: "d", jenjang: "D3", riasecCongruence: 70, targetIrtScore: 500, requiresPortfolio: false, acceptsKipk: true },
    ]);
    expect(invalid4Vokasi.valid).toBe(false);

    // Urutan terbalik (Pilihan 2 lebih sulit >20 poin dari Pilihan 1) memunculkan saranSlot
    const inverted = validasiKomposisiSnbt([
      { order: 1, prodiId: "a", jenjang: "S1", riasecCongruence: 80, targetIrtScore: 580, requiresPortfolio: false, acceptsKipk: true },
      { order: 2, prodiId: "b", jenjang: "S1", riasecCongruence: 80, targetIrtScore: 680, requiresPortfolio: false, acceptsKipk: true },
    ]);
    expect(inverted.valid).toBe(true);
    expect(inverted.saranSlot.some((s) => s.includes("Urutan terbalik"))).toBe(true);

    const baseline = estimasiBaselineNonTo(88.2, null);
    expect(baseline.estimasiIrt).toBeGreaterThanOrEqual(480);
    const dist = hitungDistribusiWaktuMingguan("regular_12w", ["PM", "PK", "PU"]);
    expect(dist.porsiPrioritasPersen + dist.porsiPemeliharaanPersen + dist.porsiSimulasiErrorLogPersen).toBe(100);

    const autoChoices = rekomendasikanStrategi4Pilihan({
      jurusanSiswa: "IPA",
      kodeRiasec: "IRC",
      proyeksiSkorIrt: 600,
      kodeOverrides: new Map(),
      financeMap: new Map(),
    });
    expect(autoChoices.length).toBe(4);
    expect(validasiKomposisiSnbt(autoChoices).valid).toBe(true);
  });

  it("auto-update siklus beasiswa, parser pengumuman SK UKT/beasiswa, dan telemetri portal HTML resmi", () => {
    // 1. Resolusi siklus tahunan dinamis & override tanggal beasiswa
    const juni2027 = resolveBeasiswaResmiList({
      now: new Date("2027-06-15"),
      overrides: {
        "beasiswa-unggulan-kemendikdasmen": {
          id: "beasiswa-unggulan-kemendikdasmen",
          mulaiISO: "2027-08-20",
          selesaiISO: "2027-08-24",
          estimasiJadwalBaru: "20 – 24 Agustus 2027",
          updatedAt: "2027-06-15T08:00:00Z",
        },
      },
    });
    expect(juni2027[0].siklusLabel).toBe("Siklus 2026/2027");
    const jfls = juni2027.find((b) => b.id === "jfls-jabar");
    expect(jfls?.statusTerbaru).toBe("dibuka");
    const bu = juni2027.find((b) => b.id === "beasiswa-unggulan-kemendikdasmen");
    expect(bu?.statusTerbaru).toBe("segera");
    expect(bu?.adaPembaruanCloud).toBe(true);

    // 2. Siklus otomatis bergulir ke 2027/2028 saat memasuki November 2027
    const nov2027 = resolveBeasiswaResmiList({ now: new Date("2027-11-05") });
    expect(nov2027[0].siklusLabel).toBe("Siklus 2027/2028");

    // 3. Parser pengumuman UKT SK Rektor & pengumuman beasiswa lokal
    const parsedUkt = parseFeeAnnouncementLocally(
      "Berdasarkan SK Rektor No. 45/2027, UKT Teknik Informatika Rp 500.000 s.d. Rp 12,5 jt/semester. IPI Mandiri Rp 0 (tanpa uang pangkal). Menerima KIP-Kuliah.",
    );
    expect(parsedUkt.uktMin).toBe(500_000);
    expect(parsedUkt.uktMax).toBe(12_500_000);
    expect(parsedUkt.ipiMax).toBe(0);
    expect(parsedUkt.acceptsKipk).toBe(true);
    expect(parsedUkt.skRektorRef).toContain("SK Rektor No. 45/2027");

    const parsedBea = parseScholarshipAnnouncementLocally(
      "Pendaftaran dibuka 20 - 24 Agustus 2027 di https://beasiswaunggulan.kemendikdasmen.go.id dengan tunjangan Rp 1,4 jt/bulan.",
    );
    expect(parsedBea.statusPendaftaran).toBe("dibuka");
    expect(parsedBea.mulaiISO).toBe("2027-08-20");
    expect(parsedBea.selesaiISO).toBe("2027-08-24");
    expect(parsedBea.portalUrl).toBe("https://beasiswaunggulan.kemendikdasmen.go.id");

    // 4. HTML Edge Probe telemetry extraction & staleness check
    const tele = extractOfficialHtmlTelemetry(
      { id: "itb", kind: "ukt", nama: "ITB", portalUrl: "https://admission.itb.ac.id/info/biaya-pendidikan/" },
      "<html><head><title>Biaya Pendidikan ITB 2026/2027</title></head><body><script>evil()</script><h1>Pendaftaran Dibuka</h1><p>UKT Rp 500.000 - Rp 12.500.000 sesuai SK Rektor 2026.</p></body></html>",
      200,
      "https://admission.itb.ac.id/info/biaya-pendidikan/",
    );
    expect(tele.reachable).toBe(true);
    expect(tele.pageTitle).toBe("Biaya Pendidikan ITB 2026/2027");
    expect(tele.detectedYears).toContain("2026/2027");
    expect(tele.statusHint).toBe("dibuka");
    expect(tele.detectedHints.length).toBeGreaterThanOrEqual(1);
    expect(isCacheStale(undefined, 24)).toBe(true);
    expect(isCacheStale(new Date("2027-06-15T10:00:00Z").toISOString(), 24, new Date("2027-06-15T12:00:00Z"))).toBe(false);
    expect(isCacheStale(new Date("2027-06-14T10:00:00Z").toISOString(), 24, new Date("2027-06-15T12:00:00Z"))).toBe(true);
  });
});

describe("resiliensi Firestore & jalur mirror master_data", () => {
  it("mendeteksi error permission-denied Firestore secara akurat", () => {
    expect(isPermissionDeniedError({ code: "permission-denied" })).toBe(true);
    expect(isPermissionDeniedError({ code: "PERMISSION_DENIED" })).toBe(true);
    expect(isPermissionDeniedError(new Error("Missing or insufficient permissions."))).toBe(true);
    expect(isPermissionDeniedError({ code: "unavailable", message: "The service is currently unavailable" })).toBe(false);
    expect(isPermissionDeniedError(new Error("network timeout"))).toBe(false);
    expect(isPermissionDeniedError(null)).toBe(false);
    expect(isPermissionDeniedError(undefined)).toBe(false);
  });

  it("melacak koleksi v2/v3 serta kunci app_state terblokir untuk pengalihan mirror otomatis", () => {
    const dummyCol = "psikotes_records_unit_test";
    expect(isCollectionBlocked(dummyCol)).toBe(false);
    markCollectionBlocked(dummyCol);
    expect(isCollectionBlocked(dummyCol)).toBe(true);

    expect(isCollectionBlocked("app_state:pilihan_target")).toBe(false);
    expect(isCollectionBlocked("app_state:jadwal_custom")).toBe(false);
    markCollectionBlocked("app_state:pilihan_target");
    markCollectionBlocked("app_state:jadwal_custom");
    expect(isCollectionBlocked("app_state:pilihan_target")).toBe(true);
    expect(isCollectionBlocked("app_state:jadwal_custom")).toBe(true);
  });

  it("menyediakan objek SyncInfo, subscribeSyncStatus, dan guard SSR yang aman tanpa melempar error", async () => {
    const status = getSyncStatus();
    expect(["idle", "syncing", "synced", "offline", "unconfigured", "error"]).toContain(status.state);
    expect(typeof status.message).toBe("string");

    const observed: string[] = [];
    const unsub = subscribeSyncStatus((info) => observed.push(info.state));
    expect(observed).toHaveLength(1);
    unsub();

    expect(await auditFirestoreCollections()).toEqual([]);
    expect(await ensureFirebaseActive()).toBe(false);
  });
});

describe("aturan resmi SNPMB 2026/2027, TKA validator, PTN, & PTS", () => {
  it("mendeteksi seluruh 11 bidang portofolio resmi SNPMB dan mengecualikan prodi non-portofolio", () => {
    expect(PORTOFOLIO_BIDANG_LIST.length).toBe(11);
    expect(deteksiBidangPortofolio("Desain Komunikasi Visual")).toBe("Seni Rupa, Desain, dan Kriya");
    expect(deteksiBidangPortofolio("Ilmu Keolahragaan")).toBe("Olahraga");
    expect(deteksiBidangPortofolio("Fotografi")).toBe("Fotografi");
    expect(deteksiBidangPortofolio("Sendratasik")).toBe("Sendratasik");
    expect(deteksiBidangPortofolio("Film dan Televisi")).toBe("Film dan Televisi");
    expect(deteksiBidangPortofolio("Kedokteran")).toBeNull();
    expect(deteksiBidangPortofolio("Teknik Industri")).toBeNull();
  });

  it("menyimpan regulasi lengkap SNPMB, PTN, KIP-K DTSEN, PTKIN, dan PTS yang konsisten", () => {
    expect(ATURAN_RESMI_SNPMB_2027.length).toBeGreaterThanOrEqual(5);
    expect(ATURAN_RESMI_SNPMB_2027.some((r) => r.ringkasan.includes("102/M/2025"))).toBe(true);
    expect(ATURAN_RESMI_SNPMB_2027.some((r) => r.ringkasan.includes("+5%"))).toBe(true);
    expect(MATRIKS_LINTAS_JALUR_LULUS_SNBP.some((m) => m.statusSetelahLolosSnbp === "Diblokir Sistem")).toBe(true);
    expect(MATRIKS_LINTAS_JALUR_LULUS_SNBP.some((m) => m.statusSetelahLolosSnbp === "Diperbolehkan")).toBe(true);
    expect(ATURAN_PTN_PTKIN_PTS.some((a) => a.kategori === "KIP-K" && a.aturanInti.includes("DTSEN") && /Desil (1–4|1-4|4)/i.test(a.aturanInti))).toBe(true);
    expect(ATURAN_PTN_PTKIN_PTS.some((a) => a.kategori === "PTS" && a.aturanInti.includes("LAM-PTKes"))).toBe(true);
    expect(PTS_MITRA_RESMI.every((p) => Array.isArray(p.jalurMasukResmi) && p.jalurMasukResmi.length >= 1)).toBe(true);
  });

  it("mensinkronkan jadwal SNPMB 2027 dan syarat TKA wajib validator SNBP", () => {
    const jadwal2027 = buildCycleJadwal(new Date("2026-12-17"));
    const snbpPengumuman = jadwal2027.find((j) => j.id === "snbp-pengumuman-2027");
    const snbtPengumuman = jadwal2027.find((j) => j.id === "snbt-pengumuman-2027");
    const spanSiswa = jadwal2027.find((j) => j.id === "span-siswa-2027");
    expect(snbpPengumuman?.mulaiISO).toBe("2027-03-30");
    expect(snbtPengumuman?.mulaiISO).toBe("2027-06-01");
    expect(jadwal2027.some((j) => j.id === "snbp-kartu-2027")).toBe(true);
    expect(jadwal2027.some((j) => j.id === "snbt-sanggah-2027")).toBe(true);
    expect(spanSiswa?.catatan).toContain("maksimal 3 PTKIN");

    expect(TKA_MAPEL_WAJIB).toEqual(["Bahasa Indonesia", "Matematika", "Bahasa Inggris"]);
    const evalKosong = evaluasiKelengkapanTKASnbp("siswa-tidak-ada", "IPA");
    expect(evalKosong.siapValidatorSnbp).toBe(false);
    expect(evalKosong.terisiCount).toBe(0);
  });
});

describe("akses serentak banyak siswa, wali kelas, Guru BK, & WAF jaringan sekolah", () => {
  it("memastikan seluruh siswa aktif, Guru BK, dan Wali Kelas dapat login tanpa kendala", () => {
    expect(SISWA.length).toBeGreaterThanOrEqual(70);

    const bk = authenticateUnified("admin", "admin123");
    expect(bk.ok).toBe(true);
    expect(bk.session?.role).toBe("admin_bk");
    expect(isRouteAllowed(bk.session?.role, "/riasec/riset", bk.session)).toBe(true);
    expect(isRouteAllowed(bk.session?.role, "/jadwal", bk.session)).toBe(true);

    const walas = authenticateUnified("walikelas", "wali123");
    expect(walas.ok).toBe(true);
    expect(walas.session?.role).toBe("wali_kelas");
    expect(isRouteAllowed(walas.session?.role, "/pemantauan", walas.session)).toBe(true);
    expect(isRouteAllowed(walas.session?.role, "/jadwal", walas.session)).toBe(true);
    expect(isRouteAllowed(walas.session?.role, "/student-care", walas.session)).toBe(false);

    for (const s of SISWA) {
      const loginNama = authenticateUnified(s.nama, "Smanuk28");
      expect(loginNama.ok, `Login gagal untuk ${s.nama}`).toBe(true);
      expect(loginNama.session?.role).toBe("siswa");
      expect(loginNama.session?.siswaId).toBe(s.id);

      const loginNis = authenticateUnified(s.nis, "Smanuk28");
      expect(loginNis.ok, `Login NIS gagal untuk ${s.nis}`).toBe(true);
      expect(loginNis.session?.siswaId).toBe(s.id);
    }

    const firstStudent = authenticateUnified(SISWA[0].nama, "Smanuk28").session!;
    expect(isRouteAllowed("siswa", "/prediksi", firstStudent)).toBe(true);
    expect(isRouteAllowed("siswa", "/persiapan-snbt", firstStudent)).toBe(true);
    expect(isRouteAllowed("siswa", "/student-care", firstStudent)).toBe(true);
    expect(isRouteAllowed("siswa", "/parent-align", firstStudent)).toBe(true);
    expect(isRouteAllowed("siswa", `/siswa/${firstStudent.siswaId}`, firstStudent)).toBe(true);
    expect(isRouteAllowed("siswa", "/siswa", firstStudent)).toBe(false);
    expect(isRouteAllowed("siswa", `/siswa/${SISWA[1].id}`, firstStudent)).toBe(false);
    expect(isRouteAllowed("siswa", "/laporan", firstStudent)).toBe(false);

    setSession(null);
  });

  it("menjamin WAF dan rate limiter mendukung beban serentak 75+ siswa pada 1 IP Wi-Fi sekolah", () => {
    // Query normal dengan kata 'dan'/'or' maupun '%' tidak boleh memicu error 500 / 403
    expect(detectMaliciousPayload(new Request("https://snbp.sch.id/ptn?q=seni+or+desain&tab=pembiayaan")).isMalicious).toBe(false);
    expect(detectMaliciousPayload(new Request("https://snbp.sch.id/ptn?q=ekonomi+and+bisnis&sort=1")).isMalicious).toBe(false);
    expect(detectMaliciousPayload(new Request("https://snbp.sch.id/nilai?q=100%")).isMalicious).toBe(false);

    // Payload serangan nyata tetap diblokir
    expect(detectMaliciousPayload(new Request("https://snbp.sch.id/ptn?q=<script>alert(1)</script>")).isMalicious).toBe(true);
    expect(detectMaliciousPayload(new Request("https://snbp.sch.id/ptn?q=' or '1'='1'")).isMalicious).toBe(true);

    // 100 request serentak dari 1 IP NAT sekolah di rute interaktif (limit 600/menit) harus diizinkan semua
    const testIpKey = "103.10.20.30:interactive";
    for (let i = 0; i < 100; i++) {
      const rl = checkRateLimit(testIpKey, { limit: 600, windowMs: 60_000 });
      expect(rl.allowed).toBe(true);
    }
  });
});

describe("sinkronisasi Eligible & Tidak Eligible Ruang Pemantauan <-> Rapor & SP <-> Data Siswa", () => {
  it("menghitung target semester aktif berdasar mayoritas sehingga pengisian awal Sem 5 tidak membuat siswa lain B3", () => {
    expect(hitungTargetSemesterAktif([5, 5, 4, 4, 4, 4, 2])).toBe(4);
    expect(hitungTargetSemesterAktif([5, 5, 5, 5, 4, 4])).toBe(5);
    expect(hitungTargetSemesterAktif([])).toBe(1);

    const hasil = hitungEligible(
      [
        { siswaId: "s1", jurusan: "IPA", rataRapor: 91, statusSP: "SP 1", dataLengkap: true, aktif: true },
        { siswaId: "s2", jurusan: "IPA", rataRapor: 90, statusSP: "SP 2", dataLengkap: true, aktif: true },
        { siswaId: "s3", jurusan: "IPA", rataRapor: 88, statusSP: "Tidak Ada", dataLengkap: true, aktif: true },
        { siswaId: "s4", jurusan: "IPA", rataRapor: 85, statusSP: "Tidak Ada", dataLengkap: true, aktif: true },
        { siswaId: "s5", jurusan: "IPA", rataRapor: 82, statusSP: "Tidak Ada", dataLengkap: false, aktif: true },
      ],
      { persen: 40, mode: "sekolah", ditetapkan: true, sp1TetapEligible: true, pembulatan: "round" },
    );
    const by = Object.fromEntries(hasil.map((x) => [x.siswaId, x.subKelompok]));
    expect(by).toEqual({ s1: "A", s2: "B2", s3: "A", s4: "B1", s5: "B3" });
  });

  it("proyeksi Rapor/SP terbaru langsung menggantikan dokumen otomatis lama dan koreksi manual tersinkron dua arah", async () => {
    const mockRow: SiswaSumber = {
      siswaId: "sync-1",
      nama: "Siswa Uji Sinkron",
      nisn: "007123456",
      jenisKelamin: "P",
      angkatan: "2027",
      tingkat: "XII",
      rombel: "XII IPA 1",
      jurusan: "IPA",
      waliKelas: "Walas 1",
      statusSP: "Tidak Ada",
      rataRapor: 90.5,
      peringkatParalel: 1,
      skorTO: [],
      usulanSubKelompok: "A",
    };

    const nonManualStaleMap = new Map([
      [
        "sync-1",
        {
          siswaId: "sync-1",
          statusEligible: "Tidak Eligible" as const,
          subKelompok: "B3" as const,
          tahapSeleksi: "Tidak Eligible" as const,
          jalurRencana: [],
          hasilAkhir: null,
          prodiDiterima: null,
          tanggalPengumuman: null,
          dikoreksiManual: false,
          riwayat: [],
        },
      ],
    ]);
    const barisAuto = bangunBaris([mockRow], [], nonManualStaleMap, []);
    expect(barisAuto[0].subKelompok).toBe("A");
    expect(barisAuto[0].tahap).toBe("Eligible");

    const manualMap = new Map([
      [
        "sync-1",
        {
          ...nonManualStaleMap.get("sync-1")!,
          dikoreksiManual: true,
        },
      ],
    ]);
    const barisManual = bangunBaris([mockRow], [], manualMap, []);
    expect(barisManual[0].subKelompok).toBe("B3");
    expect(barisManual[0].sumberStatus).toBe("manual");

    // Uji sinkron dua arah koreksiEligibleMassal -> getRekap -> resetKoreksiEligibleManual
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });
    try {
      const awal = getRekap(40);
      const topSiswa = awal.find((r) => r.eligible === "Eligible")!;
      const kuotaAwal = awal.filter((r) => r.eligible === "Eligible").length;

      await koreksiEligibleMassal([topSiswa.siswa.id], "B3", "admin_bk");
      expect(getManualSeleksiOverrides().get(topSiswa.siswa.id)?.subKelompok).toBe("B3");

      const sesudahKoreksi = getRekap(40);
      expect(sesudahKoreksi.find((r) => r.siswa.id === topSiswa.siswa.id)?.eligible).toBe("Belum Eligible");
      expect(sesudahKoreksi.filter((r) => r.eligible === "Eligible").length).toBe(kuotaAwal);

      await resetKoreksiEligibleManual([topSiswa.siswa.id], "admin_bk");
      const sesudahReset = getRekap(40);
      expect(sesudahReset.find((r) => r.siswa.id === topSiswa.siswa.id)?.eligible).toBe("Eligible");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("dataset resmi TKA Kemendikdasmen DKHTKA 2026 (_0218_2412202681011.pdf)", () => {
  it("memuat tepat 74 peserta unik yang cocok ke SISWA dan seluruhnya siap validator SNBP", () => {
    const entries = Object.entries(DKHTKA_2026_NILAI);
    expect(entries).toHaveLength(74);

    const byId = new Map(SISWA.map((s) => [s.id, s]));
    for (const [siswaId, row] of entries) {
      const siswa = byId.get(siswaId);
      expect(siswa, `ID ${siswaId} tidak ditemukan di SISWA`).toBeDefined();
      expect(Object.keys(row)).toHaveLength(5);
      for (const wajib of TKA_MAPEL_WAJIB) {
        expect(typeof row[wajib], `${siswaId} kurang ${wajib}`).toBe("number");
      }
      const ev = evaluasiKelengkapanTKASnbp(siswaId, siswa!.jurusan);
      expect(ev.siapValidatorSnbp).toBe(true);
      expect(mapelBelumTerisi(siswaId, siswa!.jurusan)).toEqual([]);
      expect(rataTKA(siswaId, siswa!.jurusan)).toBeGreaterThan(350);
    }
  });

  it("memvalidasi nilai spesifik PDF, skala 0-1000, predikat, dan proteksi cloud doc kosong lama", () => {
    expect(getTKA("S044")).toEqual({
      "Bahasa Indonesia": 487.71,
      "Bahasa Inggris": 554.56,
      Matematika: 466.73,
      Kimia: 448.62,
      Biologi: 458.09,
    });
    expect(getTKA("S040")["Bahasa Indonesia"]).toBe(622.45);
    expect(getTKA("S007")["Bahasa Inggris"]).toBe(706.11);
    expect(getTKA("S082")["Sosiologi"]).toBe(547.17);
    expect(getTKA("S050")["PPKn"]).toBe(478.45);
    expect(getTKA("S068")["Bahasa Jepang"]).toBe(564.45);
    expect(getTKA("S064")["Projek Kreatif dan Kewirausahaan"]).toBe(424.82);
    expect(getTKA("S026")["Biologi"]).toBe(508.54);
    expect(getTKA("S088")["Geografi"]).toBe(640.71);

    expect(validasiNilaiTKA("487.71")).toEqual({ valid: true, nilai: 487.71, pesan: null });
    expect(getTkaPredikat(739.62)).toBe("Baik - Istimewa");
    expect(getTkaPredikat(622.45)).toBe("Baik");
    expect(getTkaPredikat(487.71)).toBe("Memadai");
    expect(getTkaPredikat(372.14)).toBe("Kurang");

    // Dokumen cloud kosong tanpa seedVersion terbaru tidak boleh menimpa data resmi DKHTKA 2026
    expect(applyCloudTKA({ nilai: {}, updatedAt: "2026-11-28T04:21:32.563Z" })).toBe(false);
    expect(applyCloudTKA({ nilai: {}, updatedAt: "2026-12-24T01:34:17.495Z" })).toBe(false);
    expect(Object.keys(getTKA("S044"))).toHaveLength(5);

    const baselineIrt = estimasiBaselineNonTo(90.6, 575.28);
    expect(baselineIrt.estimasiIrt).toBeGreaterThanOrEqual(410);
    expect(baselineIrt.estimasiIrt).toBeLessThanOrEqual(750);

    expect(getSubtesSiswaTKA("S044", "IPA")).toEqual([
      ...TKA_MAPEL_WAJIB,
      "Kimia",
      "Biologi",
    ]);
    expect(getSubtesSiswaTKA("S044", "IPA")).toHaveLength(5);
    expect(getSubtesSiswaTKA("siswa-tidak-ada", "IPA")).toEqual(tkaMapelOf("IPA"));
  });
});

describe("pemisahan mapel IPA/IPS & Semester 5 khusus XII IPA 3 (LEGER K12-3 + Ganjil)", () => {
  it("memisahkan 14 mapel wajib IPA dan 14 mapel wajib IPS sesuai Semester 4 serta menjaga format desimal", () => {
    expect(mapelOf("IPA")).toEqual(MAPEL_IPA_LENGKAP);
    expect(mapelOf("IPA")).toHaveLength(14);
    expect(mapelOf("IPA")).not.toContain("Ekonomi");
    expect(mapelOf("IPA")).not.toContain("Geografi");
    expect(mapelOf("IPA")).not.toContain("Sosiologi");
    expect(mapelOf("IPA")).not.toContain("Informatika");

    expect(mapelOf("IPS")).toEqual(MAPEL_IPS_LENGKAP);
    expect(mapelOf("IPS")).toHaveLength(14);
    expect(mapelOf("IPS")).not.toContain("Fisika");
    expect(mapelOf("IPS")).not.toContain("Kimia");
    expect(mapelOf("IPS")).not.toContain("Biologi");
    expect(mapelOf("IPS")).not.toContain("Matematika Tingkat Lanjut");

    expect(mapelOf()).toEqual(MAPEL_UMUM);
    expect(mapelOf()).toHaveLength(18);

    expect(formatNilaiRapor(91)).toBe("91.0");
    expect(formatNilaiRapor(43.6)).toBe("43.6");
    expect(formatNilaiRapor(93.25)).toBe("93.25");
  });

  it("hanya mengisi Semester 5 pada 23 siswi XII IPA 3 dengan tepat 14 mapel IPA tanpa mempengaruhi kelas lain", () => {
    const withSem5 = SISWA.filter((s) => Object.keys(s.nilai[5] ?? {}).length > 0);
    expect(withSem5).toHaveLength(23);
    for (const s of withSem5) {
      expect(s.kelas).toBe("XII IPA 3");
      expect(s.jurusan).toBe("IPA");
      expect(Object.keys(s.nilai[5]).sort()).toEqual([...MAPEL_IPA_LENGKAP].sort());
    }

    const byId = new Map(SISWA.map((s) => [s.id, s]));
    expect(byId.get("S026")?.nilai[5]["Bahasa Indonesia"]).toBe(92.76);
    expect(byId.get("S026")?.nilai[5]["Aswaja"]).toBe(91.45);
    expect(byId.get("S040")?.nilai[5]["Fisika"]).toBe(97.72);
    expect(byId.get("S040")?.nilai[5]["Bahasa Indonesia"]).toBe(95.56);
    expect(byId.get("S047")?.kelas).toBe("XII IPA 3");
    expect(byId.get("S047")?.nilai[5]["Matematika Tingkat Lanjut"]).toBe(94.63);

    // Siswa XII IPA 1 (termasuk S024, S025, S055) dan IPS (S051, S070, S090) tetap kosong Semester 5
    for (const nonIpa3Id of ["S001", "S024", "S025", "S055", "S051", "S070", "S090"]) {
      const st = byId.get(nonIpa3Id);
      expect(st).toBeDefined();
      expect(st?.kelas).not.toBe("XII IPA 3");
      expect(Object.keys(st?.nilai[5] ?? {})).toHaveLength(0);
    }
  });
});

describe("sinkronisasi Nilai Murni Semester 3 & 4 XII IPA 1 (by nama & leger Excel)", () => {
  it("memuat nilai remedi/lengkap Semester 3 dan Semester 4 XII IPA 1 ke SISWA tanpa mengubah Semester 5", () => {
    const byId = new Map(SISWA.map((s) => [s.id, s]));

    // S004: AEP SAEFULLAH YUSUP (Excel: AEP SAEPULLAH YUSUP)
    expect(byId.get("S004")?.kelas).toBe("XII IPA 1");
    expect(byId.get("S004")?.nilai[3]["Bahasa Inggris"]).toBe(88);
    expect(byId.get("S004")?.nilai[3]["Kimia"]).toBe(88);
    expect(byId.get("S004")?.nilai[4]["Bahasa Inggris"]).toBe(88);

    // S005: AGIS ALFIANSAH (semula tidak lengkap di Sem 3)
    expect(Object.keys(byId.get("S005")?.nilai[3] ?? {}).sort()).toEqual([...MAPEL_IPA_LENGKAP].sort());
    expect(byId.get("S005")?.nilai[3]["PAI"]).toBe(86);
    expect(byId.get("S005")?.nilai[3]["Bahasa Indonesia"]).toBe(85);
    expect(byId.get("S005")?.nilai[3]["Seni Budaya"]).toBe(86);
    expect(byId.get("S005")?.nilai[3]["Kimia"]).toBe(86);
    expect(byId.get("S005")?.nilai[3]["Bahasa Arab"]).toBe(88);

    // S011: FAHRI PAISHA AMIN & S012: FAIRUS NADHIR AMRULLAH & S015: HAFIIZH AKBAR THABARANI
    expect(byId.get("S011")?.nilai[3]["Bahasa Indonesia"]).toBe(88);
    expect(byId.get("S011")?.nilai[3]["Bahasa Inggris"]).toBe(40);
    expect(byId.get("S011")?.nilai[3]["Seni Budaya"]).toBe(88);
    expect(byId.get("S011")?.nilai[3]["Kimia"]).toBe(88);
    expect(byId.get("S012")?.nilai[3]["Seni Budaya"]).toBe(88);
    expect(byId.get("S015")?.nilai[3]["Bahasa Indonesia"]).toBe(88);

    // S055: MOHAMMAD ALAM MULYAQIN (Excel: MOHAMMAD ALAMMULYAQIN)
    expect(byId.get("S055")?.kelas).toBe("XII IPA 1");
    expect(byId.get("S055")?.nilai[3]["Bahasa Inggris"]).toBe(88);
    expect(byId.get("S055")?.nilai[3]["Seni Budaya"]).toBe(88);
    expect(byId.get("S055")?.nilai[4]["Bahasa Inggris"]).toBe(90);
    expect(byId.get("S055")?.nilai[4]["Sejarah"]).toBe(90);
    expect(byId.get("S055")?.nilai[4]["Kimia"]).toBe(90);
    expect(byId.get("S055")?.nilai[4]["Aswaja"]).toBe(90);
    expect(byId.get("S055")?.nilai[4]["Seni Budaya"]).toBe(77);

    // S025: SYATHIR AN NAFI RISWANTO (12 mapel Sem 3 sesuai sel terisi Excel, 14 mapel Sem 4)
    expect(Object.keys(byId.get("S025")?.nilai[3] ?? {})).toHaveLength(12);
    expect(byId.get("S025")?.nilai[3]["Kimia"]).toBe(75);
    expect(Object.keys(byId.get("S025")?.nilai[4] ?? {}).sort()).toEqual([...MAPEL_IPA_LENGKAP].sort());

    // S005: AGIS ALFIANSAH (Sem 1: 17 mapel lengkap, Sem 2: 16 mapel tanpa Seni Budaya sesuai leger Sem 1 & 2)
    expect(Object.keys(byId.get("S005")?.nilai[1] ?? {})).toHaveLength(17);
    expect(byId.get("S005")?.nilai[1]["PAI"]).toBe(87);
    expect(byId.get("S005")?.nilai[1]["Sosiologi"]).toBe(80);
    expect(byId.get("S005")?.nilai[1]["Bahasa Arab"]).toBe(82);
    expect(Object.keys(byId.get("S005")?.nilai[2] ?? {})).toHaveLength(16);
    expect(byId.get("S005")?.nilai[2]["PAI"]).toBe(88);
    expect(byId.get("S005")?.nilai[2]["PJOK"]).toBe(89);
    expect(byId.get("S005")?.nilai[2]["Seni Budaya"]).toBeUndefined();
  });

  it("importNilaiFile mendukung leger Semester 1 & 2 lintas mapel Fase E, melewati header berulang dan nilai 0", async () => {
    const aoa = [
      ["NAMA", "LP", "PAI", "PKN", "Bhs. INDONESIA", "Sosiologi", "Fisika"],
      [4, 5, 6, 7, 8, 14, 17],
      ["AGIS ALFIANSAH", "L", 87, 84, 83, 80, 82],
      ["NAMA", "LP", "PAI", "PKN", "Bhs. INDONESIA", "Sosiologi", "Fisika"],
      ["ABIDZAR AL GHIFARI", "L", 85, 85, 85, 82, 82],
      ["ABIL HABIBURAHMAN ALKAHFI", "L", 0, 84, 83, 82, 82],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const rawBuf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const mockFile = {
      name: "Semester 1 Kelas XII IPA 1.xlsx",
      arrayBuffer: async () => rawBuf,
    } as unknown as File;

    try {
      const res = await importNilaiFile(mockFile, 5);
      expect(res.barisTidakDikenal).toEqual([]);
      // 5 sel AGIS + 5 sel ABIDZAR + 4 sel non-nol ABIL = 14 (header NAMA berulang & nilai 0 dilewati)
      expect(res.nilaiTerupdate).toBe(14);
      expect(SISWA.find((s) => s.id === "S001")?.nilai[1]["PAI"]).toBe(88);
      expect(SISWA.find((s) => s.id === "S051")?.nilai[1]["Fisika"]).toBe(82);
    } finally {
      resetNilaiRapor();
    }
  });

  it("importNilaiFile mengenali header leger Bhs. INDONESIA/PKN/MTK T.Lanjut dan mencocokkan nama siswa XII IPA 1", async () => {
    const aoa = [
      ["NISN", "NAMA", "LP", "PAI", "PKN", "Bhs. INDONESIA", "Bahasa Inggris", "Matematika", "MTK T.Lanjut", "Kimia"],
      ["", "", "", "", "", "", "", "", "", ""],
      [3, 4, 5, 6, 7, 8, 9, 10, 17, 15],
      ["97621258", "AEP SAEPULLAH YUSUP", "L", 89, 90, 87, 88, 88, 88, 88],
      ["92410476", "MOHAMMAD ALAMMULYAQIN", "L", 90, 89, 88, 88, 88, 88, 88],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const rawBuf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const mockFile = {
      name: "Semester 3 Kelas XII IPA 1.xlsx",
      arrayBuffer: async () => rawBuf,
    } as unknown as File;

    try {
      const res = await importNilaiFile(mockFile, 5);
      expect(res.siswaTerupdate).toBe(2);
      expect(res.nilaiTerupdate).toBe(14);
      expect(res.barisTidakDikenal).toEqual([]);
      expect(SISWA.find((s) => s.id === "S004")?.nilai[3]["Matematika Tingkat Lanjut"]).toBe(88);
      expect(SISWA.find((s) => s.id === "S055")?.nilai[3]["Bahasa Indonesia"]).toBe(88);
    } finally {
      resetNilaiRapor();
    }
  });
});

describe("pembaruan regulasi PTN, PTKIN, Kedinasan/Poltekkes, KIP-K, & PTS 2026/2027", () => {
  it("memuat Permendiktisaintek No. 3/2026, No. 2/2026 (DTSEN), PDSS Hybrid, dan subtes Literasi Ilmu Pengetahuan", () => {
    const lbiSpec = UTBK_SUBTEST_SPECS.find((s) => s.key === "LBI");
    expect(lbiSpec?.nama).toBe("Literasi Ilmu Pengetahuan");
    expect(lbiSpec?.jumlahSoal).toBe(30);
    expect(SUBTES.find((s) => s.key === "LBI")?.nama).toBe("Literasi Ilmu Pengetahuan");

    const kuotaRule = ATURAN_RESMI_SNPMB_2027.find((r) => r.id === "kuota-erapor");
    expect(kuotaRule?.rujukan).toContain("Permendiktisaintek No. 3/2026");
    expect(kuotaRule?.ringkasan).toContain("Hybrid");

    const kipkRule = ATURAN_PTN_PTKIN_PTS.find((r) => r.id === "kipk-dtsen-desil4");
    expect(kipkRule?.judul).toContain("Permendiktisaintek 2/2026");
    expect(kipkRule?.aturanInti).toContain("dtsen-form.bps.go.id");

    const kedinasanPoltekkesRule = ATURAN_PTN_PTKIN_PTS.find(
      (r) => r.id === "kedinasan-poltekkes",
    );
    expect(kedinasanPoltekkesRule?.aturanInti).toContain("dikdin.bkn.go.id");
    expect(kedinasanPoltekkesRule?.aturanInti).toContain("spmb-poltekkes.kemkes.go.id");
    expect(MATRIKS_LINTAS_JALUR_LULUS_SNBP.some((m) => m.jalur.includes("Poltekkes"))).toBe(true);
  });

  it("menyertakan jadwal aktif SPAN-PTKIN, Kedinasan, Poltekkes, & 10 PTS mitra Jabar/Nasional", () => {
    expect(PTS_MITRA_RESMI.length).toBeGreaterThanOrEqual(10);
    expect(PTS_MITRA_RESMI.some((p) => p.id === "unpas")).toBe(true);
    expect(PTS_MITRA_RESMI.some((p) => p.id === "ubp-karawang")).toBe(true);

    const dec25 = new Date("2026-12-25T10:00:00+07:00");
    const jadwal = getActiveJadwal(dec25);
    const categories = new Set(jadwal.items.map((j) => j.kategori));
    expect(categories.has("SNBP")).toBe(true);
    expect(categories.has("SNBT")).toBe(true);
    expect(categories.has("PTKIN")).toBe(true);
    expect(categories.has("Poltekkes")).toBe(true);
    expect(categories.has("Kedinasan")).toBe(true);
    expect(categories.has("KIP-K")).toBe(true);
    expect(categories.has("PTS")).toBe(true);
    expect(jadwal.items.some((j) => j.id === "span-akun-sekolah-2027")).toBe(true);
  });
});
