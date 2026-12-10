import { describe, it, expect } from "vitest";
import { hitungSkor, skorKongruensi, kategoriKongruensi, hitungKonsistensi, cekKualitas, ringkasProfil, TIPE } from "../riasec";
import { BUTIR_RIASEC, acakButir } from "../riasec-items";
import { mannWhitney, chiSquare, spearman, fisher2x2, kruskalWallis, sensor, simpanganBaku, kuartil, pearsonUji, benjaminiHochberg } from "../riset-stats";
import { hitungEligible } from "../seleksi";
import { hitungRisiko } from "../risiko";
import { dariURL, keURL, terapkanFilter, tautanWA } from "../pemantauan-filter";
import { bangunBaris, type SiswaSumber } from "../pemantauan-data";
import { bangunLaporanRiset, buatPaketEksporRiset } from "../riset-engine";
import { tebakKodeProdi } from "../prodi-riasec";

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
