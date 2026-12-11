import { describe, it, expect } from "vitest";
import { hitungSkor, skorKongruensi, kategoriKongruensi, hitungKonsistensi, cekKualitas, ringkasProfil, TIPE } from "../riasec";
import { BUTIR_RIASEC, acakButir } from "../riasec-items";
import { mannWhitney, chiSquare, spearman, fisher2x2, kruskalWallis, sensor, simpanganBaku, kuartil, pearsonUji, benjaminiHochberg, regresiLinear, cronbachAlpha } from "../riset-stats";
import { hitungEligible } from "../seleksi";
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
import { PTN_LIST, PRODI_LIST, ptnById } from "../data";
import { BEASISWA_RESMI, PTS_MITRA_RESMI, rekomendasiBeasiswaUntukSiswa } from "@/data/beasiswa-resmi";
import { buildCycleJadwal } from "../jadwal";
import { hitungExpectationGap } from "../v3-store";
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
});
