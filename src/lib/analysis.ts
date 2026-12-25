// Mesin analisis & prediksi SMART SNBP AI (berbasis nilai murni semester 1-5)
import {
  ALUMNI,
  PRODI_LIST,
  PTN_LIST,
  SEMESTERS,
  SISWA,
  getPtnTier,
  mapelOf,
  ptnById,
  subscribeSiswa,
  type JurusanPTN,
  type Siswa,
  type PTN,
  type AlumniItem,
} from "./data";
import { getTkaPredikat, rataTKA } from "./tka";
import { skorKongruensi } from "./riasec";
import { tebakKodeProdi } from "./prodi-riasec";
import { getCachedProdiOverrides, getManualSeleksiOverrides, subscribeSeleksiSync } from "./riasec-firestore";
import { getProfilSekolah, subscribeProfil } from "./profil-sekolah";
import { hitungTargetSemesterAktif, LABEL_SUBKELOMPOK } from "./seleksi";
import { deteksiBidangPortofolio } from "@/data/regulasi-snpmb";

function bonusKongruensiRiasec(
  kodeRiasecSiswa: string | null | undefined,
  prodi: JurusanPTN,
): number {
  if (!kodeRiasecSiswa) return 0;
  const kodeProdi =
    getCachedProdiOverrides().get(prodi.id)?.kodeRiasec ?? tebakKodeProdi(prodi.nama);
  if (!kodeProdi) return 0;
  return 0.1 * skorKongruensi(kodeRiasecSiswa, kodeProdi);
}

export type Kategori = "Sangat Tinggi" | "Tinggi" | "Sedang" | "Rendah" | "Sangat Rendah";
export type StatusEligible = "Eligible" | "Cadangan" | "Belum Eligible" | "Diskualifikasi (Ada SP)";

export interface RekapSiswa {
  siswa: Siswa;
  /** rata-rata seluruh nilai murni per semester (untuk grafik saja) */
  perSemester: { semester: number; nilai: number }[];
  skor: number; // skor akademik gabungan (bobot semester menaik)
  trend: number; // selisih semester terakhir - semester 1
  trendLabel: "Naik" | "Turun" | "Stabil";
  konsistensi: number; // 0-100, makin tinggi makin stabil
  terkuat: { mapel: string; nilai: number };
  terlemah: { mapel: string; nilai: number };
  poinPrestasi: number;
  rankSekolah: number;
  rankJurusan: number;
  rankKelas: number;
  eligible: StatusEligible;
  statusSP: "Tidak Ada" | "SP 1" | "SP 2" | "SP 3";
  jumlahPelanggaran: number;
  catatanPelanggaran: string;
  bebasPelanggaran: boolean;
  alasanStatus?: string;
  risiko: boolean;
}

const BOBOT_SEMESTER: Record<number, number> = { 1: 0.15, 2: 0.18, 3: 0.20, 4: 0.22, 5: 0.25 };

function meanOf(values: number[]) {
  return values.reduce((a, b) => a + b, 0) / (values.length || 1);
}

export function nilaiSemester(s: Siswa, semester: number) {
  return meanOf(Object.values(s.nilai[semester] ?? {}));
}

export function rataMapel(s: Siswa, mapel: string) {
  const vals = SEMESTERS.map((sem) => s.nilai[sem]?.[mapel]).filter(
    (v): v is number => typeof v === "number",
  );
  return vals.length ? meanOf(vals) : 0;
}

export function skorAkademik(s: Siswa) {
  // Hanya hitung bobot dari semester yang sudah memiliki nilai
  const activeSemesters = SEMESTERS.filter(
    (sem) => Object.keys(s.nilai[sem] ?? {}).length > 0,
  );
  if (activeSemesters.length === 0) return 0;

  const totalBobot = activeSemesters.reduce((acc, sem) => acc + BOBOT_SEMESTER[sem], 0);
  const weightedSum = activeSemesters.reduce(
    (acc, sem) => acc + nilaiSemester(s, sem) * BOBOT_SEMESTER[sem],
    0,
  );
  return totalBobot > 0 ? weightedSum / totalBobot : 0;
}

export function poinPrestasi(s: Siswa) {
  return Math.min(6, s.prestasi.length * 2.5 + s.organisasi.length * 0.5);
}

function buildRekap(persenEligible: number): RekapSiswa[] {
  const base = SISWA.map((siswa) => {
    // Ambil semester yang terisi nilai untuk analisis tren & konsistensi
    const activeSemesters = SEMESTERS.filter(
      (sem) => Object.keys(siswa.nilai[sem] ?? {}).length > 0,
    );
    const targetSemesters = activeSemesters.length > 0 ? activeSemesters : [1];

    const perSemester = SEMESTERS.map((sem) => ({
      semester: sem,
      nilai: Math.round(nilaiSemester(siswa, sem) * 100) / 100,
    }));

    const filledValues = targetSemesters.map((sem) => nilaiSemester(siswa, sem));
    const trend = filledValues[filledValues.length - 1] - filledValues[0];
    const avg = meanOf(filledValues);
    const diffs = filledValues.slice(1).map((v, i) => v - filledValues[i]);
    const avgDiff = diffs.length ? meanOf(diffs) : 0;
    const swingVarians = diffs.length ? meanOf(diffs.map((d) => (d - avgDiff) ** 2)) : 0;
    const konsistensi = Math.round(
      Math.max(50, Math.min(99, 98 - swingVarians * 4 - (trend < -1 ? Math.abs(trend) * 3 : 0))),
    );
    const mapels = mapelOf(siswa.jurusan)
      .map((m) => ({ mapel: m, nilai: Math.round(rataMapel(siswa, m) * 10) / 10 }))
      .sort((a, b) => b.nilai - a.nilai);
    return {
      siswa,
      perSemester,
      skor: Math.round(skorAkademik(siswa) * 100) / 100,
      trend: Math.round(trend * 10) / 10,
      trendLabel: (trend > 1 ? "Naik" : trend < -1 ? "Turun" : "Stabil") as RekapSiswa["trendLabel"],
      konsistensi,
      terkuat: mapels[0],
      terlemah: mapels[mapels.length - 1],
      poinPrestasi: poinPrestasi(siswa),
    };
  });

  // Pemeringkatan siswa eligible SNBP sesuai pedoman SNPMB: berdasarkan skor akademik rapor;
  // poin prestasi hanya sebagai pembanding (tie-breaker) apabila skor rapor sama persis.
  const semCountsAktif = base
    .filter((b) => b.siswa.aktif !== false)
    .map((b) => SEMESTERS.filter((sem) => Object.keys(b.siswa.nilai[sem] ?? {}).length > 0).length);
  const targetSemSekolah = hitungTargetSemesterAktif(semCountsAktif);
  const manualOverrides = getManualSeleksiOverrides();

  const urut = [...base].sort((a, b) => {
    if (b.skor !== a.skor) return b.skor - a.skor;
    return b.poinPrestasi - a.poinPrestasi;
  });
  const totalAktifKuota = urut.filter((x) => x.siswa.aktif !== false).length || urut.length;
  const kuota = Math.round((totalAktifKuota * persenEligible) / 100);
  const kuotaCadangan = Math.round(kuota * 0.25);

  let eligibleTerisi = 0;
  let cadanganTerisi = 0;

  const rekap: RekapSiswa[] = urut.map((r, i) => {
    const s = r.siswa;
    const manual = manualOverrides.get(s.id);
    const semTerisiCount = SEMESTERS.filter((sem) => Object.keys(s.nilai[sem] ?? {}).length > 0).length;
    const biodataOk = Boolean(s.nisn.trim() && s.nama.trim() && s.kelas.trim());
    const dataLengkap =
      s.aktif !== false && semTerisiCount > 0 && biodataOk && semTerisiCount >= targetSemSekolah;

    // SP 1: siswa MASIH BISA masuk ke kuota eligible (dalam pembinaan)
    // SP 2 atau SP 3: sanksi berat yang mendiskualifikasi dari kuota eligible
    const hasSP2Atau3 = s.statusSP === "SP 2" || s.statusSP === "SP 3";
    const hasPelanggaranBerat = typeof s.jumlahPelanggaran === "number" && s.jumlahPelanggaran >= 50;
    const didiskualifikasi = hasSP2Atau3 || hasPelanggaranBerat;
    const hasSP1 = s.statusSP === "SP 1";
    const hasPelanggaranRingan = Boolean(
      (typeof s.jumlahPelanggaran === "number" && s.jumlahPelanggaran > 0 && s.jumlahPelanggaran < 50) ||
      (s.catatanPelanggaran && s.catatanPelanggaran.trim().length > 0 && !hasSP2Atau3)
    );
    const adaCatatan = Boolean(hasSP1 || hasPelanggaranRingan || didiskualifikasi);

    let statusEligible: StatusEligible;
    let alasanStatus: string;

    if (manual?.dikoreksiManual) {
      if (manual.subKelompok === "A" || manual.statusEligible === "Eligible") {
        statusEligible = "Eligible";
        eligibleTerisi++;
        alasanStatus =
          "Ditetapkan Eligible SNBP secara manual oleh Guru BK (tersinkron dengan Ruang Pemantauan).";
      } else if (manual.subKelompok === "B2") {
        statusEligible = "Diskualifikasi (Ada SP)";
        alasanStatus =
          "Ditetapkan Tidak Eligible (Kedisiplinan) oleh Guru BK di Ruang Pemantauan.";
      } else {
        statusEligible = "Belum Eligible";
        alasanStatus = `Ditetapkan ${LABEL_SUBKELOMPOK[manual.subKelompok]} oleh Guru BK di Ruang Pemantauan.`;
      }
    } else if (s.aktif === false) {
      statusEligible = "Belum Eligible";
      alasanStatus = "Siswa berstatus nonaktif.";
    } else if (!dataLengkap) {
      statusEligible = "Belum Eligible";
      alasanStatus = `Administrasi rapor/biodata belum lengkap (${semTerisiCount}/${targetSemSekolah} semester terisi).`;
    } else if (didiskualifikasi) {
      statusEligible = "Diskualifikasi (Ada SP)";
      const detailSanksi = hasSP2Atau3 ? s.statusSP : "Pelanggaran Berat";
      alasanStatus = `Didiskualifikasi dari kuota eligible SNBP karena menerima ${detailSanksi}. Ketentuan sekolah: SP 2 dan SP 3 menggugurkan hak eligible.`;
    } else if (eligibleTerisi < kuota) {
      statusEligible = "Eligible";
      eligibleTerisi++;
      alasanStatus = hasSP1
        ? `Memenuhi kuota ${persenEligible}% (Peringkat #${eligibleTerisi}) dengan catatan SP 1 (masih diperbolehkan eligible dalam pembinaan).`
        : `Peringkat #${eligibleTerisi} dari kuota ${kuota} siswa (${persenEligible}%) dan tertib disiplin.`;
    } else if (cadanganTerisi < kuotaCadangan) {
      statusEligible = "Cadangan";
      cadanganTerisi++;
      alasanStatus = hasSP1
        ? `Masuk dalam kuota cadangan SNBP (dengan catatan SP 1).`
        : `Masuk dalam kuota cadangan SNBP.`;
    } else {
      statusEligible = "Belum Eligible";
      alasanStatus = `Peringkat nilai belum mencapai batas kuota eligible (${persenEligible}%).`;
    }

    return {
      ...r,
      rankSekolah: i + 1,
      rankJurusan: 0,
      rankKelas: 0,
      eligible: statusEligible,
      statusSP: s.statusSP ?? "Tidak Ada",
      jumlahPelanggaran: s.jumlahPelanggaran ?? 0,
      catatanPelanggaran: s.catatanPelanggaran ?? "",
      bebasPelanggaran: !adaCatatan,
      alasanStatus,
      risiko: r.trend < -2 || r.skor < 75 || didiskualifikasi,
    };
  });

  const counters: Record<string, number> = {};
  rekap.forEach((r) => {
    const kj = `J:${r.siswa.jurusan}`;
    const kk = `K:${r.siswa.kelas}`;
    counters[kj] = (counters[kj] ?? 0) + 1;
    counters[kk] = (counters[kk] ?? 0) + 1;
    r.rankJurusan = counters[kj];
    r.rankKelas = counters[kk];
  });

  return rekap;
}

const cache = new Map<number, RekapSiswa[]>();
let rekapVersion = 0;
const rekapListeners = new Set<() => void>();

export function subscribeRekap(fn: () => void): () => void {
  rekapListeners.add(fn);
  return () => {
    rekapListeners.delete(fn);
  };
}

export function getRekapVersion(): number {
  return rekapVersion;
}

export function getRekap(persenEligible?: number): RekapSiswa[] {
  const persen = persenEligible ?? (getProfilSekolah().kuotaSnbpPersen || 40);
  if (!cache.has(persen)) cache.set(persen, buildRekap(persen));
  return cache.get(persen)!;
}

export function resetRekapCache() {
  cache.clear();
  alumniCache.clear();
  rekapVersion += 1;
  rekapListeners.forEach((fn) => fn());
}

subscribeSiswa(() => {
  resetRekapCache();
});
subscribeSeleksiSync(() => {
  resetRekapCache();
});
subscribeProfil(() => {
  resetRekapCache();
});

export function getRekapById(id: string, persen?: number) {
  return getRekap(persen).find((r) => r.siswa.id === id);
}

// ---------- Prediksi peluang ----------
export interface EfekUrutanPilihan {
  pilihanKe: "1" | "2";
  faktorDayaSerap: number;
  penjelasan: string;
  status: "Optimal" | "Peringatan" | "Bahaya (Blunder)";
  labelDayaSerap: string;
  tierPTN: number;
  catatan: string;
}

export interface HasilPrediksi {
  peluang: number; // 0-100
  confidence: number; // 0-100
  kategori: Kategori;
  faktor: { label: string; nilai: number }[]; // radar chart 0-100
  narasi: string[];
  regulasi: string[];
  rasioKeketatan: number;
  nilaiPendukung: number;
  linearitas: number; // 0-100 kesesuaian mapel pendukung
  lintasJurusan: "Linear" | "IPA ke Soshum" | "IPS ke Saintek";
  alumniAda: boolean;
  jumlahAlumni: number;
  jumlahAlumniSnbp: number;
  hasSem5: boolean;
  rataTka: number | null;
  rekomendasiAksi: string;
  pilihanKe: "1" | "2";
  efekUrutan: EfekUrutanPilihan;
  passingGradeTarget: number;
  selisihGrade: number;
  wajibPortofolio: string | null;
}

/** Hitung patokan nilai target terkalibrasi (menggabungkan rasio keketatan + Tier PTN). */
export function hitungPassingGradeTarget(prodi: JurusanPTN): number {
  const tier = getPtnTier(prodi.ptnId);
  const tierFloor = tier === 1 ? 91.0 : tier === 2 ? 88.5 : tier === 3 ? 85.0 : 78.0;
  return Math.round(Math.max(prodi.gradeSekarang, tierFloor) * 10) / 10;
}

function logistic(x: number) {
  return 1 / (1 + Math.exp(-x));
}

interface AlumniRekamSummary {
  total: number;
  snbpCount: number;
  spanCount: number;
  raporCount: number;
  snbtCount: number;
  mandiriCount: number;
  snbpEquivalent: number;
}

const alumniCache = new Map<string, AlumniRekamSummary>();
let alumniIndexedRef: AlumniItem[] | null = null;
let alumniByKey = new Map<string, AlumniItem[]>();

function ensureAlumniIndex() {
  if (alumniIndexedRef === ALUMNI && alumniByKey.size > 0) return;
  alumniIndexedRef = ALUMNI;
  alumniByKey = new Map();
  for (const a of ALUMNI) {
    const k = a.ptn.toLowerCase().trim();
    const arr = alumniByKey.get(k);
    if (arr) arr.push(a);
    else alumniByKey.set(k, [a]);
  }
}

function hitungRekamAlumni(ptn: PTN | undefined, ptnId: string): AlumniRekamSummary {
  const s = (ptn?.singkatan ?? "").toLowerCase().trim();
  const n = (ptn?.nama ?? "").toLowerCase().trim();
  const idLow = ptnId.toLowerCase().trim();
  const cacheKey = `${idLow}|${s}|${n}`;
  const cached = alumniCache.get(cacheKey);
  if (cached) return cached;

  ensureAlumniIndex();
  const seen = new Set<AlumniItem>();
  for (const key of [s, n, idLow]) {
    if (!key) continue;
    for (const a of alumniByKey.get(key) ?? []) {
      seen.add(a);
    }
  }

  let snbpCount = 0;
  let spanCount = 0;
  let snbtCount = 0;
  let mandiriCount = 0;

  for (const a of seen) {
    const j = a.jalur.toUpperCase();
    if (j.includes("SNBP")) snbpCount++;
    else if (j.includes("SPAN")) spanCount++;
    else if (j.includes("SNBT")) snbtCount++;
    else if (j.includes("MANDIRI") || j.includes("UM-PTKIN") || j.includes("POLTEK")) mandiriCount++;
  }

  // Jalur rapor (SNBP/SPAN) memberi bukti langsung Indeks Sekolah; SNBT/Mandiri hanya konteks sekunder.
  const snbpEquivalent = snbpCount * 1.0 + spanCount * 0.7 + snbtCount * 0.35 + mandiriCount * 0.1;
  const out: AlumniRekamSummary = {
    total: seen.size,
    snbpCount,
    spanCount,
    raporCount: snbpCount + spanCount,
    snbtCount,
    mandiriCount,
    snbpEquivalent,
  };
  alumniCache.set(cacheKey, out);
  return out;
}

export function kategoriOf(p: number): Kategori {
  if (p >= 74) return "Sangat Tinggi";
  if (p >= 60) return "Tinggi";
  if (p >= 42) return "Sedang";
  if (p >= 25) return "Rendah";
  return "Sangat Rendah";
}

export function rataMapelPendukung(
  siswa: Siswa,
  prodi: JurusanPTN,
  override?: Record<string, number>,
) {
  const tersedia = prodi.mapelPendukung.filter((m) => mapelOf(siswa.jurusan).includes(m));
  const pakai = tersedia.length ? tersedia : ["Matematika", "Bahasa Indonesia", "Bahasa Inggris"];
  return meanOf(
    pakai.map((m) => (override?.[m] !== undefined ? override[m] : rataMapel(siswa, m))),
  );
}

export function prediksi(
  rekap: RekapSiswa,
  prodi: JurusanPTN,
  override?: Record<string, number>,
  totalSiswa = getRekap().length,
  pilihanKe: "1" | "2" = "1",
): HasilPrediksi {
  const { siswa } = rekap;
  const pendukung = rataMapelPendukung(siswa, prodi, override);
  const rasio = prodi.peminat / Math.max(1, prodi.diterima);
  const ptn = ptnById(prodi.ptnId);
  const tier = getPtnTier(prodi.ptnId);

  // Rekam jejak alumni sekolah di kampus ini (dibedakan per jalur seleksi)
  const alumniInfo = hitungRekamAlumni(ptn, prodi.ptnId);
  const adaAlumni = alumniInfo.total > 0;

  // Deteksi Lintas Jurusan
  let lintasJurusan: HasilPrediksi["lintasJurusan"] = "Linear";
  let penaltiLintas = 1.0;
  if (siswa.jurusan === "IPS" && prodi.rumpun === "Saintek") {
    lintasJurusan = "IPS ke Saintek";
    penaltiLintas = ["Kedokteran", "Kedokteran Gigi", "Farmasi", "Teknik Elektro", "Teknik Sipil", "Teknik Mesin", "Teknik Kimia"].includes(prodi.nama)
      ? 0.45
      : 0.65;
  } else if (siswa.jurusan === "IPA" && prodi.rumpun === "Soshum") {
    lintasJurusan = "IPA ke Soshum";
    penaltiLintas = 0.88;
  }

  // Linearitas: keselarasan mapel pendukung terhadap rata-rata semua mapel
  const rataSemua = meanOf(
    mapelOf(siswa.jurusan).map((m) =>
      override?.[m] !== undefined ? override[m] : rataMapel(siswa, m),
    ),
  );
  const linearitas = clamp(50 + (pendukung - rataSemua) * 10);

  const passingGradeTarget = hitungPassingGradeTarget(prodi);
  const selisihGrade = Math.round((pendukung - passingGradeTarget) * 10) / 10;

  // Skor kesiapan berjangkar pada patokan target terkalibrasi (bukan garis lurus 70..95)
  const fAkademik = logistic((rekap.skor - (passingGradeTarget - 1.5)) / 3.0) * 100;
  const fPendukung = logistic(selisihGrade / 3.0) * 100;
  const fRanking = clamp(100 - ((rekap.rankSekolah - 1) / Math.max(1, totalSiswa - 1)) * 100);
  const fTrend = clamp(45 + rekap.trend * 5);
  const fPrestasi = clamp((rekap.poinPrestasi / 6) * 100);
  const fKeketatan = clamp(106 - Math.log10(Math.max(1.5, rasio)) * 42);
  const fAlumni = clamp(
    24 + Math.min(48, alumniInfo.snbpEquivalent * 9) + clamp(selisihGrade * 3.5, -20, 22),
  );

  // Kesiapan akademik & portofolio komposit
  const readiness =
    fAkademik * 0.22 +
    fPendukung * 0.28 +
    linearitas * 0.08 +
    fRanking * 0.14 +
    fTrend * 0.06 +
    fPrestasi * 0.07 +
    fAlumni * 0.15;

  // Selektivitas nasional (1 / rasio) + Tier PTN + Penalti defisit nilai pendukung
  const kFactor = clamp(1.06 - Math.log10(Math.max(1.5, rasio)) * 0.28, 0.44, 1.0);
  const tierFactor = tier === 1 ? 0.76 : tier === 2 ? 0.87 : tier === 3 ? 0.96 : 1.0;
  const gapPenalty = selisihGrade < 0 ? Math.max(0.55, 1 + selisihGrade * 0.045) : 1.0;
  const akredFactor = prodi.akreditasi === "Unggul" ? 0.97 : 1.0;

  // Kelengkapan Semester 5 & Validasi TKA (aturan terbaru SNPMB/Kemendikdasmen)
  const hasSem5 = Object.keys(siswa.nilai[5] ?? {}).length > 0;
  const rataTka = rataTKA(siswa.id, siswa.jurusan);
  const sem5Factor = hasSem5 ? 1.0 : 0.96;
  let tkaFactor = 0.96;
  if (rataTka !== null) {
    if (rataTka > 100) {
      // Skala resmi DKHTKA 0-1000 (Kemendikdasmen: <400 Kurang, 400-599 Memadai, 600-729 Baik, >=730 Istimewa)
      if (rataTka >= 600) tkaFactor = Math.min(1.04, 1.0 + (rataTka - 600) * 0.0002);
      else if (rataTka >= 500) tkaFactor = 0.97 + ((rataTka - 500) / 100) * 0.03;
      else if (rataTka >= 420) tkaFactor = 0.93 + ((rataTka - 420) / 80) * 0.04;
      else tkaFactor = rekap.skor >= 88 ? 0.85 : 0.89;
    } else {
      if (rataTka >= 72) tkaFactor = Math.min(1.04, 1.0 + (rataTka - 75) * 0.002);
      else if (rataTka < 60 && rekap.skor >= 88) tkaFactor = 0.85;
      else tkaFactor = 0.9;
    }
  }

  // Analisis Daya Serap & Posisi Urutan Pilihan (Pilihan 1 vs Pilihan 2)
  let faktorPilihan2 = 1.0;
  let statusUrutan: EfekUrutanPilihan["status"] = "Optimal";
  let labelDayaSerap = "Daya Serap Kuota Penuh (Pilihan 1)";
  let penjelasanUrutan = "Sebagai Pilihan 1, berkas diseleksi pada tahap pertama dengan alokasi daya tampung 100% penuh.";

  if (pilihanKe === "2") {
    if (tier === 1) {
      faktorPilihan2 = 0.34;
      statusUrutan = "Bahaya (Blunder)";
      labelDayaSerap = "Daya Serap Pilihan 2 Nyaris 0% (Tier 1 Flagship)";
      penjelasanUrutan = `PERINGATAN KRITIS: Kampus ${ptn?.singkatan ?? "ini"} (Tier 1) hampir 100% mengisi kuota dari pelamar Pilihan 1. Menempatkan prodi ini di Pilihan 2 berisiko tinggi gugur otomatis karena kuota habis di tahap 1.`;
    } else if (tier === 2) {
      faktorPilihan2 = 0.7;
      statusUrutan = "Peringatan";
      labelDayaSerap = "Daya Serap Pilihan 2 Terbatas (~15%)";
      penjelasanUrutan = `Kampus ${ptn?.singkatan ?? "ini"} (Tier 2) sangat kompetitif; porsi kuota untuk Pilihan 2 hanya sekitar 10-15%. Peluang terkoreksi lebih ketat.`;
    } else if (tier === 3) {
      faktorPilihan2 = 0.88;
      statusUrutan = "Optimal";
      labelDayaSerap = "Daya Serap Pilihan 2 Terbuka (~30%)";
      penjelasanUrutan = `Kampus ${ptn?.singkatan ?? "ini"} (Tier 3) cukup akomodatif terhadap pelamar Pilihan 2 dengan peluang penerimaan realistis.`;
    } else {
      faktorPilihan2 = 0.94;
      statusUrutan = "Optimal";
      labelDayaSerap = "Daya Serap Pilihan 2 Sangat Terbuka (Ideal Safety Net)";
      penjelasanUrutan = `Kampus ${ptn?.singkatan ?? "ini"} (Tier 4 / Politeknik / PTKIN / Daerah) lebih ramah bagi pelamar Pilihan 2, namun tetap menyaring dari sisa kuota tahap 1.`;
    }
  }

  let peluang =
    readiness *
    kFactor *
    tierFactor *
    gapPenalty *
    akredFactor *
    penaltiLintas *
    sem5Factor *
    tkaFactor *
    faktorPilihan2;

  // Batas realistis berdasarkan Tier, Keketatan, & Status Kuota Eligible Sekolah
  let cap =
    tier === 1
      ? 58
      : tier === 2
        ? alumniInfo.snbpCount > 0
          ? 68
          : 60
        : tier === 3
          ? 76
          : 82;
  if (!hasSem5) cap -= 3;
  if (rasio >= 35) cap = Math.min(cap, selisihGrade < 0 ? 40 : 54);

  if (rekap.eligible === "Diskualifikasi (Ada SP)") {
    peluang = 0;
  } else if (rekap.eligible === "Belum Eligible") {
    peluang = Math.min(24, peluang * 0.35);
  } else if (rekap.eligible === "Cadangan") {
    peluang = Math.min(46, peluang * 0.72);
  } else {
    peluang = Math.min(cap, peluang);
  }

  peluang = Math.round(clamp(peluang) * 10) / 10;

  // Confidence berbasis kelengkapan data riil & rekam jejak SNBP sekolah (bukan keyakinan lulus!)
  let rawConf = 38 + rekap.konsistensi * 0.16;
  if (hasSem5) rawConf += 15;
  if (rataTka !== null) rawConf += 12;
  if (alumniInfo.raporCount >= 3) rawConf += 12;
  else if (alumniInfo.raporCount >= 1) rawConf += 7;
  else if (alumniInfo.snbtCount > 0) rawConf += 3;
  if (rekap.siswa.prestasi.length) rawConf += 4;
  if (tier <= 2) rawConf -= 5;
  const confidence = Math.round(clamp(rawConf, 25, 92));

  const narasi = [
    `Skor akademik ${hasSem5 ? "semester 1-5" : "sementara semester 1-4"} sebesar ${rekap.skor.toFixed(2)} menempatkan siswa pada ranking #${rekap.rankSekolah} dari ${totalSiswa} siswa (${rekap.eligible}).`,
    rekap.eligible === "Diskualifikasi (Ada SP)"
      ? `Perhatian Kedisiplinan: Siswa tercatat memiliki sanksi (${rekap.statusSP !== "Tidak Ada" ? rekap.statusSP : "Pelanggaran"}) sehingga DIDISKUALIFIKASI dari kuota eligible SNBP sekolah — peluang SNBP efektif 0%.`
      : rekap.eligible === "Belum Eligible"
        ? `Status Non-Eligible: Posisi #${rekap.rankSekolah} saat ini di luar kuota 40% sekolah, sehingga peluang SNBP terbatasi (<25%) sampai berhasil masuk kuota lewat nilai Semester 5.`
        : `Status Kelayakan: ${rekap.alasanStatus ?? rekap.eligible}.`,
    `Rata-rata mapel pendukung (${prodi.mapelPendukung.join(", ")}) = ${pendukung.toFixed(2)}, ${
      pendukung >= passingGradeTarget ? "di atas" : "DI BAWAH"
    } patokan target terkalibrasi (${passingGradeTarget}) (selisih: ${selisihGrade >= 0 ? "+" : ""}${selisihGrade} poin).`,
    `Linearitas ${Math.round(linearitas)}%: nilai mapel pendukung ${
      pendukung >= rataSemua ? "lebih tinggi" : "lebih rendah"
    } ${Math.abs(pendukung - rataSemua).toFixed(2)} poin dibanding rata-rata seluruh mapel. Status: ${lintasJurusan}.`,
    alumniInfo.raporCount > 0
      ? `Rekam Jejak Alumni: Tercatat ${alumniInfo.raporCount} alumni jalur SNBP/rapor (total ${alumniInfo.total} alumni) di ${ptn?.singkatan ?? "PTN ini"}, memberi sinyal historis indeks sekolah.`
      : adaAlumni
        ? `Rekam Jejak Alumni: Tercatat ${alumniInfo.total} alumni di ${ptn?.singkatan ?? "PTN ini"} via jalur non-SNBP (SNBT/Mandiri), namun 0 alumni jalur SNBP — indeks sekolah SNBP di kampus ini belum teruji.`
        : `Rekam Jejak Alumni: Belum ada alumni SMA NU Kaplongan tercatat di ${ptn?.singkatan ?? "PTN ini"} (2023–2026) — indeks sekolah bersifat netral/belum teruji.`,
    `Rasio keketatan prodi ini ${rasio.toFixed(1)} : 1 (penerimaan nasional ~${((1 / Math.max(1, rasio)) * 100).toFixed(1)}%, kuota ${prodi.kuotaSnbp} kursi dari ${prodi.peminat} peminat, Akreditasi ${prodi.akreditasi}).`,
    !hasSem5
      ? "Catatan Data Semester 5: Rapor Semester 5 belum diinput, sehingga angka ini bersifat estimasi awal dan berpotensi berubah saat PDSS difinalisasi."
      : "Kelengkapan Rapor: Nilai Semester 1-5 sudah lengkap terdata.",
    rataTka === null
      ? "Validasi TKA (Kemendikdasmen): Nilai TKA belum terdata. Dalam seleksi SNBP terbaru, TKA berperan memvalidasi objektivitas nilai rapor di tingkat PTN."
      : `Validasi TKA DKHTKA: Rata-rata TKA ${rataTka.toFixed(1)} — ${getTkaPredikat(rataTka)} (${
          (rataTka > 100 ? rataTka >= 520 : rataTka >= 72)
            ? "mendukung validitas rapor"
            : (rataTka > 100 ? rataTka >= 420 : rataTka >= 60)
              ? "kategori Memadai, perlu penguatan strategi PTN/SNBT"
              : "perlu penguatan agar tidak menurunkan validitas rapor"
        }).`,
    `Posisi Urutan SNBP: ${pilihanKe === "1" ? "Pilihan 1 (Utama)" : "Pilihan 2 (Cadangan)"} · ${penjelasanUrutan}`,
    "PENTING: Angka persentase adalah estimasi indeks kesesuaian data terbatas (bukan kepastian diterima), karena Indeks Sekolah PTN bersifat rahasia dan dinamis setiap tahun.",
  ];

  const wajibPortofolio = deteksiBidangPortofolio(prodi.nama);
  if (wajibPortofolio) {
    narasi.push(
      `Syarat Wajib Portofolio SNPMB: Prodi ${prodi.nama} termasuk bidang "${wajibPortofolio}", sehingga WAJIB mengunggah portofolio sesuai template resmi snpmb.id.`,
    );
  }

  const regulasi = [
    "Kuota sekolah SNBP 2027 (Permendiktisaintek No. 3/2026): Akreditasi A 40% (+5% menjadi 45% bila PDSS e-Rapor; tersedia metode PDSS Hybrid), B naik menjadi 30%, C naik menjadi 20%. SP 1 masih berhak masuk kuota (dalam pembinaan), sedangkan SP 2 dan SP 3 menggugurkan hak eligible.",
    "Pendaftar SNBP wajib memiliki nilai lengkap TKA (Permendikdasmen No. 9/2025: 3 mapel wajib + 2 mapel pilihan) sebagai validator objektivitas nilai rapor lintas sekolah.",
    "Setiap siswa memilih maksimal 2 program studi; jika memilih 2 PTN, salah satunya WAJIB berada di provinsi yang sama dengan sekolah asal (Jawa Barat).",
    "Penilaian SNBP minimal 50% rata-rata rapor seluruh mapel + maksimal 50% mapel pendukung prodi sesuai Kepmendikdasmen No. 102/M/2025 (pengganti 345/M/2022), prestasi, serta portofolio (wajib untuk 11 bidang Seni/Olahraga).",
    "Sanksi Lolos SNBP: Diblokir sistem dari UTBK-SNBT & Jalur Mandiri seluruh PTN. Kedinasan BKN kini mayoritas memakai SKD CAT (1 akun = 1 instansi) dan PTS/PTKIN tetap terpisah, namun melepas SNBP dapat merusak indeks sekolah & memicu status ganda PDDikti.",
    "Pilihan 1 diprioritaskan penuh pada seleksi tahap 1; Pilihan 2 hanya dipertimbangkan jika prodi bersangkutan masih memiliki sisa kuota belum terpenuhi.",
  ];

  let rekomendasiAksi = "";
  if (rekap.eligible === "Diskualifikasi (Ada SP)") {
    rekomendasiAksi =
      "Tidak dapat diusulkan ke PDSS SNBP karena status sanksi SP. Fokuskan seluruh persiapan menuju UTBK-SNBT atau Jalur Mandiri.";
  } else if (pilihanKe === "1") {
    if (peluang >= 74) {
      rekomendasiAksi =
        "Pilihan 1 Kompetitif Kuat — Nilai dan posisi mendukung, namun tetap wajib didampingi Pilihan 2 pengaman dan persiapan UTBK-SNBT (Indeks Sekolah PTN tidak dapat dipastikan).";
    } else if (peluang >= 60) {
      rekomendasiAksi =
        "Pilihan 1 Kompetitif — Layak diperjuangkan jika sesuai minat kuat, namun WAJIB didampingi Pilihan 2 di Tier 3/4 yang jauh lebih aman serta persiapan UTBK-SNBT.";
    } else if (peluang >= 40) {
      rekomendasiAksi =
        "Pilihan 1 Berisiko Tinggi — Keketatan seleksi sangat berat dibanding posisi nilai saat ini. Wajib siapkan Pilihan 2 pengaman dan jadikan UTBK-SNBT target utama.";
    } else {
      rekomendasiAksi =
        "Pilihan 1 Berisiko Sangat Tinggi (Peluang Tipis) — Keketatan sangat ekstrem atau nilai pendukung masih di bawah target. Evaluasi opsi yang lebih realistis dan fokus UTBK-SNBT.";
    }
  } else {
    if (statusUrutan === "Bahaya (Blunder)") {
      rekomendasiAksi = `BLUNDER STRATEGI PILIHAN 2: Menempatkan ${ptn?.singkatan ?? "PTN ini"} di Pilihan 2 berisiko gugur sia-sia karena kuotanya umumnya habis oleh pelamar Pilihan 1. Ganti Pilihan 2 ke kampus yang ramah pilihan kedua!`;
    } else if (peluang >= 60) {
      rekomendasiAksi =
        "Pilihan 2 Pengaman Realistis (Safety Net) — Relatif kompetitif dan ramah pilihan kedua, namun bukan jaminan diterima. Jaga nilai Semester 5 dan tetap siapkan UTBK-SNBT.";
    } else if (peluang >= 42) {
      rekomendasiAksi =
        "Pilihan 2 Moderat — Persaingan masih cukup ketat di slot pilihan kedua. Pertimbangkan prodi dengan keketatan lebih longgar bila ingin jaring pengaman yang lebih aman.";
    } else {
      rekomendasiAksi =
        "Pilihan 2 Terlalu Ketat — Di SNBP, Pilihan 2 harus jauh lebih aman daripada Pilihan 1. Pindahkan pilihan ini atau cari prodi serumpun yang lebih realistis.";
    }
  }

  if (rekap.eligible === "Belum Eligible") {
    rekomendasiAksi += ` (Catatan: Siswa di luar kuota 40% SNBP sekolah. Wajib prioritaskan UTBK-SNBT sambil mengupayakan kenaikan nilai Semester 5).`;
  } else if (rekap.eligible === "Cadangan") {
    rekomendasiAksi += ` (Catatan: Siswa berstatus Cadangan Kuota SNBP. Bersiap jika ada pergeseran kuota, sekaligus mematangkan target SNBT).`;
  }

  const efekUrutan: EfekUrutanPilihan = {
    pilihanKe,
    faktorDayaSerap: faktorPilihan2,
    penjelasan: penjelasanUrutan,
    status: statusUrutan,
    labelDayaSerap,
    tierPTN: tier,
    catatan: penjelasanUrutan,
  };

  return {
    peluang,
    confidence,
    kategori: kategoriOf(peluang),
    faktor: [
      { label: "Akademik", nilai: Math.round(fAkademik) },
      { label: "Mapel Pendukung", nilai: Math.round(fPendukung) },
      { label: "Linearitas", nilai: Math.round(linearitas) },
      { label: "Ranking", nilai: Math.round(fRanking) },
      { label: "Tren", nilai: Math.round(fTrend) },
      { label: "Prestasi", nilai: Math.round(fPrestasi) },
      { label: "Peluang Kuota", nilai: Math.round(fKeketatan) },
      { label: "Indeks Alumni", nilai: Math.round(fAlumni) },
    ],
    narasi,
    regulasi,
    rasioKeketatan: Math.round(rasio * 10) / 10,
    nilaiPendukung: Math.round(pendukung * 100) / 100,
    linearitas: Math.round(linearitas),
    lintasJurusan,
    alumniAda: adaAlumni,
    jumlahAlumni: alumniInfo.total,
    jumlahAlumniSnbp: alumniInfo.raporCount,
    hasSem5,
    rataTka,
    rekomendasiAksi,
    pilihanKe,
    efekUrutan,
    passingGradeTarget,
    selisihGrade,
    wajibPortofolio,
  };
}

// ---------- Evaluasi Sinergi Portofolio Pilihan 1 & Pilihan 2 ----------
export interface EvaluasiPortofolioSNBP {
  pilihan1: {
    ptn: PTN;
    prodi: JurusanPTN;
    hasil: HasilPrediksi;
  };
  pilihan2: {
    ptn: PTN;
    prodi: JurusanPTN;
    hasil: HasilPrediksi;
  };
  peluangKumulatif: number; // Peluang minimal diterima di salah satu prodi (P1 atau P2)
  kategoriKumulatif: Kategori;
  statusRegulasiWilayah: {
    valid: boolean;
    pesan: string;
  };
  auditHierarki: {
    valid: boolean;
    status: "Sangat Ideal" | "Seimbang" | "Berisiko" | "Blunder Strategi";
    pesan: string;
  };
  rekomendasiStrategisBK: string[];
  kepatuhanWilayah: {
    lolos: boolean;
    status: string;
    catatan: string;
  };
  hierarkiPilihan: {
    valid: boolean;
    status: string;
    catatan: string;
  };
  saranBK: string[];
}

export function evaluasiPortofolioSNBP(
  rekap: RekapSiswa,
  p1Prodi: JurusanPTN,
  p2Prodi: JurusanPTN,
  override?: Record<string, number>,
): EvaluasiPortofolioSNBP {
  const p1Hasil = prediksi(rekap, p1Prodi, override, undefined, "1");
  const p2Hasil = prediksi(rekap, p2Prodi, override, undefined, "2");
  const p1Ptn = ptnById(p1Prodi.ptnId)!;
  const p2Ptn = ptnById(p2Prodi.ptnId)!;

  // Peluang Gabungan Portofolio (memperhitungkan korelasi kuat karena berbagi rapor, tren,
  // TKA, dan indeks sekolah yang sama — bukan dua kejadian acak independen)
  const pMax = Math.max(p1Hasil.peluang, p2Hasil.peluang) / 100;
  const pMin = Math.min(p1Hasil.peluang, p2Hasil.peluang) / 100;
  const rawGabungan = (pMax + (1 - pMax) * pMin * 0.35) * 100;
  const maxPortfolioCap =
    rekap.eligible === "Diskualifikasi (Ada SP)"
      ? 0
      : rekap.eligible === "Belum Eligible"
        ? 25
        : rekap.eligible === "Cadangan"
          ? 48
          : p1Hasil.hasSem5
            ? 82
            : 76;
  const kumulatif = Math.round(Math.min(maxPortfolioCap, rawGabungan) * 10) / 10;

  // Regulasi Wilayah SNPMB: Jika memilih 2 PTN berbeda, minimal 1 PTN harus berada di Jawa Barat
  const p1Jabar = p1Ptn.provinsi === "Jawa Barat";
  const p2Jabar = p2Ptn.provinsi === "Jawa Barat";
  const duaPtnBerbeda = p1Ptn.id !== p2Ptn.id;

  let validWilayah = true;
  let pesanWilayah = "Kombinasi memenuhi regulasi wilayah SNPMB (provinsi Jawa Barat terpenuhi).";
  if (duaPtnBerbeda && !p1Jabar && !p2Jabar) {
    validWilayah = false;
    pesanWilayah = `Pelanggaran Regulasi SNPMB: Pilihan 1 (${p1Ptn.singkatan} - ${p1Ptn.provinsi}) dan Pilihan 2 (${p2Ptn.singkatan} - ${p2Ptn.provinsi}) keduanya berada di LUAR Jawa Barat. Salah satu PTN WAJIB berada di Jawa Barat!`;
  } else if (!p1Jabar && p2Jabar) {
    pesanWilayah = `Valid & Patuh Regulasi: Pilihan 1 di luar Jabar (${p1Ptn.singkatan}) diimbangi oleh Pilihan 2 di Jawa Barat (${p2Ptn.singkatan}).`;
  } else if (p1Jabar && !p2Jabar) {
    pesanWilayah = `Valid & Patuh Regulasi: Pilihan 1 di Jawa Barat (${p1Ptn.singkatan}) dan Pilihan 2 di luar provinsi (${p2Ptn.singkatan}).`;
  } else {
    pesanWilayah = `Valid & Optimal: Kedua pilihan berada di PTN Jawa Barat (${p1Ptn.singkatan} & ${p2Ptn.singkatan}), memaksimalkan kuota sekolah lokal.`;
  }

  // Audit Hierarki Keketatan P1 vs P2
  const p1Tier = getPtnTier(p1Ptn.id);
  const p2Tier = getPtnTier(p2Ptn.id);
  const deltaPeluang = Number((p2Hasil.peluang - p1Hasil.peluang).toFixed(1));

  let statusHierarki: EvaluasiPortofolioSNBP["auditHierarki"]["status"] = "Seimbang";
  let validHierarki = true;
  let pesanHierarki = "";

  if (p2Tier < p1Tier) {
    statusHierarki = "Blunder Strategi";
    validHierarki = false;
    pesanHierarki = `Blunder Susunan Pilihan: Pilihan 2 (${p2Ptn.singkatan} - Tier ${p2Tier}) memiliki persaingan lebih ketat daripada Pilihan 1 (${p1Ptn.singkatan} - Tier ${p1Tier}). Di SNBP, Pilihan 2 hampir mustahil menerima siswa jika pilihan 1 lebih longgar!`;
  } else if (deltaPeluang >= 8) {
    statusHierarki = "Sangat Ideal";
    pesanHierarki = `Hierarki Sangat Ideal: Pilihan 2 (${p2Prodi.nama} - ${p2Ptn.singkatan}) memiliki peluang +${deltaPeluang}% lebih tinggi dibanding Pilihan 1, berfungsi sempurna sebagai jaring pengaman (safety net).`;
  } else if (deltaPeluang >= 0) {
    statusHierarki = "Seimbang";
    pesanHierarki = `Hierarki Proporsional: Pilihan 2 memiliki peluang setara atau sedikit lebih aman dibanding Pilihan 1.`;
  } else {
    statusHierarki = "Berisiko";
    validHierarki = false;
    pesanHierarki = `Hierarki Berisiko: Peluang di Pilihan 2 (${p2Hasil.peluang}%) justru lebih rendah/ketat dibanding Pilihan 1 (${p1Hasil.peluang}%). Disarankan menukar posisi atau mencari opsi pengaman yang lebih realistis.`;
  }

  const rekomendasiStrategisBK: string[] = [];
  if (!validWilayah) {
    rekomendasiStrategisBK.push("PENTING: Segera ganti salah satu pilihan dengan PTN di Jawa Barat (misal UNPAD, IPB, UPI, POLINDRA, UNSIL) agar berkas tidak otomatis digugurkan panitia.");
  }
  if (statusHierarki === "Blunder Strategi") {
    rekomendasiStrategisBK.push(`Tukar urutan pilihan: Jadikan ${p2Ptn.singkatan} sebagai Pilihan 1, lalu cari prodi pengaman di Tier 3/4 untuk Pilihan 2.`);
  } else if (statusHierarki === "Sangat Ideal") {
    rekomendasiStrategisBK.push(`Struktur urutan sudah ideal secara strategi (Indeks Gabungan ${kumulatif}%), namun ini BUKAN jaminan lulus. Pertahankan nilai Semester 5, siapkan validasi TKA, dan tetap kejar persiapan UTBK-SNBT.`);
  }

  if (p1Hasil.jumlahAlumniSnbp > 0 && p2Hasil.jumlahAlumniSnbp > 0) {
    rekomendasiStrategisBK.push(`Kedua pilihan didukung alumni jalur SNBP/rapor (${p1Hasil.jumlahAlumniSnbp} alumni di ${p1Ptn.singkatan} & ${p2Hasil.jumlahAlumniSnbp} alumni di ${p2Ptn.singkatan}), memberi sinyal positif indeks sekolah.`);
  } else if (p2Hasil.jumlahAlumniSnbp > 0) {
    rekomendasiStrategisBK.push(`Pilihan 2 diperkuat ${p2Hasil.jumlahAlumniSnbp} alumni jalur SNBP/rapor di ${p2Ptn.singkatan}, sedangkan ${p1Ptn.singkatan} belum memiliki rekam jejak SNBP.`);
  } else {
    rekomendasiStrategisBK.push(`Belum ada alumni jalur SNBP/rapor di ${p1Ptn.singkatan} maupun ${p2Ptn.singkatan} — indeks sekolah SNBP belum teruji, sehingga persiapan UTBK-SNBT wajib menjadi prioritas.`);
  }

  if (!p1Hasil.hasSem5 || p1Hasil.rataTka === null) {
    rekomendasiStrategisBK.push(`Kelengkapan Data Terbatas (Keyakinan Data ${Math.min(p1Hasil.confidence, p2Hasil.confidence)}%): ${!p1Hasil.hasSem5 ? "Rapor Semester 5 belum diinput" : "Semester 5 lengkap"}${p1Hasil.rataTka === null ? " & Nilai TKA Validator (wajib SNBP) belum diisi" : ""}. Hasil dapat bergeser setelah data lengkap.`);
  }
  if (p1Hasil.wajibPortofolio || p2Hasil.wajibPortofolio) {
    const bidang = [p1Hasil.wajibPortofolio, p2Hasil.wajibPortofolio].filter(Boolean).join(" & ");
    rekomendasiStrategisBK.push(
      `Wajib Unggah Portofolio SNPMB (${bidang}): Siapkan berkas karya/rekaman sesuai template resmi snpmb.id sebelum finalisasi pendaftaran.`,
    );
  }

  return {
    pilihan1: { ptn: p1Ptn, prodi: p1Prodi, hasil: p1Hasil },
    pilihan2: { ptn: p2Ptn, prodi: p2Prodi, hasil: p2Hasil },
    peluangKumulatif: kumulatif,
    kategoriKumulatif: kategoriOf(kumulatif),
    statusRegulasiWilayah: { valid: validWilayah, pesan: pesanWilayah },
    auditHierarki: { valid: validHierarki, status: statusHierarki, pesan: pesanHierarki },
    rekomendasiStrategisBK,
    kepatuhanWilayah: {
      lolos: validWilayah,
      status: validWilayah ? "Memenuhi Regulasi SNPMB" : "Pelanggaran Regulasi Wilayah",
      catatan: pesanWilayah,
    },
    hierarkiPilihan: {
      valid: validHierarki,
      status: statusHierarki,
      catatan: pesanHierarki,
    },
    saranBK: rekomendasiStrategisBK,
  };
}

export const KLUSTER_PRODI: { nama: string; keywords: string[] }[] = [
  {
    nama: "Kesehatan & Kedokteran",
    keywords: ["kedokteran", "gigi", "farmasi", "keperawatan", "kebidanan", "gizi", "kesehatan", "medik"],
  },
  {
    nama: "Informatika & Komputer",
    keywords: ["informatika", "sistem informasi", "perangkat lunak", "sains data", "kriptografi", "siber", "komputasi", "komputer", "kota cerdas"],
  },
  {
    nama: "Teknik Rekayasa & Manufaktur",
    keywords: ["mesin", "manufaktur", "pendingin", "elektro", "industri", "otomasi", "telekomunikasi"],
  },
  {
    nama: "Infrastruktur & Rancang Bangun",
    keywords: ["sipil", "arsitektur", "konstruksi gedung", "lingkungan"],
  },
  {
    nama: "Sains MIPA & Kebumian",
    keywords: ["matematika", "statistika", "fisika", "kimia", "biologi", "meteorologi", "klimatologi", "geofisika"],
  },
  {
    nama: "Pertanian & Biosains",
    keywords: ["agribisnis", "agroteknologi", "pertanian", "perkebunan"],
  },
  {
    nama: "Ekonomi, Akuntansi & Keuangan",
    keywords: ["akuntansi", "manajemen", "bisnis", "keuangan", "perbankan", "aset publik", "ekonomi", "pajak"],
  },
  {
    nama: "Hukum, Tata Kelola & Kedinasan",
    keywords: ["hukum", "administrasi", "pemerintahan", "kebijakan", "keimigrasian", "pemasyarakatan", "intelijen", "hubungan internasional"],
  },
  {
    nama: "Sosial, Humaniora & Media",
    keywords: ["komunikasi", "psikologi", "sosiologi", "desain komunikasi visual", "dkv", "sastra", "penyiaran"],
  },
  {
    nama: "Studi Keislaman & Syariah",
    keywords: ["agama islam", "syariah", "muamalah", "qur'an", "tafsir", "arab", "dakwah", "islam", "pai"],
  },
  {
    nama: "Keguruan & Ilmu Pendidikan",
    keywords: ["pendidikan", "guru", "bimbingan dan konseling", "pgsd", "pgmi", "pba"],
  },
];

const klusterCache = new Map<string, string>();
export function klusterOf(prodiNama: string): string {
  const hit = klusterCache.get(prodiNama);
  if (hit !== undefined) return hit;
  const low = prodiNama.toLowerCase();
  let res = "Umum";
  for (const k of KLUSTER_PRODI) {
    if (k.keywords.some((w) => low.includes(w))) {
      res = k.nama;
      break;
    }
  }
  klusterCache.set(prodiNama, res);
  return res;
}

export interface RekomendasiAlternatif {
  prodi: JurusanPTN;
  ptn: PTN;
  hasil: HasilPrediksi;
  alasan: string;
  tag: "Opsi Aman (Safety)" | "Sesuai Regulasi Jabar" | "Rekomendasi Alumni" | "Opsi Kompetitif";
  adaAlumni: boolean;
  jumlahAlumni: number;
}

export type PeranSNBP =
  | "Opsi Pengaman (Safety)"
  | "Wajib Jawa Barat (Regulasi)"
  | "Rekam Jejak Alumni"
  | "Target Setara (Realistis)"
  | "Inovasi & Tren Serumpun"
  | "Prodi Sejenis Kampus Lain";

export interface RekomendasiTerdekat {
  prodi: JurusanPTN;
  ptn: PTN;
  hasil: HasilPrediksi;
  kemiripan: number;
  alasan: string;
  adaAlumni: boolean;
  jumlahAlumni: number;
  kluster: string;
  peranSNBP: PeranSNBP;
  selisihPeluang: number;
  isJabar: boolean;
}

const WILAYAH_PRIORITAS_JAWA = new Set([
  "Jawa Barat",
  "DKI Jakarta",
  "Jakarta Raya",
  "Banten",
  "Jawa Tengah",
  "DI Yogyakarta",
  "Yogyakarta",
  "Jawa Timur",
]);

const PTN_PRIORITAS_KAPLONGAN = new Set([
  "upi",
  "unsoed",
  "upnyk",
  "polindra",
  "unsika",
  "unair",
  "uinsgd",
  "unpad",
  "itb",
  "ipb",
  "unsil",
  "polban",
  "undip",
  "uns",
  "ugm",
  "ui",
  "uny",
  "untirta",
  "unnes",
]);

function isProdiPortofolioKhusus(nama: string): boolean {
  return deteksiBidangPortofolio(nama) !== null;
}

/**
 * Rekomendasi alternatif Pilihan 2 Terbaik & Strategi Lolos SNBP:
 * - Memfilter prodi portofolio khusus (seni/olahraga) kecuali target asal juga serumpun.
 * - Prioritas regulasi wilayah Jawa Barat & Pulau Jawa agar tidak direkomendasikan kampus luar pulau yang jauh.
 * - Memprioritaskan kampus dengan rekam jejak alumni jalur SNBP/rapor SMA NU Kaplongan.
 */
export function rekomendasiAlternatif(
  rekap: RekapSiswa,
  prodi: JurusanPTN,
  limit = 5,
  kodeRiasecSiswa?: string | null,
): RekomendasiAlternatif[] {
  const ptnAsal = ptnById(prodi.ptnId);
  const ptnAsalDiLuarJabar = ptnAsal && ptnAsal.provinsi !== "Jawa Barat";
  const allowPortofolioKhusus = isProdiPortofolioKhusus(prodi.nama);
  const klusterAsal = klusterOf(prodi.nama);

  const mapelKuat = mapelOf(rekap.siswa.jurusan)
    .map((m) => ({ m, n: rataMapel(rekap.siswa, m) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((x) => x.m);

  // Saring & urutkan prioritas kluster serumpun + regional + kesesuaian mapel terkuat siswa
  const candidatePool = PRODI_LIST.filter((p) => {
    if (p.id === prodi.id) return false;
    if (rekap.siswa.jurusan === "IPS" && p.rumpun === "Saintek") return false;
    if (!allowPortofolioKhusus && isProdiPortofolioKhusus(p.nama)) return false;
    const ptnTarget = ptnById(p.ptnId);
    if (!ptnTarget) return false;
    const samaKluster = klusterOf(p.nama) === klusterAsal;
    if (samaKluster && WILAYAH_PRIORITAS_JAWA.has(ptnTarget.provinsi)) return true;
    if (p.ptnId === prodi.ptnId || PTN_PRIORITAS_KAPLONGAN.has(p.ptnId.toLowerCase())) return true;
    const cocokMapel = p.mapelPendukung.some((m) => mapelKuat.includes(m));
    return cocokMapel && WILAYAH_PRIORITAS_JAWA.has(ptnTarget.provinsi);
  })
    .sort((a, b) => {
      const pA = ptnById(a.ptnId);
      const pB = ptnById(b.ptnId);
      const score = (p: JurusanPTN, ptn: PTN | undefined) =>
        (klusterOf(p.nama) === klusterAsal ? 50 : 0) +
        (p.mapelPendukung.some((m) => mapelKuat.slice(0, 2).includes(m)) ? 22 : 0) +
        (ptn?.provinsi === "Jawa Barat" ? 30 : WILAYAH_PRIORITAS_JAWA.has(ptn?.provinsi ?? "") ? 15 : 0) +
        (PTN_PRIORITAS_KAPLONGAN.has(p.ptnId.toLowerCase()) ? 12 : 0);
      return score(b, pB) - score(a, pA);
    })
    .slice(0, 120);

  const candidates = candidatePool.map((p) => {
    const ptnTarget = ptnById(p.ptnId)!;
    const hasil = prediksi(rekap, p, undefined, undefined, "2");

    const alumniInfo = hitungRekamAlumni(ptnTarget, ptnTarget.id);
    const adaAlumni = alumniInfo.total > 0;
    const samaKluster = klusterOf(p.nama) === klusterAsal;
    const cocokMapel = p.mapelPendukung.filter((m) => mapelKuat.includes(m)).length;
    const cocokMapelUtama = p.mapelPendukung.filter((m) => mapelKuat.slice(0, 2).includes(m)).length;
    const isJabar = ptnTarget.provinsi === "Jawa Barat";

    // Tagging strategis
    let tag: RekomendasiAlternatif["tag"] = "Opsi Kompetitif";
    if (ptnAsalDiLuarJabar && isJabar) {
      tag = "Sesuai Regulasi Jabar";
    } else if (alumniInfo.raporCount > 0) {
      tag = "Rekomendasi Alumni";
    } else if (hasil.peluang >= 55) {
      tag = "Opsi Aman (Safety)";
    }

    let alasan = "";
    if (ptnAsalDiLuarJabar && isJabar) {
      alasan = `Memenuhi syarat SNBP Pilihan 2 (PTN Jawa Barat) · Estimasi ${hasil.peluang}% · Keketatan ${hasil.rasioKeketatan}:1`;
    } else if (alumniInfo.raporCount > 0) {
      alasan = `Didukung ${alumniInfo.raporCount} alumni jalur SNBP/rapor · Mapel terkuat cocok: ${p.mapelPendukung.filter((m) => mapelKuat.includes(m)).join(", ") || p.mapelPendukung[0]}`;
    } else if (hasil.peluang >= 55) {
      alasan = `Kompetitif realistis (${hasil.peluang}%) sesuai kekuatan ${p.mapelPendukung.slice(0, 2).join(", ")}`;
    } else {
      alasan = `Kesesuaian mapel pendukung ${p.mapelPendukung.slice(0, 2).join(", ")} · Daya tampung SNBP ${p.kuotaSnbp} kursi`;
    }

    // Skor seleksi alternatif: utamakan kluster serumpun + kekuatan mapel pribadi siswa + Jabar + alumni + bonus kongruensi RIASEC
    const skorAlternatif =
      hasil.peluang * 0.5 +
      (samaKluster ? 36 : 0) +
      (ptnAsalDiLuarJabar && isJabar ? 28 : isJabar ? 12 : 0) +
      alumniInfo.raporCount * 4 +
      cocokMapelUtama * 16 +
      cocokMapel * 6 +
      Math.max(-10, Math.min(15, hasil.selisihGrade * 2)) +
      bonusKongruensiRiasec(kodeRiasecSiswa, p);

    return {
      prodi: p,
      ptn: ptnTarget,
      hasil,
      alasan,
      tag,
      adaAlumni,
      jumlahAlumni: alumniInfo.total,
      skorAlternatif,
    };
  });

  // Diversifikasi: ambil prodi terbaik per kampus
  const perPtn = new Map<string, (typeof candidates)[number]>();
  const sorted = candidates.sort((a, b) => b.skorAlternatif - a.skorAlternatif);
  for (const c of sorted) {
    if (!perPtn.has(c.ptn.id)) {
      perPtn.set(c.ptn.id, c);
    }
  }

  return [...perPtn.values()].slice(0, limit);
}

/**
 * Rekomendasi prodi pendamping / Pilihan 2 terarah berdasarkan Alur Resmi SNBP & Regulasi SNPMB:
 * 1. Opsi Pengaman Utama (Safety Choice Pilihan 2): Prodi serumpun dengan peluang tinggi & keketatan lebih longgar.
 * 2. Opsi Kepatuhan Regulasi Jabar: Memenuhi syarat wajib PTN Jawa Barat jika Pilihan 1 di luar Jabar.
 * 3. Opsi Rekam Jejak Alumni: Kampus dengan alumni SMA NU Kaplongan aktif terbanyak (indeks sekolah tinggi).
 * 4. Target Setara Realistis: Pilihan rasional di kluster keilmuan yang relevan.
 * 5. Inovasi & Tren Masa Depan: Program studi modern interdisipliner dengan prospek cerah.
 * 6. Prodi Sejenis di Kampus Lain: Komparasi langsung nama prodi yang sama di PTN lain tanpa membanjiri daftar.
 */
export function rekomendasiTerdekat(
  rekap: RekapSiswa,
  prodi: JurusanPTN,
  limit = 6,
  kodeRiasecSiswa?: string | null,
): RekomendasiTerdekat[] {
  const ptnAsal = ptnById(prodi.ptnId)!;
  const ptnAsalDiLuarJabar = ptnAsal.provinsi !== "Jawa Barat";
  const klusterAsal = klusterOf(prodi.nama);
  const hasilAsli = prediksi(rekap, prodi, undefined, undefined, "1");

  const tokensAsal = prodi.nama
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const allowPortofolioKhusus = isProdiPortofolioKhusus(prodi.nama);

  // Prioritaskan prodi Jawa Barat / Pulau Jawa / Mitra Alumni & prodi sejenis tanpa terpotong urutan abjad PTN luar pulau
  const candidatePool = PRODI_LIST.filter((p) => {
    if (p.id === prodi.id) return false;
    if (rekap.siswa.jurusan === "IPS" && p.rumpun === "Saintek") return false;
    if (!allowPortofolioKhusus && isProdiPortofolioKhusus(p.nama)) return false;
    const ptnTarget = ptnById(p.ptnId);
    if (!ptnTarget) return false;
    const klusterTarget = klusterOf(p.nama);
    const samaKluster = klusterAsal === klusterTarget;
    const pNamaLower = p.nama.toLowerCase();
    const namaMirip = tokensAsal.some((t) => pNamaLower.includes(t));
    const isJawaOrMitra =
      WILAYAH_PRIORITAS_JAWA.has(ptnTarget.provinsi) || PTN_PRIORITAS_KAPLONGAN.has(p.ptnId.toLowerCase());
    if (!isJawaOrMitra && !namaMirip) return false;
    return p.ptnId === prodi.ptnId || samaKluster || namaMirip || PTN_PRIORITAS_KAPLONGAN.has(p.ptnId.toLowerCase());
  })
    .sort((a, b) => {
      const pA = ptnById(a.ptnId);
      const pB = ptnById(b.ptnId);
      const rankPool = (p: JurusanPTN, ptn: PTN | undefined) => {
        const isSame = p.nama.toLowerCase().trim() === prodi.nama.toLowerCase().trim();
        const isKluster = klusterOf(p.nama) === klusterAsal;
        return (
          (isSame ? 50 : 0) +
          (isKluster ? 30 : 0) +
          (ptn?.provinsi === "Jawa Barat" ? 35 : WILAYAH_PRIORITAS_JAWA.has(ptn?.provinsi ?? "") ? 18 : 0) +
          (PTN_PRIORITAS_KAPLONGAN.has(p.ptnId.toLowerCase()) ? 12 : 0)
        );
      };
      return rankPool(b, pB) - rankPool(a, pA);
    })
    .slice(0, 140);

  const allCandidates = candidatePool.map((p) => {
    const ptnTarget = ptnById(p.ptnId)!;
    const klusterTarget = klusterOf(p.nama);
    const hasil = prediksi(rekap, p, undefined, undefined, "2");

    const alumniInfo = hitungRekamAlumni(ptnTarget, ptnTarget.id);
    const adaAlumni = alumniInfo.total > 0;
    const isJabar = ptnTarget.provinsi === "Jawa Barat";
    const samaKluster = klusterAsal === klusterTarget;
    const isSameName = p.nama.toLowerCase().trim() === prodi.nama.toLowerCase().trim();

    const tokensTarget = p.nama
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 2);
    const commonTokens = tokensAsal.filter((t) => tokensTarget.includes(t));
    const skorNama = Math.min(25, commonTokens.length * 12);
    const skorKluster = samaKluster ? 35 : p.rumpun === prodi.rumpun ? 15 : 0;
    const irisanMapel = p.mapelPendukung.filter((m) => prodi.mapelPendukung.includes(m)).length;
    const skorMapel = Math.round((irisanMapel / Math.max(1, prodi.mapelPendukung.length)) * 20);
    const skorAlumni = alumniInfo.raporCount > 0 ? Math.min(15, alumniInfo.raporCount * 5) : adaAlumni ? 3 : 0;

    const kemiripan = clamp(skorKluster + skorNama + skorMapel + skorAlumni, 20, 98);
    const selisihPeluang = Number((hasil.peluang - hasilAsli.peluang).toFixed(1));

    return {
      prodi: p,
      ptn: ptnTarget,
      hasil,
      kemiripan,
      adaAlumni,
      jumlahAlumni: alumniInfo.total,
      jumlahAlumniSnbp: alumniInfo.raporCount,
      kluster: klusterTarget,
      isJabar,
      samaKluster,
      isSameName,
      selisihPeluang,
    };
  });

  // Filter prodi dalam kluster yang sama atau rumpun yang sama
  const clusterCandidates = allCandidates.filter((c) => c.samaKluster || c.prodi.rumpun === prodi.rumpun);

  const selected: RekomendasiTerdekat[] = [];
  const usedProdiIds = new Set<string>();
  const usedPtnIds = new Set<string>();
  let countSameName = 0;

  function pickBest(
    predicate: (c: (typeof allCandidates)[number]) => boolean,
    peran: PeranSNBP,
    makeAlasan: (c: (typeof allCandidates)[number]) => string,
    scoreFn?: (c: (typeof allCandidates)[number]) => number,
  ): boolean {
    const available = clusterCandidates.filter(
      (c) =>
        !usedProdiIds.has(c.prodi.id) &&
        !usedPtnIds.has(c.ptn.id) &&
        (!c.isSameName || countSameName < 2) &&
        predicate(c),
    );

    if (!available.length) return false;

    available.sort((a, b) => {
      const bRiasec = bonusKongruensiRiasec(kodeRiasecSiswa, b.prodi);
      const aRiasec = bonusKongruensiRiasec(kodeRiasecSiswa, a.prodi);
      if (scoreFn) return scoreFn(b) + bRiasec - (scoreFn(a) + aRiasec);
      return b.hasil.peluang + bRiasec - (a.hasil.peluang + aRiasec);
    });

    const chosen = available[0];
    usedProdiIds.add(chosen.prodi.id);
    usedPtnIds.add(chosen.ptn.id);
    if (chosen.isSameName) countSameName++;

    selected.push({
      prodi: chosen.prodi,
      ptn: chosen.ptn,
      hasil: chosen.hasil,
      kemiripan: chosen.kemiripan,
      adaAlumni: chosen.adaAlumni,
      jumlahAlumni: chosen.jumlahAlumni,
      kluster: chosen.kluster,
      peranSNBP: peran,
      selisihPeluang: chosen.selisihPeluang,
      isJabar: chosen.isJabar,
      alasan: makeAlasan(chosen),
    });
    return true;
  }

  // 1. SLOT 1: 🛡️ Opsi Pengaman Utama (Safety Net Pilihan 2 — wajib lebih tinggi peluangnya & diutamakan Jawa)
  const safetyOk = pickBest(
    (c) => !c.isSameName && c.selisihPeluang >= 4 && c.hasil.peluang >= 50,
    "Opsi Pengaman (Safety)",
    (c) =>
      `Jaring Pengaman Utama: Estimasi indeks ${c.hasil.peluang}% (+${c.selisihPeluang}% vs Pilihan 1) dengan keketatan ${c.hasil.rasioKeketatan}:1 di ${c.ptn.provinsi}.`,
    (c) =>
      c.hasil.peluang * 1.3 +
      (c.isJabar ? 20 : WILAYAH_PRIORITAS_JAWA.has(c.ptn.provinsi) ? 12 : -25) +
      (c.samaKluster ? 15 : 0) -
      c.hasil.rasioKeketatan,
  );
  if (!safetyOk) {
    pickBest(
      (c) => !c.isSameName && c.hasil.peluang >= Math.max(45, hasilAsli.peluang),
      "Opsi Pengaman (Safety)",
      (c) =>
        `Opsi Pengaman Pilihan 2: Estimasi indeks ${c.hasil.peluang}% (${c.selisihPeluang >= 0 ? "+" : ""}${c.selisihPeluang}% vs Pilihan 1) dengan keketatan ${c.hasil.rasioKeketatan}:1.`,
      (c) => c.hasil.peluang + (c.isJabar ? 15 : 0) - c.hasil.rasioKeketatan,
    );
  }

  // 2. SLOT 2: 📍 Wajib Jawa Barat (Kepatuhan Regulasi SNPMB — utamakan kluster serumpun)
  const jabarAlasan = (c: (typeof allCandidates)[number]) =>
    ptnAsalDiLuarJabar
      ? `Kepatuhan Regulasi SNPMB: Pilihan 1 (${ptnAsal.singkatan}) di luar Jabar, sehingga Pilihan 2 WAJIB di Jawa Barat (${c.ptn.singkatan}) · Estimasi ${c.hasil.peluang}%.`
      : `Optimasi Kuota Jawa Barat: PTN di provinsi asal sekolah (${c.ptn.singkatan}) dengan estimasi ${c.hasil.peluang}% dan daya tampung ${c.prodi.kuotaSnbp} kursi.`;

  const jabarSameCluster = pickBest(
    (c) => c.isJabar && !c.isSameName && (c.samaKluster || c.kemiripan >= 45),
    "Wajib Jawa Barat (Regulasi)",
    jabarAlasan,
    (c) => c.hasil.peluang + (c.samaKluster ? 25 : 0) + (c.jumlahAlumniSnbp > 0 ? 20 : 0),
  );
  if (!jabarSameCluster) {
    pickBest(
      (c) => c.isJabar && !c.isSameName,
      "Wajib Jawa Barat (Regulasi)",
      jabarAlasan,
      (c) => c.hasil.peluang + (c.jumlahAlumniSnbp > 0 ? 20 : c.adaAlumni ? 5 : 0),
    );
  }

  // 3. SLOT 3: 🎓 Rekam Jejak Alumni SMA NU Kaplongan (utamakan jalur SNBP/rapor!)
  const snbpAlumniOk = pickBest(
    (c) => c.jumlahAlumniSnbp > 0,
    "Rekam Jejak Alumni",
    (c) =>
      `Didukung ${c.jumlahAlumniSnbp} alumni jalur SNBP/rapor (total ${c.jumlahAlumni} alumni) di ${c.ptn.singkatan} · Estimasi ${c.hasil.peluang}%.`,
    (c) => c.jumlahAlumniSnbp * 30 + (c.samaKluster ? 20 : 0) + c.hasil.peluang,
  );
  if (!snbpAlumniOk) {
    pickBest(
      (c) => c.adaAlumni,
      "Rekam Jejak Alumni",
      (c) =>
        `Tercatat ${c.jumlahAlumni} alumni non-SNBP (belum ada alumni SNBP) di ${c.ptn.singkatan} · Estimasi ${c.hasil.peluang}%.`,
      (c) => c.jumlahAlumni * 5 + (WILAYAH_PRIORITAS_JAWA.has(c.ptn.provinsi) ? 15 : 0) + c.hasil.peluang,
    );
  }

  // 4. SLOT 4: ⚖️ Target Setara (Realistis — utamakan Pulau Jawa & serumpun)
  pickBest(
    (c) => !c.isSameName && c.hasil.peluang >= 42,
    "Target Setara (Realistis)",
    (c) =>
      `Pilihan Setara Realistis: Target terkalibrasi ${c.hasil.passingGradeTarget} di kluster ${c.kluster} · Estimasi ${c.hasil.peluang}%.`,
    (c) =>
      c.kemiripan * 0.5 +
      c.hasil.peluang * 0.5 +
      (WILAYAH_PRIORITAS_JAWA.has(c.ptn.provinsi) ? 18 : 0) +
      (c.samaKluster ? 15 : 0),
  );

  // 5. SLOT 5: 🧬 Inovasi & Tren Serumpun
  const keywordsInovatif = ["biomedis", "bioteknologi", "sains data", "kecerdasan", "siber", "bisnis digital", "finansial", "pangan", "aktuaria", "otomasi", "robotika"];
  pickBest(
    (c) => keywordsInovatif.some((w) => c.prodi.nama.toLowerCase().includes(w)),
    "Inovasi & Tren Serumpun",
    (c) =>
      `Prodi Inovatif Masa Depan: Memiliki prospek karir tinggi dengan persaingan terukur di ${c.ptn.singkatan} · Peluang ${c.hasil.peluang}%.`,
    (c) => c.hasil.peluang + c.kemiripan,
  );

  // 6. SLOT 6: 🏛️ Prodi Sejenis di Kampus Lain (Alternatif Nama Sama)
  const foundSameName = pickBest(
    (c) => c.isSameName,
    "Prodi Sejenis Kampus Lain",
    (c) =>
      `Alternatif Prodi Sejenis (${c.prodi.nama}): Memberikan perbandingan keketatan (${c.hasil.rasioKeketatan}:1) di ${c.ptn.singkatan} · Peluang ${c.hasil.peluang}%.`,
    (c) => c.hasil.peluang + (c.isJabar ? 15 : 0),
  );

  if (!foundSameName) {
    pickBest(
      () => true,
      "Target Setara (Realistis)",
      (c) =>
        `Alternatif Serumpun Terpilih: Kluster ${c.kluster} di ${c.ptn.singkatan} dengan tingkat penerimaan ${c.hasil.peluang}% dan daya tampung ${c.prodi.kuotaSnbp} kursi.`,
      (c) => c.hasil.peluang * 0.7 + c.kemiripan * 0.3,
    );
  }

  // Lengkapi jika masih di bawah limit
  while (selected.length < limit) {
    const success = pickBest(
      () => true,
      "Opsi Pengaman (Safety)",
      (c) =>
        `Opsi Rekomendasi Tambahan: Kluster ${c.kluster} di ${c.ptn.singkatan} dengan peluang diterima ${c.hasil.peluang}%.`,
      (c) => c.hasil.peluang,
    );
    if (!success) break;
  }

  return selected.slice(0, limit);
}

export interface RekomendasiKampusLain {
  prodi: JurusanPTN;
  ptn: PTN;
  hasil: HasilPrediksi;
  samaPersis: boolean;
  selisihPeluang: number;
  jumlahAlumni: number;
  isJabar: boolean;
}

const normNamaProdiCache = new Map<string, string>();
function normalizeNamaProdi(nama: string): string {
  const hit = normNamaProdiCache.get(nama);
  if (hit !== undefined) return hit;
  const out = nama
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\bkampus\b.*$/i, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  normNamaProdiCache.set(nama, out);
  return out;
}

/**
 * Mencari program studi yang sama atau sejenis di PTN lain selain kampus yang sedang dipilih.
 * Contoh: memilih "Teknik Industri" di UPI akan menampilkan saran "Teknik Industri" di PTN lain.
 */
export function rekomendasiKampusLain(
  rekap: RekapSiswa,
  prodi: JurusanPTN,
  limit = 18,
  kodeRiasecSiswa?: string | null,
): RekomendasiKampusLain[] {
  const normAsal = normalizeNamaProdi(prodi.nama);
  const stopWords = new Set(["dan", "atau", "ilmu", "program", "studi", "pendidikan", "terapan", "sains"]);
  const tokensAsal = normAsal.split(" ").filter((t) => t.length > 2 && !stopWords.has(t));
  const hasilAsli = prediksi(rekap, prodi, undefined, undefined, "1");

  const matched = PRODI_LIST.filter((p) => {
    if (p.ptnId === prodi.ptnId) return false;
    const normTarget = normalizeNamaProdi(p.nama);
    if (!normTarget) return false;
    if (normTarget === normAsal) return true;
    if (normTarget.includes(normAsal) || normAsal.includes(normTarget)) return true;
    if (tokensAsal.length >= 2) {
      const hitCount = tokensAsal.filter((t) => normTarget.includes(t)).length;
      return hitCount === tokensAsal.length;
    }
    return false;
  })
    .map((p) => {
      const ptn = ptnById(p.ptnId);
      if (!ptn) return null;
      const normTarget = normalizeNamaProdi(p.nama);
      const samaPersis = normTarget === normAsal;
      const hasil = prediksi(rekap, p, undefined, undefined, "2");
      const jumlahAlumni = hitungRekamAlumni(ptn, p.ptnId).snbpCount;
      return {
        prodi: p,
        ptn,
        hasil,
        samaPersis,
        selisihPeluang: Math.round((hasil.peluang - hasilAsli.peluang) * 10) / 10,
        jumlahAlumni,
        isJabar: ptn.provinsi === "Jawa Barat",
      };
    })
    .filter((x): x is RekomendasiKampusLain => x !== null)
    .sort((a, b) => {
      if (a.samaPersis !== b.samaPersis) return a.samaPersis ? -1 : 1;
      if (a.isJabar !== b.isJabar) return a.isJabar ? -1 : 1;
      return (
        b.hasil.peluang +
        bonusKongruensiRiasec(kodeRiasecSiswa, b.prodi) -
        (a.hasil.peluang + bonusKongruensiRiasec(kodeRiasecSiswa, a.prodi))
      );
    });

  // Maksimal 1 entri terbaik per PTN agar daftar kampus beragam
  const seenPtn = new Set<string>();
  const unique: RekomendasiKampusLain[] = [];
  for (const item of matched) {
    if (seenPtn.has(item.ptn.id)) continue;
    seenPtn.add(item.ptn.id);
    unique.push(item);
    if (unique.length >= limit) break;
  }
  return unique;
}

/** Analisis rata-rata nilai rapor (nilai murni) semester 1-5 */
export interface AnalisisRapor {
  rataKeseluruhan: number;
  perSemester: { semester: number; nilai: number }[];
  perMapel: { mapel: string; nilai: number }[];
  diBawahKKM: { mapel: string; nilai: number }[];
  trend: number;
  trendLabel: RekapSiswa["trendLabel"];
  konsistensi: number;
  catatan: string[];
}

export function analisisRapor(rekap: RekapSiswa, kkm = 75): AnalisisRapor {
  const siswa = rekap.siswa;
  const perMapel = mapelOf(siswa.jurusan)
    .map((m) => ({ mapel: m, nilai: Math.round(rataMapel(siswa, m) * 10) / 10 }))
    .sort((a, b) => b.nilai - a.nilai);
  const rataKeseluruhan = Math.round(meanOf(perMapel.map((m) => m.nilai)) * 100) / 100;
  const diBawahKKM = perMapel.filter((m) => m.nilai < kkm);

  const catatan = [
    `Rata-rata nilai rapor seluruh mata pelajaran semester 1-5 adalah ${rataKeseluruhan.toFixed(2)} (KKM ${kkm}).`,
    `Nilai tertinggi pada ${rekap.terkuat.mapel} (${rekap.terkuat.nilai.toFixed(1)}) dan terendah pada ${rekap.terlemah.mapel} (${rekap.terlemah.nilai.toFixed(1)}).`,
    diBawahKKM.length
      ? `Terdapat ${diBawahKKM.length} mapel di bawah KKM: ${diBawahKKM.map((m) => m.mapel).join(", ")} — perlu perbaikan sebelum PDSS dikunci.`
      : "Seluruh mata pelajaran berada di atas KKM, memenuhi syarat dasar pemeringkatan PDSS.",
    `Tren rapor ${rekap.trendLabel.toLowerCase()} (${rekap.trend > 0 ? "+" : ""}${rekap.trend} poin) dengan konsistensi ${rekap.konsistensi}%; PTN memberi nilai tambah pada tren naik dan nilai stabil.`,
  ];

  return {
    rataKeseluruhan,
    perSemester: rekap.perSemester,
    perMapel,
    diBawahKKM,
    trend: rekap.trend,
    trendLabel: rekap.trendLabel,
    konsistensi: rekap.konsistensi,
    catatan,
  };
}



export function strategiAlternatif(hasil: HasilPrediksi, rekap?: RekapSiswa) {
  const out: string[] = [];
  if (rekap) {
    if (rekap.eligible === "Diskualifikasi (Ada SP)")
      out.push(
        `Status Diskualifikasi SNBP (${rekap.statusSP !== "Tidak Ada" ? rekap.statusSP : "Ada Sanksi Pelanggaran"}): Karena memiliki sanksi disiplin, siswa tidak dapat diusulkan pada kuota SNBP sekolah. Alihkan seluruh fokus persiapan belajar intensif ke UTBK-SNBT dan Jalur Mandiri PTN.`,
      );
    else if (rekap.eligible === "Belum Eligible")
      out.push(
        `Status ${rekap.eligible} (rank #${rekap.rankSekolah}): fokus naikkan nilai semester 4-5 agar masuk kuota eligible sekolah, sambil menyiapkan SNBT sebagai jalur utama.`,
      );
    else if (rekap.eligible === "Cadangan")
      out.push(
        `Status Cadangan (rank #${rekap.rankSekolah}): jaga nilai agar tidak turun; satu siswa di atas yang mundur bisa membuka slot eligible.`,
      );
    if (rekap.terlemah?.nilai < 78)
      out.push(
        `Perbaiki ${rekap.terlemah.mapel} (rata-rata ${rekap.terlemah.nilai.toFixed(1)}) melalui remedial/tugas tambahan sebelum PDSS dikunci.`,
      );
    if (rekap.trendLabel === "Turun")
      out.push(
        `Tren nilai menurun ${rekap.trend} poin — lakukan pendampingan BK rutin agar rapor semester berikutnya kembali naik.`,
      );
    out.push(
      `Manfaatkan ${rekap.terkuat.mapel} (${rekap.terkuat.nilai.toFixed(1)}) sebagai penguat linearitas: pilih prodi yang menjadikan mapel ini sebagai mapel pendukung.`,
    );
    if (rekap.poinPrestasi < 2.5)
      out.push("Lengkapi bukti prestasi/organisasi; komponen ini masih kosong dan bisa menambah nilai SNBP.");
  }

  if (hasil.peluang >= 60) {
    out.push("Pertahankan nilai semester 5 dan lengkapi berkas prestasi; tetap siapkan UTBK-SNBT karena estimasi ini bukan jaminan lolos.");
    out.push("Jaga konsistensi nilai dan siapkan validasi TKA secara maksimal.");
  } else {
    out.push("Pilih prodi kedua dengan keketatan lebih rendah (satu di PTN provinsi yang sama) untuk menaikkan peluang SNBP.");
    out.push("Fokuskan persiapan SNBT pada subtes Penalaran Matematika dan Literasi Bahasa Inggris.");
    out.push("Pertimbangkan jalur Mandiri atau Politeknik dengan rasio keketatan lebih longgar.");
    out.push("Ajukan KIP Kuliah untuk membuka opsi PTN dengan biaya lebih ringan.");
  }
  return out;
}


function clamp(v: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

export function ptnNama(id: string) {
  return PTN_LIST.find((p) => p.id === id)?.singkatan ?? id;
}
