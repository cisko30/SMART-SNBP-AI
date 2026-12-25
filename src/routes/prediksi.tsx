import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Bot,
  Brain,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  FileText,
  GraduationCap,
  Info,
  Key,
  Loader2,
  MapPin,
  Printer,
  RotateCcw,
  Scale,
  ScrollText,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { KategoriBadge, PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import {
  analisisRapor,
  evaluasiPortofolioSNBP,
  getRekap,
  prediksi,
  rekomendasiAlternatif,
  rekomendasiKampusLain,
  rekomendasiTerdekat,
  strategiAlternatif,
  type EvaluasiPortofolioSNBP,
  type HasilPrediksi,
  type PeranSNBP,
  type RekapSiswa,
  type RekomendasiAlternatif,
  type RekomendasiTerdekat,
} from "@/lib/analysis";
import {
  PRODI_LIST,
  PTN_LIST,
  SEMESTERS,
  SEMESTER_TERAKHIR,
  formatNilaiRapor,
  getSiswaVersion,
  mapelOf,
  ptnById,
  subscribeSiswa,
  useProfilSekolah,
  type JurusanPTN,
  type PTN,
  type Siswa,
} from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { printReport } from "@/lib/export";
import {
  mintaAnalisisGemini,
  type AnalisisGeminiResult,
} from "@/lib/gemini";
import { TabelFRiasec } from "@/components/riasec/TabelFRiasec";
import { ringkasProfil, type HasilRiasec, type Skor } from "@/lib/riasec";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import {
  dengarHasilSiswa,
  dengarKodeProdi,
  getCachedProdiOverrides,
  type KodeProdiOverride,
  type RiasecHasilDoc,
} from "@/lib/riasec-firestore";
import {
  getPilihanTargetSiswa,
  savePilihanTargetSiswa,
  subscribeTargetPilihan,
} from "@/lib/adapter-v1";
import {
  formatIpiRingkas,
  formatRupiah,
  formatRupiahJuta,
  formatUktRingkas,
  getCampusStatusLabel,
  getPddiktiUrlForPtn,
  normalizeWebsiteUrl,
  resolveFinanceOfProdi,
} from "@/lib/ptn-finance";
import {
  dengarSemuaParentAlignment,
  dengarSemuaProdiFinance,
  dengarSemuaSnbtPlans,
  hitungExpectationGap,
} from "@/lib/v3-store";
import type { ParentAlignment, PtnProdiFinance, SnbtStrategyPlan } from "@/types/v3";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/prediksi")({
  validateSearch: (search: Record<string, unknown>) => ({
    siswa: typeof search.siswa === "string" ? search.siswa : undefined,
  }),
  head: () => ({
    meta: [
      { title: "AI Prediksi Peluang PTN — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Hitung peluang diterima SNBP tiap siswa pada PTN dan program studi pilihan berdasarkan nilai murni semester 1-5, ranking, prestasi, dan keketatan prodi.",
      },
      { property: "og:title", content: "AI Prediksi Peluang PTN — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Peluang, confidence score, radar analisis, simulasi nilai, dan rekomendasi alternatif.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HalamanPrediksi,
});

function renderOptionContent(label: string) {
  // Format: "Prodi (Rumpun) — Min. XX · Kuota YY" atau "Kampus (Singkatan) — Provinsi"
  if (label.includes(" — ")) {
    const [main, detail] = label.split(" — ");
    return (
      <div className="flex flex-col gap-1 text-left py-0.5 min-w-0 flex-1">
        <span className="font-semibold text-foreground text-xs leading-snug whitespace-normal break-words">
          {main}
        </span>
        {detail && (
          <div className="text-[10.5px] text-muted-foreground leading-tight flex flex-wrap items-center gap-1.5">
            {detail.split(" · ").map((part, i) => (
              <span
                key={i}
                className="inline-flex items-center rounded-md bg-muted/80 px-1.5 py-0.5 font-medium text-foreground/80 border border-border/50"
              >
                {part}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }
  // Format: "Nama Siswa (Kelas) · #Rank"
  if (label.includes(" · ")) {
    const [main, detail] = label.split(" · ");
    return (
      <div className="flex items-center justify-between gap-2 text-left py-0.5 min-w-0 flex-1">
        <span className="font-semibold text-foreground text-xs leading-snug whitespace-normal break-words">
          {main}
        </span>
        {detail && (
          <span className="shrink-0 text-[10.5px] font-bold rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 border border-emerald-500/25">
            {detail}
          </span>
        )}
      </div>
    );
  }
  return (
    <span className="font-medium text-xs leading-snug whitespace-normal break-words py-0.5">
      {label}
    </span>
  );
}

function OptSelect({
  value,
  onChange,
  options,
  label,
  badge,
  placeholder = "Pilih...",
  align = "left",
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
  badge?: React.ReactNode;
  placeholder?: string;
  align?: "left" | "right" | "center";
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Menutup dropdown saat klik di luar elemen
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      // Auto fokus pada kolom pencarian saat dropdown dibuka
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
      return () => {
        clearTimeout(timer);
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }
  }, [open]);

  // Menutup dropdown dengan tombol Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && open) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const selectedOption = options.find((o) => o.value === value);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q),
    );
  }, [options, search]);

  const alignClass =
    align === "right"
      ? "right-0 left-auto w-full sm:w-[380px] md:w-[440px]"
      : align === "center"
        ? "left-1/2 -translate-x-1/2 w-full sm:w-[380px] md:w-[440px]"
        : "left-0 right-auto w-full sm:w-[380px] md:w-[440px]";

  return (
    <div ref={containerRef} className="relative block">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground truncate">
          {label}
        </span>
        {badge && <span className="shrink-0 whitespace-nowrap">{badge}</span>}
      </div>

      {/* Tombol Pemicu Dropdown */}
      <button
        type="button"
        title={selectedOption ? selectedOption.label : placeholder}
        onClick={() => {
          setOpen((prev) => !prev);
          setSearch("");
        }}
        className={cn(
          "h-10 w-full rounded-xl border border-input bg-card px-3 text-xs font-medium text-foreground shadow-2xs transition-colors hover:border-foreground/30 focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30 flex items-center justify-between gap-2 text-left cursor-pointer",
          open && "border-primary ring-2 ring-ring/30",
        )}
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
            open && "rotate-180 text-foreground",
          )}
        />
      </button>

      {/* Popover Menu Pencarian */}
      {open && (
        <div
          className={cn(
            "absolute top-full z-50 mt-1.5 rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl backdrop-blur-md animate-in fade-in-0 zoom-in-95 max-w-[calc(100vw-1.5rem)]",
            alignClass,
          )}
        >
          {/* Header Kotak Pencarian */}
          <div className="border-b border-border/70 p-2.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Cari ${label.replace(/^\d+\.\s*/, "").replace(/\(.*?\)/g, "").trim()}...`}
                className="h-8.5 w-full rounded-lg border border-input bg-background pl-8 pr-7 text-xs font-medium text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Bersihkan kata kunci"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
            {search && (
              <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-muted-foreground">
                <span>Ditemukan: {filteredOptions.length} hasil</span>
                <span>Ketik nama/kode untuk menyaring</span>
              </div>
            )}
          </div>

          {/* Daftar Opsi Pilihan */}
          <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((o) => {
                const isSelected = o.value === value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                      setSearch("");
                    }}
                    className={cn(
                      "flex w-full items-start justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer border border-transparent",
                      isSelected
                        ? "bg-primary/10 border-primary/20 text-primary dark:text-primary-foreground shadow-2xs"
                        : "text-foreground hover:bg-muted/80 hover:text-foreground",
                    )}
                  >
                    {renderOptionContent(o.label)}
                    {isSelected && (
                      <Check className="mt-1 size-4 shrink-0 text-primary" />
                    )}
                  </button>
                );
              })
            ) : (
              <div className="py-7 text-center text-xs text-muted-foreground">
                <p className="font-semibold">Tidak ada hasil ditemukan</p>
                <p className="text-[11px] text-muted-foreground/80 mt-1">
                  Coba kata kunci lain untuk "{search}"
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BadgePeranSNBP({ peran }: { peran: PeranSNBP }) {
  switch (peran) {
    case "Opsi Pengaman (Safety)":
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
          <ShieldCheck className="size-3" /> Opsi Pengaman
        </span>
      );
    case "Wajib Jawa Barat (Regulasi)":
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-blue-500/15 px-2 py-0.5 text-[10.5px] font-bold text-blue-700 dark:text-blue-300 border border-blue-500/30">
          <MapPin className="size-3" /> Regulasi Jabar
        </span>
      );
    case "Rekam Jejak Alumni":
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
          <Award className="size-3" /> Rekam Alumni
        </span>
      );
    case "Inovasi & Tren Serumpun":
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-2 py-0.5 text-[10.5px] font-bold text-purple-700 dark:text-purple-300 border border-purple-500/30">
          <Sparkles className="size-3" /> Inovasi Serumpun
        </span>
      );
    case "Prodi Sejenis Kampus Lain":
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10.5px] font-bold text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
          <Compass className="size-3" /> Prodi Sejenis
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-300 border border-amber-500/30">
          <Scale className="size-3" /> Target Setara
        </span>
      );
  }
}

function LembarCetakPrediksi({
  siswa,
  rekap,
  ptn,
  prodi,
  hasil,
  pilihanKe,
  geminiResult,
  terdekat,
  profilRiasec,
  pilihanRiasec,
  financeMap,
  onClose,
}: {
  siswa: Siswa;
  rekap: RekapSiswa;
  ptn: PTN;
  prodi: JurusanPTN;
  hasil: HasilPrediksi;
  pilihanKe: "1" | "2";
  geminiResult: AnalisisGeminiResult | null;
  terdekat: RekomendasiTerdekat[];
  profilRiasec?: HasilRiasec | null;
  pilihanRiasec?: { label: string; prodi: string; kodeRiasec?: string | null }[];
  financeMap?: Map<string, PtnProdiFinance>;
  onClose?: () => void;
}) {
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);
  const finPrint = resolveFinanceOfProdi(financeMap ?? new Map(), prodi, ptn);
  const tanggalHariIni = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const rasio = (prodi.peminat / Math.max(1, prodi.diterima)).toFixed(1);
  const targetKompetitif = hasil.passingGradeTarget ?? prodi.minAlumni;
  const pendukungCukup = hasil.nilaiPendukung >= targetKompetitif;

  return (
    <div className="mx-auto max-w-[210mm] rounded-xl border border-neutral-300 bg-white p-5 sm:p-6 text-black shadow-lg print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none print:text-black">
      {onClose && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 print:hidden">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>Mode Preview Lembar Rekomendasi Resmi — Format dokumen presisi untuk cetak A4 / PDF.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={printReport}
              className="h-7 bg-emerald-700 text-xs text-white hover:bg-emerald-800"
            >
              <Printer className="mr-1 size-3.5" /> Cetak Dokumen Ini
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose} className="h-7 text-xs text-neutral-600">
              Tutup Preview
            </Button>
          </div>
        </div>
      )}

      {/* 1. KOP SURAT RESMI SEKOLAH */}
      <div className="border-b-4 border-double border-black pb-2 text-center print-avoid-break">
        <div className="flex items-center justify-between gap-3">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-300 bg-white p-1 shadow-sm">
            <img
              src={profil.logoUrl || "/logo-smanu.jpg"}
              alt={`Logo Resmi ${profil.nama}`}
              className="size-full object-contain"
            />
          </div>

          <div className="flex-1 text-center leading-tight">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-800">
              {profil.yayasan}
            </p>
            <h1 className="text-[17px] font-black uppercase tracking-normal text-black">
              {profil.nama} {profil.kabupaten.toUpperCase()}
            </h1>
            <p className="mt-0.5 text-[10px] font-semibold text-neutral-800">
              TERAKREDITASI "{profil.akreditasi}" · {profil.skAkreditasi} · NPSN: {profil.npsn} · NSS: {profil.nss}
            </p>
            <p className="text-[9.5px] text-neutral-700">
              {profil.alamat}, Kec. {profil.kecamatan}, {profil.kabupaten}, {profil.provinsi} {profil.kodePos} · Telp. {profil.telepon}
            </p>
            <p className="text-[9px] text-neutral-600">
              Laman: {profil.website} · Pos-el: {profil.email} · Layanan BK & Karir SNPMB
            </p>
          </div>

          <div className="flex size-18 shrink-0 items-center justify-center rounded-2xl border border-neutral-300 bg-neutral-50 p-1.5 text-center text-neutral-700">
            <div>
              <div className="text-[9px] font-black uppercase text-neutral-800">SMART</div>
              <div className="text-[8px] font-bold text-emerald-800">PREDIKSI · SNBP</div>
              <div className="mt-0.5 text-[7px] text-neutral-500">TP {profil.tahunPelajaran}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. JUDUL DOKUMEN & NOMOR SURAT */}
      <div className="my-3 text-center">
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-black underline decoration-2 underline-offset-2">
          LEMBAR HASIL ANALISIS & REKOMENDASI PREDIKSI SNBP
        </h2>
        <p className="mt-0.5 text-[10.5px] font-medium text-neutral-800">
          SELEKSI NASIONAL PENERIMAAN MAHASISWA BARU (SNPMB) — TAHUN AJARAN {profil.tahunPelajaran} ({profil.semester})
        </p>
        <p className="mt-0.5 font-mono text-[9px] text-neutral-600">
          Nomor Dokumen: 421.3 / BK-SMANU / PREDIKSI-SNBP / {new Date().getFullYear()} / {siswa.nis}
        </p>
      </div>

      {/* 3. IDENTITAS SISWA & PILIHAN TARGET KAMPUS (TABEL DUA KOLOM) */}
      <div className="grid grid-cols-2 gap-3 text-[10px] print-avoid-break">
        {/* Kolom Kiri: Profil Siswa */}
        <div className="rounded border border-black/70 p-2.5">
          <div className="mb-1.5 border-b border-black/30 pb-1 text-[9.5px] font-bold uppercase tracking-wider text-black">
            A. IDENTITAS PESERTA DIDIK
          </div>
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="w-24 py-0.5 text-neutral-600">Nama Siswa</td>
                <td className="py-0.5 font-bold text-black">: {siswa.nama.toUpperCase()}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">NIS / NISN</td>
                <td className="py-0.5 font-medium text-black">: {siswa.nis} / {siswa.nisn || "3061284920"}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Kelas / Jurusan</td>
                <td className="py-0.5 font-medium text-black">: {siswa.kelas} ({siswa.jurusan})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Ranking Sekolah</td>
                <td className="py-0.5 font-bold text-black">
                  : {profil.tampilkanEligible ? `Peringkat #${rekap.rankSekolah} dari seluruh siswa` : "Menunggu Pengumuman Resmi"}
                </td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Status SNBP</td>
                <td className="py-0.5 font-medium text-black">
                  : {profil.tampilkanEligible
                    ? rekap.eligible === "Eligible"
                      ? "Eligible SNBP (Siswa Kuota 40% Teratas & Bebas SP)"
                      : rekap.eligible.includes("Diskualifikasi")
                        ? "Didiskualifikasi SNBP (Ada Sanksi SP/Pelanggaran)"
                        : "Cadangan / Fokus Jalur SNBT"
                    : "Menunggu Pengumuman Resmi Sekolah"}
                </td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Nilai Rata-rata</td>
                <td className="py-0.5 font-bold text-black">
                  : {rekap.skor.toFixed(2)} (Tren: {rekap.trendLabel} {rekap.trend > 0 ? "+" : ""}{rekap.trend})
                </td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Wali Kelas</td>
                <td className="py-0.5 font-medium text-black">: {siswa.waliKelas}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Kolom Kanan: Target Kampus & Prodi */}
        <div className="rounded border border-black/70 p-2.5">
          <div className="mb-1.5 border-b border-black/30 pb-1 text-[9.5px] font-bold uppercase tracking-wider text-black">
            B. TARGET PROGRAM STUDI & PERGURUAN TINGGI
          </div>
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="w-32 py-0.5 text-neutral-600">Opsi Pilihan</td>
                <td className="py-0.5 font-bold text-black">: Pilihan {pilihanKe} ({pilihanKe === "1" ? "Pilihan Utama" : "Pilihan Cadangan"})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Perguruan Tinggi</td>
                <td className="py-0.5 font-bold text-black">: {ptn.nama} ({ptn.singkatan})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Provinsi & Jenis</td>
                <td className="py-0.5 font-medium text-black">: {ptn.provinsi} · {ptn.jenis} (Akreditasi: {ptn.akreditasi})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Program Studi Target</td>
                <td className="py-0.5 font-bold text-black">: {prodi.nama} ({prodi.rumpun}) — Akred: {prodi.akreditasi}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Daya Tampung SNBP</td>
                <td className="py-0.5 font-medium text-black">: {prodi.kuotaSnbp} Kursi (Peminat 2026: {prodi.peminatSekarang.toLocaleString()} vs 2025: {prodi.peminatLalu.toLocaleString()} · Keketatan 1 : {rasio})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Mapel Pendukung</td>
                <td className="py-0.5 font-bold text-black">: {prodi.mapelPendukung.join(", ")}</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Rekam Jejak Alumni</td>
                <td className="py-0.5 font-medium text-black">
                  : {hasil.jumlahAlumni} alumni diterima (Patokan Rapor: {prodi.gradeSekarang} [2026] · {prodi.gradeLalu} [2025])
                </td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Biaya Resmi Kampus</td>
                <td className="py-0.5 font-medium text-black">
                  : UKT {formatUktRingkas(finPrint)} · IPI Mandiri: {formatIpiRingkas(finPrint)} ·{" "}
                  {finPrint.acceptsKipk
                    ? `KIP-K Kl.${finPrint.kipkLivingCluster ?? 2} (${formatRupiah(finPrint.kipkLivingAllowanceMonthly ?? 950_000)}/bln)`
                    : "APBN Ikatan Dinas"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. EVALUASI KOMPONEN REGULASI SNBP */}
      <div className="mt-3 rounded border border-black/70 p-2.5 text-[9.5px] print-avoid-break">
        <div className="mb-2 flex items-center justify-between border-b border-black/30 pb-1">
          <span className="font-bold uppercase tracking-wider text-black">
            C. EVALUASI KOMPONEN SNBP (SNPMB 2026/2027 · KEPMENDIKDASMEN 102/M/2025)
          </span>
          <span className="font-medium text-neutral-600">
            Min. 50% Rapor + Maks. 50% Pendukung, Prestasi, &amp; Validator TKA (Permendikdasmen 9/2025)
          </span>
        </div>

        {/* 4 Kotak Metrik */}
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded border border-neutral-300 p-1.5">
            <span className="block text-[8.5px] uppercase text-neutral-500">Komponen 1 (Rata-rata Rapor)</span>
            <strong className="text-[13px] text-black">{rekap.skor.toFixed(2)}</strong>
            <span className="block text-[8px] text-neutral-600">Konsistensi: {rekap.konsistensi}%</span>
          </div>
          <div className="rounded border border-neutral-300 p-1.5">
            <span className="block text-[8.5px] uppercase text-neutral-500">Komponen 2 (Mapel Pendukung)</span>
            <strong className="text-[13px] text-black">{hasil.nilaiPendukung.toFixed(2)}</strong>
            <span className="block text-[8px] text-neutral-600">Target Kalibrasi: {targetKompetitif}</span>
          </div>
          <div className="rounded border border-neutral-300 p-1.5">
            <span className="block text-[8.5px] uppercase text-neutral-500">Kesesuaian Jurusan</span>
            <strong className="text-[13px] text-black">{hasil.lintasJurusan}</strong>
            <span className="block text-[8px] text-neutral-600">Alumni: {hasil.jumlahAlumni} ({hasil.jumlahAlumniSnbp} SNBP)</span>
          </div>
          <div className="rounded border-2 border-black bg-neutral-100 p-1.5">
            <span className="block text-[8.5px] font-bold uppercase text-neutral-700">Estimasi Indeks SNBP</span>
            <strong className="text-[15px] font-black text-black">{hasil.peluang}%</strong>
            <span className="block text-[8px] text-neutral-600">Kelengkapan Data: {hasil.confidence}%</span>
          </div>
        </div>

        {/* Baris Status & Ketentuan Wilayah */}
        <div className="mt-2.5 flex items-center justify-between border-y border-neutral-300 bg-neutral-50 px-2 py-1.5">
          <div>
            <span className="text-neutral-600">Kategori Indeks: </span>
            <span className="ml-1 text-[11px] font-black uppercase text-black underline">
              {hasil.kategori}
            </span>
            <span className="ml-2 text-[8.5px] text-neutral-500">
              ({pendukungCukup ? "Nilai pendukung melampaui target kalibrasi" : "Nilai pendukung di bawah target kalibrasi"})
            </span>
          </div>
          <div>
            <span className="text-neutral-600">Kepatuhan Wilayah: </span>
            <span className="ml-1 text-[10px] font-bold text-black">
              {ptn.provinsi === "Jawa Barat"
                ? "Memenuhi Syarat Domisili (Jawa Barat)"
                : pilihanKe === "2"
                  ? "Perhatian: Kampus Luar Jabar (Pilihan 1 Wajib di Jabar)"
                  : "Kampus di Luar Jawa Barat"}
            </span>
          </div>
        </div>

        {/* Peringatan Penguncian */}
        <div className="mt-2 space-y-1 text-[9px] leading-relaxed text-neutral-800">
          <p>
            <strong>Peringatan Regulasi Keras SNPMB:</strong> Siswa yang dinyatakan LOLOS SNBP <u>otomatis diblokir sistem dari UTBK-SNBT maupun Seleksi Mandiri</u> di seluruh PTN se-Indonesia (serta terkendala Kedinasan berbasis skor UTBK). Pendaftar SNBP wajib memiliki nilai TKA lengkap (Permendikdasmen 9/2025){hasil.wajibPortofolio ? ` serta wajib mengunggah Portofolio Resmi bidang ${hasil.wajibPortofolio}` : ""}.
          </p>
        </div>
      </div>

      {/* 5. HASIL ANALISIS REALTIME AI / PAKAR SNPMB */}
      <div className="mt-3 rounded border border-black/70 p-2.5 text-[9px] print-avoid-break">
        <div className="mb-1.5 flex items-center justify-between border-b border-black/30 pb-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-black">
            D. HASIL ANALISIS REALTIME AI & REKOMENDASI STRATEGIS (GEMINI / PAKAR SNPMB)
          </span>
          <span className="text-[8.5px] font-mono text-neutral-600">
            {geminiResult?.model || "AI Rules Engine SNPMB 2026/2027"}
          </span>
        </div>
        <div className="space-y-1.5 leading-relaxed text-neutral-800">
          <p>
            <strong>Kesimpulan Strategis AI:</strong>{" "}
            {geminiResult?.ringkasanStrategis ||
              (hasil.peluang >= 60
                ? `Pilihan ${pilihanKe} untuk ${prodi.nama} di ${ptn.singkatan} termasuk KOMPETITIF (${hasil.peluang}%, rasio ${rasio}:1). Tetap siapkan Semester 5, validasi TKA, dan UTBK-SNBT karena estimasi ini bukan jaminan lolos.`
                : hasil.peluang >= 42
                  ? `Pilihan ${pilihanKe} berpeluang MODERAT (${hasil.peluang}%). Persaingan dengan rasio ${rasio}:1 menuntut keunggulan pada mapel pendukung (${prodi.mapelPendukung.join(", ")}) serta cadangan SNBT.`
                  : `Pilihan ${pilihanKe} BERISIKO TINGGI di SNBP (${hasil.peluang}%). Target terkalibrasi (${targetKompetitif}) dan keketatan ${rasio}:1 memerlukan strategi utama di UTBK-SNBT.`)}
          </p>
          <p>
            <strong>Evaluasi Komponen 1 & 2:</strong>{" "}
            {geminiResult?.evaluasiKomponen1 ||
              `Komponen 1 berbobot minimal 50% dievaluasi dari rata-rata seluruh mapel ${rekap.skor.toFixed(2)} dengan ranking sekolah #${rekap.rankSekolah}.`}{" "}
            {geminiResult?.evaluasiKomponen2 ||
              `Komponen 2 mengevaluasi mapel pendukung ${prodi.mapelPendukung.join(", ")} dengan perolehan ${hasil.nilaiPendukung.toFixed(2)}.`}
          </p>
          <p>
            <strong>Rekomendasi Bimbingan Konseling (BK):</strong>{" "}
            {geminiResult?.tipsKonselingBK ||
              `Guru BK mengimbau ${siswa.nama} dan orang tua berdiskusi intensif guna memastikan prodi ini benar-benar diprioritaskan demi menjaga indeks sekolah.`}
          </p>
        </div>
      </div>

      {/* 6. TABEL REKOMENDASI CADANGAN & PERSIAPAN UTBK-SNBT */}
      <div className="mt-3 rounded border border-black/70 p-2.5 text-[9px] print-avoid-break">
        <div className="mb-1.5 border-b border-black/30 pb-1 text-[9.5px] font-bold uppercase tracking-wider text-black">
          E. REKOMENDASI PROGRAM STUDI CADANGAN & STRATEGI UTBK-SNBT
        </div>
        <table className="w-full border-collapse border border-neutral-400 text-left">
          <thead className="bg-neutral-100 text-[8.5px] font-bold uppercase text-black">
            <tr>
              <th className="w-7 border border-neutral-400 px-2 py-1 text-center">No</th>
              <th className="border border-neutral-400 px-2 py-1">Program Studi Alternatif</th>
              <th className="border border-neutral-400 px-2 py-1">Perguruan Tinggi (PTN)</th>
              <th className="w-16 border border-neutral-400 px-2 py-1 text-center">Peluang</th>
              <th className="w-16 border border-neutral-400 px-2 py-1 text-center">Daya Tampung</th>
              <th className="border border-neutral-400 px-2 py-1">Status Kualifikasi & Pertimbangan</th>
            </tr>
          </thead>
          <tbody>
            {terdekat.slice(0, 3).map((rec, idx) => (
              <tr key={rec.prodi.id} className={idx % 2 === 0 ? "bg-white" : "bg-neutral-50/70"}>
                <td className="border border-neutral-400 px-2 py-1 text-center font-medium">{idx + 1}</td>
                <td className="border border-neutral-400 px-2 py-1 font-bold text-black">{rec.prodi.nama} ({rec.prodi.rumpun})</td>
                <td className="border border-neutral-400 px-2 py-1">{rec.ptn.nama} ({rec.ptn.singkatan})</td>
                <td
                  className={`border border-neutral-400 px-2 py-1 text-center font-bold ${rec.hasil.peluang >= 60 ? "text-emerald-700" : "text-amber-700"
                    }`}
                >
                  {rec.hasil.peluang}%
                </td>
                <td className="border border-neutral-400 px-2 py-1 text-center">{rec.prodi.kuotaSnbp} kursi</td>
                <td className="border border-neutral-400 px-2 py-1 text-neutral-800">
                  <span className="mr-1 font-semibold underline">{rec.peranSNBP}:</span>
                  {rec.alasan} {rec.adaAlumni ? `· (${rec.jumlahAlumni} alumni, ${rec.hasil.jumlahAlumniSnbp} SNBP)` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 text-[8.5px] text-neutral-700">
          <strong>Rencana Aksi UTBK-SNBT:</strong>{" "}
          {geminiResult?.saranSNBT ||
            (prodi.rumpun === "Saintek"
              ? "Perkuat subtes Penalaran Matematika, Literasi Bahasa Inggris, dan Pengetahuan Kuantitatif. Maksimalkan 4 opsi pilihan SNBT (kombinasi S1 dan Vokasi D4)."
              : "Perkuat subtes Penalaran Umum, Literasi Bahasa Indonesia, dan Pemahaman Bacaan. Maksimalkan 4 opsi pilihan SNBT (kombinasi S1 dan Vokasi D4).")}
        </div>
      </div>

      {/* 6B. TABEL F PROFIL MINAT RIASEC (TIDAK MUNCUL BILA SISWA BELUM TES) */}
      {profilRiasec && (
        <div className="mt-3 rounded border border-black/70 p-2.5 text-[9px] print-avoid-break">
          <TabelFRiasec profil={profilRiasec} pilihan={pilihanRiasec ?? []} />
        </div>
      )}

      {/* 7. LEMBAR PENGESAHAN TIGA PIHAK */}
      <div className="mt-3 pt-1.5 text-[9.5px] print-avoid-break">
        <div className="mb-1.5 text-right text-neutral-800">
          {profil.kotaTandaTangan}, {tanggalHariIni}
        </div>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="font-medium text-neutral-700">Siswa Bersangkutan,</p>
            <div className="h-12" />
            <p className="font-bold uppercase text-black underline">{siswa.nama}</p>
            <p className="text-[8.5px] text-neutral-600">NIS. {siswa.nis}</p>
          </div>

          <div>
            <p className="font-medium text-neutral-700">Guru Pembimbing / Konselor BK,</p>
            <div className="h-12" />
            <p className="font-bold text-black underline">{profil.guruBK || "Fatimah"}</p>
            <p className="text-[8.5px] text-neutral-600">NIP. {profil.nipGuruBK || "-"}</p>
          </div>

          <div>
            <p className="font-medium text-neutral-700">Mengetahui,<br />Kepala {profil.nama},</p>
            <div className="h-10" />
            <p className="font-bold text-black underline">{profil.kepalaSekolah || "Ade Reza Muhammad, Lc"}</p>
            <p className="text-[8.5px] text-neutral-600">NIP. {profil.nipKepalaSekolah || "-"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SuratKomitmenCetak({
  siswa,
  rekap,
  p1Ptn,
  p1Prodi,
  p2Ptn,
  p2Prodi,
  profil,
  onClose,
  onPrint,
}: {
  siswa: Siswa;
  rekap: RekapSiswa;
  p1Ptn: PTN;
  p1Prodi: JurusanPTN;
  p2Ptn: PTN;
  p2Prodi: JurusanPTN;
  profil: ReturnType<typeof useProfilSekolah>;
  onClose?: () => void;
  onPrint?: () => void;
}) {
  const tanggalHariIni = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="mx-auto max-w-[210mm] rounded-xl border border-neutral-300 bg-white p-5 sm:p-6 text-black shadow-lg print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none print:text-black">
      {onClose && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 print:hidden font-sans">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>Format Resmi Surat Pernyataan & Pakta Integritas SNBP — Siap cetak ke kertas A4 / PDF.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={onPrint || printReport}
              className="h-7 bg-emerald-700 text-xs text-white hover:bg-emerald-800"
            >
              <Printer className="mr-1 size-3.5" /> Cetak Dokumen Ini
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose} className="h-7 text-xs text-neutral-600">
              Tutup
            </Button>
          </div>
        </div>
      )}

      {/* 1. KOP SURAT RESMI SEKOLAH */}
      <div className="border-b-4 border-double border-black pb-2 text-center print-avoid-break">
        <div className="flex items-center justify-between gap-4">
          <div className="flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-300 bg-white p-1">
            <img
              src={profil.logoUrl || "/logo-smanu.jpg"}
              alt={`Logo ${profil.nama}`}
              className="size-full object-contain"
            />
          </div>

          <div className="flex-1 text-center leading-tight">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 font-sans">
              {profil.yayasan}
            </p>
            <h1 className="font-serif text-lg sm:text-xl font-extrabold uppercase tracking-wide text-black">
              {profil.nama}
            </h1>
            <p className="text-[10px] font-semibold text-neutral-700 font-sans">
              STATUS AKREDITASI: {profil.akreditasi} (SK: {profil.skAkreditasi}) · NPSN: {profil.npsn}
            </p>
            <p className="text-[9.5px] text-neutral-600 font-sans mt-0.5">
              {profil.alamat}, Kec. {profil.kecamatan}, Kab. {profil.kabupaten}, {profil.provinsi} {profil.kodePos}
            </p>
            <p className="text-[9.5px] text-neutral-600 font-sans">
              Telp: {profil.telepon} | Email: {profil.email} | Website: {profil.website}
            </p>
          </div>

          <div className="size-18 shrink-0 opacity-0" />
        </div>
      </div>

      {/* 2. JUDUL DOKUMEN RESMI */}
      <div className="my-3.5 text-center print-avoid-break">
        <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide underline underline-offset-4 text-black font-serif">
          SURAT PERNYATAAN KESEDIAAN PENGAMBILAN KELULUSAN &amp; PAKTA INTEGRITAS
        </h2>
        <p className="text-xs font-bold uppercase tracking-wider text-black mt-1 font-sans">
          SELEKSI NASIONAL BERDASARKAN PRESTASI (SNBP) TAHUN AJARAN {profil.tahunPelajaran}
        </p>
        <p className="text-[10.5px] text-neutral-600 font-sans mt-0.5">
          Nomor: 421.3 / ...... / SMA-NU / SNBP / {new Date().getFullYear()}
        </p>
      </div>

      {/* 3. PARAGRAF PENGANTAR & IDENTITAS */}
      <div className="space-y-3 text-[11px] sm:text-xs leading-relaxed text-neutral-900 font-sans">
        <p className="text-justify indent-6">
          Kami yang bertanda tangan di bawah ini, siswa dan orang tua/wali siswa <strong>{profil.nama}</strong>:
        </p>

        {/* Tabel Identitas Siswa & Orang Tua */}
        <div className="rounded-lg border border-neutral-300 bg-neutral-50/60 p-3 text-[11px] space-y-1.5 print-avoid-break">
          <div className="grid grid-cols-[155px_10px_1fr]">
            <span className="font-semibold text-neutral-700">Nama Lengkap Siswa</span>
            <span>:</span>
            <span className="font-bold text-black uppercase">{siswa.nama}</span>
          </div>
          <div className="grid grid-cols-[155px_10px_1fr]">
            <span className="font-semibold text-neutral-700">NIS / NISN</span>
            <span>:</span>
            <span className="font-mono">{siswa.nis} / {siswa.nisn}</span>
          </div>
          <div className="grid grid-cols-[155px_10px_1fr]">
            <span className="font-semibold text-neutral-700">Kelas / Jurusan</span>
            <span>:</span>
            <span>
              {siswa.kelas} ({siswa.jurusan} · {siswa.rombel || "Kelas XII"}) · Status:{" "}
              <strong>
                {profil.tampilkanEligible
                  ? `${rekap.eligible} (Rank #${rekap.rankSekolah})`
                  : "Menunggu Pengumuman Resmi"}
              </strong>
            </span>
          </div>
          <div className="grid grid-cols-[155px_10px_1fr]">
            <span className="font-semibold text-neutral-700">Nama Orang Tua / Wali</span>
            <span>:</span>
            {siswa.namaOrtu?.trim() ? (
              <span className="font-bold text-black uppercase">{siswa.namaOrtu}</span>
            ) : (
              <span className="inline-block w-72 border-b border-dotted border-neutral-500">&nbsp;</span>
            )}
          </div>
          <div className="grid grid-cols-[155px_10px_1fr]">
            <span className="font-semibold text-neutral-700">NIK Orang Tua / Wali</span>
            <span>:</span>
            <span className="inline-block w-72 border-b border-dotted border-neutral-500">&nbsp;</span>
          </div>
          <div className="grid grid-cols-[155px_10px_1fr]">
            <span className="font-semibold text-neutral-700">No. HP / WhatsApp Ortu</span>
            <span>:</span>
            <span>{siswa.waOrtu || siswa.hp || "......................................................."}</span>
          </div>
          <div className="grid grid-cols-[155px_10px_1fr]">
            <span className="font-semibold text-neutral-700">Alamat Domisili</span>
            <span>:</span>
            <span>{siswa.alamat || "-"}</span>
          </div>
        </div>

        {/* Tabel Pilihan PTN & Program Studi */}
        <div className="space-y-1.5 print-avoid-break">
          <p className="font-bold text-neutral-900 text-[11px]">
            Menyatakan secara resmi penetapan pilihan Perguruan Tinggi Negeri (PTN) dan Program Studi pada SNBP {profil.tahunPelajaran} sebagai berikut:
          </p>
          <div className="overflow-hidden rounded-lg border border-neutral-300 text-[11px]">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-neutral-100 text-neutral-800 border-b border-neutral-300 font-bold">
                  <th className="p-2 text-center w-32">Prioritas</th>
                  <th className="p-2 text-left">Perguruan Tinggi Negeri (PTN)</th>
                  <th className="p-2 text-left">Program Studi Pilihan</th>
                  <th className="p-2 text-center w-24">Rumpun</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                <tr>
                  <td className="p-2 text-center font-bold bg-neutral-50/80">Pilihan 1 (Utama)</td>
                  <td className="p-2 font-semibold text-black">{p1Ptn.nama} ({p1Ptn.singkatan}) — {p1Ptn.provinsi}</td>
                  <td className="p-2 font-bold text-neutral-900">{p1Prodi.nama}</td>
                  <td className="p-2 text-center font-medium">{p1Prodi.rumpun}</td>
                </tr>
                <tr>
                  <td className="p-2 text-center font-bold bg-neutral-50/80">Pilihan 2 (Cadangan)</td>
                  <td className="p-2 font-semibold text-black">{p2Ptn.nama} ({p2Ptn.singkatan}) — {p2Ptn.provinsi}</td>
                  <td className="p-2 font-bold text-neutral-900">{p2Prodi.nama}</td>
                  <td className="p-2 text-center font-medium">{p2Prodi.rumpun}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Butir-Butir Pernyataan Resmi */}
        <p className="font-bold text-neutral-900 text-[11px] text-justify pt-1">
          Dengan ini menyatakan secara sadar, sungguh-sungguh, dan penuh rasa tanggung jawab:
        </p>

        <ol className="list-decimal space-y-2 pl-5 text-justify text-[11px] sm:text-xs leading-relaxed">
          <li>
            <strong>Kemufakatan Pilihan &amp; Kepercayaan Sekolah:</strong> Bahwa program studi dan PTN pada Pilihan 1 dan Pilihan 2 tersebut di atas merupakan hasil keputusan bersama siswa dan orang tua/wali atas bimbingan Guru BK {profil.nama}. Kami memahami bahwa kelulusan SNBP merupakan bentuk kepercayaan dan rekomendasi sekolah, sehingga kami berkewajiban menjaga integritas, komitmen, dan nama baik sekolah.
          </li>
          <li>
            <strong>Kesediaan Mengambil Kelulusan (Final &amp; Mengikat):</strong> Bahwa kami bersedia dan berkomitmen mutlak untuk mengambil (menerima) kelulusan SNBP apabila dinyatakan <strong>LOLOS / DITERIMA</strong> pada PTN dan program studi yang ditetapkan oleh Panitia SNPMB (baik Pilihan 1 maupun Pilihan 2). Kelulusan SNBP bersifat <strong>final dan mengikat</strong>, serta peserta yang dinyatakan lulus <strong>tidak diperkenankan mengundurkan diri dengan alasan apa pun</strong> sesuai ketentuan SNPMB dan edaran resmi sekolah.
          </li>
          <li>
            <strong>Tanggung Jawab Proses Daftar Ulang:</strong> Bahwa kami bertanggung jawab penuh atas seluruh proses daftar ulang, pemenuhan persyaratan akademik dan administrasi, serta kepatuhan terhadap seluruh ketentuan perguruan tinggi tujuan.
          </li>
          <li>
            <strong>Pemahaman Regulasi Kunci SNPMB &amp; TKA Validator:</strong> Bahwa kami memahami sepenuhnya regulasi resmi Panitia SNPMB (Permendikbudristek No. 48/2022 jo. aturan Kemdiktisaintek, Permendikdasmen No. 9/2025 tentang kewajiban nilai TKA lengkap, dan Kepmendikdasmen No. 102/M/2025), di mana siswa yang telah dinyatakan lolos seleksi jalur SNBP secara otomatis <strong>DIKUNCI OLEH SISTEM / TIDAK DAPAT MENDAFTAR</strong> pada jalur UTBK-SNBT maupun Jalur Mandiri di seluruh PTN di Indonesia (termasuk Sekolah Kedinasan berbasis skor UTBK).
          </li>
          <li>
            <strong>Tanggung Jawab Moral terhadap Almamater:</strong> Bahwa kami menyadari kelulusan SNBP yang disia-siakan (tidak diambil/mengundurkan diri) berdampak fatal terhadap dijatuhkannya <strong>sanksi penurunan indeks sekolah dan pemotongan kuota (blacklist)</strong> oleh PTN terkait, yang akan merugikan kesempatan adik-adik kelas {profil.nama} pada tahun-tahun berikutnya.
          </li>
          <li>
            <strong>Kesediaan Menerima Sanksi Administratif &amp; Konsekuensi:</strong> Apabila di kemudian hari kami tidak mengambil kelulusan SNBP (tidak mendaftar ulang setelah dinyatakan diterima), kami bersedia menerima <strong>sanksi administratif berupa melunasi biaya daftar ulang sesuai dengan kampus yang dituju</strong>, sanksi moral/tata tertib sekolah, serta segala konsekuensi yang ditetapkan oleh Panitia SNPMB.
          </li>
          <li>
            <strong>Ketentuan Finalitas Pernyataan:</strong> Kami menyatakan <strong>tidak akan mengajukan keberatan, tuntutan, atau permohonan perubahan</strong> terhadap hasil SNBP dan kebijakan sekolah setelah surat pernyataan ini ditandatangani.
          </li>
        </ol>

        <p className="text-justify indent-6 pt-1.5 text-[11px] sm:text-xs">
          Demikian Surat Pernyataan Kesediaan Pengambilan Kelulusan dan Pakta Integritas ini kami buat dengan sebenar-benarnya, dalam keadaan sadar, sehat jasmani rohani, dan <strong>tanpa paksaan dari pihak mana pun</strong>, serta dibubuhi meterai Rp10.000 agar dapat dipergunakan sebagaimana mestinya.
        </p>
      </div>

      {/* 4. KOLOM TANDA TANGAN 4 PIHAK RESMI */}
      <div className="mt-6 pt-2 font-sans text-[11px] print-avoid-break">
        <div className="mb-3 text-right">
          <p>{profil.kotaTandaTangan || "Indramayu"}, {tanggalHariIni}</p>
        </div>

        <div className="grid grid-cols-2 gap-x-8 gap-y-6 text-center">
          {/* Baris 1 Kiri: Ortu */}
          <div className="print-avoid-break">
            <p className="font-semibold text-neutral-800 leading-snug">Menyetujui,<br />Orang Tua / Wali Siswa,</p>
            <div className="my-2 flex justify-center">
              <div className="flex h-12 w-24 items-center justify-center rounded border border-dashed border-neutral-400 text-[9px] text-neutral-400">
                Meterai Rp10.000
              </div>
            </div>
            <p className="font-bold text-black uppercase border-b border-black inline-block min-w-[180px] pb-0.5">
              {siswa.namaOrtu?.trim() ? siswa.namaOrtu : "\u00A0"}
            </p>
            <p className="text-[9.5px] text-neutral-600 mt-0.5">Tanda Tangan &amp; Nama Terang</p>
          </div>

          {/* Baris 1 Kanan: Siswa */}
          <div className="print-avoid-break">
            <p className="font-semibold text-neutral-800 leading-snug">Yang Membuat Pernyataan,<br />Siswa Bersangkutan,</p>
            <div className="h-16" />
            <p className="font-bold text-black uppercase border-b border-black inline-block min-w-[180px] pb-0.5">
              {siswa.nama}
            </p>
            <p className="text-[9.5px] text-neutral-600 mt-0.5">NIS. {siswa.nis} · NISN. {siswa.nisn}</p>
          </div>

          {/* Baris 2 Kiri: Guru BK */}
          <div className="print-avoid-break">
            <p className="font-semibold text-neutral-800 leading-snug">Mengetahui,<br />Guru Bimbingan Konseling (BK),</p>
            <div className="h-14" />
            <p className="font-bold text-black border-b border-black inline-block min-w-[180px] pb-0.5">
              {profil.guruBK || "Fatimah"}
            </p>
            <p className="text-[9.5px] text-neutral-600 mt-0.5">NIP. {profil.nipGuruBK || "-"}</p>
          </div>

          {/* Baris 2 Kanan: Kepala Sekolah */}
          <div className="print-avoid-break">
            <p className="font-semibold text-neutral-800 leading-snug">Mengetahui &amp; Menyetujui,<br />Kepala {profil.nama},</p>
            <div className="h-14" />
            <p className="font-bold text-black border-b border-black inline-block min-w-[180px] pb-0.5">
              {profil.kepalaSekolah || "Ade Reza Muhammad, Lc"}
            </p>
            <p className="text-[9.5px] text-neutral-600 mt-0.5">NIP. {profil.nipKepalaSekolah || "-"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function HalamanPrediksi() {
  const { session } = useAuth();
  const isSiswa = session?.role === "siswa";
  const { siswa: siswaParam } = Route.useSearch();
  const [syncVer, setSyncVer] = useState(() => getSiswaVersion() + getNilaiVersion());
  useEffect(() => {
    const bump = () => setSyncVer(getSiswaVersion() + getNilaiVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    return () => {
      u1();
      u2();
    };
  }, []);
  const rekapAll = getRekap();
  const [siswaId, setSiswaId] = useState(
    () =>
      siswaParam ??
      (session?.role === "siswa" && session.siswaId ? session.siswaId : rekapAll[0].siswa.id),
  );
  const [showPreview, setShowPreview] = useState(false);
  const [showSuratKomitmenModal, setShowSuratKomitmenModal] = useState(false);
  const [cetakMode, setCetakMode] = useState<"rekomendasi" | "komitmen">("rekomendasi");
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);

  const handleCetakRekomendasi = () => {
    setCetakMode("rekomendasi");
    setTimeout(() => {
      printReport();
    }, 150);
  };

  const handleCetakKomitmen = () => {
    setCetakMode("komitmen");
    setTimeout(() => {
      printReport();
      setTimeout(() => {
        setCetakMode("rekomendasi");
      }, 1500);
    }, 150);
  };

  useEffect(() => {
    if (session?.role === "siswa" && session.siswaId && !siswaParam) {
      setSiswaId(session.siswaId);
    }
  }, [session, siswaParam]);

  const rekap = rekapAll.find((r) => r.siswa.id === siswaId) ?? rekapAll[0];

  const [riasecDocs, setRiasecDocs] = useState<RiasecHasilDoc[]>([]);
  const [kodeProdiOverrides, setKodeProdiOverrides] = useState<Map<string, KodeProdiOverride>>(
    () => getCachedProdiOverrides(),
  );
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [parentMap, setParentMap] = useState<Map<string, ParentAlignment>>(new Map());
  const [snbtMap, setSnbtMap] = useState<Map<string, SnbtStrategyPlan>>(new Map());
  const [filterBiaya, setFilterBiaya] = useState<"semua" | "kipk" | "ukt5" | "ukt8">("semua");
  useEffect(() => dengarHasilSiswa(rekap.siswa.id, setRiasecDocs), [rekap.siswa.id]);
  useEffect(() => dengarKodeProdi((m) => setKodeProdiOverrides(new Map(m))), []);
  useEffect(() => dengarSemuaProdiFinance(setFinanceMap), []);
  useEffect(() => dengarSemuaParentAlignment(setParentMap), []);
  useEffect(() => dengarSemuaSnbtPlans(setSnbtMap), []);

  const parentAlign = parentMap.get(rekap.siswa.id);
  const snbtPlan = snbtMap.get(rekap.siswa.id);

  const profilRiasec = useMemo(() => {
    const valid = riasecDocs.filter((h) => !h.flagTesUlang);
    const last = valid.at(-1);
    return last ? ringkasProfil(last.skor as Skor, last.skorMentah as Skor) : null;
  }, [riasecDocs]);

  const [filterJenis, setFilterJenis] = useState("Semua");
  const [filterProvinsi, setFilterProvinsi] = useState("Semua");
  const [pilihanKe, setPilihanKe] = useState<"1" | "2" | "komparasi">("1");

  // State Pilihan 1 & Pilihan 2 (inisialisasi dari target tersimpan siswa jika ada)
  const initialTarget = getPilihanTargetSiswa(rekap.siswa.id);
  const [p1PtnId, setP1PtnId] = useState(() => {
    return (
      (initialTarget?.p1PtnId && PTN_LIST.find((p) => p.id === initialTarget.p1PtnId)?.id) ||
      PTN_LIST.find((p) => p.id === "uns")?.id ||
      PTN_LIST[0].id
    );
  });
  const [p1ProdiId, setP1ProdiId] = useState(() => initialTarget?.p1ProdiId ?? "");

  // State Pilihan 2 (Default ke kampus Jawa Barat yang ideal sebagai safety net)
  const [p2PtnId, setP2PtnId] = useState(() => {
    return (
      (initialTarget?.p2PtnId && PTN_LIST.find((p) => p.id === initialTarget.p2PtnId)?.id) ||
      PTN_LIST.find((p) => p.id === "unsil")?.id ||
      "unpad"
    );
  });
  const [p2ProdiId, setP2ProdiId] = useState(() => initialTarget?.p2ProdiId ?? "");
  const targetReadySiswaRef = useRef<string | null>(rekap.siswa.id);

  // Muat target pilihan tersimpan saat berganti siswa atau ada update lintas perangkat
  useEffect(() => {
    const syncFromStore = () => {
      const saved = getPilihanTargetSiswa(rekap.siswa.id);
      if (saved?.p1PtnId && PTN_LIST.some((p) => p.id === saved.p1PtnId)) {
        setP1PtnId(saved.p1PtnId);
        if (saved.p1ProdiId) setP1ProdiId(saved.p1ProdiId);
      }
      if (saved?.p2PtnId && PTN_LIST.some((p) => p.id === saved.p2PtnId)) {
        setP2PtnId(saved.p2PtnId);
        if (saved.p2ProdiId) setP2ProdiId(saved.p2ProdiId);
      }
      targetReadySiswaRef.current = rekap.siswa.id;
    };
    targetReadySiswaRef.current = null;
    syncFromStore();
    return subscribeTargetPilihan(syncFromStore);
  }, [rekap.siswa.id]);

  const ptnFiltered = useMemo(() => {
    void syncVer;
    return PTN_LIST.filter((p) => {
      if (filterJenis !== "Semua" && p.jenis !== filterJenis) return false;
      if (filterProvinsi !== "Semua") {
        if (filterProvinsi === "Luar Jawa") {
          return !["DKI Jakarta", "Jawa Barat", "Jawa Tengah", "DI Yogyakarta", "Jawa Timur", "Banten"].includes(
            p.provinsi,
          );
        }
        return p.provinsi === filterProvinsi;
      }
      return true;
    });
  }, [filterJenis, filterProvinsi, syncVer]);

  // Objek Pilihan 1
  const p1Ptn = useMemo(() => {
    void syncVer;
    return PTN_LIST.find((p) => p.id === p1PtnId) ?? PTN_LIST[0];
  }, [p1PtnId, syncVer]);
  const p1ProdiOptions = useMemo(() => {
    void syncVer;
    const list = PRODI_LIST.filter((p) => p.ptnId === p1Ptn.id);
    return list.length ? list : PRODI_LIST.slice(0, 1);
  }, [p1Ptn.id, syncVer]);
  const p1Prodi = useMemo(() => {
    const found = p1ProdiOptions.find((p) => p.id === p1ProdiId);
    return found ?? p1ProdiOptions[0] ?? PRODI_LIST[0];
  }, [p1ProdiOptions, p1ProdiId]);

  // Objek Pilihan 2
  const p2Ptn = useMemo(() => {
    void syncVer;
    return PTN_LIST.find((p) => p.id === p2PtnId) ?? PTN_LIST[1] ?? PTN_LIST[0];
  }, [p2PtnId, syncVer]);
  const p2ProdiOptions = useMemo(() => {
    void syncVer;
    const list = PRODI_LIST.filter((p) => p.ptnId === p2Ptn.id);
    return list.length ? list : PRODI_LIST.slice(0, 1);
  }, [p2Ptn.id, syncVer]);
  const p2Prodi = useMemo(() => {
    const found = p2ProdiOptions.find((p) => p.id === p2ProdiId);
    return found ?? p2ProdiOptions[0] ?? PRODI_LIST[0];
  }, [p2ProdiOptions, p2ProdiId]);

  // Sinkronisasi prodiId jika kampus berubah
  useEffect(() => {
    if (p1ProdiOptions.length && !p1ProdiOptions.some((p) => p.id === p1ProdiId)) {
      setP1ProdiId(p1ProdiOptions[0].id);
      setSimulasi({});
    }
  }, [p1ProdiOptions, p1ProdiId]);

  useEffect(() => {
    if (p2ProdiOptions.length && !p2ProdiOptions.some((p) => p.id === p2ProdiId)) {
      setP2ProdiId(p2ProdiOptions[0].id);
      setSimulasi({});
    }
  }, [p2ProdiOptions, p2ProdiId]);

  const [simulasi, setSimulasi] = useState<Record<string, number>>({});

  // Pemilihan yang sedang aktif di-inspect pada UI
  const isP2Active = pilihanKe === "2";
  const ptn = isP2Active ? p2Ptn : p1Ptn;
  const prodi = isP2Active ? p2Prodi : p1Prodi;
  const activePilihanKe: "1" | "2" = isP2Active ? "2" : "1";
  const prodiOptions = isP2Active ? p2ProdiOptions : p1ProdiOptions;

  const setPtnId = (id: string) => {
    if (isP2Active) {
      setP2PtnId(id);
      const nextProdi = PRODI_LIST.find((pr) => pr.ptnId === id);
      if (nextProdi) setP2ProdiId(nextProdi.id);
    } else {
      setP1PtnId(id);
      const nextProdi = PRODI_LIST.find((pr) => pr.ptnId === id);
      if (nextProdi) setP1ProdiId(nextProdi.id);
    }
  };

  const setProdiId = (id: string) => {
    if (isP2Active) {
      setP2ProdiId(id);
    } else {
      setP1ProdiId(id);
    }
  };

  // Komputasi Hasil Prediksi Pilihan 1 & Pilihan 2 secara paralel
  const p1Hasil = useMemo(
    () => prediksi(rekap, p1Prodi, Object.keys(simulasi).length ? simulasi : undefined, undefined, "1"),
    [rekap, p1Prodi, simulasi],
  );
  const p2Hasil = useMemo(
    () => prediksi(rekap, p2Prodi, Object.keys(simulasi).length ? simulasi : undefined, undefined, "2"),
    [rekap, p2Prodi, simulasi],
  );

  const hasil = isP2Active ? p2Hasil : p1Hasil;
  const hasilAsli = useMemo(
    () => prediksi(rekap, prodi, undefined, undefined, activePilihanKe),
    [rekap, prodi, activePilihanKe],
  );

  // Evaluasi Portofolio Sinergi SNBP (Pilihan 1 + Pilihan 2)
  const portofolio = useMemo(
    () => evaluasiPortofolioSNBP(rekap, p1Prodi, p2Prodi, Object.keys(simulasi).length ? simulasi : undefined),
    [rekap, p1Prodi, p2Prodi, simulasi],
  );

  // Simpan target pilihan siswa agar sinkron dua arah dengan Ruang Pemantauan, Riset & Firestore
  useEffect(() => {
    if (
      targetReadySiswaRef.current === rekap.siswa.id &&
      rekap.siswa.id &&
      p1Prodi?.id
    ) {
      savePilihanTargetSiswa(rekap.siswa.id, {
        p1PtnId: p1Ptn.id,
        p1ProdiId: p1Prodi.id,
        p2PtnId: p2Ptn.id,
        p2ProdiId: p2Prodi.id,
      });
    }
  }, [rekap.siswa.id, p1Ptn.id, p1Prodi.id, p2Ptn.id, p2Prodi.id]);

  const pilihanRiasec = useMemo(() => {
    const kodeOf = (pr: JurusanPTN) =>
      kodeProdiOverrides.get(pr.id)?.kodeRiasec ?? tebakKodeProdi(pr.nama);
    return [
      { label: "Pilihan 1", prodi: `${p1Prodi.nama} (${p1Ptn.singkatan})`, kodeRiasec: kodeOf(p1Prodi) },
      { label: "Pilihan 2", prodi: `${p2Prodi.nama} (${p2Ptn.singkatan})`, kodeRiasec: kodeOf(p2Prodi) },
    ];
  }, [p1Prodi, p1Ptn.singkatan, p2Prodi, p2Ptn.singkatan, kodeProdiOverrides]);

  const alternatif = useMemo(() => {
    void syncVer;
    return rekomendasiAlternatif(rekap, p1Prodi, 5, profilRiasec?.kode);
  }, [rekap, p1Prodi, syncVer, profilRiasec?.kode]);
  const terdekat = useMemo(() => {
    void syncVer;
    return rekomendasiTerdekat(rekap, p1Prodi, 6, profilRiasec?.kode);
  }, [rekap, p1Prodi, syncVer, profilRiasec?.kode]);
  const kampusLain = useMemo(() => {
    void syncVer;
    return rekomendasiKampusLain(rekap, prodi, 18, profilRiasec?.kode);
  }, [rekap, prodi, syncVer, profilRiasec?.kode]);
  const [rekomTab, setRekomTab] = useState<"strategis" | "kampus_lain">("strategis");
  const rapor = useMemo(() => analisisRapor(rekap), [rekap]);
  const cocok = hasilAsli.peluang >= 60;

  const donut = [
    { nama: "Peluang", value: hasil.peluang },
    { nama: "Sisa", value: 100 - hasil.peluang },
  ];

  // Data Dual Radar Chart (Komparasi 8 Faktor Pilihan 1 vs Pilihan 2)
  const radarDualData = useMemo(() => {
    const formatLabel = (l: string) => {
      if (l === "Mapel Pendukung") return "Mapel";
      if (l === "Peluang Kuota") return "Daya Tampung";
      if (l === "Indeks Alumni") return "Alumni";
      if (l === "Tren") return "Tren Nilai";
      return l;
    };
    return p1Hasil.faktor.map((f, i) => ({
      label: formatLabel(f.label),
      p1: f.nilai,
      p2: p2Hasil.faktor[i]?.nilai ?? 0,
    }));
  }, [p1Hasil, p2Hasil]);

  const mapelSimulasi = prodi.mapelPendukung.filter((m) =>
    SEMESTERS.some((sem) => typeof rekap.siswa.nilai[sem]?.[m] === "number"),
  );

  const provinsiList = ["Semua", "Jawa Barat", "DKI Jakarta", "Banten", "Jawa Tengah", "DI Yogyakarta", "Jawa Timur", "Luar Jawa"];

  const [geminiResult, setGeminiResult] = useState<AnalisisGeminiResult | null>(null);
  const [loadingGemini, setLoadingGemini] = useState(false);

  // Reset hasil evaluasi AI saat siswa / target prodi berubah agar selalu sinkron
  useEffect(() => {
    setGeminiResult(null);
  }, [rekap.siswa.id, prodi.id, pilihanKe]);

  const handleJalankanGemini = async () => {
    setLoadingGemini(true);
    try {
      const fin = resolveFinanceOfProdi(
        financeMap,
        prodi,
        ptn,
        kodeProdiOverrides.get(prodi.id)?.kodeRiasec ?? tebakKodeProdi(prodi.nama) ?? "",
      );
      const res = await mintaAnalisisGemini({
        rekap,
        prodi,
        ptn,
        hasil,
        pilihanKe: activePilihanKe,
        v3Context: {
          kodeRiasecSiswa: profilRiasec?.kode ?? null,
          kodeRiasecProdi: fin.riasecProfile || tebakKodeProdi(prodi.nama),
          uktRange: `${formatUktRingkas(fin)}/sem`,
          ipiRange: formatIpiRingkas(fin),
          acceptsKipk: fin.acceptsKipk,
          kipkAllowance: fin.acceptsKipk && fin.kipkLivingAllowanceMonthly
            ? `Klaster ${fin.kipkLivingCluster ?? 2} (${formatRupiah(fin.kipkLivingAllowanceMonthly)}/bln)`
            : null,
          biayaHidup: `${formatRupiah(fin.estimatedMonthlyLivingCost)}/bln`,
          skRektorRef: fin.skRektorRef ?? fin.dataSource,
        },
      });
      setGeminiResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingGemini(false);
    }
  };

  return (
    <AppShell>
      <div className="print:hidden">
        <PageHeader
          badge="Prediksi PTN"
          title="AI Prediksi Peluang PTN"
          description="Estimasi peluang kelulusan prodi dan rekomendasi alternatif PTN."
          actions={
            <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap whitespace-nowrap">
              <Button
                variant="default"
                size="sm"
                onClick={handleJalankanGemini}
                disabled={loadingGemini}
                className="h-8 shrink-0 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white shadow-xs shadow-emerald-700/20 hover:from-emerald-700 hover:to-emerald-800 font-medium text-xs px-3 whitespace-nowrap"
              >
                {loadingGemini ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                    <span>Menganalisis...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 mr-1.5 animate-pulse text-emerald-200" />
                    <span>Analisis Cerdas AI</span>
                  </>
                )}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSuratKomitmenModal(true)}
                className="h-8 shrink-0 border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20 shadow-2xs font-medium text-xs px-3 whitespace-nowrap"
                title="Buka & Cetak Surat Pernyataan / Pakta Integritas Komitmen SNBP"
              >
                <ScrollText className="size-3.5 text-emerald-600 mr-1.5" />
                <span>Surat Pernyataan SNBP</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPreview((p) => !p)}
                className="h-8 shrink-0 border-border/80 hover:bg-muted/70 shadow-2xs font-medium text-xs px-2.5 whitespace-nowrap"
              >
                <FileText className="size-3.5 text-emerald-600 mr-1.5" />
                <span>{showPreview ? "Sembunyikan Preview" : "Preview Format Cetak"}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleCetakRekomendasi}
                className="h-8 shrink-0 border-border/80 hover:bg-muted/70 shadow-2xs font-medium text-xs px-3 whitespace-nowrap"
              >
                <Printer className="size-3.5 text-emerald-600 mr-1.5" />
                <span>Cetak Lembar Rekomendasi</span>
              </Button>
            </div>
          }
        />
      </div>

      {/* =========================================================================
          LEMBAR RESMI CETAK (A4) — LEMBAR REKOMENDASI PREDIKSI
          ========================================================================= */}
      <div className={showPreview ? "mb-8 block" : cetakMode === "rekomendasi" ? "hidden print:block" : "hidden"}>
        <LembarCetakPrediksi
          siswa={rekap.siswa}
          rekap={rekap}
          ptn={ptn}
          prodi={prodi}
          hasil={hasil}
          pilihanKe={activePilihanKe}
          geminiResult={geminiResult}
          terdekat={terdekat}
          profilRiasec={profilRiasec}
          pilihanRiasec={pilihanRiasec}
          financeMap={financeMap}
          onClose={() => setShowPreview(false)}
        />
      </div>

      {/* =========================================================================
          LEMBAR RESMI CETAK (A4) — SURAT PERNYATAAN & PAKTA INTEGRITAS KOMITMEN SNBP
          ========================================================================= */}
      <div className={cetakMode === "komitmen" ? "block print:block" : "hidden"}>
        <SuratKomitmenCetak
          siswa={rekap.siswa}
          rekap={rekap}
          p1Ptn={p1Ptn}
          p1Prodi={p1Prodi}
          p2Ptn={p2Ptn}
          p2Prodi={p2Prodi}
          profil={profil}
          onPrint={handleCetakKomitmen}
        />
      </div>

      {/* DASHBOARD KONTROL WEB (DISEMBUNYIKAN SAAT CETAK KE KERTAS / PDF) */}
      <div className="print:hidden">
        <Panel className="mb-5">
          {/* Header Panel: Judul Ringkas & Filter Kampus Inline */}
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Compass className="size-4 text-primary shrink-0" />
              <div>
                <h3 className="text-xs font-bold text-foreground">
                  Simulasi Portofolio Pilihan SNBP 2026/2027
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Klik kartu pilihan di bawah untuk berpindah mode evaluasi dan simulasi
                </p>
              </div>
            </div>

            {/* Filter PTN: Rapi, selalu satu baris horizontal, tidak pecah */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">Filter PTN:</span>
              <div className="flex items-center gap-1.5">
                <select
                  value={filterJenis}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFilterJenis(val);
                    const nextFiltered = PTN_LIST.filter((p) => {
                      if (val !== "Semua" && p.jenis !== val) return false;
                      if (filterProvinsi !== "Semua") {
                        if (filterProvinsi === "Luar Jawa") {
                          return !["DKI Jakarta", "Jawa Barat", "Jawa Tengah", "DI Yogyakarta", "Jawa Timur", "Banten"].includes(p.provinsi);
                        }
                        return p.provinsi === filterProvinsi;
                      }
                      return true;
                    });
                    if (nextFiltered.length) {
                      setPtnId(nextFiltered[0].id);
                      const firstProdi = PRODI_LIST.find((pr) => pr.ptnId === nextFiltered[0].id);
                      if (firstProdi) setProdiId(firstProdi.id);
                      setSimulasi({});
                    }
                  }}
                  className="h-8 rounded-lg border border-input bg-card px-2 text-xs font-medium text-foreground shadow-2xs focus:border-primary focus:outline-none"
                >
                  <option value="Semua">Semua Jenis ({PTN_LIST.length})</option>
                  <option value="Universitas">Universitas & Institut</option>
                  <option value="Politeknik">Politeknik Negeri</option>
                  <option value="PTKIN">PTKIN / UIN</option>
                  <option value="Kedinasan">Kedinasan</option>
                </select>

                <select
                  value={filterProvinsi}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFilterProvinsi(val);
                    const nextFiltered = PTN_LIST.filter((p) => {
                      if (filterJenis !== "Semua" && p.jenis !== filterJenis) return false;
                      if (val !== "Semua") {
                        if (val === "Luar Jawa") {
                          return !["DKI Jakarta", "Jawa Barat", "Jawa Tengah", "DI Yogyakarta", "Jawa Timur", "Banten"].includes(p.provinsi);
                        }
                        return p.provinsi === val;
                      }
                      return true;
                    });
                    if (nextFiltered.length) {
                      setPtnId(nextFiltered[0].id);
                      const firstProdi = PRODI_LIST.find((pr) => pr.ptnId === nextFiltered[0].id);
                      if (firstProdi) setProdiId(firstProdi.id);
                      setSimulasi({});
                    }
                  }}
                  className="h-8 rounded-lg border border-input bg-card px-2 text-xs font-medium text-foreground shadow-2xs focus:border-primary focus:outline-none"
                >
                  {provinsiList.map((pr) => (
                    <option key={pr} value={pr}>
                      {pr === "Semua" ? "Semua Wilayah" : pr}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3 Kartu Mode Interaktif: Pilihan 1, Pilihan 2, & Sinergi Portofolio */}
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            {/* Kartu Pilihan 1 */}
            <button
              type="button"
              onClick={() => setPilihanKe("1")}
              className={`group cursor-pointer rounded-2xl p-3.5 text-left transition-all border ${pilihanKe === "1"
                  ? "bg-card shadow-sm border-primary ring-2 ring-primary/25"
                  : "border-border/70 bg-card/60 hover:bg-muted/50 hover:border-primary/40"
                }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground text-xs flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${pilihanKe === "1" ? "bg-primary animate-pulse" : "bg-primary/50"}`} />
                  Pilihan 1 (Utama)
                </span>
                <div className="flex items-center gap-1.5">
                  {pilihanKe === "1" && (
                    <span className="rounded-full bg-primary/15 text-primary text-[10px] font-bold px-1.5 py-0.2">
                      Aktif
                    </span>
                  )}
                  <span className="font-extrabold text-sm text-primary">{p1Hasil.peluang}%</span>
                </div>
              </div>
              <p className="mt-1 font-semibold text-xs text-foreground truncate">
                {p1Ptn.singkatan} · {p1Prodi.nama}
              </p>
              <div className="mt-2.5 flex items-center justify-between text-[11px] border-t border-border/50 pt-1.5">
                <span className="text-muted-foreground">Tier {p1Hasil.efekUrutan?.tierPTN}</span>
                <span className="font-semibold text-primary">Alokasi Kuota 100%</span>
              </div>
            </button>

            {/* Kartu Pilihan 2 */}
            <button
              type="button"
              onClick={() => setPilihanKe("2")}
              className={`group cursor-pointer rounded-2xl p-3.5 text-left transition-all border ${pilihanKe === "2"
                  ? "bg-card shadow-sm border-emerald-500 ring-2 ring-emerald-500/25"
                  : "border-border/70 bg-card/60 hover:bg-muted/50 hover:border-emerald-500/40"
                }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground text-xs flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${pilihanKe === "2" ? "bg-emerald-500 animate-pulse" : "bg-emerald-500/50"}`} />
                  Pilihan 2 (Cadangan)
                </span>
                <div className="flex items-center gap-1.5">
                  {pilihanKe === "2" && (
                    <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold px-1.5 py-0.2">
                      Aktif
                    </span>
                  )}
                  <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400">{p2Hasil.peluang}%</span>
                </div>
              </div>
              <p className="mt-1 font-semibold text-xs text-foreground truncate">
                {p2Ptn.singkatan} · {p2Prodi.nama}
              </p>
              <div className="mt-2.5 flex items-center justify-between text-[11px] border-t border-border/50 pt-1.5">
                <span className="text-muted-foreground">Tier {p2Hasil.efekUrutan?.tierPTN}</span>
                <span className={`font-semibold ${p2Hasil.efekUrutan?.status === "Bahaya (Blunder)"
                    ? "text-rose-600"
                    : p2Hasil.efekUrutan?.status === "Peringatan"
                      ? "text-amber-600"
                      : "text-emerald-600"
                  }`}>
                  {p2Hasil.efekUrutan?.status}
                </span>
              </div>
            </button>

            {/* Kartu Sinergi Portofolio */}
            <button
              type="button"
              onClick={() => setPilihanKe("komparasi")}
              className={`group cursor-pointer rounded-2xl p-3.5 text-left transition-all border ${pilihanKe === "komparasi"
                  ? "bg-card shadow-sm border-teal-500 ring-2 ring-teal-500/25"
                  : "border-border/70 bg-card/60 hover:bg-muted/50 hover:border-teal-500/40"
                }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground text-xs flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-teal-600" /> Sinergi Portofolio
                </span>
                <div className="flex items-center gap-1.5">
                  {pilihanKe === "komparasi" && (
                    <span className="rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[10px] font-bold px-1.5 py-0.2">
                      Aktif
                    </span>
                  )}
                  <span className="font-extrabold text-sm text-teal-600 dark:text-teal-400">
                    {portofolio.peluangKumulatif}%
                  </span>
                </div>
              </div>
              <p className="mt-1 font-semibold text-xs text-foreground truncate">
                Indeks Gabungan (Non-Jaminan)
              </p>
              <div className="mt-2.5 flex items-center justify-between text-[11px] border-t border-border/50 pt-1.5">
                <span className={portofolio.kepatuhanWilayah.lolos ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
                  {portofolio.kepatuhanWilayah.lolos ? "✓ Jabar OK" : "⚠ Langgar Wilayah"}
                </span>
                <span className={portofolio.hierarkiPilihan.valid ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                  {portofolio.hierarkiPilihan.valid ? "✓ Hierarki Aman" : "⚠ Terbalik"}
                </span>
              </div>
            </button>
          </div>

          {/* Peringatan Realitas & Kelengkapan Data agar siswa tidak berharap berlebihan */}
          <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="leading-relaxed">
              <strong>Disclaimer Objektivitas SNBP (Bukan Jaminan Diterima):</strong> Persentase di atas adalah <em>indeks daya saing internal terkalibrasi</em>, bukan kepastian kelulusan.
              {!p1Hasil.hasSem5 && " Data rapor Semester 5 belum masuk (masih memakai S1–S4)."}
              {p1Hasil.rataTka === null && " Nilai TKA Validator belum diisi."}
              {" Indeks Sekolah resmi milik masing-masing PTN bersifat rahasia, sehingga siswa wajib tetap mempersiapkan UTBK-SNBT secara paralel."}
            </div>
          </div>

          {/* Bar Penunjuk Mode Konfigurasi Target */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-1.5 text-xs border border-border/40">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Target Yang Diatur:</span>
              <span className={`font-bold flex items-center gap-1 ${isP2Active ? "text-emerald-600 dark:text-emerald-400" : "text-primary"}`}>
                <span className={`size-2 rounded-full ${isP2Active ? "bg-emerald-500" : "bg-primary"}`} />
                {isP2Active ? "Pilihan 2 (Cadangan / Safety Net)" : "Pilihan 1 (Pilihan Utama)"}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {isP2Active ? "Klik kartu Pilihan 1 di atas untuk beralih mengatur pilihan utama" : "Klik kartu Pilihan 2 di atas untuk mengatur prodi cadangan"}
            </span>
          </div>

          {/* 3 Input Dropdown: Siswa, PTN, dan Prodi */}
          <div className="grid gap-3.5 lg:grid-cols-3">
            {isSiswa ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground truncate">
                    1. Peserta Didik
                  </span>
                  <span className="shrink-0 whitespace-nowrap rounded-md bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                    Akun Anda
                  </span>
                </div>
                <div className="flex h-10 items-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200 shadow-2xs">
                  {rekap.siswa.nama} ({rekap.siswa.kelas} · NIS {rekap.siswa.nis})
                </div>
              </div>
            ) : (
              <OptSelect
                label="1. Peserta Didik"
                badge={<span className="rounded-md bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">{rekapAll.length} Siswa</span>}
                value={siswaId}
                align="left"
                onChange={(v) => {
                  setSiswaId(v);
                  setSimulasi({});
                }}
                options={rekapAll.map((r) => ({
                  value: r.siswa.id,
                  label: `${r.siswa.nama} (${r.siswa.kelas}) · #${r.rankSekolah}`,
                }))}
              />
            )}

            <OptSelect
              label={`2. PTN ${isP2Active ? "(Pilihan 2)" : "(Pilihan 1)"}`}
              badge={<span className="rounded-md bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">{ptnFiltered.length} PTN</span>}
              value={ptn.id}
              align="left"
              onChange={(v) => {
                setPtnId(v);
                const prodisBaru = PRODI_LIST.filter((p) => p.ptnId === v);
                if (prodisBaru.length) {
                  setProdiId(prodisBaru[0].id);
                }
                setSimulasi({});
              }}
              options={ptnFiltered.map((p) => ({
                value: p.id,
                label: `${p.nama} (${p.singkatan}) — ${p.provinsi}`,
              }))}
            />

            <OptSelect
              label={`3. Prodi ${isP2Active ? "(Pilihan 2)" : "(Pilihan 1)"}`}
              badge={<span className="rounded-md bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">{prodiOptions.length} Jurusan</span>}
              value={prodi.id}
              align="right"
              onChange={(v) => {
                setProdiId(v);
                setSimulasi({});
              }}
              options={prodiOptions.map((p) => ({
                value: p.id,
                label: `${p.nama} (${p.rumpun}) — Min. ${p.gradeSekarang} · Kuota ${p.kuotaSnbp}`,
              }))}
            />
          </div>

          {/* Banner Khusus: Siswa Non-Eligible / Cadangan tetap mendapatkan prediksi */}
          {showEligible && rekap.eligible !== "Eligible" && (
            <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3 text-xs text-foreground shadow-2xs">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 font-bold text-emerald-950 dark:text-emerald-200">
                  <span>Prediksi Potensi Rapor Terbuka untuk Siswa {rekap.eligible} (Rank #{rekap.rankSekolah})</span>
                  <span className="rounded-md bg-emerald-600/15 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-600/25">
                    Potensi Akademik Aktif
                  </span>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Sistem AI menghitung prediksi peluang akademik berdasarkan modal nilai rapor murni semester 1–5, mapel pendukung, tren nilai, dan keketatan kampus secara objektif. Hasil ini dapat menjadi acuan strategis untuk jalur <strong>UTBK-SNBT</strong>, <strong>SPAN-PTKIN</strong>, maupun <strong>Seleksi Mandiri PTN</strong>, serta simulasi jika terjadi rotasi kuota eligible sekolah.
                </p>
              </div>
            </div>
          )}

          {ptn.jenis === "Kedinasan" ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-blue-500/30 bg-blue-500/10 p-2.5 text-xs text-blue-900 dark:text-blue-200">
              <Info className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <div>
                <strong>Informasi Jalur Masuk Sekolah Kedinasan (SPMB DIKDIN — BKN):</strong> Kampus <strong>{ptn.nama} ({ptn.singkatan})</strong> menyelenggarakan seleksi nasional ikatan dinas melalui portal BKN (dikdin.bkn.go.id) dengan ujian <strong>SKD CAT (TWK, TIU, TKP)</strong>, tes kesehatan jasmani, dan psikotes. Prediksi ini menganalisis modal nilai rapor dan mapel pendukung sebagai syarat awal administrasi akademik.
              </div>
            </div>
          ) : ptn.jenis === "PTKIN" ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-900 dark:text-emerald-200">
              <Info className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <strong>Informasi Jalur Masuk PTKIN (Kemenag & SNPMB):</strong> Untuk <strong>{ptn.nama} ({ptn.singkatan})</strong>, program keagamaan diseleksi via <strong>SPAN-PTKIN</strong> berbasis nilai rapor dan prestasi, sedangkan prodi umum terintegrasi dalam seleksi <strong>SNBP & SNBT</strong> Kemendikbudristek.
              </div>
            </div>
          ) : ptn.jenis === "Politeknik" ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-2.5 text-xs text-cyan-900 dark:text-cyan-200">
              <Info className="mt-0.5 size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
              <div>
                <strong>Informasi Jalur Masuk Politeknik Negeri:</strong> Program Sarjana Terapan (D4) dan Diploma (D3) pada <strong>{ptn.nama} ({ptn.singkatan})</strong> terintegrasi dalam <strong>SNBP Vokasi SNPMB</strong> dengan penekanan pada mapel terapan dan kesiapan praktik industri.
              </div>
            </div>
          ) : null}

          {pilihanKe === "2" && ptn.provinsi !== "Jawa Barat" ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                <strong>Perhatian Regulasi SNBP:</strong> Kampus <strong>{ptn.nama}</strong> berada di luar Jawa Barat ({ptn.provinsi}). Ketentuan SNBP mewajibkan salah satu dari 2 pilihan PTN berada di provinsi sekolah asal (Jawa Barat). Pastikan Pilihan 1 berada di PTN Jawa Barat (misal: UNPAD, ITB, IPB, UPI, POLINDRA, UIN Bandung).
              </span>
            </div>
          ) : null}

          {hasil.lintasJurusan === "IPS ke Saintek" ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                <strong>Peringatan Lintas Jurusan Berisiko:</strong> Siswa berasal dari jurusan <strong>IPS</strong> memilih prodi Saintek (<strong>{prodi.nama}</strong>). Di jalur SNBP, PTN ternama sangat memprioritaskan siswa IPA yang memiliki portofolio nilai Kimia/Fisika/Biologi murni. Sangat disarankan mengarahkan siswa ke SNBT atau memilih rumpun Soshum.
              </span>
            </div>
          ) : null}

          {hasil.wajibPortofolio ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-2.5 text-xs text-indigo-950 dark:text-indigo-200">
              <Info className="mt-0.5 size-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>
                <strong>Wajib Unggah Portofolio Resmi SNPMB ({hasil.wajibPortofolio}):</strong> Program studi{" "}
                <strong>{prodi.nama}</strong> termasuk dalam 11 bidang Seni/Olahraga yang mewajibkan unggahan dokumen
                portofolio sesuai template resmi di{" "}
                <a
                  href="https://snpmb.id"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  snpmb.id
                </a>{" "}
                baik di jalur SNBP maupun SNBT.
              </span>
            </div>
          ) : null}

          {(() => {
            const finAktif = resolveFinanceOfProdi(financeMap, prodi, ptn);
            const portalUrl = finAktif.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website);
            const pddiktiUrl = finAktif.pddiktiSearchUrl ?? getPddiktiUrlForPtn(ptn);
            return (
              <div className="mt-3 rounded-xl border border-border/70 bg-muted/20 p-2.5 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    Pembiayaan Resmi Kampus · {ptn.singkatan} ({finAktif.campusStatusLabel ?? getCampusStatusLabel(ptn)})
                  </span>
                  <div className="flex items-center gap-2.5 text-[11px]">
                    <a href={portalUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">
                      Portal Biaya {ptn.singkatan} ↗
                    </a>
                    <a href={pddiktiUrl} target="_blank" rel="noopener noreferrer" className="text-sky-700 dark:text-sky-300 hover:underline font-medium">
                      Cek PDDikti ↗
                    </a>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-4 text-[11px]">
                  <div>
                    <span className="text-muted-foreground block">UKT SNBP/SNBT</span>
                    <b className="text-foreground">{formatUktRingkas(finAktif)}</b>
                    {finAktif.golonganUktCount ? <span className="text-muted-foreground"> ({finAktif.golonganUktCount} gol.)</span> : null}
                  </div>
                  <div>
                    <span className="text-muted-foreground block">IPI (Khusus Mandiri)</span>
                    <b className="text-foreground">{formatIpiRingkas(finAktif)}</b>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Biaya Hidup Kota Kampus</span>
                    <b className="text-foreground">{formatRupiah(finAktif.estimatedMonthlyLivingCost)}/bln</b>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">KIP-Kuliah Puslapdik</span>
                    <b className="text-foreground">
                      {finAktif.acceptsKipk
                        ? `Terima · Klaster ${finAktif.kipkLivingCluster ?? 2} (${formatRupiah(finAktif.kipkLivingAllowanceMonthly ?? 950_000)}/bln)`
                        : "APBN Ikatan Dinas"}
                    </b>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10.5px] text-muted-foreground">
                    Sumber: {finAktif.skRektorRef ?? finAktif.dataSource}
                    {finAktif.bktNote ? ` · ${finAktif.bktNote}` : ""}
                  </p>
                  <Link
                    to="/jalur-alternatif"
                    className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline shrink-0"
                  >
                    Cek 18 Beasiswa Resmi (KIP-K, JFLS, BIB, BCA, APERTI) →
                  </Link>
                </div>
              </div>
            );
          })()}

          {parentAlign && (() => {
            const finAktif = resolveFinanceOfProdi(financeMap, prodi, ptn);
            const liveGap = hitungExpectationGap({
              parentExpectedPath: parentAlign.parentExpectedPath,
              studentPrimaryPath: "SNBP",
              allowedRadius: parentAlign.allowedRadius,
              targetProvinsiP1: ptn.provinsi,
              maxAffordableUkt: parentAlign.maxAffordableUkt,
              targetUktMax: finAktif.uktMax,
              hasKipkEligibility: parentAlign.hasKipkEligibility,
            });
            return (
              <div
                className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                  liveGap === "high_gap"
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-200"
                    : liveGap === "moderate_gap"
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                      : "border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                }`}
              >
                <span>
                  <strong>Keselarasan Orang Tua ({liveGap === "aligned" ? "Selaras" : liveGap === "moderate_gap" ? "Perlu Diskusi" : "Gap Tinggi"}):</strong>{" "}
                  Harapan Ortu <b>{parentAlign.parentExpectedPath}</b> · Kemampuan UKT <b>{formatRupiah(parentAlign.maxAffordableUkt)}</b>/sem (Estimasi prodi ini: {formatUktRingkas(finAktif)}){parentAlign.hasKipkEligibility ? " · Prioritas KIP-K" : ""}.
                  {snbtPlan ? ` · Rencana SNBT: ${snbtPlan.choices.length} pilihan tersimpan.` : ""}
                </span>
                <Link to="/parent-align" search={{ siswa: rekap.siswa.id }} className="underline font-semibold shrink-0">
                  Buka Hub Orang Tua ↗
                </Link>
              </div>
            );
          })()}

          {/* Footer Bar: Identitas Siswa & Status */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-border/60 pt-3 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <span>Siswa: <strong className="text-foreground">{rekap.siswa.nama}</strong> ({rekap.siswa.kelas})</span>
              <span>·</span>
              <span>Ranking: <strong className="text-foreground">{showEligible ? `#${rekap.rankSekolah}` : "Belum Diumumkan"}</strong></span>
              <span>·</span>
              <span className="flex items-center gap-1">
                Status Kuota:{" "}
                {showEligible ? (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold ${rekap.eligible === "Eligible"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                        : rekap.eligible === "Cadangan"
                          ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30"
                          : rekap.eligible.includes("Diskualifikasi")
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                      }`}
                  >
                    {rekap.eligible}
                  </span>
                ) : (
                  <span className="rounded-md px-2 py-0.5 text-[10.5px] font-bold bg-muted text-muted-foreground border border-border">
                    Belum Diumumkan
                  </span>
                )}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-medium text-foreground">
                Akreditasi: <strong>{ptn.akreditasi}</strong>
              </span>
              <span className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-medium text-foreground">
                Jenis: <strong>{ptn.jenis}</strong>
              </span>
              <span className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-medium text-foreground">
                Provinsi: <strong>{ptn.provinsi}</strong>
              </span>
            </div>
          </div>
        </Panel>

        {/* ============================================================== */}
        {/* PANEL ANALISIS REALTIME GEMINI AI & KEPATUHAN REGULASI SNPMB   */}
        {/* ============================================================== */}
        {geminiResult ? (
          <Panel
            className="mb-6 border-emerald-500/30 bg-gradient-to-br from-emerald-500/[0.04] via-card to-teal-500/[0.03] shadow-md animate-in fade-in"
            headerIcon={<Bot className="size-4 text-emerald-600" />}
            title={`Hasil Analisis Realtime AI — ${prodi.nama} (${ptn.singkatan})`}
            description={`Dianalisis menggunakan ${geminiResult.model} pada pukul ${geminiResult.waktuAnalisis} WIB berdasarkan regulasi resmi SNPMB tahun ini.`}
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={handleJalankanGemini}
                disabled={loadingGemini}
                className="h-8 text-xs border-emerald-500/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/10"
              >
                <RotateCcw className="size-3 mr-1" /> Analisis Ulang
              </Button>
            }
          >
            <div className="space-y-3.5">
              {/* Ringkasan Strategis */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-foreground shadow-2xs">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="mt-0.5 size-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
                      Kesimpulan & Rekomendasi Strategis AI
                    </h4>
                    <p className="mt-1 text-xs sm:text-sm font-medium leading-relaxed">
                      {geminiResult.ringkasanStrategis}
                    </p>
                  </div>
                </div>
              </div>

              {/* Grid Komponen 1 & Komponen 2 SNBP */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border/80 bg-background/80 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-bold text-foreground mb-1.5">
                    <Scale className="size-4 text-emerald-600" />
                    <span>Komponen 1 SNBP (Min. 50% Nilai Rapor)</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {geminiResult.evaluasiKomponen1}
                  </p>
                </div>

                <div className="rounded-xl border border-border/80 bg-background/80 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-bold text-foreground mb-1.5">
                    <BookOpen className="size-4 text-teal-600" />
                    <span>Komponen 2 SNBP (Maks. 50% Mapel Pendukung & Prestasi)</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {geminiResult.evaluasiKomponen2}
                  </p>
                </div>
              </div>

              {/* Catatan Regulasi & Strategi Cadangan SNBT */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300 mb-1.5">
                    <ShieldAlert className="size-4 text-amber-600" />
                    <span>Kepatuhan Regulasi SNPMB (Aturan Lokasi & Sanksi Lolos)</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {geminiResult.rekomendasiRegulasi}
                  </p>
                </div>

                <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-bold text-sky-900 dark:text-sky-300 mb-1.5">
                    <Zap className="size-4 text-sky-600" />
                    <span>Rencana Cadangan UTBK-SNBT (4 Pilihan Terbaru)</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {geminiResult.saranSNBT}
                  </p>
                </div>
              </div>

              {/* Rekomendasi Konseling BK */}
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground mr-1.5">Rekomendasi Bimbingan Konseling Guru BK:</strong>
                <span>{geminiResult.tipsKonselingBK}</span>
              </div>
            </div>
          </Panel>
        ) : (
          <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/5 via-card to-teal-500/5 p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                <Sparkles className="size-5 animate-pulse" />
              </span>
              <div>
                <p className="text-xs sm:text-sm font-bold text-foreground">
                  Evaluasi Cerdas AI Berdasarkan Regulasi SNPMB Tahun Ini
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Uji kekuatan Komponen 1 (Rapor 50%) & Komponen 2 (Mapel Pendukung), validasi lokasi PTN Jawa Barat, serta strategi cadangan UTBK-SNBT.
                </p>
              </div>
            </div>
            <Button
              onClick={handleJalankanGemini}
              disabled={loadingGemini}
              size="sm"
              className="w-full sm:w-auto bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-medium shadow-xs shrink-0"
            >
              {loadingGemini ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" />
                  <span>Menganalisis...</span>
                </>
              ) : (
                <>
                  <Bot className="size-3.5 mr-1.5" />
                  <span>Jalankan Analisis Cerdas AI</span>
                </>
              )}
            </Button>
          </div>
        )}

        <Panel
          className="mb-5"
          title="Analisis Rata-rata Nilai Rapor"
          description="Nilai murni seluruh mata pelajaran semester 1-5 (KKM 75)"
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Rata-rata Rapor"
              value={rapor.rataKeseluruhan.toFixed(2)}
              hint={`KKM 75 · ${rapor.diBawahKKM.length} mapel di bawah KKM`}
              tone={rapor.rataKeseluruhan >= 80 ? "success" : rapor.rataKeseluruhan >= 75 ? "default" : "warning"}
            />
            <StatCard
              label="Tren Rapor"
              value={`${rapor.trend > 0 ? "+" : ""}${rapor.trend}`}
              hint={rapor.trendLabel}
              tone={rapor.trendLabel === "Turun" ? "warning" : "success"}
            />
            <StatCard label="Konsistensi" value={`${rapor.konsistensi}%`} hint="stabilitas antar semester" />
            <StatCard
              label="Skor Akademik"
              value={rekap.skor.toFixed(2)}
              hint={showEligible ? `ranking #${rekap.rankSekolah} · ${rekap.eligible}` : "menunggu pengumuman eligible"}
            />
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Rata-rata per semester
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {rapor.perSemester.map((p) => (
                  <div key={p.semester} className="rounded-xl border border-border bg-muted/40 p-2 text-center">
                    <p className="text-[11px] text-muted-foreground">Sem {p.semester}</p>
                    <p className="font-display text-base font-bold">
                      {p.nilai > 0 ? p.nilai.toFixed(2) : "—"}
                    </p>
                    {p.nilai === 0 && (
                      <span className="text-[9.5px] text-muted-foreground/75 block">Belum ada</span>
                    )}
                  </div>
                ))}
              </div>
              <p className="mb-2 mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Mapel perlu perbaikan
              </p>
              {rapor.diBawahKKM.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {rapor.diBawahKKM.map((m) => (
                    <span
                      key={m.mapel}
                      className="rounded-lg bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"
                    >
                      {m.mapel} {m.nilai.toFixed(1)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Semua mapel di atas KKM.</p>
              )}
            </div>
            <ul className="space-y-2.5 text-sm">
              {rapor.catatan.map((c, i) => (
                <li key={i} className="flex gap-2.5">
                  <Brain className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <Panel
          className="mb-5 border-border/80 shadow-xs"
          title="Rekomendasi Pilihan 2 & Prodi Sama di Kampus Lain"
          description={`Pilih tab di bawah untuk melihat strategi Pilihan 2 (${p1Prodi.nama} - ${p1Ptn.singkatan}) atau membandingkan prodi "${prodi.nama}" di PTN lain.`}
        >
          {/* Menu Tab Rekomendasi */}
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-border/60 pb-3">
            <button
              type="button"
              onClick={() => setRekomTab("strategis")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                rekomTab === "strategis"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Compass className="size-3.5" />
              Rekomendasi Pilihan 2 (Alur SNBP)
              <span className="rounded-full bg-black/15 px-1.5 py-0.5 text-[10px]">{terdekat.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setRekomTab("kampus_lain")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                rekomTab === "kampus_lain"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Building2 className="size-3.5" />
              Prodi "{prodi.nama}" di Kampus Lain
              <span className="rounded-full bg-black/15 px-1.5 py-0.5 text-[10px]">{kampusLain.length} PTN</span>
            </button>
          </div>

          {rekomTab === "strategis" ? (
            <>
              {/* Panduan Alur & Regulasi SNBP */}
              <div className="mb-4 rounded-xl border border-primary/20 bg-primary/[0.03] p-3 text-xs leading-relaxed text-muted-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2 mb-2 font-semibold text-foreground">
              <span className="flex items-center gap-1.5 text-xs text-primary">
                <Compass className="size-4 text-primary" /> Alur & Kaidah Strategis Pemilihan SNBP 2026/2027
              </span>
              {p1Ptn.provinsi !== "Jawa Barat" ? (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                  <AlertTriangle className="size-3" /> Pilihan 1 di Luar Jabar ({p1Ptn.provinsi}) → Pilihan 2 WAJIB di Jawa Barat
                </span>
              ) : (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="size-3" /> Pilihan 1 di Jawa Barat ({p1Ptn.singkatan})
                </span>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-3 text-[11px]">
              <div className="flex items-start gap-1.5">
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/20 text-[10px] font-bold text-primary">1</span>
                <span><strong>Pilihan 1 (Utama):</strong> Target impian siswa ({p1Prodi.nama} - {p1Ptn.singkatan} · {p1Hasil.peluang}%).</span>
              </div>
              <div className="flex items-start gap-1.5">
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">2</span>
                <span><strong>Pilihan 2 (Pengaman):</strong> Wajib berpeluang lebih tinggi & bersaing di prodi serumpun yang lebih rasional.</span>
              </div>
              <div className="flex items-start gap-1.5">
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-[10px] font-bold text-blue-700 dark:text-blue-400">3</span>
                <span><strong>Kepatuhan Wilayah, TKA &amp; Mapel Pendukung:</strong> Jika 2 PTN berbeda, salah satu mutlak di Jawa Barat; wajib memiliki nilai TKA lengkap (Permendikdasmen 9/2025) &amp; keselarasan Kepmendikdasmen 102/M/2025.</span>
              </div>
            </div>
          </div>

          {/* Filter Affordability Matcher (UKT & KIP-K) & Akses Jalur Pasca-SNBP */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-muted-foreground">Filter Biaya Kampus:</span>
              {([
                ["semua", "Semua"],
                ["kipk", "Terima KIP-K"],
                ["ukt5", "UKT ≤ Rp 5 jt"],
                ["ukt8", "UKT ≤ Rp 8 jt"],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterBiaya(k)}
                  className={cn(
                    "rounded-md border px-2 py-0.5 font-medium",
                    filterBiaya === k ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Link to="/persiapan-snbt" className="font-semibold text-primary hover:underline">
                Siapkan Strategi 4 Pilihan SNBT →
              </Link>
              <Link to="/jalur-alternatif" className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline">
                Jalur Alternatif &amp; CV →
              </Link>
            </div>
          </div>

          <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {terdekat
              .filter(({ prodi: p, ptn: ptnTarget }) => {
                const fin = resolveFinanceOfProdi(financeMap, p, ptnTarget);
                if (filterBiaya === "kipk") return fin.acceptsKipk;
                if (filterBiaya === "ukt5") return fin.uktMax <= 5_000_000;
                if (filterBiaya === "ukt8") return fin.uktMax <= 8_000_000;
                return true;
              })
              .map(({ prodi: p, ptn: ptnTarget, hasil: h, kemiripan, alasan, adaAlumni, jumlahAlumni, kluster, peranSNBP, selisihPeluang, isJabar }) => {
                const fin = resolveFinanceOfProdi(financeMap, p, ptnTarget);
                return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-xl border border-border/80 bg-card/60 p-3.5 text-sm shadow-2xs transition-all hover:border-primary/50 hover:shadow-xs hover:bg-muted/30"
              >
                <div>
                  {/* Header Kartu: Peran SNBP + Delta vs Pilihan 1 */}
                  <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-border/40">
                    <BadgePeranSNBP peran={peranSNBP} />
                    {selisihPeluang > 0 ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400" title="Peluang lebih aman dibanding Pilihan 1">
                        <TrendingUp className="size-2.5" /> +{selisihPeluang}% Lebih Aman
                      </span>
                    ) : selisihPeluang < 0 ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-600 dark:text-amber-400" title="Peluang lebih ketat dibanding Pilihan 1">
                        <TrendingDown className="size-2.5" /> {selisihPeluang}% Lebih Ketat
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Setara Target
                      </span>
                    )}
                  </div>

                  {/* Nama Prodi & Kampus */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground text-sm leading-tight truncate">{p.nama}</p>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {ptnTarget.singkatan} — {ptnTarget.nama}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-primary text-base leading-tight">{h.peluang}%</p>
                      <KategoriBadge kategori={h.kategori} />
                    </div>
                  </div>

                  {/* Chips Metadata */}
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/50">
                      {kluster}
                    </span>
                    <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      {kemiripan}% Mirip
                    </span>
                    {adaAlumni ? (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium flex items-center gap-1 border ${h.jumlahAlumniSnbp > 0
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                            : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20"
                          }`}
                      >
                        <Award className="size-2.5" /> {jumlahAlumni} Alumni ({h.jumlahAlumniSnbp} SNBP)
                      </span>
                    ) : null}
                    {isJabar ? (
                      <span className="rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400 border border-blue-500/20">
                        Jawa Barat
                      </span>
                    ) : (
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {ptnTarget.provinsi}
                      </span>
                    )}
                    <span
                      className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                      title={fin.skRektorRef ?? fin.dataSource}
                    >
                      {fin.verificationTier === "ikatan_dinas_apbn"
                        ? "Gratis APBN"
                        : `${formatUktRingkas(fin)}${fin.acceptsKipk ? ` · KIP-K Kl.${fin.kipkLivingCluster ?? 2}` : ""}`}
                    </span>
                  </div>

                  {/* Statistik Keketatan, Kuota & Passing Grade */}
                  <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg bg-muted/50 p-2 text-center text-[10.5px]">
                    <div>
                      <span className="text-muted-foreground block text-[9.5px]">Keketatan</span>
                      <strong className="font-semibold text-foreground">{h.rasioKeketatan}:1</strong>
                    </div>
                    <div className="border-x border-border/60">
                      <span className="text-muted-foreground block text-[9.5px]">Daya Tampung</span>
                      <strong className="font-semibold text-foreground">{p.kuotaSnbp} Kursi</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[9.5px]">Target Kalibrasi</span>
                      <strong className="font-semibold text-foreground">{h.passingGradeTarget}</strong>
                    </div>
                  </div>

                  {/* Rationale Alur SNBP */}
                  <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
                    {alasan}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="mt-3.5 flex items-center justify-between border-t border-border/60 pt-2.5 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPilihanKe("2");
                      setPtnId(p.ptnId);
                      setProdiId(p.id);
                      setSimulasi({});
                    }}
                    className="rounded-md bg-primary/10 hover:bg-primary/20 text-primary px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  >
                    Jadikan Pilihan 2
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPtnId(p.ptnId);
                      setProdiId(p.id);
                      setSimulasi({});
                    }}
                    className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline transition-colors"
                  >
                    Simulasi Pilihan Ini →
                  </button>
                </div>
              </div>
              );
            })}
            {!terdekat.length ? (
              <p className="col-span-3 text-sm text-muted-foreground">Belum ada prodi serumpun di PTN lain pada database.</p>
            ) : null}
          </div>
            </>
          ) : (
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 text-xs">
                <span className="text-foreground">
                  Menampilkan <strong>{kampusLain.length} PTN lain</strong> yang membuka prodi{" "}
                  <strong>{prodi.nama}</strong> (di luar <strong>{ptn.singkatan}</strong>).
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Diurutkan berdasarkan kecocokan nama, prioritas Jawa Barat, dan peluang tertinggi
                </span>
              </div>

              <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {kampusLain.map(({ prodi: p, ptn: ptnTarget, hasil: h, samaPersis, selisihPeluang, jumlahAlumni, isJabar }) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between rounded-xl border border-border/80 bg-card/60 p-3.5 text-sm shadow-2xs transition-all hover:border-emerald-500/50 hover:shadow-xs hover:bg-muted/30"
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/40 pb-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                            samaPersis
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          }`}
                        >
                          {samaPersis ? "Prodi Sama Persis" : "Prodi Sejenis"}
                        </span>
                        {selisihPeluang > 0 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                            <TrendingUp className="size-2.5" /> +{selisihPeluang}% Lebih Aman
                          </span>
                        ) : selisihPeluang < 0 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-600 dark:text-amber-400">
                            <TrendingDown className="size-2.5" /> {selisihPeluang}% Lebih Ketat
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            Setara Target
                          </span>
                        )}
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-bold text-foreground leading-snug">{p.nama}</h4>
                          <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                            {ptnTarget.singkatan} — {ptnTarget.nama}
                          </p>
                          <p className="text-[11px] text-muted-foreground/80">
                            {ptnTarget.provinsi} · {ptnTarget.jenis} ({p.akreditasi})
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="text-lg font-extrabold text-primary tabular-nums">{h.peluang}%</span>
                          <div className="mt-0.5">
                            <Pill tone={h.kategori === "Tinggi" ? "success" : h.kategori === "Sedang" ? "warning" : "danger"}>
                              {h.kategori}
                            </Pill>
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {isJabar && (
                          <span className="rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                            Jawa Barat
                          </span>
                        )}
                        {jumlahAlumni > 0 && (
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {jumlahAlumni} Alumni SNBP
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1.5 text-center text-[10.5px]">
                        <div>
                          <div className="text-muted-foreground">Keketatan</div>
                          <div className="font-bold text-foreground">{h.rasioKeketatan}:1</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Daya Tampung</div>
                          <div className="font-bold text-foreground">{p.kuotaSnbp} Kursi</div>
                        </div>
                        <div>
                          <div className="text-muted-foreground">Target Nilai</div>
                          <div className="font-bold text-foreground">{h.passingGradeTarget ?? p.minAlumni}</div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/50 pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPilihanKe("2");
                          setPtnId(p.ptnId);
                          setProdiId(p.id);
                          setSimulasi({});
                        }}
                        className="rounded-lg bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors"
                      >
                        Jadikan Pilihan 2
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPtnId(p.ptnId);
                          setProdiId(p.id);
                          setSimulasi({});
                        }}
                        className="text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:underline transition-colors"
                      >
                        Simulasi Pilihan Ini →
                      </button>
                    </div>
                  </div>
                ))}
                {!kampusLain.length ? (
                  <p className="col-span-3 text-sm text-muted-foreground">
                    Belum ditemukan program studi yang sama persis atau sejenis di PTN lain pada database saat ini.
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </Panel>


        <div className="grid gap-5 xl:grid-cols-3">
          {/* PANEL 1: HASIL PREDIKSI AI (PILIHAN 1 / PILIHAN 2) */}
          <Panel
            title={`Hasil Prediksi AI — ${isP2Active ? "Pilihan 2 (Cadangan / Pengaman)" : "Pilihan 1 (Pilihan Utama)"}`}
            description={`${prodi.nama} (${ptn.singkatan}) · ${ptn.provinsi}`}
            className="xl:col-span-1"
          >
            <div className="relative h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={donut} dataKey="value" innerRadius={70} outerRadius={95} startAngle={90} endAngle={-270} stroke="none">
                    <Cell fill={isP2Active ? "#10b981" : "var(--color-chart-1)"} />
                    <Cell fill="var(--color-muted)" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className={`font-display text-4xl font-bold ${isP2Active ? "text-emerald-600 dark:text-emerald-400" : "text-gradient-brand"}`}>
                  {hasil.peluang}%
                </span>
                <span className="text-[11px] text-muted-foreground">indeks estimasi (non-jaminan)</span>
              </div>
            </div>

            {/* Badge Status */}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
              <KategoriBadge kategori={hasil.kategori} />
              <Pill tone="info">Kelengkapan Data {hasil.confidence}%</Pill>
              {isP2Active ? (
                <Pill
                  tone={
                    hasil.efekUrutan?.status === "Bahaya (Blunder)"
                      ? "danger"
                      : hasil.efekUrutan?.status === "Peringatan"
                        ? "warning"
                        : "success"
                  }
                >
                  Pilihan 2: {hasil.efekUrutan?.status} (Tier {hasil.efekUrutan?.tierPTN})
                </Pill>
              ) : (
                <Pill tone="info">Pilihan 1: Prioritas Utama (100% Kuota)</Pill>
              )}
              {hasil.lintasJurusan === "Linear" ? (
                <Pill tone="success">Linear ({rekap.siswa.jurusan} → {prodi.rumpun})</Pill>
              ) : hasil.lintasJurusan === "IPA ke Soshum" ? (
                <Pill tone="warning">Lintas Jurusan (IPA → Soshum)</Pill>
              ) : (
                <Pill tone="danger">Lintas Jurusan (IPS → Saintek)</Pill>
              )}
              {!showEligible ? (
                <Pill tone="muted">Status Eligible: Belum Diumumkan</Pill>
              ) : rekap.eligible === "Eligible" ? (
                <Pill tone="success">Eligible SNBP (40%)</Pill>
              ) : rekap.eligible === "Cadangan" ? (
                <Pill tone="info">Cadangan Kuota</Pill>
              ) : rekap.eligible.includes("Diskualifikasi") ? (
                <Pill tone="danger">Diskualifikasi SP</Pill>
              ) : (
                <Pill tone="warning">Non-Eligible</Pill>
              )}
              {hasil.alumniAda ? (
                <Pill tone={hasil.jumlahAlumniSnbp > 0 ? "success" : "warning"}>
                  Alumni: {hasil.jumlahAlumni} ({hasil.jumlahAlumniSnbp} SNBP)
                </Pill>
              ) : (
                <Pill tone="muted">Belum Ada Alumni (0 SNBP)</Pill>
              )}
              {Object.keys(simulasi).length ? (
                <Pill tone={hasil.peluang >= hasilAsli.peluang ? "success" : "danger"}>
                  Simulasi {hasil.peluang - hasilAsli.peluang > 0 ? "+" : ""}
                  {(hasil.peluang - hasilAsli.peluang).toFixed(1)} poin
                </Pill>
              ) : null}
            </div>

            {/* Grid 4 Metrik Kunci */}
            <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-xl bg-muted/60 p-2.5">
                <p className="text-[11px] text-muted-foreground">Rasio Keketatan</p>
                <p className="font-display mt-1 text-sm font-bold text-foreground">{hasil.rasioKeketatan} : 1</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-2.5">
                <p className="text-[11px] text-muted-foreground">Nilai Siswa (Pendukung)</p>
                <p className="font-display mt-1 text-sm font-bold text-foreground">{hasil.nilaiPendukung}</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-2.5">
                <p className="text-[11px] text-muted-foreground">Target Kalibrasi (Tier & Rasio)</p>
                <p className="font-display mt-1 text-sm font-bold text-foreground">{hasil.passingGradeTarget ?? prodi.gradeSekarang}</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-2.5">
                <p className="text-[11px] text-muted-foreground">Selisih vs Target</p>
                <p className={`font-display mt-1 text-sm font-bold ${(hasil.selisihGrade ?? 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                  {(hasil.selisihGrade ?? 0) >= 0 ? "+" : ""}{(hasil.selisihGrade ?? 0).toFixed(1)} poin
                </p>
              </div>
            </div>

            {/* Rekomendasi Aksi Guru BK */}
            <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-primary">
                <Sparkles className="size-3.5" /> Rekomendasi Aksi Guru BK
              </div>
              <p className="mt-1 text-foreground/90">{hasil.rekomendasiAksi}</p>
              {isP2Active && hasil.efekUrutan && (
                <p className="mt-2 border-t border-primary/10 pt-1.5 text-[11px] text-muted-foreground">
                  <strong className="text-foreground">Karakteristik Pilihan 2:</strong> {hasil.efekUrutan.catatan}
                </p>
              )}
            </div>
          </Panel>

          {/* PANEL 2: RADAR FAKTOR PENILAIAN AI (DUAL KOMPARASI P1 VS P2) */}
          <Panel
            title="Radar Faktor Penilaian AI"
            description={`Komparasi 8 Dimensi: P1 (${p1Ptn.singkatan}) vs P2 (${p2Ptn.singkatan})`}
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="55%" margin={{ top: 12, right: 35, bottom: 12, left: 35 }} data={radarDualData}>
                  <PolarGrid stroke="var(--color-border)" />
                  <PolarAngleAxis dataKey="label" fontSize={10} tick={{ fill: "currentColor", fontSize: 10 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      fontSize: 12,
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                  <Radar
                    name={`Pilihan 1: ${p1Ptn.singkatan} (${p1Prodi.nama.slice(0, 14)}...)`}
                    dataKey="p1"
                    stroke="#2563eb"
                    fill="#2563eb"
                    fillOpacity={isP2Active ? 0.15 : 0.4}
                    strokeWidth={isP2Active ? 1.5 : 2.5}
                  />
                  <Radar
                    name={`Pilihan 2: ${p2Ptn.singkatan} (${p2Prodi.nama.slice(0, 14)}...)`}
                    dataKey="p2"
                    stroke="#10b981"
                    fill="#10b981"
                    fillOpacity={isP2Active ? 0.4 : 0.15}
                    strokeWidth={isP2Active ? 2.5 : 1.5}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground border-t border-border/50 pt-2">
              <span>Biru: Pilihan 1 ({p1Hasil.peluang}%)</span>
              <span>Hijau: Pilihan 2 ({p2Hasil.peluang}%)</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Indeks Gabungan: {portofolio.peluangKumulatif}%
              </span>
            </div>
          </Panel>

          {/* PANEL 3: HEATMAP NILAI MAPEL PENDUKUNG */}
          <Panel
            title="Heatmap Nilai Mapel Pendukung"
            description={`${prodi.nama} (${ptn.singkatan}) — ${hasil.hasSem5 ? "Semester 1–5 Lengkap" : "Semester 1–4 (S5 Berjalan)"}`}
          >
            <div className="space-y-2.5">
              {prodi.mapelPendukung.map((m) => {
                const punya =
                  mapelOf(rekap.siswa.jurusan).includes(m) ||
                  SEMESTERS.some((sem) => typeof rekap.siswa.nilai[sem]?.[m] === "number");
                return (
                  <div key={m}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-foreground">{m}</span>
                      {!punya ? <span className="text-muted-foreground">tidak diambil</span> : null}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {SEMESTERS.map((s) => {
                        const raw = rekap.siswa.nilai[s]?.[m];
                        const ada = punya && typeof raw === "number" && Number.isFinite(raw);
                        const v = ada ? raw : 0;
                        const t = Math.max(0, Math.min(1, (v - 70) / 25));
                        const isS5Pending = s === 5 && !ada;
                        return (
                          <div
                            key={s}
                            className="rounded-lg py-2 text-center text-[11px] font-semibold transition-all hover:scale-105"
                            style={{
                              background: ada
                                ? `color-mix(in oklch, var(--color-chart-1) ${15 + t * 70}%, var(--color-card))`
                                : "var(--color-muted)",
                              color: ada && t > 0.55 ? "var(--color-primary-foreground)" : undefined,
                            }}
                            title={
                              isS5Pending
                                ? "Semester 5: Masih berlangsung / belum diinput oleh kurikulum sekolah"
                                : `Semester ${s}: ${ada ? formatNilaiRapor(v) : "Tidak ada nilai"}`
                            }
                          >
                            <span className="block text-[8.5px] font-normal opacity-70">
                              S{s}{isS5Pending ? "*" : ""}
                            </span>
                            {ada ? (
                              formatNilaiRapor(v)
                            ) : isS5Pending ? (
                              <span className="text-[9.5px] font-normal text-muted-foreground">Proses</span>
                            ) : (
                              "-"
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 rounded-lg bg-muted/40 p-2 text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-1.5">
              <span>Rata-rata Pendukung: <strong className="text-foreground">{hasil.nilaiPendukung}</strong></span>
              <span>Target Kalibrasi: <strong className="text-foreground">{hasil.passingGradeTarget ?? prodi.minAlumni}</strong></span>
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground text-center">
              {hasil.hasSem5
                ? "*Semester 1–5 sudah lengkap; tetap pantau validasi TKA & ketetapan Indeks Sekolah PTN."
                : "*Semester 5 belum masuk (masih S1–S4) dan/atau TKA belum lengkap. Hasil ini estimasi awal, bukan jaminan lolos."}
            </p>
          </Panel>
        </div>

        {/* ============================================================== */}
        {/* PANEL SINERGI PORTOFOLIO & AUDIT KOMPARASI SNBP (P1 + P2)     */}
        {/* ============================================================== */}
        <Panel
          className="mt-5 border-emerald-500/30 bg-gradient-to-br from-card via-card to-emerald-500/[0.02] shadow-sm"
          headerIcon={<Scale className="size-4 text-emerald-600" />}
          title="Evaluasi Sinergi Portofolio & Audit Regulasi SNBP (Pilihan 1 + Pilihan 2)"
          description="Analisis matematis indeks gabungan berkorelasi, verifikasi kepatuhan wilayah Jawa Barat, dan audit hierarki keketatan jurusan."
        >
          {/* 3 Top Stat Cards */}
          <div className="grid gap-3 sm:grid-cols-3 mb-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <div className="flex items-center justify-between text-xs text-emerald-900 dark:text-emerald-200">
                <span className="font-semibold">Estimasi Indeks Gabungan (Non-Jaminan)</span>
                <ShieldCheck className="size-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-3xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {portofolio.peluangKumulatif}%
                </span>
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  {portofolio.kategoriKumulatif}
                </span>
              </div>
              <p className="mt-1 text-[10.5px] leading-snug text-emerald-800/85 dark:text-emerald-300/85">
                Model korelasi (ρ≈0,65): P_maks + 0,35×(1−P_maks)×P_min · Kap konservatif ≤{p1Hasil.hasSem5 ? "82%" : "76%"}
              </p>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${portofolio.kepatuhanWilayah.lolos
                  ? "border-blue-500/30 bg-blue-500/10 text-blue-950 dark:text-blue-200"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-950 dark:text-rose-200"
                }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Kepatuhan Wilayah Jabar</span>
                {portofolio.kepatuhanWilayah.lolos ? (
                  <CheckCircle2 className="size-4 text-blue-600" />
                ) : (
                  <AlertTriangle className="size-4 text-rose-600" />
                )}
              </div>
              <div className="mt-2 font-bold text-base">
                {portofolio.kepatuhanWilayah.status}
              </div>
              <p className="mt-1 text-[11px] opacity-85 leading-tight">
                {portofolio.kepatuhanWilayah.catatan}
              </p>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${portofolio.hierarkiPilihan.valid
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200"
                }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Audit Hierarki Pilihan</span>
                {portofolio.hierarkiPilihan.valid ? (
                  <ShieldCheck className="size-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="size-4 text-amber-600" />
                )}
              </div>
              <div className="mt-2 font-bold text-base">
                {portofolio.hierarkiPilihan.status}
              </div>
              <p className="mt-1 text-[11px] opacity-85 leading-tight">
                {portofolio.hierarkiPilihan.catatan}
              </p>
            </div>
          </div>

          {/* Tabel Komparasi Head-to-Head */}
          <div className="overflow-x-auto rounded-xl border border-border/80">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-muted-foreground font-semibold">
                  <th className="py-2.5 px-3">Parameter Analisis</th>
                  <th className="py-2.5 px-3 bg-primary/5 text-primary">
                    Pilihan 1 (Pilihan Utama)
                  </th>
                  <th className="py-2.5 px-3 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400">
                    Pilihan 2 (Pilihan Pengaman)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Perguruan Tinggi (PTN)</td>
                  <td className="py-2 px-3 font-semibold text-foreground bg-primary/[0.02]">
                    {p1Ptn.nama} ({p1Ptn.singkatan}) · {p1Ptn.provinsi}
                  </td>
                  <td className="py-2 px-3 font-semibold text-foreground bg-emerald-500/[0.02]">
                    {p2Ptn.nama} ({p2Ptn.singkatan}) · {p2Ptn.provinsi}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Klasifikasi Tier & Daya Serap</td>
                  <td className="py-2 px-3 bg-primary/[0.02]">
                    <span className="font-medium">Tier {p1Hasil.efekUrutan?.tierPTN}</span> · Dievaluasi Pertama (100% Kuota)
                  </td>
                  <td className="py-2 px-3 bg-emerald-500/[0.02]">
                    <span className={`font-semibold ${p2Hasil.efekUrutan?.status === "Bahaya (Blunder)" ? "text-rose-600" : p2Hasil.efekUrutan?.status === "Peringatan" ? "text-amber-600" : "text-emerald-600"}`}>
                      Tier {p2Hasil.efekUrutan?.tierPTN} ({p2Hasil.efekUrutan?.status})
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Program Studi & Rumpun</td>
                  <td className="py-2 px-3 font-bold text-foreground bg-primary/[0.02]">
                    {p1Prodi.nama} ({p1Prodi.rumpun})
                  </td>
                  <td className="py-2 px-3 font-bold text-foreground bg-emerald-500/[0.02]">
                    {p2Prodi.nama} ({p2Prodi.rumpun})
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Peminat & Daya Tampung SNBP</td>
                  <td className="py-2 px-3 bg-primary/[0.02]">
                    {p1Prodi.peminatSekarang.toLocaleString()} peminat / {p1Prodi.kuotaSnbp} kursi
                  </td>
                  <td className="py-2 px-3 bg-emerald-500/[0.02]">
                    {p2Prodi.peminatSekarang.toLocaleString()} peminat / {p2Prodi.kuotaSnbp} kursi
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Rasio Keketatan Seleksi</td>
                  <td className="py-2 px-3 font-semibold text-foreground bg-primary/[0.02]">
                    {p1Hasil.rasioKeketatan} : 1
                  </td>
                  <td className="py-2 px-3 font-semibold text-foreground bg-emerald-500/[0.02]">
                    {p2Hasil.rasioKeketatan} : 1
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Passing Grade Target vs Siswa</td>
                  <td className="py-2 px-3 bg-primary/[0.02]">
                    Target: {p1Hasil.passingGradeTarget} · Siswa: {p1Hasil.nilaiPendukung} (Selisih: {(p1Hasil.selisihGrade ?? 0) >= 0 ? "+" : ""}{(p1Hasil.selisihGrade ?? 0).toFixed(1)})
                  </td>
                  <td className="py-2 px-3 bg-emerald-500/[0.02]">
                    Target: {p2Hasil.passingGradeTarget} · Siswa: {p2Hasil.nilaiPendukung} (Selisih: {(p2Hasil.selisihGrade ?? 0) >= 0 ? "+" : ""}{(p2Hasil.selisihGrade ?? 0).toFixed(1)})
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Estimasi Indeks Peluang SNBP</td>
                  <td className="py-2 px-3 bg-primary/[0.02]">
                    <span className="font-extrabold text-base text-primary">{p1Hasil.peluang}%</span> ({p1Hasil.kategori})
                  </td>
                  <td className="py-2 px-3 bg-emerald-500/[0.02]">
                    <span className="font-extrabold text-base text-emerald-600 dark:text-emerald-400">{p2Hasil.peluang}%</span> ({p2Hasil.kategori})
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium text-muted-foreground">Rekam Jejak Alumni SMA NU</td>
                  <td className="py-2 px-3 bg-primary/[0.02]">
                    {p1Hasil.alumniAda ? `${p1Hasil.jumlahAlumni} Alumni (${p1Hasil.jumlahAlumniSnbp} SNBP)` : "Belum ada alumni (0 SNBP)"}
                  </td>
                  <td className="py-2 px-3 bg-emerald-500/[0.02]">
                    {p2Hasil.alumniAda ? `${p2Hasil.jumlahAlumni} Alumni (${p2Hasil.jumlahAlumniSnbp} SNBP)` : "Belum ada alumni (0 SNBP)"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Saran Strategis Portofolio untuk Konselor BK */}
          <div className="mt-4 rounded-xl border border-border/80 bg-background/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground mb-2">
              <Compass className="size-4 text-primary" />
              <span>Rekomendasi Konseling Guru BK untuk Kombinasi P1 & P2:</span>
            </div>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              {portofolio.saranBK.map((s, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="size-1.5 rounded-full bg-emerald-600 mt-1.5 shrink-0" />
                  <span className="leading-relaxed text-foreground/90">{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <Panel
            title="Simulasi Nilai"
            description="Ubah nilai mapel pendukung, AI menghitung ulang peluang secara langsung"
            actions={
              <Button variant="ghost" size="sm" onClick={() => setSimulasi({})}>
                <RotateCcw className="size-4" /> Reset
              </Button>
            }
          >
            <div className="space-y-4">
              {mapelSimulasi.map((m) => {
                const asli = rekap.siswa.nilai[SEMESTER_TERAKHIR]?.[m] ?? 0;
                const nilai = simulasi[m] ?? asli;
                return (
                  <div key={m}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-medium">{m}</span>
                      <span>
                        <span className="text-muted-foreground">{asli.toFixed(1)} → </span>
                        <strong className="text-primary">{nilai.toFixed(1)}</strong>
                      </span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={100}
                      step={0.5}
                      value={nilai}
                      onChange={(e) => setSimulasi((prev) => ({ ...prev, [m]: Number(e.target.value) }))}
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>
                );
              })}
              {!mapelSimulasi.length ? (
                <p className="text-sm text-muted-foreground">
                  Mata pelajaran pendukung prodi ini tidak tersedia pada jurusan siswa.
                </p>
              ) : null}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <StatCard label="Peluang Awal" value={`${hasilAsli.peluang}%`} hint={hasilAsli.kategori} />
              <StatCard
                label="Peluang Simulasi"
                value={`${hasil.peluang}%`}
                hint={hasil.kategori}
                tone={hasil.peluang >= hasilAsli.peluang ? "success" : "warning"}
              />
            </div>
          </Panel>

          <div className="space-y-5">
            <Panel title="Analisis AI">
              <ul className="space-y-2.5 text-sm">
                {hasil.narasi.map((n, i) => (
                  <li key={i} className="flex gap-2.5">
                    <Brain className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel
              title="Dasar Regulasi & Kebutuhan Kampus"
              description="Ketentuan SNPMB/SNBP yang dipakai sebagai dasar perhitungan"
            >
              <ul className="space-y-2.5 text-sm">
                {hasil.regulasi.map((r, i) => (
                  <li key={i} className="flex gap-2.5">
                    <ScrollText className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span className="text-muted-foreground">{r}</span>
                  </li>
                ))}
              </ul>
            </Panel>


            <Panel title="Rekomendasi Alternatif Pilihan 2 & Strategi">
              <ul className="space-y-2.5">
                {alternatif.map(({ prodi: p, ptn: ptnTarget, hasil: h, alasan, tag, adaAlumni, jumlahAlumni }) => (
                  <li
                    key={p.id}
                    className="rounded-xl border border-border bg-muted/40 p-3 text-sm transition-all hover:border-primary/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-foreground">{p.nama}</p>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${tag === "Opsi Aman (Safety)"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : tag === "Sesuai Regulasi Jabar"
                                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                  : tag === "Rekomendasi Alumni"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                    : "bg-muted text-muted-foreground"
                              }`}
                          >
                            {tag}
                          </span>
                          {adaAlumni ? (
                            <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                              <Award className="size-2.5" /> {jumlahAlumni} Alumni
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {ptnTarget.nama} ({ptnTarget.singkatan}) · {ptnTarget.provinsi}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-bold text-primary">{h.peluang}%</p>
                        <KategoriBadge kategori={h.kategori} />
                      </div>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">{alasan}</p>
                    <div className="mt-2.5 flex items-center justify-between border-t border-border/50 pt-2 text-[11px]">
                      <span className="text-muted-foreground">
                        Kuota: <strong>{p.kuotaSnbp}</strong> · Keketatan: <strong>{h.rasioKeketatan}:1</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPtnId(p.ptnId);
                          setProdiId(p.id);
                          setSimulasi({});
                        }}
                        className="font-semibold text-primary hover:underline"
                      >
                        Analisis Prodi Ini →
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <ul className="mt-4 space-y-2 text-sm">
                {strategiAlternatif(hasil, rekap).map((s, i) => (
                  <li key={i} className="flex gap-2.5">
                    <Sparkles className="mt-0.5 size-4 shrink-0 text-success" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </Panel>

          </div>
        </div>
      </div>

      {/* MODAL DIALOG SURAT PERNYATAAN & PAKTA INTEGRITAS KOMITMEN SNBP */}
      {showSuratKomitmenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in overflow-y-auto print:hidden">
          <div className="relative my-auto flex max-h-[94vh] w-full max-w-4xl flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border/70 p-4 sm:p-5 shrink-0 bg-card">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <ScrollText className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-foreground leading-tight">
                    Surat Pernyataan & Pakta Integritas SNBP {profil.tahunPelajaran}
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Komitmen resmi siswa dan orang tua/wali untuk mengambil dan mendaftar ulang jika lolos SNBP
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSuratKomitmenModal(false)}
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted transition-colors"
                title="Tutup Modal"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Modal Body / Document Preview */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-muted/20">
              <SuratKomitmenCetak
                siswa={rekap.siswa}
                rekap={rekap}
                p1Ptn={p1Ptn}
                p1Prodi={p1Prodi}
                p2Ptn={p2Ptn}
                p2Prodi={p2Prodi}
                profil={profil}
                onPrint={handleCetakKomitmen}
              />
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-border/70 bg-muted/40 p-3.5 px-5 shrink-0">
              <span className="text-[11px] text-muted-foreground hidden sm:inline">
                *Cetak dokumen pada kertas A4 dan bubuhi meterai Rp10.000 pada kolom tanda tangan orang tua.
              </span>
              <div className="flex items-center gap-2.5 ml-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowSuratKomitmenModal(false)}
                  className="font-medium shadow-2xs text-xs"
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCetakKomitmen}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs px-4 text-xs"
                >
                  <Printer className="size-3.5 mr-1.5" />
                  Cetak Surat Pernyataan (A4 / PDF)
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

