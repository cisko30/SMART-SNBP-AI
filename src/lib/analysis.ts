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
} from "./data";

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

  const urut = [...base].sort((a, b) => b.skor + b.poinPrestasi / 3 - (a.skor + a.poinPrestasi / 3));
  const kuota = Math.round((urut.length * persenEligible) / 100);
  const kuotaCadangan = Math.round(kuota * 0.25);

  let eligibleTerisi = 0;
  let cadanganTerisi = 0;

  const rekap: RekapSiswa[] = urut.map((r, i) => {
    const s = r.siswa;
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

    if (didiskualifikasi) {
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
export function getRekap(persenEligible = 40): RekapSiswa[] {
  if (!cache.has(persenEligible)) cache.set(persenEligible, buildRekap(persenEligible));
  return cache.get(persenEligible)!;
}

export function resetRekapCache() {
  cache.clear();
}

subscribeSiswa(() => {
  resetRekapCache();
});

export function getRekapById(id: string, persen = 40) {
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
  rekomendasiAksi: string;
  pilihanKe: "1" | "2";
  efekUrutan: EfekUrutanPilihan;
  passingGradeTarget: number;
  selisihGrade: number;
}


export function kategoriOf(p: number): Kategori {
  if (p >= 80) return "Sangat Tinggi";
  if (p >= 65) return "Tinggi";
  if (p >= 45) return "Sedang";
  if (p >= 28) return "Rendah";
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

  // Rekam jejak alumni sekolah di kampus ini
  const alumniMatching = ALUMNI.filter(
    (a) =>
      a.ptn.toLowerCase() === (ptn?.singkatan ?? "").toLowerCase() ||
      a.ptn.toLowerCase() === (ptn?.nama ?? "").toLowerCase() ||
      a.ptn.toLowerCase() === prodi.ptnId.toLowerCase(),
  );
  const adaAlumni = alumniMatching.length > 0;

  // Deteksi Lintas Jurusan
  let lintasJurusan: HasilPrediksi["lintasJurusan"] = "Linear";
  let penaltiLintas = 1.0;
  if (siswa.jurusan === "IPS" && prodi.rumpun === "Saintek") {
    lintasJurusan = "IPS ke Saintek";
    penaltiLintas = ["Kedokteran", "Kedokteran Gigi", "Farmasi", "Teknik Elektro", "Teknik Sipil", "Teknik Mesin", "Teknik Kimia"].includes(prodi.nama)
      ? 0.45
      : 0.72;
  } else if (siswa.jurusan === "IPA" && prodi.rumpun === "Soshum") {
    lintasJurusan = "IPA ke Soshum";
    penaltiLintas = 0.96;
  }

  // Linearitas: keselarasan mapel pendukung terhadap rata-rata semua mapel
  const rataSemua = meanOf(
    mapelOf(siswa.jurusan).map((m) =>
      override?.[m] !== undefined ? override[m] : rataMapel(siswa, m),
    ),
  );
  const linearitas = clamp(50 + (pendukung - rataSemua) * 10);

  const fAkademik = clamp(((rekap.skor - 70) / 25) * 100);
  const fPendukung = clamp(((pendukung - 70) / 25) * 100);
  const fRanking = clamp(100 - ((rekap.rankSekolah - 1) / totalSiswa) * 100);
  const fTrend = clamp(50 + rekap.trend * 8);
  const fPrestasi = clamp((rekap.poinPrestasi / 6) * 100);
  const fKeketatan = clamp(100 - (rasio / 30) * 100);

  // Bonus indeks alumni SMA NU Kaplongan
  const bonusAlumni = adaAlumni ? Math.min(16, alumniMatching.length * 6) : 0;
  const fAlumni = clamp(50 + (pendukung - prodi.minAlumni) * 5 + bonusAlumni);

  // Bobot penilaian DSS komposit
  let peluang =
    fAkademik * 0.17 +
    fPendukung * 0.22 +
    linearitas * 0.08 +
    fRanking * 0.16 +
    fTrend * 0.07 +
    fPrestasi * 0.06 +
    fKeketatan * 0.12 +
    fAlumni * 0.12;

  // Lintas jurusan
  peluang *= penaltiLintas;

  // Status Kelayakan Kuota Sekolah:
  // Seluruh peserta didik (Eligible, Cadangan, maupun Belum Eligible / Diskualifikasi SP)
  // tetap mendapatkan prediksi peluang potensi akademik secara utuh dan adil.
  // Faktor ranking sekolah (fRanking) sudah secara proporsional memperhitungkan posisi kompetitif siswa.

  // Akreditasi prodi
  if (prodi.akreditasi === "Unggul") peluang *= 0.95;

  // Bobot reputasi & keketatan Tier PTN (UI/ITB/UGM Tier 1 memiliki persaingan nasional jauh lebih berat)
  const tier = getPtnTier(prodi.ptnId);
  const tierFactor = tier === 1 ? 0.83 : tier === 2 ? 0.94 : tier === 3 ? 1.02 : 1.10;
  peluang *= tierFactor;

  // Analisis Daya Serap & Posisi Urutan Pilihan (Pilihan 1 vs Pilihan 2)
  let faktorPilihan2 = 1.0;
  let statusUrutan: EfekUrutanPilihan["status"] = "Optimal";
  let labelDayaSerap = "Daya Serap Kuota Penuh (Pilihan 1)";
  let penjelasanUrutan = "Sebagai Pilihan 1, berkas diseleksi pada tahap pertama dengan alokasi daya tampung 100% penuh.";

  if (pilihanKe === "2") {
    if (tier === 1) {
      faktorPilihan2 = 0.38;
      statusUrutan = "Bahaya (Blunder)";
      labelDayaSerap = "Daya Serap Pilihan 2 Nyaris 0% (Tier 1 Flagship)";
      penjelasanUrutan = `PERINGATAN KRITIS: Kampus ${ptn?.singkatan ?? "ini"} (Tier 1) hampir 100% mengisi kuota dari pelamar Pilihan 1. Menempatkan prodi ini di Pilihan 2 berisiko tinggi gugur otomatis karena kuota habis di tahap 1.`;
    } else if (tier === 2) {
      faktorPilihan2 = 0.74;
      statusUrutan = "Peringatan";
      labelDayaSerap = "Daya Serap Pilihan 2 Terbatas (~15%)";
      penjelasanUrutan = `Kampus ${ptn?.singkatan ?? "ini"} (Tier 2) sangat kompetitif; porsi kuota untuk Pilihan 2 hanya sekitar 10-15%. Peluang terkoreksi lebih ketat.`;
    } else if (tier === 3) {
      faktorPilihan2 = 0.90;
      statusUrutan = "Optimal";
      labelDayaSerap = "Daya Serap Pilihan 2 Terbuka (~30%)";
      penjelasanUrutan = `Kampus ${ptn?.singkatan ?? "ini"} (Tier 3) cukup akomodatif terhadap pelamar Pilihan 2 dengan peluang penerimaan realistis.`;
    } else {
      faktorPilihan2 = 0.98;
      statusUrutan = "Optimal";
      labelDayaSerap = "Daya Serap Pilihan 2 Sangat Terbuka (Ideal Safety Net)";
      penjelasanUrutan = `Kampus ${ptn?.singkatan ?? "ini"} (Tier 4 / Politeknik / PTKIN / Daerah) sangat ramah bagi pelamar Pilihan 2. Berfungsi optimal sebagai jaring pengaman utama kelulusan SNBP.`;
    }
  }

  peluang *= faktorPilihan2;
  peluang = Math.round(clamp(peluang) * 10) / 10;
  const confidence = Math.round(
    clamp(58 + rekap.konsistensi * 0.22 + (rekap.siswa.prestasi.length ? 6 : 0) + (adaAlumni ? 5 : 0)),
  );

  const passingGradeTarget = prodi.gradeSekarang;
  const selisihGrade = Math.round((pendukung - passingGradeTarget) * 10) / 10;

  const narasi = [
    `Skor akademik gabungan semester 1-5 sebesar ${rekap.skor.toFixed(2)} menempatkan siswa pada ranking ${rekap.rankSekolah} dari ${totalSiswa} siswa (${rekap.eligible}).`,
    rekap.eligible === "Diskualifikasi (Ada SP)"
      ? `Perhatian Kedisiplinan: Siswa tercatat memiliki sanksi (${rekap.statusSP !== "Tidak Ada" ? rekap.statusSP : "Pelanggaran"}) sehingga DIDISKUALIFIKASI dari kuota eligible SNBP sekolah sesuai ketentuan tata tertib.`
      : `Status Kelayakan: ${rekap.alasanStatus ?? rekap.eligible}.`,
    `Rata-rata mata pelajaran pendukung (${prodi.mapelPendukung.join(", ")}) adalah ${pendukung.toFixed(2)}, ${
      pendukung >= prodi.minAlumni ? "di atas" : "di bawah"
    } batas minimal alumni yang diterima (${prodi.minAlumni}) (selisih: ${selisihGrade >= 0 ? "+" : ""}${selisihGrade} poin).`,
    `Linearitas ${Math.round(linearitas)}%: nilai mapel pendukung ${
      pendukung >= rataSemua ? "lebih tinggi" : "lebih rendah"
    } ${Math.abs(pendukung - rataSemua).toFixed(2)} poin dibanding rata-rata seluruh mapel. Status: ${lintasJurusan}.`,
    adaAlumni
      ? `Rekam Jejak Alumni: Ditemukan ${alumniMatching.length} alumni SMA NU Kaplongan yang pernah diterima di ${ptn?.singkatan ?? "PTN ini"}, memperkuat indeks sekolah.`
      : `Rekam Jejak Alumni: Belum ada data alumni di ${ptn?.singkatan ?? "PTN ini"}, seleksi bergantung murni pada skor individu dan ranking siswa.`,
    `Rasio keketatan prodi ini ${rasio.toFixed(1)} : 1 dengan kuota SNBP ${prodi.kuotaSnbp} kursi dan ${prodi.peminat} peminat (Akreditasi ${prodi.akreditasi}).`,
    `Posisi Urutan SNBP: ${pilihanKe === "1" ? "Pilihan 1 (Utama)" : "Pilihan 2 (Cadangan)"} · ${penjelasanUrutan}`,
    "Hasil ini adalah estimasi Decision Support System berbasis data resmi, bukan kepastian diterima.",
  ];

  const regulasi = [
    "Kuota siswa eligible ditentukan akreditasi sekolah (Unggul/A: 40% terbaik). Siswa dengan SP 1 masih berhak masuk eligible (dalam pembinaan), sedangkan SP 2 dan SP 3 menggugurkan hak eligible.",
    "Setiap siswa memilih maksimal 2 program studi; jika memilih 2 PTN, salah satunya WAJIB berada di provinsi yang sama dengan sekolah asal (Jawa Barat).",
    "Penilaian SNBP minimal 50% dari rata-rata rapor seluruh mata pelajaran, ditambah mapel pendukung prodi, prestasi, dan indeks sekolah alumni.",
    "Siswa yang dinyatakan lulus SNBP tidak dapat mendaftar UTBK-SNBT maupun jalur Mandiri di PTN mana pun di Indonesia.",
    "Pilihan 1 diprioritaskan penuh pada seleksi tahap 1; Pilihan 2 hanya dipertimbangkan jika prodi bersangkutan masih memiliki sisa kuota belum terpenuhi.",
  ];

  let rekomendasiAksi = "";
  if (pilihanKe === "1") {
    if (peluang >= 80) {
      rekomendasiAksi = "Pilihan 1 Sangat Kuat — Peluang kelulusan tinggi di tahap pertama. Pertahankan konsistensi nilai rapor dan siapkan sertifikat pendukung.";
    } else if (peluang >= 65) {
      rekomendasiAksi = "Pilihan 1 Kompetitif — Layak dijadikan target impian utama, namun WAJIB didampingi Pilihan 2 yang berpeluang lebih aman (>75%) sebagai jaring pengaman.";
    } else if (peluang >= 45) {
      rekomendasiAksi = "Pilihan 1 Berisiko Tinggi — Persaingan ketat. Jika tetap memilih prodi ini di Pilihan 1, pastikan Pilihan 2 diletakkan pada PTN Tier 3/4 dengan peluang aman.";
    } else {
      rekomendasiAksi = "Pilihan 1 Sangat Berisiko — Peluang kecil. Disarankan mencari prodi alternatif di Pilihan 1 atau fokus ke persiapan UTBK-SNBT.";
    }
  } else {
    if (statusUrutan === "Bahaya (Blunder)") {
      rekomendasiAksi = `BLUNDER STRATEGI PILIHAN 2: Menempatkan ${ptn?.singkatan ?? "PTN ini"} di Pilihan 2 berisiko gugur sia-sia karena kuotanya selalu habis oleh pelamar Pilihan 1. Ganti Pilihan 2 ke kampus yang ramah pilihan kedua!`;
    } else if (peluang >= 75) {
      rekomendasiAksi = "Pilihan 2 Sempurna (Safety Net) — Peluang tinggi dan kuota ramah pilihan kedua. Berfungsi sangat baik mengamankan kelulusan jika Pilihan 1 tidak lolos.";
    } else if (peluang >= 55) {
      rekomendasiAksi = "Pilihan 2 Cukup Seimbang — Pilihan cukup aman, pastikan mapel pendukung sesuai dan minimal salah satu pilihan berada di Jawa Barat.";
    } else {
      rekomendasiAksi = "Pilihan 2 Terlalu Ketat — Di SNBP, Pilihan 2 harus lebih aman daripada Pilihan 1. Pindahkan pilihan ini atau cari opsi serumpun yang lebih longgar.";
    }
  }

  if (rekap.eligible === "Belum Eligible") {
    rekomendasiAksi += ` (Catatan: Siswa di luar kuota 40% SNBP sekolah. Prediksi mengukur potensi rapor untuk strategi UTBK-SNBT / SPAN-PTKIN).`;
  } else if (rekap.eligible === "Cadangan") {
    rekomendasiAksi += ` (Catatan: Siswa berstatus Cadangan Kuota SNBP. Bersiap jika ada rotasi kuota, sekaligus mematangkan target SNBT).`;
  } else if (rekap.eligible.includes("Diskualifikasi")) {
    rekomendasiAksi += ` (Catatan: Siswa dibatasi dari kuota SNBP sekolah karena sanksi. Gunakan target prodi ini untuk acuan UTBK-SNBT & Mandiri).`;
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
    jumlahAlumni: alumniMatching.length,
    rekomendasiAksi,
    pilihanKe,
    efekUrutan,
    passingGradeTarget,
    selisihGrade,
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

  // Peluang Kumulatif: P(Lolos SNBP) = 1 - (1 - P1) * (1 - P2)
  const p1Prob = p1Hasil.peluang / 100;
  const p2Prob = p2Hasil.peluang / 100;
  const kumulatif = Math.min(99.5, Math.round((1 - (1 - p1Prob) * (1 - p2Prob)) * 1000) / 10);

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
    rekomendasiStrategisBK.push(`Kombinasi ini sangat kokoh (peluang kumulatif ${kumulatif}%). Pertahankan nilai rapor semester 5 dan optimalkan sertifikat prestasi.`);
  }

  if (p1Hasil.alumniAda && p2Hasil.alumniAda) {
    rekomendasiStrategisBK.push(`Kedua pilihan didukung rekam jejak alumni SMA NU Kaplongan (${p1Hasil.jumlahAlumni} alumni di ${p1Ptn.singkatan} & ${p2Hasil.jumlahAlumni} alumni di ${p2Ptn.singkatan}), memberikan dorongan indeks sekolah ganda.`);
  } else if (p2Hasil.alumniAda) {
    rekomendasiStrategisBK.push(`Pilihan 2 diperkuat oleh ${p2Hasil.jumlahAlumni} alumni SMA NU di ${p2Ptn.singkatan}, memperkokoh proteksi cadangan.`);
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

export function klusterOf(prodiNama: string): string {
  const low = prodiNama.toLowerCase();
  for (const k of KLUSTER_PRODI) {
    if (k.keywords.some((w) => low.includes(w))) return k.nama;
  }
  return "Umum";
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

/**
 * Rekomendasi alternatif Pilihan 2 Terbaik & Strategi Lolos SNBP:
 * - Prioritas regulasi wilayah Jawa Barat bila Pilihan 1 berada di luar provinsi.
 * - Memprioritaskan kampus dengan rekam jejak alumni SMA NU Kaplongan.
 * - Mencocokkan mapel pendukung dengan mapel terkuat siswa.
 * - Diversifikasi kampus agar tidak monoton pada satu universitas.
 */
export function rekomendasiAlternatif(
  rekap: RekapSiswa,
  prodi: JurusanPTN,
  limit = 5,
): RekomendasiAlternatif[] {
  const ptnAsal = ptnById(prodi.ptnId);
  const ptnAsalDiLuarJabar = ptnAsal && ptnAsal.provinsi !== "Jawa Barat";
  const rumpunSiswa = rekap.siswa.jurusan === "IPS" ? "Soshum" : "Saintek";

  const mapelKuat = mapelOf(rekap.siswa.jurusan)
    .map((m) => ({ m, n: rataMapel(rekap.siswa, m) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((x) => x.m);

  // Saring pool kandidat relevan (PTN sama, alumni, regulasi Jabar, mapel selaras)
  // Menghindari iterasi penuh 5,000+ prodi demi performa instan dan bebas limit Cloudflare Worker
  const candidatePool = PRODI_LIST.filter((p) => {
    if (p.id === prodi.id) return false;
    if (rekap.siswa.jurusan === "IPS" && p.rumpun === "Saintek") return false;
    if (p.ptnId === prodi.ptnId) return true;
    const ptnTarget = ptnById(p.ptnId);
    if (!ptnTarget) return false;
    if (ptnAsalDiLuarJabar && ptnTarget.provinsi === "Jawa Barat") return true;
    if (
      ["polindra", "unpad", "itb", "ipb", "upi", "uinsgd", "uinsiber", "unsoed", "undip", "uns", "ugm", "ui", "polban"].includes(
        p.ptnId.toLowerCase(),
      )
    ) {
      return true;
    }
    const cocokMapel = p.mapelPendukung.some((m) => mapelKuat.includes(m));
    return cocokMapel && ["Jawa Barat", "Jawa Tengah", "DKI Jakarta", "DI Yogyakarta"].includes(ptnTarget.provinsi);
  }).slice(0, 80);

  const candidates = candidatePool.map((p) => {
    const ptnTarget = ptnById(p.ptnId)!;
    const hasil = prediksi(rekap, p);

    const alumniList = ALUMNI.filter(
      (a) =>
        a.ptn.toLowerCase() === ptnTarget.singkatan.toLowerCase() ||
        a.ptn.toLowerCase() === ptnTarget.nama.toLowerCase() ||
        a.ptn.toLowerCase() === ptnTarget.id.toLowerCase(),
    );
    const adaAlumni = alumniList.length > 0;
    const cocokMapel = p.mapelPendukung.filter((m) => mapelKuat.includes(m)).length;
    const isJabar = ptnTarget.provinsi === "Jawa Barat";

    // Tagging strategis
    let tag: RekomendasiAlternatif["tag"] = "Opsi Kompetitif";
    if (ptnAsalDiLuarJabar && isJabar) {
      tag = "Sesuai Regulasi Jabar";
    } else if (adaAlumni) {
      tag = "Rekomendasi Alumni";
    } else if (hasil.peluang >= 70) {
      tag = "Opsi Aman (Safety)";
    }

    let alasan = "";
    if (ptnAsalDiLuarJabar && isJabar) {
      alasan = `Memenuhi syarat SNBP Pilihan 2 (PTN Jawa Barat) · Peluang ${hasil.peluang}% · Keketatan ${hasil.rasioKeketatan}:1`;
    } else if (adaAlumni) {
      alasan = `Didukung rekam jejak ${alumniList.length} alumni SMA NU Kaplongan · Mapel kuat cocok: ${p.mapelPendukung.filter((m) => mapelKuat.includes(m)).join(", ") || p.mapelPendukung[0]}`;
    } else if (hasil.peluang >= 70) {
      alasan = `Peluang tinggi (${hasil.peluang}%) sangat ideal sebagai jaring pengaman (safety net) Pilihan 2`;
    } else {
      alasan = `Kesesuaian mapel pendukung ${p.mapelPendukung.slice(0, 2).join(", ")} · Daya tampung SNBP ${p.kuotaSnbp} kursi`;
    }

    // Skor seleksi alternatif
    const skorAlternatif =
      hasil.peluang * 0.5 +
      (ptnAsalDiLuarJabar && isJabar ? 35 : isJabar ? 15 : 0) +
      (adaAlumni ? 25 : 0) +
      cocokMapel * 8;

    return {
      prodi: p,
      ptn: ptnTarget,
      hasil,
      alasan,
      tag,
      adaAlumni,
      jumlahAlumni: alumniList.length,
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

  // Pool calon prodi yang relevan (PTN sama, kluster sama, kemiripan kata kunci nama prodi, alumni mitra)
  // Dibatasi ke kandidat paling relevan agar respon instan & hemat CPU worker
  const candidatePool = PRODI_LIST.filter((p) => {
    if (p.id === prodi.id) return false;
    if (rekap.siswa.jurusan === "IPS" && p.rumpun === "Saintek") return false;
    if (p.ptnId === prodi.ptnId) return true;
    const ptnTarget = ptnById(p.ptnId);
    if (!ptnTarget) return false;
    const klusterTarget = klusterOf(p.nama);
    if (klusterAsal === klusterTarget) return true;
    const pNamaLower = p.nama.toLowerCase();
    if (tokensAsal.some((t) => pNamaLower.includes(t))) return true;
    if (
      ["polindra", "unpad", "itb", "ipb", "upi", "uinsgd", "uinsiber", "unsoed", "undip", "uns", "polban"].includes(
        p.ptnId.toLowerCase(),
      )
    ) {
      return true;
    }
    return false;
  }).slice(0, 80);

  const allCandidates = candidatePool.map((p) => {
    const ptnTarget = ptnById(p.ptnId)!;
    const klusterTarget = klusterOf(p.nama);
    const hasil = prediksi(rekap, p, undefined, undefined, "2");

    const alumniList = ALUMNI.filter(
      (a) =>
        a.ptn.toLowerCase() === ptnTarget.singkatan.toLowerCase() ||
        a.ptn.toLowerCase() === ptnTarget.nama.toLowerCase() ||
        a.ptn.toLowerCase() === ptnTarget.id.toLowerCase(),
    );
    const adaAlumni = alumniList.length > 0;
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
    const skorAlumni = adaAlumni ? Math.min(15, alumniList.length * 5) : 0;

    const kemiripan = clamp(skorKluster + skorNama + skorMapel + skorAlumni, 20, 98);
    const selisihPeluang = Number((hasil.peluang - hasilAsli.peluang).toFixed(1));

    return {
      prodi: p,
      ptn: ptnTarget,
      hasil,
      kemiripan,
      adaAlumni,
      jumlahAlumni: alumniList.length,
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
      if (scoreFn) return scoreFn(b) - scoreFn(a);
      return b.hasil.peluang - a.hasil.peluang;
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

  // 1. SLOT 1: 🛡️ Opsi Pengaman Utama (Safety Net Pilihan 2)
  pickBest(
    (c) => !c.isSameName && (c.hasil.peluang >= 70 || c.selisihPeluang >= 3.5),
    "Opsi Pengaman (Safety)",
    (c) =>
      `Jaring Pengaman Utama: Peluang diterima ${c.hasil.peluang}% (${c.selisihPeluang >= 0 ? "+" : ""}${c.selisihPeluang}% vs Pilihan 1) dengan keketatan ${c.hasil.rasioKeketatan}:1, sangat tepat untuk mengamankan kelulusan SNBP.`,
    (c) => c.hasil.peluang * 1.5 - c.hasil.rasioKeketatan,
  );

  // 2. SLOT 2: 📍 Wajib Jawa Barat (Kepatuhan Regulasi SNPMB)
  if (ptnAsalDiLuarJabar) {
    pickBest(
      (c) => c.isJabar && !c.isSameName,
      "Wajib Jawa Barat (Regulasi)",
      (c) =>
        `Kepatuhan Regulasi SNPMB: Pilihan 1 (${ptnAsal.singkatan}) di luar Jabar, sehingga Pilihan 2 WAJIB di Jawa Barat (${c.ptn.singkatan}) · Peluang ${c.hasil.peluang}%.`,
      (c) => c.hasil.peluang + (c.adaAlumni ? 25 : 0),
    );
  } else {
    pickBest(
      (c) => c.isJabar && !c.isSameName,
      "Wajib Jawa Barat (Regulasi)",
      (c) =>
        `Optimasi Kuota Jawa Barat: PTN unggulan di provinsi asal sekolah (${c.ptn.singkatan}) dengan peluang ${c.hasil.peluang}% dan daya tampung ${c.prodi.kuotaSnbp} kursi.`,
      (c) => c.hasil.peluang + (c.adaAlumni ? 20 : 0),
    );
  }

  // 3. SLOT 3: 🎓 Rekam Jejak Alumni SMA NU Kaplongan
  pickBest(
    (c) => c.adaAlumni,
    "Rekam Jejak Alumni",
    (c) =>
      `Didukung rekam jejak ${c.jumlahAlumni} alumni SMA NU Kaplongan di ${c.ptn.singkatan}, mendongkrak bobot indeks sekolah pada seleksi SNBP · Peluang ${c.hasil.peluang}%.`,
    (c) => c.jumlahAlumni * 25 + c.hasil.peluang,
  );

  // 4. SLOT 4: ⚖️ Target Setara (Realistis)
  pickBest(
    (c) => !c.isSameName && c.hasil.peluang >= 55,
    "Target Setara (Realistis)",
    (c) =>
      `Pilihan Setara Realistis: Passing grade ${c.prodi.gradeSekarang} selaras dengan modal nilai rapor siswa di kluster ${c.kluster} · Peluang ${c.hasil.peluang}%.`,
    (c) => c.kemiripan * 0.6 + c.hasil.peluang * 0.4,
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

  if (hasil.peluang >= 65) {
    out.push("Pertahankan nilai semester akhir dan lengkapi berkas prestasi untuk memperkuat portofolio SNBP.");
    out.push("Tetap siapkan SNBT sebagai jalur pengaman.");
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
