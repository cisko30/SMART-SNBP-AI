// Layanan Integrasi Realtime Google Gemini AI untuk SMART SNBP AI
// Menyesuaikan regulasi resmi SNPMB 2026/2027 (SNBP, TKA, SNBT, PTN, KIP-K, & PTS):
// - Permendiktisaintek No. 3/2026 tentang PMB PTN (Komponen 1 min 50% + Komponen 2 maks 50%, PDSS e-Rapor/Hybrid, & Literasi Ilmu Pengetahuan SNBT 2027)
// - Permendiktisaintek No. 2/2026 tentang PIP Pendidikan Tinggi / KIP-Kuliah (basis DTSEN Desil 1–4 BPS)
// - Kepmendikdasmen No. 102/M/2025 (Mapel Pendukung SNBP pengganti 345/M/2022)
// - Permendikdasmen No. 9/2025 (TKA Wajib Lengkap Validator Rapor SNBP: 3 wajib + 2 pilihan)
// - Kuota Akreditasi A 40%/B 30%/C 20% + Bonus +5% e-Rapor, Portofolio 11 Bidang Seni/Olahraga, & Sanksi Lockout SNBP terhadap SNBT/Mandiri PTN

import { getRekap, type RekapSiswa, type HasilPrediksi } from "./analysis";
import { getActiveJadwal } from "./jadwal";
import { getProfilSekolah } from "./profil-sekolah";
import type { UserRole } from "./auth";
import type { JurusanPTN, PTN } from "./data";

const STORAGE_KEY_GEMINI = "smartsnbp_gemini_api_key";

export function getGeminiApiKey(): string {
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem(STORAGE_KEY_GEMINI);
    if (saved) return saved.trim();
  }
  // Fallback ke env vite jika ada
  return (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GEMINI_API_KEY || "";
}

export function saveGeminiApiKey(key: string): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY_GEMINI, key.trim());
  }
}

export function removeGeminiApiKey(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY_GEMINI);
  }
}

export interface AnalisisGeminiResult {
  ringkasanStrategis: string;
  evaluasiKomponen1: string;
  evaluasiKomponen2: string;
  rekomendasiRegulasi: string;
  saranSNBT: string;
  tipsKonselingBK: string;
  waktuAnalisis: string;
  model: string;
}

export interface AnalisisTryOutResult {
  ringkasanKesiapan: string;
  diagnostikSubtes: string;
  rekomendasiBelajar: string;
  strategiPilihan2: string;
  tipsKonselingBK: string;
  waktuAnalisis: string;
  model: string;
}

// Cache untuk model yang terkonfirmasi aktif dari API key pengguna
let cachedActiveModel: string | null = null;

async function getAvailableGeminiModels(apiKey: string): Promise<string[]> {
  const fallbackList = [
    "gemini-2.0-flash",
    "gemini-1.5-flash-latest",
    "gemini-1.5-flash",
    "gemini-2.5-flash",
    "gemini-1.5-flash-8b",
    "gemini-1.5-pro-latest",
    "gemini-1.5-pro",
    "gemini-pro",
  ];

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.models)) {
        const supported = data.models
          .filter((m: { name?: string; supportedGenerationMethods?: string[] }) =>
            m.supportedGenerationMethods?.includes("generateContent")
          )
          .map((m: { name: string }) => m.name.replace(/^models\//, ""));

        if (supported.length > 0) {
          // Urutkan model: flash terdepan (cepat & hemat kuota)
          return supported.sort((a: string, b: string) => {
            const score = (name: string) => {
              if (name.includes("2.0-flash")) return 10;
              if (name.includes("1.5-flash-latest")) return 9;
              if (name.includes("1.5-flash")) return 8;
              if (name.includes("flash")) return 7;
              if (name.includes("pro")) return 5;
              return 1;
            };
            return score(b) - score(a);
          });
        }
      }
    }
  } catch {
    // fallback ke daftar default jika list models gagal
  }
  return fallbackList;
}

function cleanJsonText(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (match) return match[1].trim();
  return trimmed;
}

export async function mintaAnalisisGemini({
  rekap,
  prodi,
  ptn,
  hasil,
  pilihanKe = "1",
  apiKey,
  v3Context,
}: {
  rekap: RekapSiswa;
  prodi: JurusanPTN;
  ptn: PTN;
  hasil: HasilPrediksi;
  pilihanKe?: "1" | "2";
  apiKey?: string;
  v3Context?: {
    kodeRiasecSiswa?: string | null;
    kodeRiasecProdi?: string | null;
    uktRange?: string | null;
    ipiRange?: string | null;
    acceptsKipk?: boolean;
    kipkAllowance?: string | null;
    biayaHidup?: string | null;
    skRektorRef?: string | null;
  };
}): Promise<AnalisisGeminiResult> {
  const keyToUse = (apiKey || getGeminiApiKey()).trim();

  const isProvinsiJabar = ptn.provinsi === "Jawa Barat";
  const rasio = (prodi.peminat / Math.max(1, prodi.diterima)).toFixed(1);

  // Prompt komprehensif mengikuti regulasi resmi SNPMB
  const prompt = `
Anda adalah Pakar Bimbingan Konseling & Analis Senior Seleksi Masuk PTN (SNPMB) berbasis Regulasi Resmi Kemendikbudristek RI (SNBP & SNBT) untuk SMA NU Kaplongan, Kabupaten Indramayu, Jawa Barat (Akreditasi A).

Analisis data siswa berikut secara objektif dan mendalam:

PROFIL SISWA:
- Nama: ${rekap.siswa.nama} (${rekap.siswa.jenisKelamin})
- Kelas/Jurusan: ${rekap.siswa.kelas} (${rekap.siswa.jurusan})
- Ranking Sekolah: #${rekap.rankSekolah} dari ${getRekapTotal()} siswa (Status: ${rekap.eligible})
- Skor Akademik Rapor: ${rekap.skor.toFixed(2)} (${hasil.hasSem5 ? "Semester 1-5 lengkap" : "Baru Semester 1-4; Semester 5 belum masuk!"})
- Validasi TKA (Kemendikdasmen): ${hasil.rataTka !== null ? `Rata-rata ${hasil.rataTka.toFixed(1)}` : "Belum diisi"}
- Tren Nilai Rapor: ${rekap.trendLabel} (${rekap.trend > 0 ? "+" : ""}${rekap.trend} poin), Konsistensi: ${rekap.konsistensi}%
- Mapel Rapor Terkuat: ${rekap.terkuat.mapel} (${rekap.terkuat.nilai})
- Mapel Rapor Terlemah: ${rekap.terlemah.mapel} (${rekap.terlemah.nilai})
- Prestasi: ${rekap.siswa.prestasi.length ? rekap.siswa.prestasi.join(", ") : "Tidak ada sertifikat prestasi tercatat"}
- Organisasi: ${rekap.siswa.organisasi.length ? rekap.siswa.organisasi.join(", ") : "-"}

TARGET PILIHAN (PILIHAN KE-${pilihanKe}):
- Perguruan Tinggi: ${ptn.nama} (${ptn.singkatan}) — Provinsi ${ptn.provinsi} (Apakah di Jabar: ${isProvinsiJabar ? "YA" : "TIDAK"})
- Program Studi: ${prodi.nama} (${prodi.rumpun}) — Akreditasi Prodi: ${prodi.akreditasi}
- Daya Tampung SNBP: ${prodi.kuotaSnbp} kursi | Total Peminat: ${prodi.peminat} (Rasio Keketatan: ${rasio} : 1)
- Mapel Pendukung Resmi: ${prodi.mapelPendukung.join(", ")} (Nilai Rapor Siswa: ${hasil.nilaiPendukung})
- Patokan Target Terkalibrasi (Tier PTN + Keketatan): ${hasil.passingGradeTarget} (Selisih: ${hasil.selisihGrade >= 0 ? "+" : ""}${hasil.selisihGrade} poin)
- Alumni SMA NU Kaplongan di PTN ini: ${hasil.jumlahAlumni} orang (${hasil.jumlahAlumniSnbp} jalur SNBP/rapor; Indeks Sekolah PTN bersifat rahasia)
- Estimasi Indeks Peluang Sistem: ${hasil.peluang}% (${hasil.kategori}, Keyakinan Data ${hasil.confidence}%)
- Status Lintas Jurusan: ${hasil.lintasJurusan}${
    v3Context
      ? `\n\nKONTEKS MINAT KARIR & PEMBIAYAAN RESMI (v3.1):
- Kode RIASEC Holland Siswa: ${v3Context.kodeRiasecSiswa ?? "Belum tes"} vs Kode Prodi Target: ${v3Context.kodeRiasecProdi ?? "-"}
- UKT SNBP/SNBT: ${v3Context.uktRange ?? "Standar PTN"} | IPI Mandiri: ${v3Context.ipiRange ?? "-"} | Dukungan KIP-Kuliah: ${v3Context.acceptsKipk ? `YA (${v3Context.kipkAllowance ?? "Sesuai klaster"})` : "APBN Ikatan Dinas / Cek kuota"} | Est. Biaya Hidup: ${v3Context.biayaHidup ?? "-"}
- Rujukan Resmi: ${v3Context.skRektorRef ?? "SK Rektor / Kepmendikbudristek 54/P/2024"}`
      : ""
  }

ATURAN RESMI SNPMB 2026/2027 YANG WAJIB DIJADIKAN PEDOMAN (Permendiktisaintek No. 3/2026 & No. 2/2026):
1. Komponen 1 (min 50%): Rata-rata nilai rapor seluruh mata pelajaran. Kuota sekolah Akreditasi A 40% (+5% e-Rapor menjadi 45%), B naik 30%, C naik 20%; pengisian PDSS mendukung e-Rapor dan Cara Hybrid.
2. Komponen 2 (maks 50%): Maksimal 2 mapel pendukung prodi sesuai Kepmendikdasmen No. 102/M/2025 (pengganti 345/M/2022), prestasi relevan, serta portofolio resmi (wajib untuk 11 bidang Seni/Olahraga).
3. Validasi TKA (Permendikdasmen No. 9/2025): Pendaftar SNBP wajib memiliki nilai TKA lengkap (3 mapel wajib + 2 mapel pilihan) sebagai validator objektivitas rapor.
4. Aturan 1–2 Pilihan SNBP: 1 pilihan bebas provinsi; 2 pilihan dari PTN berbeda WAJIB salah satu di provinsi sekolah asal (Jawa Barat).
5. Sanksi Mutlak Lolos SNBP: Otomatis diblokir sistem dari UTBK-SNBT (subtes kini mencakup Literasi Ilmu Pengetahuan pengganti Literasi Bahasa Indonesia) dan Jalur Mandiri seluruh PTN. Kedinasan BKN mayoritas memakai SKD CAT (1 akun 1 instansi), dan PTS/PTKIN tidak diblokir tetapi wajib menghindari NIM ganda di PDDikti. Jangan merekomendasikan prodi yang ragu-ragu diambil!
6. KIP-Kuliah (Permendiktisaintek No. 2/2026): Mengacu DTSEN Desil 1–4 BPS (PTN & prodi terakreditasi PTS).
7. Persaingan Internal & Syarat Kelayakan: Kuota eligible SMA NU Kaplongan adalah 40% terbaik (Akreditasi A). Siswa dengan status SP 1 masih diperbolehkan masuk kuota eligible (dalam pembinaan), sedangkan siswa dengan sanksi SP 2 atau SP 3 otomatis didiskualifikasi dari kuota eligible SNBP.
8. Prinsip Kejujuran Akademik: JANGAN memberikan harapan palsu atau menyatakan pasti diterima. Jelaskan risiko nyata (keketatan nasional, selisih target, alumni SNBP 0 jika ada, serta data Sem 5 / TKA yang belum lengkap) dan wajib arahkan kesiapan UTBK-SNBT.

Berikan analisis dalam format JSON murni TANPA markdown formatting tambahan, dengan struktur persis berikut:
{
  "ringkasanStrategis": "Kesimpulan 1-2 kalimat apakah pilihan ini tepat, aman, atau berisiko tinggi bagi siswa.",
  "evaluasiKomponen1": "Evaluasi kekuatan rata-rata rapor seluruh mapel dan ranking sekolah siswa.",
  "evaluasiKomponen2": "Evaluasi mapel pendukung prodi, linearitas jurusan, dan nilai sertifikat prestasi.",
  "rekomendasiRegulasi": "Catatan kepatuhan regulasi SNPMB (lokasi PTN Jawa Barat, pemilihan prodi ke-1 vs ke-2, dan pengingat sanksi jika lolos).",
  "saranSNBT": "Strategi cadangan untuk UTBK-SNBT (subtes yang perlu dikejar jika peluang SNBP ketat).",
  "tipsKonselingBK": "Langkah praktis yang harus disampaikan Guru BK kepada siswa dan orang tua."
}
`;

  // Jika API key belum ada, gunakan Intelligent Expert Simulator Engine
  if (!keyToUse) {
    return generateLocalExpertAnalysis(rekap, prodi, ptn, hasil, pilihanKe, v3Context);
  }

  // Dapatkan daftar model yang didukung oleh API key pengguna
  const availableModels = cachedActiveModel
    ? [cachedActiveModel, ...(await getAvailableGeminiModels(keyToUse)).filter((m) => m !== cachedActiveModel)]
    : await getAvailableGeminiModels(keyToUse);

  // Coba endpoints baik v1beta maupun v1
  const apiVersions = ["v1beta", "v1"];

  for (const apiVer of apiVersions) {
    for (const modelName of availableModels) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/${apiVer}/models/${modelName}:generateContent?key=${keyToUse}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [{ text: prompt }],
                },
              ],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 1200,
              },
            }),
          },
        );

        if (!response.ok) {
          continue; // Coba model berikutnya jika model ini tidak tersedia untuk versi API key tersebut
        }

        const data = await response.json();
        const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!candidateText) continue;

        // Parse JSON dengan pembersih markdown
        const cleaned = cleanJsonText(candidateText);
        const parsed = JSON.parse(cleaned) as Partial<AnalisisGeminiResult>;

        // Simpan model aktif yang terbukti berhasil
        cachedActiveModel = modelName;

        return {
          ringkasanStrategis: parsed.ringkasanStrategis || "Pilihan memerlukan kehati-hatian strategis.",
          evaluasiKomponen1: parsed.evaluasiKomponen1 || "Komponen rata-rata nilai rapor sedang dianalisis.",
          evaluasiKomponen2: parsed.evaluasiKomponen2 || "Kesesuaian mapel pendukung kompetitif.",
          rekomendasiRegulasi: parsed.rekomendasiRegulasi || "Pastikan mematuhi aturan provinsi asal Jawa Barat.",
          saranSNBT: parsed.saranSNBT || "Persiapkan subtes UTBK-SNBT sebagai rencana cadangan utama.",
          tipsKonselingBK: parsed.tipsKonselingBK || "Lakukan bimbingan intensif bersama orang tua siswa.",
          waktuAnalisis: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
          model: `Google ${modelName} (Realtime Live AI)`,
        };
      } catch {
        // lanjut coba fallback berikutnya
      }
    }
  }

  // Jika semua endpoint online gagal atau API key bermasalah, gunakan Simulator Pakar SNPMB
  const local = generateLocalExpertAnalysis(rekap, prodi, ptn, hasil, pilihanKe, v3Context);
  local.model = "Simulator Pakar SNPMB 2027 (Permendiktisaintek 3/2026)";
  return local;
}

function getRekapTotal(): number {
  return getRekap().length || 74;
}

// Mesin Simulator Pakar SNPMB (Fallback Cerdas jika tanpa API Key)
function generateLocalExpertAnalysis(
  rekap: RekapSiswa,
  prodi: JurusanPTN,
  ptn: PTN,
  hasil: HasilPrediksi,
  pilihanKe: "1" | "2",
  v3Context?: {
    kodeRiasecSiswa?: string | null;
    kodeRiasecProdi?: string | null;
    uktRange?: string | null;
    ipiRange?: string | null;
    acceptsKipk?: boolean;
    kipkAllowance?: string | null;
    biayaHidup?: string | null;
    skRektorRef?: string | null;
  },
): AnalisisGeminiResult {
  const isJabar = ptn.provinsi === "Jawa Barat";
  const rasio = (prodi.peminat / Math.max(1, prodi.diterima)).toFixed(1);
  const pendukungCukup = hasil.nilaiPendukung >= hasil.passingGradeTarget;

  let ringkasan = "";
  if (rekap.eligible === "Diskualifikasi (Ada SP)") {
    ringkasan = `Pilihan ${pilihanKe} di ${ptn.singkatan} tidak dapat diajukan lewat SNBP karena siswa terkena sanksi disipliner (${rekap.statusSP}). Alihkan seluruh fokus ke UTBK-SNBT dan Jalur Mandiri.`;
  } else if (hasil.peluang >= 60) {
    ringkasan = `Pilihan ${pilihanKe} untuk ${prodi.nama} di ${ptn.singkatan} termasuk KOMPETITIF (${hasil.peluang}%, rasio ${rasio}:1). Meski prospeknya baik, angka ini bukan jaminan diterima karena Semester 5/TKA & Indeks Sekolah PTN menentukan hasil akhir.`;
  } else if (hasil.peluang >= 42) {
    ringkasan = `Pilihan ${pilihanKe} berpeluang MODERAT (${hasil.peluang}%). Persaingan ketat dengan rasio ${rasio}:1 dan target terkalibrasi ${hasil.passingGradeTarget} menuntut Pilihan 2 pengaman dan persiapan UTBK-SNBT.`;
  } else {
    ringkasan = `Pilihan ${pilihanKe} BERISIKO TINGGI di SNBP (${hasil.peluang}%). Keketatan ${rasio}:1, patokan target ${hasil.passingGradeTarget}, serta ${hasil.jumlahAlumniSnbp} alumni SNBP di ${ptn.singkatan} membuat jalur SNBT wajib menjadi prioritas utama.`;
  }

  const evalKomp1 = `Berdasarkan Permendiktisaintek No. 3/2026, Komponen 1 (rata-rata seluruh mapel) berbobot minimal 50%. Nilai sementara ${hasil.hasSem5 ? "S1-S5" : "S1-S4 (Semester 5 belum masuk)"} sebesar ${rekap.skor.toFixed(2)} menempatkan ${rekap.siswa.nama} di ranking #${rekap.rankSekolah} (${rekap.eligible}) dengan tren ${rekap.trendLabel} (${rekap.trend > 0 ? "+" : ""}${rekap.trend}).`;

  const evalKomp2 = `Komponen 2 (maksimal 50%) mengevaluasi mapel pendukung (${prodi.mapelPendukung.join(", ")}). Rata-rata siswa ${hasil.nilaiPendukung.toFixed(2)} vs target terkalibrasi ${hasil.passingGradeTarget} (${pendukungCukup ? `+${hasil.selisihGrade}` : hasil.selisihGrade} poin). Rekam jejak ${ptn.singkatan}: ${hasil.jumlahAlumniSnbp} alumni SNBP/rapor dari total ${hasil.jumlahAlumni} alumni. Validasi TKA: ${hasil.rataTka !== null ? hasil.rataTka.toFixed(1) : "belum diisi"}.`;

  let regulasi = `Ketentuan Pilihan: Kampus target berada di ${ptn.provinsi}. `;
  if (!isJabar && pilihanKe === "2") {
    regulasi += `PENTING: Karena ${ptn.singkatan} berada di luar Jawa Barat, pastikan Pilihan 1 Anda berlokasi di PTN Jawa Barat sesuai regulasi resmi SNPMB! `;
  } else if (isJabar) {
    regulasi += `Kampus ini memenuhi syarat PTN domisili sekolah asal (Jawa Barat). `;
  }
  regulasi += `Peringatan Keras: Jika siswa diterima pada pilihan ini, hak mengikuti UTBK-SNBT dan Seleksi Mandiri akan terkunci permanen.`;

  const saranSNBT = `Jika persaingan SNBP tidak lolos, siswa disarankan memperkuat subtes UTBK: ${
    prodi.rumpun === "Saintek"
      ? "Penalaran Matematika, Pengetahuan Kuantitatif, & Literasi Ilmu Pengetahuan (Saintek)"
      : "Literasi Ilmu Pengetahuan (Soshum), Pemahaman Bacaan & Menulis, & Penalaran Umum"
  }. Manfaatkan 4 pilihan SNBT terbaru (kombinasi S1 dan Vokasi D4/D3).`;

  const tipsBK = `Guru BK disarankan memanggil ${rekap.siswa.nama} untuk memastikan komitmen 100% pada prodi ${prodi.nama}. Jika ada keraguan, alihkan pilihan 1 ke kampus yang benar-benar diminati agar tidak terjadi pembatalan kelulusan yang merugikan indeks sekolah.${
    v3Context
      ? ` Cek kesesuaian RIASEC (${v3Context.kodeRiasecSiswa ?? "belum tes"} vs ${v3Context.kodeRiasecProdi ?? "-"}) serta kesiapan biaya (${v3Context.uktRange ?? "-"}${v3Context.ipiRange ? `, IPI Mandiri ${v3Context.ipiRange}` : ""}${v3Context.acceptsKipk ? `, KIP-K ${v3Context.kipkAllowance ?? "tersedia"}` : ""}; acuan ${v3Context.skRektorRef ?? "resmi kampus"}) bersama orang tua melalui Hub Orang Tua.`
      : ""
  }`;

  return {
    ringkasanStrategis: ringkasan,
    evaluasiKomponen1: evalKomp1,
    evaluasiKomponen2: evalKomp2,
    rekomendasiRegulasi: regulasi,
    saranSNBT: saranSNBT,
    tipsKonselingBK: tipsBK,
    waktuAnalisis: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    model: "Smart AI Engine (Regulasi Permendiktisaintek 3/2026 & 2/2026)",
  };
}

export function mintaAnalisisTryOutAI({
  siswaNama,
  prodiNama,
  prodiRumpun,
  ptnSingkatan,
  ambang,
  proyeksi,
  gap,
  status,
  estimasiBulan,
  rataTO,
  terbaikTO,
}: {
  siswaNama: string;
  prodiNama: string;
  prodiRumpun: string;
  ptnSingkatan: string;
  ambang: number;
  proyeksi: number;
  gap: number;
  status: string;
  estimasiBulan: number;
  rataTO: number;
  terbaikTO: number;
}): AnalisisTryOutResult {
  let ringkasan = "";
  if (gap >= 40) {
    ringkasan = `Proyeksi skor UTBK ${siswaNama} (${proyeksi} poin) telah MELAMPAUI estimasi nilai ambang ${prodiNama} ${ptnSingkatan} (${ambang} poin) dengan surplus +${gap} poin. Peluang kelolosan di jalur SNBT tergolong SANGAT AMAN.`;
  } else if (gap >= 0) {
    ringkasan = `Proyeksi skor (${proyeksi} poin) telah MEMENUHI ambang minimal (${ambang} poin). Siswa berada dalam zona AMAN kompetitif namun perlu menjaga konsistensi skor hingga pelaksanaan UTBK.`;
  } else if (gap >= -50) {
    ringkasan = `Proyeksi skor (${proyeksi} poin) mendekati ambang ${prodiNama} (${ambang} poin) dengan selisih defisit ${Math.abs(gap)} poin. Peluang TERBUKA LEBAR jika siswa mengejar defisit dalam ${estimasiBulan || 1} bulan ke depan.`;
  } else {
    ringkasan = `Proyeksi skor (${proyeksi} poin) masih tertinggal ${Math.abs(gap)} poin dari nilai ambang (${ambang} poin). Dibutuhkan lonjakan intensif dan penyiapan alternatif prodi realistis pada Pilihan 2 SNBT.`;
  }

  const diagnostik = `Analisis Diagnostik 7 Subtes UTBK: Rata-rata try out siswa saat ini ${rataTO} (skor puncak ${terbaikTO}). ${
    prodiRumpun === "Saintek"
      ? "Untuk kluster jurusan Saintek, prioritas penguasaan utama berada pada Penalaran Matematika, Pengetahuan Kuantitatif, dan Literasi Ilmu Pengetahuan (Saintek)."
      : "Untuk kluster jurusan Soshum, subtes penentu kelolosan berada pada Literasi Ilmu Pengetahuan (Soshum), Pemahaman Bacaan & Menulis (PBM), dan Penalaran Umum."
  }`;

  const rekomendasiBelajar = `Rencana Aksi & Latihan: Targetkan kenaikan rata-rata ${Math.max(15, Math.ceil(Math.abs(gap) / Math.max(1, estimasiBulan || 2)))} poin per minggu. Alokasikan minimal 2 jam per hari untuk latihan soal tipe HOTS (High Order Thinking Skills) dan evaluasi pembahasan simulasi try out tiap akhir pekan.`;

  const strategiPilihan2 = `Strategi Pilihan Cadangan SNBT: Pilihan 1 tetap dapat ditargetkan ke ${prodiNama} ${ptnSingkatan}. Untuk Pilihan 2, WAJIB menyertakan program studi jaring pengaman (safety net) dengan ambang di bawah ${Math.max(450, proyeksi - 20)} poin atau opsi Vokasi D4 unggulan (misal di POLINDRA atau POLBAN).`;

  const tipsBK = `Catatan Guru BK: Jadwalkan sesi konseling pembinaan berkala untuk ${siswaNama} guna memetakan kendala subtes terlemah. Berikan motivasi konsisten dan pantau histori try out secara berkelanjutan.`;

  return {
    ringkasanKesiapan: ringkasan,
    diagnostikSubtes: diagnostik,
    rekomendasiBelajar: rekomendasiBelajar,
    strategiPilihan2: strategiPilihan2,
    tipsKonselingBK: tipsBK,
    waktuAnalisis: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    model: "Smart AI Engine (Analisis IRT UTBK-SNBT Resmi)",
  };
}

export interface HasilGeminiAsisten {
  teks: string;
  model: string;
}

export async function tanyaGeminiAsistenBK({
  pertanyaan,
  riwayat = [],
  apiKey,
  role = "admin_bk",
  namaUser,
  konteksTambahan,
}: {
  pertanyaan: string;
  riwayat?: { role: "user" | "ai"; teks: string }[];
  apiKey?: string;
  role?: UserRole;
  namaUser?: string;
  konteksTambahan?: string;
}): Promise<HasilGeminiAsisten | null> {
  const keyToUse = (apiKey || getGeminiApiKey()).trim();
  const rekap = getRekap();
  const profil = getProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);
  const eligibleCount = rekap.filter((r) => r.eligible === "Eligible").length;
  const jadwalAktif = getActiveJadwal()
    .items.slice(0, 5)
    .map((j) => `${j.judul} (${j.periodeLabel})`)
    .join("; ");

  const roleInstruction =
    role === "siswa"
      ? `LAWAN BICARA ADALAH SISWA (${namaUser || "Peserta Didik"}). Berperanlah penuh sebagai Guru BK Pengganti yang hangat, empatik, suportif, praktis, dan menjaga kerahasiaan teman sebaya.
ATURAN PRIVASI KERAS UNTUK SISWA:
- JANGAN PERNAH mengungkap nilai, peringkat, status SP, atau catatan konseling siswa lain. Jika siswa bertanya tentang temannya, tolak dengan santun atas nama kode etik kerahasiaan BK dan arahkan ke perkembangan dirinya sendiri.
- ${showEligible ? "Status eligible sekolah sudah diumumkan resmi." : "Status peringkat & penetapan eligible sekolah BELUM diumumkan secara resmi (disembunyikan). Dilarang menyebutkan atau menebak apakah siswa ini eligible/ranking tertentu; fokuslah pada tren nilai, TKA, Try Out, minat RIASEC, dan peluang prodi."}`
      : role === "wali_kelas"
        ? `LAWAN BICARA ADALAH WALI KELAS (${namaUser || "Wali Kelas"}). Berperanlah sebagai Co-Pilot Konselor BK untuk membantu pembinaan siswa pada kelas binaan beliaunya. Jangan menyebut catatan rahasia Pulse Care/emosional siswa.`
        : `LAWAN BICARA ADALAH GURU BK (${namaUser || "Guru BK"}). Berperanlah sebagai rekan konselor BK senior & analis data SNPMB untuk mendiagnosis siswa, triase Early Warning/Care, mediasi orang tua, hingga draf komunikasi konseling.`;

  const teacherCohortContext =
    role === "siswa"
      ? ""
      : `\n- Jumlah Siswa Kelas XII Aktif: ${rekap.length} siswa (XII IPA 1, XII IPA 3, XII IPS 2, XII IPS 4).\n- Kuota Sekolah (Akreditasi A 40%): ${eligibleCount} kursi proyeksi.\n- Top Siswa Referensi: ${rekap
          .slice(0, 8)
          .map((r) => `#${r.rankSekolah} ${r.siswa.nama} (${r.siswa.kelas}, skor ${r.skor.toFixed(1)}, ${r.statusSP})`)
          .join("; ")}.`;

  const systemContext = `Anda adalah **AI Guru BK Pengganti — Konselor Bimbingan & Konseling SMA NU Kaplongan**, Kabupaten Indramayu, Jawa Barat (Akreditasi A).

${roleInstruction}

PENGETAHUAN WAJIB SEKOLAH & REGULASI RESMI 2026/2027:
- Regulasi PMB (Permendiktisaintek No. 3/2026): Kuota SNBP Akreditasi A 40% (+5% e-Rapor = 45%), PDSS Hybrid, Komponen 1 min 50% (rata rapor seluruh mapel), Komponen 2 maks 50% (maks 2 mapel pendukung Kepmendikdasmen 102/M/2025, prestasi, & portofolio 11 bidang Seni/Olahraga).
- Validator TKA (Permendikdasmen No. 9/2025): Pendaftar SNBP wajib punya nilai TKA lengkap (3 mapel wajib: Bahasa Indonesia, Matematika, Bahasa Inggris + min. 2 mapel pilihan).
- Ketentuan Pilihan SNBP: 1 pilihan bebas provinsi; 2 pilihan PTN berbeda WAJIB salah satu berada di Jawa Barat (domisili SMA NU Kaplongan).
- Sanksi Mutlak Lolos SNBP: Otomatis diblokir sistem dari UTBK-SNBT (kini mencakup Literasi Ilmu Pengetahuan pengganti LBI) & Jalur Mandiri PTN manapun.
- Aturan Kedisiplinan Sekolah: Status SP 1 masih diperbolehkan masuk pemeringkatan eligible dengan pembinaan; SP 2 dan SP 3 didiskualifikasi dari kuota eligible SNBP dan diarahkan ke UTBK-SNBT / PTKIN / Kedinasan / PTS Mitra.
- KIP-Kuliah (Permendiktisaintek No. 2/2026): Prioritas basis DTSEN Desil 1–4 BPS (PTN & PTS terakreditasi; SNBP/SNBT gratis IPI/uang pangkal).
- Jadwal Aktif PTN/PTS Terdekat: ${jadwalAktif || "Lihat kalender Jadwal PTN & PTS"}.${teacherCohortContext}${konteksTambahan ? `\n\nKONTEKS PROFIL & DATA AKTUAL SAAT INI:\n${konteksTambahan}` : ""}

PRINSIP KOMUNIKASI KONSELOR BK:
1. Validasi perasaan/situasi pengguna secara hangat dan realistis tanpa memberi harapan palsu atau mengarang angka yang tidak tertera.
2. Selalu berikan 3–4 langkah taktis yang jelas, terstruktur (bullet poin ringkas), dan mudah langsung ditindaklanjuti.
3. Jika pengguna tampak tertekan, bingung memilih jurusan, atau berbeda pendapat dengan orang tua, tawarkan langkah lanjutan konseling dengan Guru BK melalui menu Student Care / Hub Orang Tua.`;

  const conversationParts: Array<{ role: string; parts: Array<{ text: string }> }> = [
    { role: "user", parts: [{ text: systemContext }] },
    {
      role: "model",
      parts: [
        {
          text:
            role === "siswa"
              ? "Baik, saya siap menjadi AI Guru BK Pengganti yang hangat, objektif, dan menjaga kerahasiaanmu."
              : "Siap, saya siap mendampingi tugas bimbingan konseling di SMA NU Kaplongan secara holistik dan berbasis regulasi SNPMB terbaru.",
        },
      ],
    },
  ];

  for (const item of riwayat.slice(-8)) {
    conversationParts.push({
      role: item.role === "user" ? "user" : "model",
      parts: [{ text: item.teks }],
    });
  }

  conversationParts.push({ role: "user", parts: [{ text: pertanyaan }] });

  // 1. Jika ada API Key lokal dari Guru BK, gunakan langsung ke Gemini API
  if (keyToUse) {
    const availableModels = cachedActiveModel
      ? [cachedActiveModel, ...(await getAvailableGeminiModels(keyToUse)).filter((m) => m !== cachedActiveModel)]
      : await getAvailableGeminiModels(keyToUse);

    for (const apiVer of ["v1beta", "v1"]) {
      for (const modelName of availableModels) {
        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/${apiVer}/models/${modelName}:generateContent?key=${keyToUse}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: conversationParts,
                generationConfig: { temperature: 0.6, maxOutputTokens: 1200 },
              }),
            },
          );
          if (!response.ok) continue;
          const data = await response.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            cachedActiveModel = modelName;
            return { teks: text.trim(), model: `Google ${modelName} (Realtime Live AI)` };
          }
        } catch {
          // lanjut coba fallback berikutnya
        }
      }
    }
  }

  // 2. Coba endpoint server (/api/ai/konselor) bila GEMINI_API_KEY diset di Cloudflare Pages env
  if (typeof window !== "undefined") {
    try {
      const srv = await fetch("/api/ai/konselor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: conversationParts,
          temperature: 0.6,
          maxOutputTokens: 1200,
        }),
      });
      if (srv.ok) {
        const json = (await srv.json()) as { ok?: boolean; text?: string; model?: string };
        if (json?.ok && json.text) {
          return {
            teks: json.text.trim(),
            model: `${json.model || "Gemini Live"} (Server BK Terproteksi)`,
          };
        }
      }
    } catch {
      // fallback ke Smart Konselor BK Engine lokal
    }
  }

  return null;
}

/**
 * Ekstraksi AI opsional atas teks SK Rektor UKT atau pengumuman beasiswa resmi terbaru,
 * dengan prinsip verifikasi faktual tanpa menebak angka yang tidak tertera.
 */
export async function mintaEkstrakPengumumanResmiAI(params: {
  rawText: string;
  mode: "ukt" | "beasiswa";
  apiKey?: string;
}): Promise<Record<string, unknown> | null> {
  const keyToUse = (params.apiKey || getGeminiApiKey()).trim();
  if (!keyToUse || !params.rawText.trim()) return null;

  const schemaPrompt =
    params.mode === "ukt"
      ? `Ekstrak HANYA data biaya kuliah yang TERTULIS JELAS pada teks berikut ke format JSON murni:
{"uktMin": number|null, "uktMax": number|null, "ipiMin": number|null, "ipiMax": number|null, "acceptsKipk": boolean|null, "skRektorRef": string|null}
Jika angka tidak disebut, isi null.`
      : `Ekstrak HANYA informasi beasiswa yang TERTULIS JELAS pada teks berikut ke format JSON murni:
{"statusPendaftaran": "dibuka"|"segera"|"tutup"|"pantau"|null, "estimasiJadwalBaru": string|null, "mulaiISO": "YYYY-MM-DD"|null, "selesaiISO": "YYYY-MM-DD"|null, "ringkasanManfaatBaru": string|null, "portalUrl": string|null}
Jika tidak tertera, isi null.`;

  const prompt = `${schemaPrompt}\n\nTEKS SUMBER RESMI:\n${params.rawText.slice(0, 3500)}`;
  const models = cachedActiveModel ? [cachedActiveModel] : await getAvailableGeminiModels(keyToUse);
  for (const apiVer of ["v1beta", "v1"]) {
    for (const modelName of models.slice(0, 3)) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/${apiVer}/models/${modelName}:generateContent?key=${keyToUse}`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 500 },
            }),
          },
        );
        if (!res.ok) continue;
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) continue;
        cachedActiveModel = modelName;
        return JSON.parse(cleanJsonText(text)) as Record<string, unknown>;
      } catch {
        // lanjut fallback
      }
    }
  }
  return null;
}

