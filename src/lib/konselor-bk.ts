// Mesin Konselor BK Pengganti (Smart Konselor BK Engine) — Terhubung ke seluruh data v1–v3 & regulasi SNPMB 2026/2027.
// Memberikan bimbingan holistik yang empatik, faktual, dan menjaga privasi siswa sesuai peran (Siswa, Wali Kelas, Guru BK).

import { getPilihanTargetSiswa } from "./adapter-v1";
import { getRekap, prediksi, rekomendasiAlternatif, type RekapSiswa } from "./analysis";
import type { UserRole } from "./auth";
import {
  ALUMNI,
  PTN_LIST,
  PRODI_LIST,
  SEMESTER_TERAKHIR,
  SEMESTERS,
  ptnById,
  type JurusanPTN,
  type PTN,
} from "./data";
import { getActiveJadwal } from "./jadwal";
import type { BarisPemantauan } from "./pemantauan-filter";
import { tebakKodeProdi } from "./prodi-riasec";
import { getProfilSekolah } from "./profil-sekolah";
import { defaultFinanceOfProdi, formatIpiRingkas, formatUktRingkas } from "./ptn-finance";
import { NAMA_TIPE, skorKongruensi, type Tipe } from "./riasec";
import { evaluasiKelengkapanTKASnbp, rataTKA } from "./tka";
import { rekapTO, rekomendasiTargetAman } from "./tryout";
import { BEASISWA_RESMI, PTS_MITRA_RESMI, rekomendasiBeasiswaUntukSiswa } from "@/data/beasiswa-resmi";
import { deteksiBidangPortofolio } from "@/data/regulasi-snpmb";
import type {
  AlternativePathway,
  ParentAlignment,
  PsikotesRecord,
  SnbtStrategyPlan,
  WellbeingCheckin,
} from "@/types/v3";

export interface AksiKonselor {
  label: string;
  to: string;
  search?: Record<string, string>;
}

export interface BarisKonselor {
  nama: string;
  detail: string;
  nilai: string;
}

export interface KonteksPribadiSiswa {
  kodeRiasec?: string | null;
  profilDatar?: boolean | null;
  psikotes?: PsikotesRecord | null;
  parentAlignment?: ParentAlignment | null;
  snbtPlan?: SnbtStrategyPlan | null;
  altPathway?: AlternativePathway | null;
}

export interface InputKonselorBK {
  pertanyaan: string;
  role: UserRole;
  namaUser?: string;
  siswaId?: string;
  rombelBinaan?: string[];
  barisMap?: Map<string, BarisPemantauan>;
  konteksSiswa?: KonteksPribadiSiswa;
  aktifSiswaId?: string | null;
  showEligible?: boolean;
}

export interface JawabanKonselorBK {
  teks: string;
  rows?: BarisKonselor[];
  aksi?: AksiKonselor[];
  aktifSiswaId?: string | null;
  tawarkanBookingBK?: boolean;
  bookingTopicDefault?: string;
  bookingStressorDefault?: WellbeingCheckin["primaryStressor"];
  saranLanjutan?: string[];
}

/** Menghasilkan daftar pertanyaan cepat yang sesuai peran pengguna saat membuka AI Guru BK Pengganti. */
export function getContohPertanyaanBK(role: UserRole): string[] {
  if (role === "siswa") {
    return [
      "Evaluasi nilai rapor, TKA, dan kesiapan PTN saya saat ini",
      "Saya masih bingung memilih jurusan kuliah yang paling cocok",
      "Bagaimana strategi jika nanti saya tidak masuk kuota eligible SNBP?",
      "Saya berbeda pendapat dengan orang tua soal pilihan jurusan",
      "Info KIP-Kuliah DTSEN Desil 1–4 dan beasiswa yang masih buka",
      "Saya merasa cemas & sulit fokus belajar menjelang UTBK",
    ];
  }
  if (role === "wali_kelas") {
    return [
      "Siswa binaan mana saja yang masuk Early Warning & perlu pembinaan?",
      "Siswa mana di kelas binaan yang nilainya turun?",
      "Bagaimana aturan SP 1 vs SP 2/3 terhadap kelayakan kuota SNBP?",
      "Ringkasan aturan baru SNPMB 2027 (TKA, kuota e-Rapor, & sanksi)",
      "Buatkan draf pesan WA panggilan konseling untuk siswa bermasalah",
      "Jadwal pendaftaran PTN & PTS aktif terdekat",
    ];
  }
  return [
    "Siapa siswa yang butuh konseling prioritas (Early Warning / Care)?",
    "Evaluasi lengkap profil Dava Nuril Fadillah & rekomendasi prodi",
    "Bagaimana penanganan siswa berstatus SP 1 vs SP 2/3 untuk SNBP?",
    "Tampilkan siswa yang berpeluang tinggi masuk Teknik Informatika",
    "Aturan resmi SNPMB 2027 (TKA validator, e-Rapor +5%, & lockout)",
    "Buatkan draf pesan WA konseling orang tua terkait pilihan PTN",
    "Jadwal PTN, KIP-K, PTKIN, Kedinasan & PTS terdekat yang aktif",
  ];
}

/** Menghasilkan sapaan awal AI Guru BK Pengganti sesuai peran dan kondisi pengguna. */
export function getSambutanKonselorBK(params: {
  role: UserRole;
  namaUser?: string;
  siswa?: RekapSiswa;
  showEligible?: boolean;
}): string {
  const { role, namaUser, siswa, showEligible } = params;
  if (role === "siswa") {
    const namaPanggilan = (siswa?.siswa.nama ?? namaUser ?? "Nak").split(" ")[0];
    const infoRapor = siswa ? `Nilai rapor aktifmu saat ini di rata-rata **${siswa.skor.toFixed(1)}** (${siswa.trendLabel})` : "";
    const statusHint = showEligible
      ? "dan status eligible sudah terbuka di portal"
      : "sementara penetapan eligible resmi sekolah masih menunggu pengumuman Guru BK";
    return `Halo **${namaPanggilan}**! Saat Guru BK utama sedang bertugas, saya siap mendampingi kamu sebagai **AI Guru BK Pengganti** di SMA NU Kaplongan.\n\nSaya menjaga privasimu sepenuhnya dan sudah terhubung dengan data rapormu (${infoRapor ? `${infoRapor}, ` : ""}${statusHint}), nilai TKA, Try Out UTBK, minat RIASEC, hingga opsi beasiswa resmi. Kamu bisa curhat kebingungan jurusan, stres belajar, perbedaan pendapat dengan orang tua, atau konsultasi strategi PTN/PTS kapan saja.`;
  }
  if (role === "wali_kelas") {
    return `Halo Bu/Pak **${namaUser || "Wali Kelas"}**. Saya **AI Guru BK Pengganti / Co-Pilot Pembinaan** yang terhubung dengan data nilai murni S1–S5, TKA, Try Out, RIASEC, dan kedisiplinan kelas binaan Anda. Silakan tanyakan kondisi siswa tertentu, tren penurunan mapel, aturan SP untuk SNBP, atau minta draf pesan komunikasi untuk orang tua.`;
  }
  return `Halo Bu/Pak **Guru BK**. Saya **Asisten Konselor AI** SMART SNBP AI SMA NU Kaplongan yang tersinkron dengan seluruh 74 siswa aktif (Rapor, TKA, Try Out IRT, RIASEC, Psikotes, SP, Care Radar, & Hub Orang Tua) serta regulasi resmi SNPMB 2026/2027. Tanyakan analisis siswa, triase konseling prioritas, kepatuhan SNBP, biaya UKT/KIP-K, hingga draf komunikasi konseling.`;
}

function getScopeRekap(input: InputKonselorBK): RekapSiswa[] {
  const all = getRekap();
  if (input.role === "siswa") {
    return input.siswaId ? all.filter((r) => r.siswa.id === input.siswaId) : [];
  }
  if (input.role === "wali_kelas" && input.rombelBinaan?.length) {
    return all.filter((r) => input.rombelBinaan!.includes(r.siswa.kelas));
  }
  return all;
}

function hitungSemesterTerisi(r: RekapSiswa): number[] {
  return SEMESTERS.filter((sem) => Object.keys(r.siswa.nilai[sem] ?? {}).length > 0);
}

function labelEligibleAman(r: RekapSiswa, role: UserRole, showEligible: boolean): string {
  if (role === "siswa" && !showEligible) return "Menunggu Pengumuman Resmi BK";
  return r.eligible;
}

function ambilMetaSiswa(
  r: RekapSiswa,
  baris?: BarisPemantauan,
  konteksSiswa?: KonteksPribadiSiswa,
) {
  const savedTarget = getPilihanTargetSiswa(r.siswa.id);
  const to = rekapTO(r.siswa.id);
  const tkaEval = evaluasiKelengkapanTKASnbp(r.siswa.id, r.siswa.jurusan);
  const tkaMean = rataTKA(r.siswa.id, r.siswa.jurusan);
  const kodeRiasec = baris?.kodeRiasec ?? konteksSiswa?.kodeRiasec ?? null;
  const gayaBelajar = baris?.gayaBelajar ?? konteksSiswa?.psikotes?.learningStyle ?? null;
  const parentAlign = konteksSiswa?.parentAlignment ?? null;
  const expectationGap = baris?.expectationGap ?? parentAlign?.expectationGapLevel ?? null;

  const p1Prodi = savedTarget?.p1ProdiId ? PRODI_LIST.find((p) => p.id === savedTarget.p1ProdiId) : undefined;
  const p1Ptn = p1Prodi ? ptnById(p1Prodi.ptnId) : undefined;
  const p2Prodi = savedTarget?.p2ProdiId ? PRODI_LIST.find((p) => p.id === savedTarget.p2ProdiId) : undefined;
  const p2Ptn = p2Prodi ? ptnById(p2Prodi.ptnId) : undefined;

  return {
    savedTarget,
    to,
    tkaEval,
    tkaMean,
    kodeRiasec,
    gayaBelajar,
    parentAlign,
    expectationGap,
    p1Prodi,
    p1Ptn,
    p2Prodi,
    p2Ptn,
  };
}

function formatProfilLengkap(
  r: RekapSiswa,
  input: InputKonselorBK,
  showEligible: boolean,
): JawabanKonselorBK {
  const s = r.siswa;
  const baris = input.barisMap?.get(s.id);
  const meta = ambilMetaSiswa(r, baris, input.role === "siswa" ? input.konteksSiswa : undefined);
  const semTerisi = hitungSemesterTerisi(r);
  const isSiswaSelf = input.role === "siswa";
  const panggilan = isSiswaSelf ? "kamu" : s.nama;
  const panggilanKapital = isSiswaSelf ? "Kamu" : s.nama;

  const eligibleText =
    isSiswaSelf && !showEligible
      ? "Menunggu Pengumuman Resmi Guru BK"
      : `${r.eligible} (Ranking Sekolah #${r.rankSekolah})`;

  const lines: string[] = [
    isSiswaSelf
      ? `**Evaluasi Pribadi oleh AI Guru BK Pengganti (${s.nama} · ${s.kelas}):**`
      : `**Diagnosis Holistik Konselor BK — ${s.nama} (${s.kelas} · Wali Kelas: ${s.waliKelas}):**`,
    `• **Akademik Rapor (${semTerisi.length}/5 Semester terisi):** Skor **${r.skor.toFixed(2)}**, tren **${r.trendLabel}** (${r.trend >= 0 ? "+" : ""}${r.trend} poin), konsistensi ${r.konsistensi}%. Terkuat: **${r.terkuat.mapel} (${r.terkuat.nilai})**; perlu penguatan: **${r.terlemah.mapel} (${r.terlemah.nilai})**.${!semTerisi.includes(SEMESTER_TERAKHIR) ? " *(Catatan: Nilai Semester 5 belum lengkap terinput)*." : ""}`,
    `• **Validasi TKA (Permendikdasmen 9/2025):** ${meta.tkaEval.catatan}${meta.tkaMean !== null ? ` Rata-rata skor TKA: **${meta.tkaMean.toFixed(1)}**.` : ""}`,
    `• **Try Out UTBK (IRT):** ${meta.to.jumlah > 0 ? `${meta.to.jumlah}× simulasi · rata-rata **${meta.to.rata}**, terakhir **${meta.to.terakhir}**, proyeksi **${meta.to.proyeksi}**${meta.to.terlemah ? ` (subtes prioritas: ${meta.to.terlemah.nama})` : ""}.` : "Belum ada data Try Out UTBK — sangat dianjurkan mulai simulasi untuk baseline SNBT."}`,
    `• **Minat RIASEC & Psikotes:** ${meta.kodeRiasec ? `Kode minat **${meta.kodeRiasec}** (${meta.kodeRiasec.split("").map((c) => NAMA_TIPE[c as Tipe]?.nama ?? c).join("–")})${baris?.profilDatar || input.konteksSiswa?.profilDatar ? " [Profil masih tersebar merata — perlu eksplorasi karir lebih dalam]" : ""}` : "Belum mengerjakan tes minat RIASEC"}${meta.gayaBelajar ? ` · Gaya belajar **${meta.gayaBelajar}**` : ""}.`,
  ];

  if (meta.p1Prodi && meta.p1Ptn) {
    const h1 = prediksi(r, meta.p1Prodi, undefined, undefined, "1");
    const porto1 = deteksiBidangPortofolio(meta.p1Prodi.nama);
    const fin1 = defaultFinanceOfProdi(meta.p1Prodi, meta.p1Ptn, meta.kodeRiasec ?? "");
    let regNote = "";
    if (meta.p2Ptn && meta.p1Ptn.provinsi !== "Jawa Barat" && meta.p2Ptn.provinsi !== "Jawa Barat") {
      regNote =
        " ⚠️ **Peringatan Aturan Wilayah:** Pilihan 1 & 2 di luar Jawa Barat — salah satu pilihan SNBP WAJIB di PTN Jawa Barat!";
    }
    lines.push(
      `• **Target Pilihan 1:** **${meta.p1Prodi.nama} — ${meta.p1Ptn.singkatan}** (${meta.p1Ptn.provinsi}) · Indeks sistem **${h1.peluang}% (${h1.kategori})**, UKT ${formatUktRingkas(fin1)}${fin1.acceptsKipk ? " (Terima KIP-K)" : ""}${porto1 ? `, wajib Portofolio ${porto1}` : ""}.${regNote}`,
    );
  } else {
    lines.push("• **Target Pilihan 1:** Belum dikunci pada menu AI Prediksi PTN.");
  }

  const spNote =
    r.statusSP === "SP 1"
      ? "SP 1 (Masih berkesempatan masuk pemeringkatan eligible dengan pembinaan perilaku aktif)"
      : r.statusSP === "SP 2" || r.statusSP === "SP 3"
        ? `${r.statusSP} (Terkena diskualifikasi kuota eligible SNBP sesuai aturan sekolah — alihkan fokus utama ke SNBT/PTKIN/PTS)`
        : "Tidak Ada (Disiplin Baik)";

  lines.push(`• **Status SNBP & Disiplin:** ${eligibleText} · Catatan SP: **${spNote}**.`);

  if (meta.expectationGap || meta.parentAlign) {
    const gapTxt =
      meta.expectationGap === "high_gap"
        ? "Terdapat perbedaan harapan cukup jauh dengan orang tua — disarankan dialog melalui Hub Orang Tua."
        : meta.expectationGap === "moderate_gap"
          ? "Harapan siswa dan orang tua cukup dekat, perlu penyelarasan biaya/lokasi."
          : "Selaras dengan rencana orang tua.";
    lines.push(`• **Keselarasan Orang Tua:** ${gapTxt}`);
  }

  lines.push(
    `\n**Saran Tindak Lanjut Konselor BK untuk ${panggilan}:**\n1. ${!meta.kodeRiasec ? `Kerjakan Tes Minat RIASEC dulu agar rekomendasi jurusan lebih akurat.` : `Cocokkan Pilihan 1 & Pilihan 2 dengan profil ${meta.kodeRiasec} serta nilai ${r.terkuat.mapel}.`}\n2. ${meta.to.jumlah === 0 ? `Ikuti minimal 1x Try Out UTBK awal untuk mengunci target cadangan SNBT.` : `Perkuat latihan pada subtes **${meta.to.terlemah?.nama ?? "utama"}** minimal 3 sesi/minggu.`}\n3. ${r.statusSP === "SP 2" || r.statusSP === "SP 3" ? `${panggilanKapital} disarankan langsung memprioritaskan strategi 4 Pilihan SNBT, PTKIN, dan PTS Mitra.` : `Tetap siapkan rencana cadangan UTBK-SNBT agar tidak bergantung penuh pada satu jalur.`}`,
  );

  const prodiAnchor = meta.p1Prodi ?? PRODI_LIST.find((p) => p.rumpun === (s.jurusan === "IPA" ? "Saintek" : "Soshum")) ?? PRODI_LIST[0];
  const topRek = rekomendasiAlternatif(r, prodiAnchor, 4, meta.kodeRiasec ?? undefined);

  const aksi: AksiKonselor[] = [
    { label: isSiswaSelf ? "Buka AI Prediksi Saya" : "Buka Prediksi Siswa", to: "/prediksi", search: { siswa: s.id } },
    { label: "Analisis Try Out UTBK", to: "/tryout" },
  ];
  if (isSiswaSelf && !meta.kodeRiasec) {
    aksi.push({ label: "Kerjakan Tes Minat RIASEC", to: "/riasec/tes" });
  }
  if (isSiswaSelf && (r.risiko || meta.expectationGap === "high_gap" || r.statusSP !== "Tidak Ada")) {
    aksi.push({ label: "Konsultasi / Booking Guru BK", to: "/student-care" });
  }

  return {
    teks: lines.join("\n"),
    rows: topRek.map(({ prodi: p, ptn, hasil: h, tag }) => ({
      nama: `${p.nama} — ${ptn.singkatan}`,
      detail: `${ptn.provinsi} · ${tag} · Keketatan ${(p.peminat / Math.max(1, p.diterima)).toFixed(1)}:1`,
      nilai: `${h.peluang}% (${h.kategori})`,
    })),
    aksi,
    aktifSiswaId: s.id,
    tawarkanBookingBK: isSiswaSelf && (r.risiko || r.statusSP !== "Tidak Ada"),
    bookingTopicDefault:
      r.statusSP !== "Tidak Ada" ? "Pembinaan Disiplin & Strategi PTN" : "Evaluasi Peluang & Strategi Seleksi",
    saranLanjutan: isSiswaSelf
      ? ["Bagaimana strategi jika tidak eligible?", "Info beasiswa & KIP-Kuliah untuk saya", "Saya ingin jadwalkan sesi dengan Guru BK"]
      : [`Buatkan draf pesan WA konseling untuk ${s.nama}`, `Strategi cadangan SNBT untuk ${s.nama}`],
  };
}

function temukanSiswaDariTeks(
  t: string,
  pool: RekapSiswa[],
  aktifSiswaId?: string | null,
): RekapSiswa | undefined {
  const kataKunci = t
    .replace(
      /^(cek|analisis|evaluasi|profil|bagaimana|gimana|lihat|tampilkan|data|nilai|peluang|strategi|rencana|konseling|kondisi|tentang|untuk|buatkan|buatin|draf|pesan|wa|whatsapp)\s+/gi,
      "",
    )
    .replace(/[?.!,]/g, " ")
    .trim();

  // 1. Cocok penuh atau substring nama yang cukup spesifik (>= 4 karakter)
  const exact = pool.find((r) => r.siswa.nama.toLowerCase() === kataKunci);
  if (exact) return exact;

  const subFull = pool.find((r) => {
    const n = r.siswa.nama.toLowerCase();
    return kataKunci.length >= 4 && (n.includes(kataKunci) || kataKunci.includes(n));
  });
  if (subFull) return subFull;

  // 2. Cocok berdasarkan token nama khas (>= 4 huruf & bukan kata umum)
  const stopWords = new Set([
    "siswa", "anak", "kelas", "nilai", "peluang", "profil", "strategi", "rapor", "tryout", "snbt", "snbp",
    "ptn", "pts", "prodi", "kampus", "orang", "tua", "ortu", "jadwal", "aturan", "beasiswa", "kipk",
    "jurusan", "minat", "riasec", "pesan", "draf", "konseling", "tolong", "yang", "untuk", "dengan", "dari",
    "bagaimana", "apakah", "berapa", "mana", "saya", "aku", "kamu", "dia", "ini", "itu", "teknik", "ilmu",
  ]);
  const tokens = t
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));

  for (const tk of tokens) {
    const matched = pool.filter((r) => r.siswa.nama.toLowerCase().split(/\s+/).some((part) => part === tk || part.startsWith(tk)));
    if (matched.length === 1) return matched[0];
  }

  // 3. Rujukan kata ganti ke siswa yang sedang dibahas di giliran sebelumnya
  if (aktifSiswaId && /\b(dia|beliau|anak ini|siswa ini|orang tuanya|ortunya|strateginya|alternatifnya|datanya|profilnya|nilainya)\b/.test(t)) {
    return pool.find((r) => r.siswa.id === aktifSiswaId);
  }

  return undefined;
}

function temukanProdiDanPtn(t: string): { prodi?: JurusanPTN; ptn?: PTN } {
  // Cari nama PTN (singkatan atau nama lengkap) terlebih dahulu
  const sortedPtn = [...PTN_LIST].sort((a, b) => b.nama.length - a.nama.length);
  const ptnMatch = sortedPtn.find((p) => {
    const abbr = p.singkatan.toLowerCase();
    const nama = p.nama.toLowerCase();
    return (abbr.length >= 2 && new RegExp(`\\b${abbr}\\b`, "i").test(t)) || t.includes(nama);
  });

  const sortedProdi = [...PRODI_LIST].sort((a, b) => b.nama.length - a.nama.length);
  let prodiMatch: JurusanPTN | undefined;
  if (ptnMatch) {
    prodiMatch = sortedProdi.find((p) => p.ptnId === ptnMatch.id && t.includes(p.nama.toLowerCase()));
  }
  if (!prodiMatch) {
    prodiMatch = sortedProdi.find((p) => p.nama.length >= 4 && t.includes(p.nama.toLowerCase()));
  }
  return { prodi: prodiMatch, ptn: ptnMatch ?? (prodiMatch ? ptnById(prodiMatch.ptnId) : undefined) };
}

/**
 * Menghasilkan respons konseling komprehensif ala Guru BK Pengganti untuk Siswa, Wali Kelas, dan Guru BK.
 */
export function jawabKonselorBK(input: InputKonselorBK): JawabanKonselorBK {
  const t = input.pertanyaan.toLowerCase().trim();
  const showEligible = input.showEligible ?? Boolean(getProfilSekolah().tampilkanEligible);
  const isSiswa = input.role === "siswa";
  const isBK = input.role === "admin_bk";

  const allRekap = getRekap();
  const scoped = getScopeRekap(input);
  const siswaSaya = isSiswa ? scoped[0] : undefined;

  // 1. Penjaga Privasi untuk Siswa apabila menanyakan teman sebaya / peringkat sekolah orang lain
  if (isSiswa && siswaSaya) {
    const peerMatch = temukanSiswaDariTeks(t, allRekap.filter((r) => r.siswa.id !== siswaSaya.siswa.id));
    if (peerMatch) {
      return {
        teks: `Sesuai **kode etik kerahasiaan Bimbingan Konseling**, saya tidak dapat membuka nilai rapor, peringkat, atau kondisi pribadi temanmu (${peerMatch.siswa.nama}).\n\nNamun sebagai **AI Guru BK Pengganti**, saya selalu siap membantu mengevaluasi nilai rapor, TKA, Try Out, kecocokan jurusan RIASEC, maupun peluang PTN untuk **kamu sendiri**. Mau kita cek evaluasi datamu sekarang?`,
        aksi: [{ label: "Buka Prediksi SNBP Saya", to: "/prediksi", search: { siswa: siswaSaya.siswa.id } }],
        saranLanjutan: ["Evaluasi nilai rapor, TKA, dan kesiapan PTN saya saat ini", "Rekomendasi jurusan yang cocok untuk saya"],
      };
    }
    if (/\b(siapa saja|tampilkan semua|ranking semester|top siswa|siswa lain|teman)\b/.test(t)) {
      return {
        teks: `Daftar nilai dan peringkat siswa lain bersifat rahasia antar-individu demi menjaga kenyamanan seluruh peserta didik.\n\nSebagai **Guru BK Pengganti** pribadimu, fokus kita adalah memaksimalkan potensimu sendiri! Bagaimana progres belajarmu minggu ini—apakah ada mata pelajaran atau pilihan jurusan yang ingin kita diskusikan bersama?`,
        aksi: [
          { label: "Lihat Transkrip Nilai Saya", to: "/nilai" },
          { label: "Buka AI Prediksi Saya", to: "/prediksi", search: { siswa: siswaSaya.siswa.id } },
        ],
        saranLanjutan: ["Evaluasi nilai rapor, TKA, dan kesiapan PTN saya saat ini", "Strategi jika saya tidak masuk kuota eligible"],
      };
    }
  }

  // 2. Tangkap permintaan khusus pembuatan draf WA konseling / panggilan orang tua (Khusus BK & Wali Kelas)
  if (!isSiswa && /\b(draf|draft|pesan wa|whatsapp|chat ortu|undang|panggilan)\b/.test(t)) {
    const target = temukanSiswaDariTeks(t, scoped, input.aktifSiswaId) ?? scoped[0];
    if (target) {
      const s = target.siswa;
      const baris = input.barisMap?.get(s.id);
      const sapaOrtu = s.namaOrtu?.trim() ? `Bapak/Ibu ${s.namaOrtu.trim()}` : `Bapak/Ibu Orang Tua/Wali dari Ananda ${s.nama}`;
      const catatanSingkat =
        target.statusSP !== "Tidak Ada"
          ? `pendampingan kedisiplinan (${target.statusSP}) dan perencanaan kelanjutan studi kelas XII`
          : target.risiko
            ? `evaluasi perkembangan nilai (${target.terlemah.mapel}) serta pemetaan jurusan PTN/SNBT`
            : `penyelarasan pilihan program studi PTN & rencana biaya kuliah${baris?.pilihan1Label ? ` (target awal: ${baris.pilihan1Label})` : ""}`;

      return {
        teks: `Berikut draf pesan WhatsApp santun yang siap disesuaikan sebelum dikirim ke ${sapaOrtu}:\n\n> *Assalamu'alaikum warahmatullahi wabarakatuh.*\n> Yth. ${sapaOrtu}.\n> Saya ${input.role === "admin_bk" ? "Guru BK" : `Wali Kelas ${s.kelas}`} SMA NU Kaplongan. Mengingat Ananda **${s.nama}** sudah memasuki tahap pemetaan seleksi perguruan tinggi kelas XII, kami bermaksud mengundang Bapak/Ibu (atau menjadwalkan diskusi singkat bersama Ananda) terkait ${catatanSingkat}.\n> Mohon konfirmasi waktu luang Bapak/Ibu melalui balasan pesan ini atau tautan Hub Orang Tua. Terima kasih atas kerja sama dan doa Bapak/Ibu.\n> *Wassalamu'alaikum warahmatullahi wabarakatuh.*`,
        aksi: [
          { label: "Buka Ruang Pemantauan", to: "/pemantauan" },
          ...(isBK ? [{ label: "Student Care & Hub Ortu", to: "/student-care" }] : []),
        ],
        aktifSiswaId: s.id,
        saranLanjutan: [`Evaluasi lengkap profil ${s.nama}`, "Siapa siswa lain yang butuh konseling prioritas?"],
      };
    }
  }

  // 3. Penanganan Distress Emosional, Kecemasan, Burnout, Masalah Fokus, & Permintaan Konseling
  if (
    /\b(stres|cemas|takut|down|sedih|menyerah|putus asa|galau|capek|lelah|tertekan|burnout|overthinking|gagal|frustrasi|curhat|susah fokus|sulit fokus|tidak fokus|butuh bicara|jadwal(kan)? konseling|temui guru bk)\b/.test(
      t,
    )
  ) {
    const namaPanggilan = (siswaSaya?.siswa.nama ?? input.namaUser ?? "").split(" ")[0];
    const kekuatanSiswa = siswaSaya
      ? `Dari catatan akademikmu, kamu sebenarnya punya kekuatan bagus di **${siswaSaya.terkuat.mapel} (${siswaSaya.terkuat.nilai})** — jangan biarkan rasa cemas menghapus progres yang sudah kamu bangun sejauh ini.`
      : "Setiap siswa memiliki ritme berkembangnya masing-masing, dan hasil satu tes tidak pernah menentukan seluruh masa depan.";

    const proofAlumni = ALUMNI.filter((a) => a.jalur !== "SNBP").slice(0, 3);
    return {
      teks: `Terima kasih sudah mau terbuka${namaPanggilan ? `, **${namaPanggilan}**` : ""}. Wajar sekali merasa tertekan atau lelah saat memikirkan masa depan setelah lulus kelas XII.\n\n**Langkah Penenangan & Pemulihan Bersama Guru BK:**\n1. **Ambil jeda 15 menit & pecah beban:** Jangan memikirkan semua ujian sekaligus. Fokus cukup pada **1 topik kecil** (misal 20 menit latihan subtes paling ringan hari ini).\n2. **Ingat bahwa SNBP bukan satu-satunya pintu:** Banyak alumni SMA NU Kaplongan berhasil masuk PTN, PTKIN, Politeknik, hingga beasiswa melalui jalur UTBK-SNBT, SPAN/UM-PTKIN, maupun PTS Mitra.\n3. **Jangan memendam sendirian:** ${kekuatanSiswa}\n\nJika kamu ingin bercerita langsung dengan Guru BK manusia secara privat (15–30 menit), kamu bisa langsung mengirim permintaan sesi konseling di bawah ini:`,
      rows: proofAlumni.map((a) => ({
        nama: `Alumni: ${a.nama}`,
        detail: `${a.prodi} — ${a.ptn}`,
        nilai: `Lolos ${a.jalur}`,
      })),
      aksi: isSiswa
        ? [{ label: "Buka Ruang Student Care & Pulse Check-In", to: "/student-care" }]
        : [{ label: "Pantau Radar Student Care", to: "/student-care" }],
      tawarkanBookingBK: isSiswa,
      bookingTopicDefault: /fokus/.test(t) ? "Susah Fokus Belajar" : "Pendampingan Tekanan & Kecemasan UTBK",
      bookingStressorDefault: /biaya|mahal|uang/.test(t)
        ? "biaya"
        : /ortu|orang tua|ayah|ibu/.test(t)
          ? "keluarga"
          : "akademik",
      aktifSiswaId: siswaSaya?.siswa.id ?? input.aktifSiswaId,
      saranLanjutan: isSiswa
        ? ["Evaluasi nilai rapor, TKA, dan kesiapan PTN saya saat ini", "Bagaimana strategi jika saya tidak masuk kuota eligible SNBP?"]
        : undefined,
    };
  }

  // 4. Beda Pendapat dengan Orang Tua / Konflik Pilihan Jurusan Keluarga
  if (/\b(orang tua|ortu|ayah|ibu|mama|papa|bapak|memaksa|beda pendapat|tidak setuju|disetujui|izin keluarga)\b/.test(t)) {
    const targetSiswa = siswaSaya ?? temukanSiswaDariTeks(t, scoped, input.aktifSiswaId);
    const meta = targetSiswa
      ? ambilMetaSiswa(
          targetSiswa,
          input.barisMap?.get(targetSiswa.siswa.id),
          isSiswa ? input.konteksSiswa : undefined,
        )
      : null;

    const infoGap = meta?.parentAlign
      ? `\nCatatan **Hub Orang Tua** saat ini: harapan orang tua adalah jalur **${meta.parentAlign.parentExpectedPath}** (batas UKT terjangkau Rp${(meta.parentAlign.maxAffordableUkt / 1_000_000).toFixed(1)} jt/sem).`
      : "";

    const infoRiasec = meta?.kodeRiasec
      ? `Profil RIASEC (**${meta.kodeRiasec}**) dan mapel kuat (${targetSiswa?.terkuat.mapel}) menjadi bukti objektif yang sangat membantu orang tua memahami kecocokan anak.`
      : "Kerjakan tes minat RIASEC terlebih dahulu agar punya bukti objektif saat berdiskusi dengan orang tua.";

    return {
      teks: `Perbedaan pandangan antara siswa dan orang tua soal jurusan atau lokasi kampus adalah hal yang sangat sering ditangani Guru BK.${infoGap}\n\n**Panduan Mediasi 3 Langkah Ala Guru BK:**\n1. **Mulai dengan menghargai niat baik orang tua:** Biasanya kekhawatiran orang tua berakar pada biaya UKT, jarak/keamanan anak, atau prospek kerja.\n2. **Tunjukkan data objektif sekolah:** ${infoRiasec}\n3. **Gunakan skema jalan tengah 2–4 pilihan:** Misalnya Pilihan 1 memenuhi aspirasi keluarga di PTN Jawa Barat/terjangkau, sementara Pilihan 2 SNBP atau Pilihan 2 SNBT menampung minat pribadi anak.\n\n**Contoh kalimat pembuka yang santun untuk orang tua:**\n> *"Pak/Bu, terima kasih sudah memikirkan masa depan saya. Dari hasil konsultasi BK, nilai rapor dan tes minat saya sangat kuat di bidang [isi bidang]. Boleh kita lihat bersama perbandingan prospek kerja dan biaya UKT-nya di aplikasi?"*`,
      aksi: [
        {
          label: "Buka Hub Keselarasan Orang Tua",
          to: "/parent-align",
          search: targetSiswa ? { siswa: targetSiswa.siswa.id } : undefined,
        },
        ...(isSiswa ? [{ label: "Minta Guru BK Bantu Mediasi", to: "/student-care" }] : [{ label: "Pantau Care & Hub Ortu", to: "/student-care" }]),
      ],
      tawarkanBookingBK: isSiswa,
      bookingTopicDefault: "Beda Pendapat dengan Ortu",
      bookingStressorDefault: "keluarga",
      aktifSiswaId: targetSiswa?.siswa.id ?? input.aktifSiswaId,
      saranLanjutan: isSiswa
        ? ["Info KIP-Kuliah DTSEN Desil 1–4 dan beasiswa yang masih buka", "Rekomendasi jurusan yang cocok dengan profil saya"]
        : targetSiswa
          ? [`Buatkan draf pesan WA konseling untuk ${targetSiswa.siswa.nama}`]
          : undefined,
    };
  }

  // 5. Aturan Kedisiplinan & Status SP (SP 1 vs SP 2 / SP 3)
  if (/\b(sp\s*1|sp\s*2|sp\s*3|surat peringatan|pelanggaran|disiplin|tata tertib|sanksi sp|diskualifikasi)\b/.test(t)) {
    const siswaBerSP = !isSiswa ? scoped.filter((r) => r.statusSP !== "Tidak Ada") : [];
    const spSaya = siswaSaya ? `Status kedisiplinanmu saat ini tercatat: **${siswaSaya.statusSP}**.` : "";
    return {
      teks: `**Kebijakan Kedisiplinan SMA NU Kaplongan untuk Kelayakan SNBP:**\n• **SP 1 (Pembinaan):** Siswa **masih diizinkan** masuk pemeringkatan dan kuota eligible SNBP selama memperbaiki perilaku dan menuntaskan pembinaan Guru BK.\n• **SP 2 & SP 3:** Siswa **didiskualifikasi dari kuota eligible SNBP** karena SNBP menilai rekam jejak non-akademik sekolah. Namun **hak mendaftar UTBK-SNBT, SPAN/UM-PTKIN, Mandiri, & PTS tetap terbuka penuh**.\n\n${spSaya}${!isSiswa ? `\nPada cakupan Anda saat ini terdapat **${siswaBerSP.length} siswa** dengan catatan SP aktif.` : ""}\n**Saran Guru BK:** Untuk siswa dengan SP 2/3, segera alihkan energi 100% ke persiapan UTBK-SNBT (Strategi 4 Pilihan), jaga kehadiran/sikap semester akhir untuk SKL, dan siapkan jalur alternatif agar kelulusan tetap bermakna.`,
      rows: !isSiswa
        ? siswaBerSP.slice(0, 10).map((r) => ({
            nama: r.siswa.nama,
            detail: `${r.siswa.kelas} · ${r.eligible}`,
            nilai: r.statusSP,
          }))
        : undefined,
      aksi: [
        { label: "Strategi 4 Pilihan SNBT", to: "/persiapan-snbt" },
        { label: isSiswa ? "Konsultasi Pembinaan BK" : "Kelola Ruang Pemantauan", to: isSiswa ? "/student-care" : "/pemantauan" },
      ],
      tawarkanBookingBK: Boolean(isSiswa && siswaSaya && siswaSaya.statusSP !== "Tidak Ada"),
      bookingTopicDefault: "Pembinaan Kedisiplinan & Rencana Kuliah",
    };
  }

  // 6. Analisis Profil Diri Sendiri (Siswa) atau Analisis Siswa Tertentu (BK/Wali Kelas)
  if (isSiswa && siswaSaya && /\b(evaluasi|profil|nilai|rapor|tka|tryout|try out|peluang|skor|saya|aku|status)\b/.test(t) && !/\b(tidak eligible|bukan eligible|beasiswa|kip|ukt|jadwal|aturan|regulasi)\b/.test(t)) {
    return formatProfilLengkap(siswaSaya, input, showEligible);
  }

  if (!isSiswa) {
    const targetSiswa = temukanSiswaDariTeks(t, scoped, input.aktifSiswaId);
    if (targetSiswa) {
      return formatProfilLengkap(targetSiswa, input, showEligible);
    }
  }

  // 7. Jadwal Penting Pendaftaran PTN & PTS (Live Auto-Purged)
  if (/\b(jadwal|tanggal|kapan|pendaftaran|deadline|tutup|buka|timeline|agenda)\b/.test(t)) {
    const { items, cycleLabel } = getActiveJadwal();
    const berlangsung = items.filter((j) => !j.fleksibel).slice(0, 10);
    return {
      teks: `**Jadwal Penting PTN & PTS Siklus ${cycleLabel}** (agenda yang tanggalnya sudah lewat otomatis dibersihkan):\nSaat ini tercatat **${items.length} agenda aktif**. Berikut prioritas terdekat yang perlu disiapkan bersama siswa:`,
      rows: berlangsung.map((item) => ({
        nama: `[${item.kategori}] ${item.judul}`,
        detail: `${item.penyelenggara} · ${item.catatan}`,
        nilai: item.periodeLabel,
      })),
      aksi: [{ label: "Buka Kalender Lengkap PTN & PTS", to: "/jadwal" }],
      saranLanjutan: ["Aturan terbaru SNPMB 2027 (TKA, kuota e-Rapor, & lockout)", "Info KIP-Kuliah & beasiswa resmi"],
    };
  }

  // 8. Pembiayaan UKT, IPI, KIP-Kuliah (DTSEN Desil 1–4), & Direktori 18 Beasiswa
  if (/\b(ukt|ipi|uang pangkal|biaya|mahal|gratis|kip|kipk|kip-k|dtsen|desil|beasiswa|jfls|baznas|lpdp|ekonomi|kurang mampu)\b/.test(t)) {
    const { prodi: prodiQ, ptn: ptnQ } = temukanProdiDanPtn(t);
    const ptnProdiRows: BarisKonselor[] = [];
    if (ptnQ) {
      const targetList = prodiQ ? [prodiQ] : PRODI_LIST.filter((p) => p.ptnId === ptnQ.id).slice(0, 5);
      for (const p of targetList) {
        const fin = defaultFinanceOfProdi(p, ptnQ);
        ptnProdiRows.push({
          nama: `${p.nama} — ${ptnQ.singkatan}`,
          detail: `IPI Mandiri: ${formatIpiRingkas(fin)} · KIP-K: ${fin.acceptsKipk ? `Ya (~Rp${((fin.kipkLivingAllowanceMonthly ?? 950_000) / 1000).toFixed(0)}rb/bln)` : "Sesuai ketentuan kampus"}`,
          nilai: `UKT ${formatUktRingkas(fin)}`,
        });
      }
    }

    const rekBeasiswa = rekomendasiBeasiswaUntukSiswa({
      hasKipk: /\b(kip|kipk|kip-k|dtsen|desil|kurang mampu)\b/.test(t) || Boolean(input.konteksSiswa?.parentAlignment?.hasKipkEligibility),
      rataRapor: siswaSaya?.skor ?? 82,
      isPtkinTarget: /ptkin|uin|iain/.test(t),
      isVokasiOrKerja: /vokasi|politeknik|kerja|kedinasan/.test(t),
      list: BEASISWA_RESMI,
    }).slice(0, 6);

    return {
      teks: `**Panduan Resmi Pembiayaan Kuliah & KIP-Kuliah 2026/2027 (Permendiktisaintek No. 2/2026):**\n• **Basis Penerima KIP-K:** Mengacu **DTSEN Desil 1–4 BPS** (atau bukti penghasilan/DTKS yang sah), mencakup pembebasan biaya pendidikan + bantuan biaya hidup 5 klaster kota kampus (**Rp800 rb – Rp1,4 jt/bulan**) di **PTN maupun PTS terakreditasi**.\n• **Bebas IPI Jalur Nasional:** Jalur **SNBP & UTBK-SNBT tidak memungut uang pangkal/IPI** (hanya UKT per semester).\n• **Sekolah Kedinasan:** Kuliah dibiayai penuh APBN (UKT Rp0).${ptnQ ? `\n\nRincian estimasi resmi di **${ptnQ.nama} (${ptnQ.singkatan})**:` : "\n\nRekomendasi beasiswa resmi & terverifikasi untuk siswa SMA NU Kaplongan:"}`,
      rows: ptnProdiRows.length
        ? ptnProdiRows
        : rekBeasiswa.map((b) => ({
            nama: b.nama,
            detail: `${b.penyelenggara} · ${b.sifatJaminan}`,
            nilai: b.estimasiJadwal,
          })),
      aksi: [
        { label: "Cek Database UKT & IPI Kampus", to: "/ptn" },
        { label: "Lihat Direktori 18 Beasiswa Resmi", to: "/jalur-alternatif" },
      ],
      saranLanjutan: ["Strategi kuliah tanpa IPI di jalur alternatif / PTS Mitra", "Jadwal pembukaan KIP-K & SNPMB terbaru"],
    };
  }

  // 9. Regulasi Resmi SNPMB 2027 (Permendiktisaintek 3/2026, TKA 9/2025, Kepmendikdasmen 102/M/2025)
  if (/\b(aturan|regulasi|snpmb|permendiktisaintek|tka|erapor|e-rapor|pdss|kuota sekolah|provinsi|jawa barat|jabar|lockout|blokir|sanksi lolos|portofolio)\b/.test(t)) {
    return {
      teks: `**Ringkasan Aturan Resmi SNPMB 2026/2027 (Permendiktisaintek No. 3/2026 & Permendikdasmen No. 9/2025):**\n1. **Kuota & PDSS:** Akreditasi A **40%** (+5% e-Rapor menjadi **45%**), mendukung metode **PDSS Hybrid**.\n2. **Validator TKA Wajib:** Pendaftar SNBP wajib memiliki nilai TKA lengkap (**3 mapel wajib:** Bahasa Indonesia, Matematika, Bahasa Inggris + **2 mapel pilihan**).\n3. **Bobot Penilaian SNBP:** Komponen 1 minimal 50% (rata-rata seluruh mapel); Komponen 2 maksimal 50% (maksimal 2 mapel pendukung prodi sesuai **Kepmendikdasmen No. 102/M/2025**, prestasi relevan, & Portofolio **11 bidang Seni/Olahraga**).\n4. **Aturan Domisili 2 Pilihan:** Memilih **1 PTN** bebas provinsi mana pun; memilih **2 PTN berbeda**, **salah satu WAJIB berlokasi di Jawa Barat** (provinsi sekolah SMA NU Kaplongan).\n5. **Sanksi Mutlak Lolos SNBP:** Siswa yang dinyatakan lulus SNBP **terkunci permanen** dari UTBK-SNBT dan seluruh Seleksi Mandiri PTN. Pastikan pilihan prodi 100% siap diambil!`,
      aksi: [
        { label: "Cek Kelengkapan TKA Siswa", to: "/tka" },
        { label: "Cek Peta Prodi & Daya Tampung", to: "/ptn" },
      ],
      saranLanjutan: ["Bagaimana subtes baru UTBK-SNBT 2027?", "Cek jadwal SNPMB yang sedang aktif"],
    };
  }

  // 10. Strategi Tidak Eligible / SNBT 4 Pilihan / PTKIN / Kedinasan / PTS Mitra
  if (/\b(tidak eligible|bukan eligible|cadangan|gagal snbp|alternatif|snbt|utbk|4 pilihan|ptkin|span|um-ptkin|kedinasan|poltekkes|pts|mandiri|jalur lain)\b/.test(t)) {
    const targetRef = siswaSaya ?? scoped[0];
    const pTarget = (targetRef && getPilihanTargetSiswa(targetRef.siswa.id)?.p1ProdiId
      ? PRODI_LIST.find((p) => p.id === getPilihanTargetSiswa(targetRef.siswa.id)?.p1ProdiId)
      : undefined) ?? PRODI_LIST[0];
    const amanSnbt = targetRef ? rekomendasiTargetAman(targetRef.siswa.id, pTarget, 4) : [];

    return {
      teks: `**Peta Jalan Jalur Non-SNBP & Strategi UTBK-SNBT 2027:**\n• **4 Pilihan UTBK-SNBT (Permendiktisaintek 3/2026):** 1–2 pilihan bebas; 3 pilihan wajib ada minimal 1 Vokasi (D3/D4); 4 pilihan wajib kombinasi S1 + D4 + minimal 1 D3. Subtes terbaru kini menyertakan **Literasi Ilmu Pengetahuan**.\n• **Jalur PTKIN Kemenag (SPAN-PTKIN & UM-PTKIN):** Tidak terdampak penolakan SNBP jika belum diterima SNBP — opsi unggulan untuk UIN Sunan Gunung Djati Bandung & UIN Siber Syekh Nurjati Cirebon.\n• **Vokasi, Poltekkes & Kedinasan BKN:** Kedinasan SKD CAT memakai aturan **1 akun untuk 1 instansi** (gratis kuliah APBN). Politeknik Negeri seperti **POLINDRA** dan **POLBAN** sangat ramah daya serap industri.\n• **10 PTS Mitra Terakreditasi + Beasiswa:** Menerima KIP-K Swasta, beasiswa rapor/hafidz/jalur NU tanpa tes ulang.${amanSnbt.length && isSiswa ? `\n\nBerikut contoh target PTN/Vokasi SNBT yang realistis sesuai progres Try Out kamu saat ini:` : ""}`,
      rows:
        isSiswa && amanSnbt.length
          ? amanSnbt.map((r) => ({
              nama: `${r.prodi.nama} — ${r.ptn.singkatan}`,
              detail: `${r.alasan}`,
              nilai: `Ambang ${r.ambang} · ${r.status}`,
            }))
          : PTS_MITRA_RESMI.slice(0, 5).map((pts) => ({
              nama: pts.nama,
              detail: `${pts.kota} · ${pts.klusterUnggulan}`,
              nilai: pts.terimaKipk ? "Terima KIP-K" : "Beasiswa Internal",
            })),
      aksi: [
        { label: "Susun 4 Pilihan SNBT", to: "/persiapan-snbt" },
        { label: "Rencana Jalur Alternatif & CV", to: "/jalur-alternatif" },
        ...(!isSiswa ? [{ label: "Pendaftaran SPAN-PTKIN", to: "/span" }] : []),
      ],
      saranLanjutan: ["Info KIP-Kuliah & beasiswa resmi yang sedang buka", "Jadwal terdekat UTBK-SNBT & PTKIN"],
    };
  }

  // 11. Prioritas Konseling, Early Warning & Silent Struggle Care (Khusus Guru BK & Wali Kelas)
  if (!isSiswa && /\b(risiko|early warning|peringatan|prioritas|care|pendampingan|butuh konseling)\b/.test(t)) {
    const kandidat = scoped
      .filter((r) => {
        const b = input.barisMap?.get(r.siswa.id);
        return (
          r.risiko ||
          r.statusSP !== "Tidak Ada" ||
          (b &&
            (b.risiko.tingkat === "Tinggi" ||
              b.dalamPendampinganBK ||
              (isBK && (b.careFlags?.length ?? 0) > 0) ||
              b.expectationGap === "high_gap"))
        );
      })
      .slice(0, 12);

    return {
      teks: `**Triase Prioritas Konseling BK (${kandidat.length} siswa teridentifikasi):**\nPengelompokan menggabungkan tren nilai turun, kedisiplinan SP, ketiadaan target cadangan, kesenjangan harapan orang tua${isBK ? ", serta radar Student Care" : ""}.`,
      rows: kandidat.map((r) => {
        const b = input.barisMap?.get(r.siswa.id);
        const faktor = [
          r.statusSP !== "Tidak Ada" ? r.statusSP : null,
          r.trend < -1 ? `Tren ${r.trend}` : null,
          b?.expectationGap === "high_gap" ? "Gap Ortu Tinggi" : null,
          isBK && b?.careFlags?.length ? `Care: ${b.careFlags.join(", ")}` : null,
          r.terlemah ? `Terlemah ${r.terlemah.mapel}` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          nama: r.siswa.nama,
          detail: `${r.siswa.kelas} · ${faktor || "Perlu pengecekan rencana studi"}`,
          nilai: b ? `Risiko ${b.risiko.tingkat}` : `Skor ${r.skor.toFixed(1)}`,
        };
      }),
      aksi: [
        { label: "Buka Ruang Pemantauan Terpadu", to: "/pemantauan" },
        ...(isBK ? [{ label: "Buka Radar Student Care", to: "/student-care" }] : []),
      ],
      saranLanjutan: kandidat[0]
        ? [`Evaluasi lengkap ${kandidat[0].siswa.nama}`, `Buatkan draf pesan WA konseling untuk ${kandidat[0].siswa.nama}`]
        : undefined,
    };
  }

  // 12. Bingung Jurusan / RIASEC / Cek Kecocokan Prodi Tertentu
  const { prodi: prodiCocok, ptn: ptnCocok } = temukanProdiDanPtn(t);
  if (
    prodiCocok ||
    /\b(bingung|jurusan apa|prodi apa|cocoknya|cocok|rekomendasi prodi|rekomendasi jurusan|minat|riasec|bakat)\b/.test(t)
  ) {
    if (isSiswa && siswaSaya) {
      const baris = input.barisMap?.get(siswaSaya.siswa.id);
      const kodeRiasec = baris?.kodeRiasec ?? input.konteksSiswa?.kodeRiasec ?? null;
      if (prodiCocok) {
        const ptnT = ptnCocok ?? ptnById(prodiCocok.ptnId)!;
        const h = prediksi(siswaSaya, prodiCocok, undefined, undefined, "1");
        const kodeP = tebakKodeProdi(prodiCocok.nama);
        const kong = kodeRiasec && kodeP ? skorKongruensi(kodeRiasec, kodeP) : null;
        const alt = rekomendasiAlternatif(siswaSaya, prodiCocok, 4, kodeRiasec ?? undefined);
        return {
          teks: `**Analisis Kecocokan Jurusan — ${prodiCocok.nama} (${ptnT.singkatan}):**\n• **Akademik & Keketatan:** Skor rapormu **${siswaSaya.skor.toFixed(1)}** menghasilkan indeks peluang sistem **${h.peluang}% (${h.kategori})** dengan rasio peminat **${(prodiCocok.peminat / Math.max(1, prodiCocok.diterima)).toFixed(1)}:1**.\n• **Kecocokan Minat (RIASEC):** ${kodeRiasec ? `Profilmu **${kodeRiasec}** vs karakter prodi **${kodeP || "-"}**${kong !== null ? ` (skor keselarasan **${kong.toFixed(1)}/3.0**)` : ""}.` : "Kamu belum mengisi Tes Minat RIASEC — sangat disarankan mengisinya agar yakin memilih jurusan."}\n• **Mapel Pendukung (Kepmendikdasmen 102/M/2025):** ${prodiCocok.mapelPendukung.join(", ")} (rata-rata nilaimu: **${h.nilaiPendukung}**).`,
          rows: alt.map(({ prodi: p, ptn, hasil, tag }) => ({
            nama: `${p.nama} — ${ptn.singkatan}`,
            detail: `${ptn.provinsi} · ${tag}`,
            nilai: `${hasil.peluang}% (${hasil.kategori})`,
          })),
          aksi: [
            { label: "Simulasikan di AI Prediksi PTN", to: "/prediksi", search: { siswa: siswaSaya.siswa.id } },
            ...(!kodeRiasec ? [{ label: "Kerjakan Tes Minat RIASEC", to: "/riasec/tes" }] : []),
          ],
        };
      }

      const jangkauanRumpun = siswaSaya.siswa.jurusan === "IPA" ? "Saintek" : "Soshum";
      const anchor = PRODI_LIST.find((p) => p.rumpun === jangkauanRumpun) ?? PRODI_LIST[0];
      const topRek = rekomendasiAlternatif(siswaSaya, anchor, 5, kodeRiasec ?? undefined);
      const tipsRiasec = kodeRiasec
        ? `Berdasarkan kode RIASEC kamu (**${kodeRiasec}**: ${kodeRiasec.split("").map((c) => NAMA_TIPE[c as Tipe]?.nama ?? c).join(", ")}) serta nilai terkuat di **${siswaSaya.terkuat.mapel} (${siswaSaya.terkuat.nilai})**`
        : `Kamu belum memiliki profil tes minat RIASEC, sehingga rekomendasi awal ini disusun dari kekuatan rapormu di **${siswaSaya.terkuat.mapel} (${siswaSaya.terkuat.nilai})** dan rumpun ${siswaSaya.siswa.jurusan}`;

      return {
        teks: `Wajar sekali kalau masih merasa ragu memilih jurusan—itu tanda kamu memikirkan masa depan dengan serius!\n\n${tipsRiasec}. Berikut 5 opsi prodi teratas yang paling selaras dengan data kamu (diurutkan dari keseimbangan minat, peluang masuk, dan rekam jejak alumni):`,
        rows: topRek.map(({ prodi: p, ptn, hasil: h, tag }) => ({
          nama: `${p.nama} — ${ptn.singkatan}`,
          detail: `${ptn.provinsi} · ${tag} · Mapel pendukung: ${p.mapelPendukung.join(", ")}`,
          nilai: `${h.peluang}% (${h.kategori})`,
        })),
        aksi: [
          ...(!kodeRiasec ? [{ label: "Kerjakan Tes Minat RIASEC (5 Menit)", to: "/riasec/tes" }] : []),
          { label: "Bandingkan Peluang di AI Prediksi", to: "/prediksi", search: { siswa: siswaSaya.siswa.id } },
        ],
        saranLanjutan: ["Bagaimana jika orang tua ingin jurusan berbeda?", "Evaluasi nilai rapor, TKA, dan kesiapan PTN saya saat ini"],
      };
    }

    if (!isSiswa && prodiCocok) {
      const jurScope = /\bips\b/.test(t) ? "IPS" : /\bipa\b/.test(t) ? "IPA" : null;
      const filtered = jurScope ? scoped.filter((r) => r.siswa.jurusan === jurScope) : scoped;
      const ptnTarget = ptnCocok ?? ptnById(prodiCocok.ptnId);
      const hasil = filtered
        .map((r) => ({ r, h: prediksi(r, prodiCocok) }))
        .sort((a, b) => b.h.peluang - a.h.peluang)
        .slice(0, 10);
      return {
        teks: `Kandidat terbaik untuk **${prodiCocok.nama} — ${ptnTarget?.nama}** (keketatan ${(prodiCocok.peminat / Math.max(1, prodiCocok.diterima)).toFixed(1)}:1, mapel pendukung: ${prodiCocok.mapelPendukung.join(", ")}):`,
        rows: hasil.map(({ r, h }) => ({
          nama: r.siswa.nama,
          detail: `${r.siswa.kelas} · rank #${r.rankSekolah} · ${labelEligibleAman(r, input.role, showEligible)}`,
          nilai: `${h.peluang}% (${h.kategori})`,
        })),
        aksi: [{ label: "Buka Detail Prodi di Database PTN", to: "/ptn" }],
      };
    }
  }

  // 13. Kueri Penurunan Mapel & Ranking Semester (Khusus Guru BK & Wali Kelas)
  if (!isSiswa) {
    const jurScope = /\bips\b/.test(t) ? "IPS" : /\bipa\b/.test(t) ? "IPA" : null;
    const poolJur = jurScope ? scoped.filter((r) => r.siswa.jurusan === jurScope) : scoped;

    if (/turun|menurun|anjlok/.test(t)) {
      const mapel = poolJur.length
        ? Object.keys(poolJur[0].siswa.nilai[1] ?? {}).find((m) => t.includes(m.toLowerCase()))
        : undefined;
      const rows = poolJur
        .map((r) => {
          const sems = hitungSemesterTerisi(r);
          const semAwal = sems[0] ?? 1;
          const semAkhir = sems[sems.length - 1] ?? 4;
          const delta = mapel
            ? Math.round(
                ((r.siswa.nilai[semAkhir]?.[mapel] ?? 0) - (r.siswa.nilai[semAwal]?.[mapel] ?? 0)) * 10,
              ) / 10
            : r.trend;
          return { r, delta };
        })
        .filter((x) => x.delta < 0)
        .sort((a, b) => a.delta - b.delta)
        .slice(0, 12);
      return {
        teks: `Ditemukan **${rows.length} siswa${jurScope ? ` ${jurScope}` : ""}** dengan tren penurunan nilai ${mapel ?? "keseluruhan rapor"} yang disarankan segera mendapat umpan balik:`,
        rows: rows.map(({ r, delta }) => ({
          nama: r.siswa.nama,
          detail: `${r.siswa.kelas} · Mapel terlemah: ${r.terlemah.mapel} (${r.terlemah.nilai})`,
          nilai: `${delta} poin`,
        })),
        aksi: [{ label: "Cek Rekap Nilai Murni", to: "/nilai" }],
      };
    }

    if (/\b(ranking|peringkat|eligible|peluang di atas)\b/.test(t)) {
      const ambang = Number(t.match(/(\d{2})\s*%/)?.[1] ?? 0);
      if (ambang > 0 || t.includes("peluang")) {
        const rows = poolJur
          .map((r) => {
            const rumpun = r.siswa.jurusan === "IPA" ? "Saintek" : "Soshum";
            const best = PRODI_LIST.filter((p) => p.rumpun === rumpun)
              .map((p) => ({ p, h: prediksi(r, p) }))
              .sort((a, b) => b.h.peluang - a.h.peluang)[0];
            return { r, best };
          })
          .filter((x) => x.best && x.best.h.peluang >= ambang)
          .sort((a, b) => b.best.h.peluang - a.best.h.peluang)
          .slice(0, 12);
        return {
          teks: `Daftar kandidat terbaik${jurScope ? ` jurusan ${jurScope}` : ""}${ambang ? ` dengan estimasi peluang ≥ ${ambang}%` : ""}:`,
          rows: rows.map(({ r, best }) => ({
            nama: r.siswa.nama,
            detail: `${r.siswa.kelas} · ${best.p.nama} — ${ptnById(best.p.ptnId)?.singkatan}`,
            nilai: `${best.h.peluang}%`,
          })),
        };
      }

      const semMatch = t.match(/semester\s*([1-5])/);
      const semIdx = semMatch ? Number(semMatch[1]) - 1 : 3;
      const rows = [...poolJur]
        .filter((r) => (r.perSemester[semIdx]?.nilai ?? 0) > 0)
        .sort((a, b) => (b.perSemester[semIdx]?.nilai ?? 0) - (a.perSemester[semIdx]?.nilai ?? 0))
        .slice(0, 15);
      return {
        teks: `Pemeringkatan nilai murni semester ${semIdx + 1}${jurScope ? ` (${jurScope})` : ""}:`,
        rows: rows.map((r, i) => ({
          nama: `${i + 1}. ${r.siswa.nama}`,
          detail: `${r.siswa.kelas} · ${r.eligible}`,
          nilai: r.perSemester[semIdx].nilai.toFixed(2),
        })),
      };
    }
  }

  // 14. Sapaan Hangat & Penanganan Alami Tanpa Fallback Kaku
  if (/\b(halo|hai|assalam|selamat pagi|selamat siang|selamat sore|makasih|terima kasih|siapa kamu|bantu apa)\b/.test(t)) {
    if (isSiswa && siswaSaya) {
      return {
        teks: `Sama-sama, **${siswaSaya.siswa.nama.split(" ")[0]}**! Sebagai **AI Guru BK Pengganti**, saya selalu ada kalau kamu mau diskusi tentang:\n• Evaluasi nilai rapor, TKA, & progres Try Out UTBK kamu\n• Bingung memilih prodi atau mencocokkan hasil minat RIASEC\n• Beda pendapat dengan orang tua, informasi KIP-K DTSEN / beasiswa\n• Mengelola rasa cemas belajar atau meminta jadwal tatap muka dengan Guru BK.\n\nMana topik yang ingin kita bahas lebih dulu?`,
        saranLanjutan: getContohPertanyaanBK("siswa").slice(0, 3),
      };
    }
    return {
      teks: `Siap membantu sebagai **AI Guru BK Pengganti / Co-Pilot**. Anda dapat langsung menuliskan nama siswa untuk diagnosis holistik 8 dimensi, menanyakan siswa prioritas Early Warning/Care, mengecek kepatuhan aturan SNPMB 2027, atau meminta draf pesan komunikasi WhatsApp untuk orang tua.`,
      saranLanjutan: getContohPertanyaanBK(input.role).slice(0, 3),
    };
  }

  // Clarifying fallback yang hangat dan tetap memandu ke konsultasi BK
  if (isSiswa && siswaSaya) {
    return {
      teks: `Saya mendengar pertanyaanmu: *"${input.pertanyaan}"*.\n\nSupaya saya bisa memberi arahan layaknya Guru BK secara tepat sasaran untuk kamu (${siswaSaya.siswa.nama}), bisa ceritakan sedikit fokusnya? Apakah terkait **evaluasi peluang nilai/TKA**, **bingung memilih jurusan**, **strategi non-SNBP/beasiswa**, **masalah dengan orang tua**, atau butuh **sesi curhat konseling privat**?`,
      aksi: [
        { label: "Buka Prediksi SNBP Saya", to: "/prediksi", search: { siswa: siswaSaya.siswa.id } },
        { label: "Ruang Konseling / Student Care", to: "/student-care" },
      ],
      tawarkanBookingBK: true,
      bookingTopicDefault: "Konsultasi Umum dengan Guru BK",
      saranLanjutan: getContohPertanyaanBK("siswa").slice(0, 4),
    };
  }

  return {
    teks: `Saya siap membantu sebagai **AI Guru BK Pengganti**. Untuk analisis spesifik, sebutkan **nama siswa** (misalnya *"Analisis Abil Habiburahman"*), nama **prodi/PTN**, topik **regulasi SNPMB / SP / KIP-K / jadwal**, atau tanyakan **siswa prioritas Early Warning**.`,
    rows: scoped.slice(0, 6).map((r) => ({
      nama: r.siswa.nama,
      detail: `${r.siswa.kelas} · #${r.rankSekolah} (${r.eligible})`,
      nilai: `Skor ${r.skor.toFixed(1)}`,
    })),
    saranLanjutan: getContohPertanyaanBK(input.role).slice(0, 3),
  };
}

/** Membangun ringkasan konteks terstruktur untuk memperkuat jawaban Live Gemini API sesuai peran. */
export function bangunKonteksGeminiRole(input: Omit<InputKonselorBK, "pertanyaan">): string {
  const showEligible = input.showEligible ?? Boolean(getProfilSekolah().tampilkanEligible);
  if (input.role === "siswa" && input.siswaId) {
    const r = getRekap().find((x) => x.siswa.id === input.siswaId);
    if (!r) return "";
    const meta = ambilMetaSiswa(r, undefined, input.konteksSiswa);
    const sem = hitungSemesterTerisi(r);
    return [
      `Nama: ${r.siswa.nama} (${r.siswa.kelas}, Jurusan ${r.siswa.jurusan}, Wali: ${r.siswa.waliKelas})`,
      `Rapor (${sem.length}/5 sem): Skor ${r.skor.toFixed(2)}, Tren ${r.trendLabel} (${r.trend}), Kuat=${r.terkuat.mapel}(${r.terkuat.nilai}), Lemah=${r.terlemah.mapel}(${r.terlemah.nilai})`,
      `TKA: ${meta.tkaEval.catatan}${meta.tkaMean !== null ? ` (rata=${meta.tkaMean.toFixed(1)})` : ""}`,
      `TryOut: ${meta.to.jumlah > 0 ? `n=${meta.to.jumlah}, rata=${meta.to.rata}, terakhir=${meta.to.terakhir}, proyeksi=${meta.to.proyeksi}` : "belum ada"}`,
      `RIASEC=${meta.kodeRiasec ?? "belum tes"}, VAK=${meta.gayaBelajar ?? "-"}`,
      `Target P1=${meta.p1Prodi && meta.p1Ptn ? `${meta.p1Prodi.nama} ${meta.p1Ptn.singkatan}` : "belum dipilih"}, P2=${meta.p2Prodi && meta.p2Ptn ? `${meta.p2Prodi.nama} ${meta.p2Ptn.singkatan}` : "belum dipilih"}`,
      `Status Disiplin=${r.statusSP}, Status Eligible=${showEligible ? `${r.eligible} (#${r.rankSekolah})` : "Disembunyikan (Belum Diumumkan)"}`,
      meta.parentAlign
        ? `Hub Ortu: Harapan=${meta.parentAlign.parentExpectedPath}, Gap=${meta.parentAlign.expectationGapLevel}, MaxUKT=${meta.parentAlign.maxAffordableUkt}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const scoped = getScopeRekap({ ...input, pertanyaan: "" });
  const prioritized = scoped
    .slice(0, 14)
    .map((r) => {
      const b = input.barisMap?.get(r.siswa.id);
      const parts = [
        r.siswa.kelas,
        `Skor=${r.skor.toFixed(1)}`,
        r.statusSP !== "Tidak Ada" ? r.statusSP : "",
        b?.kodeRiasec ? `RIASEC=${b.kodeRiasec}` : "",
        b?.pilihan1Label ? `P1=${b.pilihan1Label}` : "",
        b?.expectationGap && b.expectationGap !== "aligned" ? `GapOrtu=${b.expectationGap}` : "",
        input.role === "admin_bk" && b?.careFlags?.length ? `Care=${b.careFlags.join("/")}` : "",
      ].filter(Boolean);
      return `${r.siswa.nama} (${parts.join(", ")})`;
    })
    .join("; ");
  return prioritized;
}
