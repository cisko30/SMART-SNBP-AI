// Menggabungkan data siswa yang sudah ada (v1.0) dengan data v2.0 menjadi BarisPemantauan.
import { ringkasProfil, skorKongruensi, kategoriKongruensi, type Skor } from "./riasec";
import { hitungRisiko, type BobotRisiko, BOBOT_DEFAULT } from "./risiko";
import type { BarisPemantauan, KelengkapanTes, Pembiayaan, StatusKonseling } from "./pemantauan-filter";
import { toMillisSafe, type RiasecHasilDoc, type SeleksiStatusDoc, type KonselingDoc, type PersetujuanDoc } from "./riasec-firestore";
import type { StatusSP, SubKelompok, TahapSeleksi } from "./seleksi";
import { hitungCareFlagsSiswa, hitungExpectationGap } from "./v3-store";
import type {
  AlternativePathway,
  ParentAlignment,
  PsikotesRecord,
  PtnProdiFinance,
  SnbtStrategyPlan,
  WellbeingCheckin,
} from "@/types/v3";

export interface V3ContextMap {
  psikotesRecords?: Map<string, PsikotesRecord>;
  parentAlignments?: Map<string, ParentAlignment>;
  snbtPlans?: Map<string, SnbtStrategyPlan>;
  altPathways?: Map<string, AlternativePathway>;
  prodiFinance?: Map<string, PtnProdiFinance>;
  wellbeingBk?: WellbeingCheckin[];
}

export interface TargetProdiInfo {
  ptnId: string;
  ptnNama: string;
  ptnSingkatan: string;
  provinsi: string;
  prodiId: string;
  prodiNama: string;
  rumpun: "Saintek" | "Soshum";
  kodeRiasec: string | null;
  peluang: number;
  kategori: "Tinggi" | "Sedang" | "Rendah";
  rasioKeketatan: number;
  jumlahAlumniSnbp: number;
  totalAlumni: number;
  lintasJurusan: "Linear" | "IPA ke Soshum" | "IPS ke Saintek";
  kluster: string;
}

/** Bentuk data siswa v1.0 untuk adapter & mesin pemantauan/riset. */
export interface SiswaSumber {
  siswaId: string; nama: string; nisn: string; jenisKelamin: "L" | "P"; angkatan: string;
  tingkat: "X" | "XI" | "XII"; rombel: string; jurusan: "IPA" | "IPS"; waliKelas: string; ruangTO?: string | null;
  statusSP: StatusSP; rataRapor: number | null; peringkatParalel: number | null;
  skorTO: { tanggal: string; PU: number; PPU: number; PBM: number; PK: number; LBI: number; LBE: number; PM: number }[];
  peluangSnbp?: "Tinggi" | "Sedang" | "Rendah" | null; // dari analysis.ts untuk Pilihan 1
  kodeRiasecPilihan1?: string | null; // kodeRiasec prodi Pilihan 1 dari Database PTN
  pembiayaan?: Pembiayaan; waOrtu?: string | null; hpSiswa?: string | null;
  // ---- Field sinkronisasi lengkap SMART SNBP AI v1 -> v2 ----
  nis?: string;
  namaOrtu?: string | null;
  alamat?: string | null;
  aktif?: boolean;
  dataLengkap?: boolean;
  semesterTerisi?: number;
  perSemester?: Record<number, number>;
  skorAkademik?: number | null;
  trendRapor?: number | null;
  trendLabel?: "Naik" | "Stabil" | "Turun" | null;
  konsistensiRapor?: number | null;
  peringkatSekolah?: number | null;
  peringkatKelas?: number | null;
  mapelTerkuat?: { mapel: string; nilai: number } | null;
  mapelTerlemah?: { mapel: string; nilai: number } | null;
  nilaiMapel?: Record<string, number>;
  prestasi?: string[];
  jumlahPrestasi?: number;
  poinPrestasi?: number;
  organisasi?: string[];
  jumlahPelanggaran?: number;
  catatanPelanggaran?: string;
  catatanBK?: string;
  catatanWali?: string;
  nilaiTKA?: Record<string, number>;
  rataTKA?: number | null;
  jumlahMapelTKA?: number;
  pemetaanSnbp?: boolean;
  pemetaanSpan?: boolean;
  usulanSubKelompok?: SubKelompok;
  tampilkanEligible?: boolean;
  pilihan1?: TargetProdiInfo | null;
  pilihan2?: TargetProdiInfo | null;
  peluangKumulatif?: number | null;
  regulasiWilayahValid?: boolean | null;
  auditHierarkiStatus?: "Sangat Ideal" | "Seimbang" | "Berisiko" | "Blunder Strategi" | null;
}

const SUBTES = ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"] as const;

function dateSafe(t: Parameters<typeof toMillisSafe>[0]): Date | null {
  const ms = toMillisSafe(t);
  return ms > 0 ? new Date(ms) : null;
}

export function bangunBaris(
  siswa: SiswaSumber[],
  hasil: RiasecHasilDoc[],
  seleksi: Map<string, SeleksiStatusDoc>,
  konseling: KonselingDoc[],
  bobot: BobotRisiko = BOBOT_DEFAULT,
  sekarang = new Date(),
  persetujuan?: Map<string, PersetujuanDoc>,
  v3?: V3ContextMap,
): BarisPemantauan[] {
  const hasilPer = new Map<string, RiasecHasilDoc[]>();
  for (const h of hasil) hasilPer.set(h.siswaId, [...(hasilPer.get(h.siswaId) ?? []), h]);
  const konsPer = new Map<string, KonselingDoc[]>();
  for (const k of konseling) konsPer.set(k.siswaId, [...(konsPer.get(k.siswaId) ?? []), k]);
  const wbPer = new Map<string, WellbeingCheckin[]>();
  if (v3?.wellbeingBk) {
    for (const w of v3.wellbeingBk) wbPer.set(w.siswaId, [...(wbPer.get(w.siswaId) ?? []), w]);
  }

  return siswa.map((s) => {
    const hs = (hasilPer.get(s.siswaId) ?? [])
      .filter((h) => !h.flagTesUlang)
      .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
    const semua = hasilPer.get(s.siswaId) ?? [];
    const terakhir = hs.at(-1);
    const tingkatAda = new Set(hs.map((h) => h.tingkat));
    const perluUlang = semua.length > 0 && hs.length === 0;
    const wajib: ("X" | "XI" | "XII")[] = s.tingkat === "X" ? ["X"] : s.tingkat === "XI" ? ["X", "XI"] : ["X", "XI", "XII"];
    const kelengkapanTes: KelengkapanTes = perluUlang
      ? "Perlu tes ulang"
      : hs.length === 0
        ? "Belum"
        : wajib.every((t) => tingkatAda.has(t))
          ? "Lengkap"
          : "Sebagian";
    const pertama = hs[0];
    const hurufPertamaBerubah = pertama && terakhir && pertama !== terakhir ? pertama.kode[0] !== terakhir.kode[0] : null;
    const profil = terakhir ? ringkasProfil(terakhir.skor as Skor, terakhir.skorMentah as Skor) : null;

    const kodeP1 = s.pilihan1?.kodeRiasec ?? s.kodeRiasecPilihan1 ?? null;
    const kodeP2 = s.pilihan2?.kodeRiasec ?? null;
    const kong = profil && kodeP1 ? kategoriKongruensi(skorKongruensi(profil.kode, kodeP1)) : null;
    const kongP2 = profil && kodeP2 ? kategoriKongruensi(skorKongruensi(profil.kode, kodeP2)) : null;

    const sel = seleksi.get(s.siswaId);
    const ks = (konsPer.get(s.siswaId) ?? []).sort((a, b) => toMillisSafe(b.tanggal) - toMillisSafe(a.tanggal));
    const statusKonseling: StatusKonseling =
      ks.length === 0
        ? "Belum"
        : ks.some((k) => k.status === "Perlu tindak lanjut")
          ? "Perlu tindak lanjut"
          : ks.some((k) => k.status === "Terjadwal" && toMillisSafe(k.tanggal) >= sekarang.getTime())
            ? "Terjadwal"
            : "Selesai";
    const selesai = ks.filter((k) => k.status !== "Terjadwal");

    const toRata = s.skorTO.map((t) => SUBTES.reduce((a, k) => a + t[k], 0) / SUBTES.length);
    const toTerakhir = s.skorTO.at(-1);
    const subtesTerlemah = toTerakhir
      ? SUBTES.reduce((m, k) => (toTerakhir[k] < toTerakhir[m] ? k : m), SUBTES[0])
      : null;

    const isManualOverride = Boolean(sel?.dikoreksiManual);
    const fallbackSubKelompok: SubKelompok = s.usulanSubKelompok ?? "C";
    const subKelompok: SubKelompok = isManualOverride
      ? sel!.subKelompok
      : (s.usulanSubKelompok ?? sel?.subKelompok ?? fallbackSubKelompok);
    const fallbackTahap: TahapSeleksi =
      subKelompok === "A"
        ? "Eligible"
        : subKelompok === "C"
          ? "Belum Ditentukan"
          : "Tidak Eligible";
    const tahapTetap =
      sel?.tahapSeleksi &&
      !["Belum Ditentukan", "Eligible", "Tidak Eligible"].includes(sel.tahapSeleksi);
    const tahap: TahapSeleksi = isManualOverride
      ? (sel!.tahapSeleksi ?? fallbackTahap)
      : tahapTetap
        ? sel!.tahapSeleksi
        : fallbackTahap;
    const sumberStatus: BarisPemantauan["sumberStatus"] = isManualOverride
      ? "manual"
      : sel && sel.subKelompok === subKelompok
        ? "tersimpan"
        : "proyeksi";
    const jalurRencana = sel?.jalurRencana ?? (s.pemetaanSnbp ? ["SNBP"] : []);

    const risiko = hitungRisiko(
      {
        subKelompok,
        tahap,
        jalurRencana,
        statusSP: s.statusSP,
        skorTO: toRata,
        tanggalPengumumanEligible: dateSafe(sel?.tanggalPengumuman),
        konselingTerakhir: selesai[0] ? dateSafe(selesai[0].tanggal) : null,
        kongruensi: kong,
        profilDatar: profil ? profil.profilDatar : null,
        sekarang,
      },
      bobot,
    );

    const pDoc = persetujuan?.get(s.siswaId);
    const psiRec = v3?.psikotesRecords?.get(s.siswaId);
    const parRaw = v3?.parentAlignments?.get(s.siswaId);
    const snbtPlan = v3?.snbtPlans?.get(s.siswaId);
    const altPath = v3?.altPathways?.get(s.siswaId);
    const studentPath =
      altPath?.primaryPath ?? (snbtPlan ? "SNBT" : s.pilihan1 ? "SNBP" : undefined);
    const targetUktMax = s.pilihan1 ? v3?.prodiFinance?.get(s.pilihan1.prodiId)?.uktMax : undefined;
    const parRec: ParentAlignment | undefined = parRaw
      ? {
          ...parRaw,
          expectationGapLevel: s.pilihan1
            ? hitungExpectationGap({
                parentExpectedPath: parRaw.parentExpectedPath,
                studentPrimaryPath: studentPath,
                allowedRadius: parRaw.allowedRadius,
                targetProvinsiP1: s.pilihan1.provinsi,
                maxAffordableUkt: parRaw.maxAffordableUkt,
                targetUktMax,
                hasKipkEligibility: parRaw.hasKipkEligibility,
              })
            : parRaw.expectationGapLevel,
        }
      : undefined;
    const wbList = wbPer.get(s.siswaId) ?? [];
    const latestWb = wbList[0];
    const careFlags = v3
      ? hitungCareFlagsSiswa(s.siswaId, v3.wellbeingBk ? wbList : [], parRec)
      : [];
    const dalamPendampinganBK =
      statusKonseling === "Terjadwal" ||
      statusKonseling === "Perlu tindak lanjut" ||
      careFlags.includes("high_stress");

    const jalurGabungan = [...jalurRencana];
    if (altPath?.primaryPath && !jalurGabungan.includes(altPath.primaryPath as never)) {
      if (altPath.primaryPath === "PTKIN") jalurGabungan.push("SPAN-PTKIN");
      else if (altPath.primaryPath === "MANDIRI") jalurGabungan.push("Mandiri");
      else if (altPath.primaryPath === "VOKASI_KEDINASAN") jalurGabungan.push("Kedinasan");
      else if (altPath.primaryPath === "PTS") jalurGabungan.push("PTS");
      else if (altPath.primaryPath === "SNBT" && !jalurGabungan.includes("SNBT")) jalurGabungan.push("SNBT");
    }

    const pembiayaanAktual: Pembiayaan =
      parRec?.hasKipkEligibility ? "Minat KIP-K" : s.pembiayaan ?? "Tidak ada data";

    return {
      siswaId: s.siswaId,
      nama: s.nama,
      nisn: s.nisn,
      jenisKelamin: s.jenisKelamin,
      angkatan: s.angkatan,
      tingkat: s.tingkat,
      rombel: s.rombel,
      jurusan: s.jurusan,
      waliKelas: s.waliKelas,
      ruangTO: s.ruangTO ?? null,
      subKelompok,
      tahap,
      jalurRencana: jalurGabungan,
      kodeRiasec: profil?.kode ?? null,
      kongruensi: kong,
      profilDatar: profil ? profil.profilDatar : null,
      kelengkapanTes,
      hurufPertamaBerubah,
      rataRapor: s.rataRapor,
      peringkatParalel: s.peringkatParalel,
      rataTO: toRata.length ? Math.round(toRata.at(-1)!) : null,
      subtesTerlemah,
      peluangSnbp: s.peluangSnbp ?? s.pilihan1?.kategori ?? null,
      statusSP: s.statusSP,
      statusKonseling,
      risiko,
      pembiayaan: pembiayaanAktual,
      waOrtu: s.waOrtu ?? null,
      hpSiswa: s.hpSiswa ?? null,
      // ---- Field sinkronisasi lengkap ----
      nis: s.nis,
      namaOrtu: s.namaOrtu ?? null,
      alamat: s.alamat ?? null,
      sumberStatus,
      dataLengkap: s.dataLengkap,
      semesterTerisi: s.semesterTerisi,
      perSemester: s.perSemester,
      trendRapor: s.trendRapor ?? null,
      trendLabel: s.trendLabel ?? null,
      konsistensiRapor: s.konsistensiRapor ?? null,
      peringkatSekolah: s.peringkatSekolah ?? null,
      peringkatKelas: s.peringkatKelas ?? null,
      mapelTerkuat: s.mapelTerkuat ?? null,
      mapelTerlemah: s.mapelTerlemah ?? null,
      jumlahPrestasi: s.jumlahPrestasi ?? s.prestasi?.length ?? 0,
      prestasi: s.prestasi,
      poinPrestasi: s.poinPrestasi,
      organisasi: s.organisasi,
      rataTKA: s.rataTKA ?? null,
      jumlahMapelTKA: s.jumlahMapelTKA ?? 0,
      pemetaanSnbp: s.pemetaanSnbp,
      pemetaanSpan: s.pemetaanSpan,
      jumlahKonseling: ks.length,
      persetujuanRiset: Boolean(pDoc?.ortuSetuju && pDoc.cakupan?.includes("riset")),
      persetujuanKonseling: Boolean(pDoc?.ortuSetuju && pDoc.cakupan?.includes("konseling")),
      pilihan1Label: s.pilihan1 ? `${s.pilihan1.ptnSingkatan} · ${s.pilihan1.prodiNama}` : null,
      pilihan1PtnSingkatan: s.pilihan1?.ptnSingkatan ?? null,
      pilihan1ProdiNama: s.pilihan1?.prodiNama ?? null,
      pilihan1Peluang: s.pilihan1?.peluang ?? null,
      pilihan1Keketatan: s.pilihan1?.rasioKeketatan ?? null,
      pilihan1AlumniSnbp: s.pilihan1?.jumlahAlumniSnbp ?? null,
      kodeRiasecPilihan1: kodeP1,
      pilihan2Label: s.pilihan2 ? `${s.pilihan2.ptnSingkatan} · ${s.pilihan2.prodiNama}` : null,
      pilihan2PtnSingkatan: s.pilihan2?.ptnSingkatan ?? null,
      pilihan2ProdiNama: s.pilihan2?.prodiNama ?? null,
      pilihan2Peluang: s.pilihan2?.peluang ?? null,
      kodeRiasecPilihan2: kodeP2,
      kongruensiPilihan2: kongP2,
      peluangKumulatif: s.peluangKumulatif ?? null,
      lintasJurusan: s.pilihan1?.lintasJurusan ?? null,
      regulasiWilayahValid: s.regulasiWilayahValid ?? null,
      auditHierarkiStatus: s.auditHierarkiStatus ?? null,
      hasilAkhir: sel?.hasilAkhir ?? null,
      prodiDiterima: sel?.prodiDiterima ?? null,
      kodeX: hs.find((h) => h.tingkat === "X")?.kode ?? null,
      kodeXI: hs.find((h) => h.tingkat === "XI")?.kode ?? null,
      kodeXII: hs.find((h) => h.tingkat === "XII")?.kode ?? null,
      diferensiasi: profil?.diferensiasi ?? null,
      konsistensiRiasec: profil?.konsistensi ?? null,
      // ---- Field Ekosistem Care, Psikotes & Pasca-SNBP (v3.0) ----
      careFlags,
      dalamPendampinganBK,
      gayaBelajar: psiRec?.learningStyle ?? null,
      iqCategory: psiRec?.iqCategory ?? null,
      iqScore: psiRec?.iqScore ?? null,
      expectationGap: parRec?.expectationGapLevel ?? null,
      firstGen: Boolean(parRec?.isFirstGenCollege),
      maxUktOrtu: parRec?.maxAffordableUkt ?? null,
      jalurUtamaV3: altPath?.primaryPath ?? (snbtPlan ? "SNBT" : null),
      wellbeingMoodTerakhir: v3?.wellbeingBk && latestWb ? latestWb.moodLevel : null,
      selfEfficacyTerakhir: v3?.wellbeingBk && latestWb ? latestWb.selfEfficacyScore : null,
      stresorUtama: v3?.wellbeingBk && latestWb ? (latestWb.primaryStressor ?? null) : null,
    };
  });
}
