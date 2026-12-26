import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  GraduationCap,
  Info,
  Loader2,
  Plus,
  Printer,
  Repeat2,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import {
  GURU_BK,
  NAMA_SEKOLAH,
  PRODI_LIST,
  PTN_LIST,
  SISWA,
  TAHUN_PELAJARAN,
  getSiswaVersion,
  ptnById,
  subscribeSiswa,
  useProfilSekolah,
  type JurusanPTN,
} from "@/lib/data";
import { getRekap } from "@/lib/analysis";
import {
  SUBTES,
  analisisTO,
  getTO,
  getTOVersion,
  hapusTO,
  loadTO,
  peringkatFrekuensiTO,
  rekomendasiTargetAman,
  skorTotal,
  subscribeTO,
  tambahTO,
} from "@/lib/tryout";
import {
  defaultFinanceOfProdi,
  formatRupiahJuta,
} from "@/lib/ptn-finance";
import {
  getPilihanTargetSiswa,
  savePilihanTargetSiswa,
  subscribeTargetPilihan,
} from "@/lib/adapter-v1";
import {
  dengarHasilSiswa,
  dengarKodeProdi,
  getCachedProdiOverrides,
  type KodeProdiOverride,
  type RiasecHasilDoc,
} from "@/lib/riasec-firestore";
import { kategoriKongruensi, skorKongruensi } from "@/lib/riasec";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import { dengarSemuaProdiFinance } from "@/lib/v3-store";
import type { PtnProdiFinance } from "@/types/v3";
import { printReport } from "@/lib/export";
import { mintaAnalisisTryOutAI, type AnalisisTryOutResult } from "@/lib/gemini";

export const Route = createFileRoute("/tryout")({
  head: () => ({
    meta: [
      { title: "Analisis Try Out & Target PTN — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Analisis skor try out UTBK siswa: tren, proyeksi skor, estimasi nilai ambang prodi PTN, status kelolosan SNBT, dan rencana aksi berbasis teori penskoran IRT.",
      },
      { property: "og:title", content: "Analisis Try Out & Target PTN" },
      {
        property: "og:description",
        content:
          "Ukur kesiapan siswa menuju kampus dan jurusan impian lewat riwayat try out dan estimasi passing grade.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HalamanTryOut,
});

const provinsiList = [
  "Semua",
  "Jawa Barat",
  "DKI Jakarta",
  "Jawa Tengah",
  "DI Yogyakarta",
  "Jawa Timur",
  "Banten",
  "Luar Jawa",
];

function OptSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function HalamanTryOut() {
  const { session } = useAuth();
  const isSiswa = session?.role === "siswa";
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);

  const [siswaId, setSiswaId] = useState(
    () => (session?.role === "siswa" && session.siswaId ? session.siswaId : (SISWA[0]?.id ?? "")),
  );
  const [ver, setVer] = useState(() => getTOVersion() + getSiswaVersion());
  const [siap, setSiap] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [riasecDocs, setRiasecDocs] = useState<RiasecHasilDoc[]>([]);
  const [kodeOverrides, setKodeOverrides] = useState<Map<string, KodeProdiOverride>>(() => getCachedProdiOverrides());
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [syncTargetMsg, setSyncTargetMsg] = useState("");

  useEffect(() => {
    if (session?.role === "siswa" && session.siswaId) {
      setSiswaId(session.siswaId);
    }
  }, [session]);

  // Filter Kampus & Prodi
  const [filterJenis, setFilterJenis] = useState("Semua");
  const [filterProvinsi, setFilterProvinsi] = useState("Semua");

  const ptnFiltered = useMemo(() => {
    void ver;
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
  }, [filterJenis, filterProvinsi, ver]);

  const [ptnId, setPtnId] = useState(PTN_LIST[0]?.id ?? "undip");
  const ptn = useMemo(() => {
    const found = ptnFiltered.find((p) => p.id === ptnId);
    return found ?? ptnFiltered[0] ?? PTN_LIST[0];
  }, [ptnId, ptnFiltered]);

  const prodiOptions = useMemo(() => {
    void ver;
    const list = PRODI_LIST.filter((p) => p.ptnId === ptn.id);
    return list.length ? list : PRODI_LIST.slice(0, 1);
  }, [ptn.id, ver]);

  const [prodiId, setProdiId] = useState("");
  const prodi = useMemo(() => {
    const found = prodiOptions.find((p) => p.id === prodiId);
    return found ?? prodiOptions[0] ?? PRODI_LIST[0];
  }, [prodiOptions, prodiId]);

  // Sinkronkan target PTN/Prodi dengan Pilihan 1 tersimpan di AI Prediksi & Pemantauan
  useEffect(() => {
    const syncFromPrediksi = () => {
      const saved = getPilihanTargetSiswa(siswaId);
      if (saved?.p1PtnId && PTN_LIST.some((p) => p.id === saved.p1PtnId)) {
        setPtnId(saved.p1PtnId);
        if (saved.p1ProdiId) setProdiId(saved.p1ProdiId);
      }
    };
    syncFromPrediksi();
    return subscribeTargetPilihan(syncFromPrediksi);
  }, [siswaId]);

  // Validasi prodiId agar selalu mengikuti kampus yang aktif dipilih
  useEffect(() => {
    if (prodiOptions.length && !prodiOptions.some((p) => p.id === prodiId)) {
      setProdiId(prodiOptions[0].id);
    }
  }, [prodiOptions, prodiId]);

  useEffect(() => {
    loadTO();
    setSiap(true);
    const bump = () => setVer(getTOVersion() + getSiswaVersion());
    const unsubTO = subscribeTO(bump);
    const unsubSiswa = subscribeSiswa(bump);
    const unsubKode = dengarKodeProdi((m) => setKodeOverrides(new Map(m)));
    const unsubFin = dengarSemuaProdiFinance(setFinanceMap);
    return () => {
      unsubTO();
      unsubSiswa();
      unsubKode();
      unsubFin();
    };
  }, []);

  useEffect(() => {
    if (!siswaId) return;
    return dengarHasilSiswa(siswaId, setRiasecDocs);
  }, [siswaId]);

  const siswa = SISWA.find((s) => s.id === siswaId) ?? SISWA[0];
  const kodeRiasecSiswa = riasecDocs.filter((h) => !h.flagTesUlang).at(-1)?.kode ?? null;
  const kodeProdiAktif = kodeOverrides.get(prodi.id)?.kodeRiasec ?? tebakKodeProdi(prodi.nama);
  const kongProdi =
    kodeRiasecSiswa && kodeProdiAktif ? kategoriKongruensi(skorKongruensi(kodeRiasecSiswa, kodeProdiAktif)) : null;
  const finProdi = financeMap.get(prodi.id) ?? defaultFinanceOfProdi(prodi, ptn, kodeProdiAktif ?? "");
  const rekapSiswa = useMemo(() => {
    const all = ver >= 0 ? getRekap() : [];
    return all.find((r) => r.siswa.id === siswaId) ?? all[0];
  }, [siswaId, ver]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const riwayat = useMemo(() => (siap ? getTO(siswaId) : []), [siswaId, ver, siap]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const a = useMemo(() => analisisTO(siswaId, prodi), [siswaId, prodi, ver, siap]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sering = useMemo(() => (siap ? peringkatFrekuensiTO(8) : []), [ver, siap]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rekomendasiCadangan = useMemo(() => rekomendasiTargetAman(siswaId, prodi, 4), [siswaId, prodi, ver, siap]);

  const [aiResult, setAiResult] = useState<AnalisisTryOutResult | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  useEffect(() => {
    setAiResult(null);
  }, [siswaId, prodi.id]);

  const handleJalankanAi = () => {
    setLoadingAi(true);
    setTimeout(() => {
      const res = mintaAnalisisTryOutAI({
        siswaNama: siswa.nama,
        prodiNama: prodi.nama,
        prodiRumpun: prodi.rumpun,
        ptnSingkatan: ptn.singkatan,
        ambang: a.ambang,
        proyeksi: a.rekap.proyeksi,
        gap: a.gap,
        status: a.status,
        estimasiBulan: a.estimasiBulan,
        rataTO: a.rekap.rata,
        terbaikTO: a.rekap.terbaik,
      });
      setAiResult(res);
      setLoadingAi(false);
    }, 300);
  };

  const isLintasJurusan =
    (siswa.jurusan === "IPS" && prodi.rumpun === "Saintek") ||
    (siswa.jurusan === "IPA" && prodi.rumpun === "Soshum");

  const chartData = riwayat.map((t) => ({
    nama: t.nama,
    Skor: skorTotal(t),
  }));

  const pilihTargetCadangan = (targetProdi: JurusanPTN) => {
    const targetPtn = ptnById(targetProdi.ptnId);
    if (targetPtn) {
      if (filterJenis !== "Semua" && targetPtn.jenis !== filterJenis) {
        setFilterJenis("Semua");
      }
      if (filterProvinsi !== "Semua" && targetPtn.provinsi !== filterProvinsi) {
        setFilterProvinsi("Semua");
      }
      setPtnId(targetPtn.id);
      setProdiId(targetProdi.id);
    }
  };

  return (
    <AppShell>
      {/* ============================================================== */}
      {/* 1. LEMBAR HASIL CETAK RESMI (MUNCUL SAAT PRINT ATAU PREVIEW) */}
      {/* ============================================================== */}
      <div className={showPreview ? "mb-8 block" : "hidden print:block"}>
        <LembarCetakAnalisis
          siswa={siswa}
          rekapSiswa={rekapSiswa}
          prodi={prodi}
          ptn={ptn}
          a={a}
          riwayat={riwayat}
          rekomendasiCadangan={rekomendasiCadangan}
          onClose={showPreview ? () => setShowPreview(false) : undefined}
        />
      </div>

      {/* ============================================================== */}
      {/* 2. DASHBOARD WEB INTERAKTIF (DISEMBUNYIKAN KETIKA DICETAK)     */}
      {/* ============================================================== */}
      <div className="print:hidden">
        <PageHeader
          title="Analisis Try Out & Target Kampus"
          description="Simulasi skor UTBK dan pemetaan menuju ambang prodi pilihan."
          badge="Simulasi UTBK"
          actionsPlacement="below"
          actions={
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleJalankanAi}
                  disabled={loadingAi}
                  className="border-emerald-600/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/15"
                >
                  {loadingAi ? (
                    <>
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                      <span>Menganalisis...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-1.5 size-3.5" />
                      <span>Analisis Cerdas AI UTBK</span>
                    </>
                  )}
                </Button>
                <Button
                  variant={showPreview ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setShowPreview((p) => !p)}
                  title="Tampilkan lembar dokumen resmi yang akan dicetak"
                >
                  <FileText className="mr-1.5 size-3.5" />
                  {showPreview ? "Tutup Preview Cetak" : "Preview Format Cetak"}
                </Button>
                <Button variant="default" size="sm" onClick={printReport}>
                  <Printer className="mr-1.5 size-3.5" /> Cetak Lembar Analisis
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/prediksi" search={{ siswa: siswa.id }}>Prediksi SNBP Siswa Ini →</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link to="/persiapan-snbt">Strategi 4 Pilihan SNBT →</Link>
                </Button>
              </div>
            </div>
          }
        />

        {/* Selector Panel Terstruktur (Siswa -> PTN Berfilter -> Prodi Khusus Kampus) */}
        <Panel compact className="mb-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
            <div className="flex items-center gap-2">
              <Target className="size-4 text-primary" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Pengaturan Target Try Out & UTBK-SNBT
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Filter Kampus:</span>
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
                  }
                }}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
              >
                <option value="Semua">Semua Jenis ({PTN_LIST.length})</option>
                <option value="Universitas">Universitas & Institut</option>
                <option value="Politeknik">Politeknik Negeri</option>
                <option value="PTKIN">PTKIN / UIN</option>
                <option value="Kedinasan">Sekolah Kedinasan</option>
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
                  }
                }}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
              >
                {provinsiList.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr === "Semua" ? "Semua Wilayah" : pr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            {isSiswa ? (
              <div>
                <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  1. Peserta Didik (Akun Anda)
                </span>
                <div className="flex h-10 items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  {siswa.nama} ({siswa.kelas} · NIS {siswa.nis})
                </div>
              </div>
            ) : (
              <OptSelect
                label="1. Pilih Siswa"
                value={siswaId}
                onChange={(v) => setSiswaId(v)}
                options={SISWA.map((s) => ({
                  value: s.id,
                  label: `${s.nama} (${s.kelas} · ${s.jurusan})`,
                }))}
              />
            )}
            <OptSelect
              label={`2. Perguruan Tinggi (${ptnFiltered.length} Kampus)`}
              value={ptn.id}
              onChange={(v) => {
                setPtnId(v);
                const prodisBaru = PRODI_LIST.filter((p) => p.ptnId === v);
                if (prodisBaru.length) {
                  setProdiId(prodisBaru[0].id);
                }
              }}
              options={ptnFiltered.map((p) => ({
                value: p.id,
                label: `${p.nama} (${p.singkatan}) — ${p.provinsi}`,
              }))}
            />
            <OptSelect
              label={`3. Program Studi (${prodiOptions.length} Pilihan di ${ptn.singkatan})`}
              value={prodi.id}
              onChange={(v) => setProdiId(v)}
              options={prodiOptions.map((p) => ({
                value: p.id,
                label: `${p.nama} (${p.rumpun} · ${(p.peminat / p.diterima).toFixed(1)}:1)`,
              }))}
            />
          </div>

          {/* Informasi Detail Ringkas */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-muted-foreground">
                Siswa: <strong className="text-foreground">{siswa.nama}</strong> · {siswa.kelas}
              </span>
              <span className="text-muted-foreground">
                Ranking Sekolah: <strong className="text-primary">{showEligible ? `#${rekapSiswa.rankSekolah}` : "Belum Diumumkan"}</strong>
              </span>
              <span className="text-muted-foreground">
                Jurusan: <strong className="text-foreground">{siswa.jurusan}</strong>
              </span>
              <Pill tone={showEligible && rekapSiswa.eligible === "Eligible" ? "success" : "muted"}>
                {showEligible
                  ? rekapSiswa.eligible === "Eligible"
                    ? "Eligible SNBP"
                    : "Jalur SNBT/Mandiri"
                  : "Status Eligible: Belum Diumumkan"}
              </Pill>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="info">Akreditasi: {ptn.akreditasi}</Pill>
              <Pill tone="muted">UKT ≤ {formatRupiahJuta(finProdi.uktMax)}</Pill>
              {finProdi.acceptsKipk && <Pill tone="success">KIP-K</Pill>}
              {kongProdi && <Pill tone={kongProdi === "Tinggi" ? "success" : "warning"}>Minat: {kongProdi}</Pill>}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  savePilihanTargetSiswa(siswa.id, { p1PtnId: ptn.id, p1ProdiId: prodi.id });
                  setSyncTargetMsg(`Target ${ptn.singkatan} · ${prodi.nama} disinkronkan ke Prediksi & Pemantauan.`);
                  setTimeout(() => setSyncTargetMsg(""), 3000);
                }}
                className="h-8 border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 text-xs font-semibold"
              >
                Jadikan Pilihan 1 SNBP
              </Button>
            </div>
          </div>
          {syncTargetMsg && (
            <p className="mt-2 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {syncTargetMsg}
            </p>
          )}

          {/* Banner Khusus Kedinasan */}
          {ptn.jenis === "Kedinasan" && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-blue-500/30 bg-blue-500/10 p-2.5 text-xs text-blue-900 dark:text-blue-200">
              <Info className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <div>
                <strong>Informasi Seleksi Sekolah Kedinasan (SPMB DIKDIN — BKN):</strong> Kampus <strong>{ptn.nama} ({ptn.singkatan})</strong> menyelenggarakan seleksi nasional ikatan dinas via portal BKN dengan ujian <strong>SKD CAT (TWK, TIU, TKP)</strong>. Proyeksi nilai try out UTBK di halaman ini (khususnya subtes Penalaran Umum, Pengetahuan Kuantitatif, dan Penalaran Matematika) berfungsi sebagai tolok ukur penguasaan logika dan Tes Intelegensi Umum (TIU).
              </div>
            </div>
          )}

          {/* Banner Lintas Jurusan */}
          {isLintasJurusan && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                <strong>Peringatan Lintas Rumpun ({siswa.jurusan} → {prodi.rumpun}):</strong> Siswa berasal dari peminatan {siswa.jurusan} memilih prodi rumpun {prodi.rumpun} ({prodi.nama}). Di jalur UTBK-SNBT Merdeka Belajar, siswa bebas memilih prodi, namun subtes <strong>Penalaran Matematika</strong> dan <strong>Pengetahuan Kuantitatif</strong> menuntut penguasaan konsep dasar yang kuat.
              </span>
            </div>
          )}
        </Panel>

        {/* PANEL HASIL EVALUASI CERDAS AI UTBK-SNBT */}
        {aiResult ? (
          <Panel
            className="mb-5 border-emerald-500/40 bg-gradient-to-br from-emerald-500/5 via-card to-teal-500/5"
            title="Evaluasi Cerdas AI — Proyeksi & Strategi UTBK-SNBT"
            description={`Dianalisis menggunakan ${aiResult.model} pada pukul ${aiResult.waktuAnalisis} WIB berdasarkan teori penskoran IRT resmi.`}
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={handleJalankanAi}
                disabled={loadingAi}
                className="h-7 text-xs border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
              >
                <Repeat2 className="size-3 mr-1" /> Analisis Ulang AI
              </Button>
            }
          >
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-1 flex items-center gap-1.5">
                  <Sparkles className="size-3.5" /> Ringkasan Kesiapan Menuju Ambang Prodi
                </p>
                <p className="text-xs sm:text-sm font-medium leading-relaxed text-foreground">
                  {aiResult.ringkasanKesiapan}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border/80 bg-card/60 p-3">
                  <p className="text-xs font-bold text-foreground mb-1">
                    🎯 Diagnostik 7 Subtes UTBK
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {aiResult.diagnostikSubtes}
                  </p>
                </div>
                <div className="rounded-xl border border-border/80 bg-card/60 p-3">
                  <p className="text-xs font-bold text-foreground mb-1">
                    📈 Rencana Aksi & Latihan Soal
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {aiResult.rekomendasiBelajar}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border/80 bg-card/60 p-3">
                  <p className="text-xs font-bold text-foreground mb-1">
                    🛡️ Strategi Cadangan Pilihan 2 SNBT
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {aiResult.strategiPilihan2}
                  </p>
                </div>
                <div className="rounded-xl border border-border/80 bg-card/60 p-3">
                  <p className="text-xs font-bold text-foreground mb-1">
                    💬 Catatan Bimbingan Konseling (BK)
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {aiResult.tipsKonselingBK}
                  </p>
                </div>
              </div>
            </div>
          </Panel>
        ) : (
          <div className="mb-5 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/5 via-card to-teal-500/5 p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                <Sparkles className="size-5" />
              </span>
              <div>
                <p className="text-xs sm:text-sm font-bold text-foreground">
                  Evaluasi Cerdas AI UTBK-SNBT (Analisis Kesiapan Nilai Ambang IRT)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Uji proyeksi skor terhadap passing grade prodi {prodi.nama} ({a.ambang} poin), diagnosis subtes prioritas, dan rekomendasi target mingguan.
                </p>
              </div>
            </div>
            <Button
              onClick={handleJalankanAi}
              disabled={loadingAi}
              size="sm"
              className="w-full sm:w-auto bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-medium shadow-xs shrink-0"
            >
              {loadingAi ? (
                <>
                  <Loader2 className="size-3.5 animate-spin mr-1.5" />
                  <span>Menganalisis...</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5 mr-1.5 text-emerald-200" />
                  <span>Jalankan Analisis AI UTBK</span>
                </>
              )}
            </Button>
          </div>
        )}

        {/* 4 Kartu Ringkasan Indikator */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Frekuensi Try Out"
            value={`${a.rekap.jumlah}×`}
            hint={a.rekap.frekuensiLabel}
            icon={<Repeat2 className="size-4" />}
            tone="info"
          />
          <StatCard
            label="Skor TO Terakhir"
            value={a.rekap.jumlah ? a.rekap.terakhir : "—"}
            hint={a.rekap.jumlah ? `Rata-rata ${a.rekap.rata} · terbaik ${a.rekap.terbaik}` : "Belum ada nilai try out"}
            icon={<Activity className="size-4" />}
          />
          <StatCard
            label="Tren & Proyeksi UTBK"
            value={a.rekap.jumlah ? `${a.rekap.slope > 0 ? "+" : ""}${a.rekap.slope}` : "—"}
            hint={a.rekap.jumlah ? `Konsistensi ${a.rekap.konsistensi}% · proyeksi UTBK ${a.rekap.proyeksi}` : "Memerlukan minimal 1 data TO"}
            icon={<TrendingUp className="size-4" />}
            tone={a.rekap.slope >= 0 ? "success" : "warning"}
          />
          <StatCard
            label="Estimasi Ambang Prodi"
            value={a.ambang}
            hint={`${prodi.nama} ${ptn?.singkatan} · keketatan ${a.rasio}:1`}
            icon={<Target className="size-4" />}
            tone="warning"
          />
        </div>

        {/* Status Keterangan & Grafik Perkembangan */}
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <Panel
            title="Status Keterangan & Analisis Gap"
            description={`${siswa.nama} → ${prodi.nama} ${ptn?.singkatan}`}
            className="lg:col-span-1"
          >
            <div className="text-center">
              <p className="font-display text-4xl font-bold text-primary tabular-nums">
                {a.rekap.jumlah > 0 ? (a.gap > 0 ? `+${a.gap}` : a.gap) : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {a.rekap.jumlah > 0
                  ? `selisih proyeksi skor (${a.rekap.proyeksi}) terhadap nilai ambang (${a.ambang})`
                  : `estimasi nilai ambang prodi ${a.ambang}`}
              </p>
              <div className="mt-3 flex justify-center">
                <Pill tone={a.tone}>{a.status}</Pill>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-foreground">{a.keterangan}</p>
            <dl className="mt-4 space-y-2 text-xs">
              <Baris label="Persentil siswa (proyeksi)" value={`±${a.persentilSiswa}%`} />
              <Baris label="Persentil ambang prodi" value={`±${a.persentilAmbang}%`} />
              <Baris label="Daya tampung SNBT" value={`${prodi.kuotaSnbt} kursi`} />
              <Baris
                label="Estimasi waktu mengejar"
                value={a.estimasiBulan ? `${a.estimasiBulan} bulan` : "Sudah terpenuhi"}
              />
            </dl>
            <div className="mt-4 rounded-xl border border-primary/25 bg-primary/8 p-3 text-sm">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                <Sparkles className="size-3.5" /> Motivasi & Rekomendasi
              </p>
              <p className="text-xs leading-relaxed text-foreground/90">{a.motivasi}</p>
            </div>
          </Panel>

          <Panel title="Perkembangan Skor Try Out" className="lg:col-span-2">
            {chartData.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="4 4" stroke="var(--color-border)" />
                    <XAxis dataKey="nama" tickLine={false} axisLine={false} fontSize={11} />
                    <YAxis domain={[200, 900]} tickLine={false} axisLine={false} fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <ReferenceLine
                      y={a.ambang}
                      stroke="var(--color-destructive)"
                      strokeDasharray="6 4"
                      label={{ value: `Ambang ${a.ambang}`, fontSize: 11, position: "insideTopRight" }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Skor"
                      stroke="var(--color-chart-1)"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center">
                <span className="text-3xl mb-2">📊</span>
                <p className="text-sm font-semibold text-foreground">Belum Ada Riwayat Try Out</p>
                <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                  Grafik tren skor akan terbentuk otomatis begitu hasil try out perdana diinput melalui formulir di bawah.
                </p>
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Garis putus-putus merah = estimasi nilai ambang {prodi.nama} {ptn?.singkatan} ({a.ambang} poin IRT).
            </p>
          </Panel>
        </div>

        {/* Target Subtes & Rencana Aksi */}
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Panel
            title="Target Skor per 7 Subtes UTBK"
            description="Prioritas peningkatan difokuskan pada subtes yang paling jauh di bawah rerata"
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={a.targetSubtes.map((t) => ({ ...t, Sekarang: t.sekarang, Target: t.target }))}>
                  <CartesianGrid strokeDasharray="4 4" stroke="var(--color-border)" />
                  <XAxis dataKey="key" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis domain={[0, 1000]} tickLine={false} axisLine={false} fontSize={11} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar dataKey="Sekarang" fill="var(--color-chart-2)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Target" fill="var(--color-chart-1)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 space-y-1.5 text-sm">
              {a.targetSubtes.slice(0, 3).map((t) => (
                <li key={t.key} className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium">{t.nama} ({t.key})</span>
                  <Pill tone={t.selisih > 60 ? "danger" : t.selisih > 0 ? "warning" : "success"}>
                    {t.sekarang} → {t.target} ({t.selisih > 0 ? "+" : ""}
                    {t.selisih})
                  </Pill>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Rencana Aksi & Strategi Pencapaian" description="Tahapan bertahap untuk menembus target nilai ambang prodi">
            <ol className="space-y-2.5 text-sm">
              {a.langkah.map((l, i) => (
                <li key={i} className="flex gap-3 rounded-xl border border-border bg-muted/40 p-3">
                  <span className="gradient-brand flex size-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed text-xs">{l}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        {/* Rekomendasi Target Kampus & Prodi Cadangan (Pilihan 2 SNBT) */}
        <Panel
          className="mt-5"
          title="Rekomendasi Target Kampus & Prodi Cadangan (Pilihan 2 SNBT)"
          description="Berdasarkan proyeksi skor UTBK siswa saat ini, berikut opsi prodi alternatif yang realistis dan aman dipilih sebagai cadangan strategis"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {rekomendasiCadangan.map((rec) => (
              <div
                key={rec.prodi.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/50 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Pill tone={rec.tone}>{rec.status}</Pill>
                    <span className="text-xs font-semibold text-muted-foreground">
                      Ambang {rec.ambang}
                    </span>
                  </div>
                  <h4 className="mt-2 text-sm font-bold leading-tight text-foreground">
                    {rec.prodi.nama}
                  </h4>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {rec.ptn.nama} ({rec.ptn.singkatan}) · {rec.ptn.provinsi}
                  </p>
                  <div className="mt-2.5 space-y-1 text-xs">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Surplus Proyeksi:</span>
                      <span
                        className={`font-semibold ${rec.gap >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                          }`}
                      >
                        {rec.gap >= 0 ? "+" : ""}
                        {rec.gap} poin
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Daya Tampung SNBT:</span>
                      <span className="font-medium text-foreground">{rec.prodi.kuotaSnbt} kursi</span>
                    </div>
                    {rec.adaAlumni && (
                      <div className="flex items-center gap-1 text-[11px] text-primary">
                        <GraduationCap className="size-3" />
                        <span>{rec.jumlahAlumni} alumni di kampus ini</span>
                      </div>
                    )}
                  </div>
                  <p className="mt-2.5 border-t border-border/60 pt-2 text-[11px] leading-relaxed text-muted-foreground">
                    {rec.alasan}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full justify-between text-xs"
                  onClick={() => pilihTargetCadangan(rec.prodi)}
                >
                  <span>Jadikan Target Ini</span>
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </Panel>

        {/* Dasar Teori Penskoran */}
        <Panel
          className="mt-5"
          title="Dasar Teori Penskoran & Grade Jurusan"
          description="Mengapa angka ambang ini muncul dan bagaimana SNPMB mengolah nilai UTBK"
        >
          <ul className="grid gap-2.5 text-xs md:grid-cols-2">
            {a.teori.map((t, i) => (
              <li key={i} className="rounded-xl border border-border bg-muted/30 p-3 leading-relaxed text-foreground">
                {t}
              </li>
            ))}
          </ul>
        </Panel>

        {/* Riwayat TO & Form Input & Siswa Paling Rutin */}
        <div className={`mt-5 grid gap-5 ${isSiswa ? "grid-cols-1" : "lg:grid-cols-2"}`}>
          <Panel
            title="Riwayat Try Out Siswa"
            description="Tambah hasil simulasi TO baru untuk memperbarui analisis"
          >
            <FormTO siswaId={siswaId} />
            <div className="mt-4 overflow-auto rounded-xl border border-border">
              <table className="w-full min-w-[500px] text-sm">
                <thead className="bg-muted/70 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5">Simulasi Try Out</th>
                    <th className="px-3 py-2.5">Tanggal</th>
                    <th className="px-3 py-2.5">Skor Total</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {riwayat.map((t) => (
                    <tr key={t.id} className="border-t border-border/70 hover:bg-muted/20">
                      <td className="px-3 py-2 font-medium">{t.nama}</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{t.tanggal}</td>
                      <td className="px-3 py-2 font-bold text-primary">{skorTotal(t)}</td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => hapusTO(siswaId, t.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {!riwayat.length && (
                    <tr>
                      <td className="px-3 py-6 text-center text-xs text-muted-foreground" colSpan={4}>
                        Belum ada data try out untuk siswa ini. Silakan input di atas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>

          {!isSiswa && (
            <Panel
              title="Siswa Paling Rutin Ikut Try Out"
              description="Frekuensi simulasi TO berkorelasi kuat dengan kalibrasi mental & kesiapan UTBK"
            >
              <div className="overflow-auto rounded-xl border border-border">
                <table className="w-full min-w-[500px] text-sm">
                  <thead className="bg-muted/70 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5">Siswa</th>
                      <th className="px-3 py-2.5">TO</th>
                      <th className="px-3 py-2.5">Rata-rata</th>
                      <th className="px-3 py-2.5">Tren</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sering.map(({ siswa: s, rekap }) => (
                      <tr
                        key={s.id}
                        className="cursor-pointer border-t border-border/70 hover:bg-muted/40"
                        onClick={() => setSiswaId(s.id)}
                      >
                        <td className="px-3 py-2">
                          <p className="font-medium text-foreground">{s.nama}</p>
                          <p className="text-xs text-muted-foreground">
                            {s.kelas} · {s.jurusan}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <Pill tone="info">{rekap.jumlah}×</Pill>
                        </td>
                        <td className="px-3 py-2 font-semibold">{rekap.rata}</td>
                        <td className="px-3 py-2">
                          <Pill tone={rekap.slope >= 0 ? "success" : "danger"}>
                            {rekap.slope > 0 ? "+" : ""}
                            {rekap.slope}
                          </Pill>
                        </td>
                      </tr>
                    ))}
                    {!sering.length && (
                      <tr>
                        <td className="px-3 py-6 text-center text-xs text-muted-foreground" colSpan={4}>
                          Belum ada siswa yang memiliki data try out.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <GraduationCap className="size-3.5 text-primary" /> Klik baris nama siswa untuk beralih menganalisis siswa tersebut.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </AppShell>
  );
}

// =====================================================================
// KOMPONEN LEMBAR HASIL ANALISIS RESMI (PRINT-PERFECT UNTUK KERTAS A4)
// =====================================================================
function LembarCetakAnalisis({
  siswa,
  rekapSiswa,
  prodi,
  ptn,
  a,
  riwayat: _riwayat,
  rekomendasiCadangan,
  onClose,
}: {
  siswa: (typeof SISWA)[0];
  rekapSiswa: ReturnType<typeof getRekap>[0];
  prodi: (typeof PRODI_LIST)[0];
  ptn: (typeof PTN_LIST)[0];
  a: ReturnType<typeof analisisTO>;
  riwayat: ReturnType<typeof getTO>;
  rekomendasiCadangan: ReturnType<typeof rekomendasiTargetAman>;
  onClose?: () => void;
}) {
  const profil = useProfilSekolah();
  const tanggalHariIni = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="mx-auto max-w-[210mm] rounded-xl border border-neutral-300 bg-white p-6 text-black shadow-lg print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none">
      {onClose && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 print:hidden">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>Mode Preview Lembar Analisis Resmi — Format dokumen presisi untuk cetak A4 / PDF.</span>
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
      <div className="border-b-4 border-double border-black pb-2.5 text-center">
        <div className="flex items-center justify-between gap-4">
          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-300 bg-white p-1 shadow-sm">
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
            <h1 className="mt-0.5 text-[17px] font-black uppercase tracking-tight text-black sm:text-[19px]">
              {profil.nama}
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
              <div className="text-[8px] font-bold text-emerald-800">SNBP · SNBT</div>
              <div className="mt-0.5 text-[7px] text-neutral-500">TP {profil.tahunPelajaran}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. JUDUL DOKUMEN & NOMOR SURAT */}
      <div className="my-3 text-center">
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-black underline decoration-2 underline-offset-2">
          LEMBAR HASIL ANALISIS TRY OUT UTBK & PROYEKSI KELOLOSAN TARGET KAMPUS
        </h2>
        <p className="mt-0.5 text-[10.5px] font-medium text-neutral-800">
          SELEKSI NASIONAL PENERIMAAN MAHASISWA BARU (SNPMB) — TAHUN AJARAN {profil.tahunPelajaran} ({profil.semester})
        </p>
        <p className="mt-0.5 font-mono text-[9px] text-neutral-600">
          Nomor Dokumen: 421.3 / BK-SMANU / TO-UTBK / {new Date().getFullYear()} / {siswa.nis}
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
                <td className="py-0.5 text-neutral-600">Kelas / Rumpun</td>
                <td className="py-0.5 font-medium text-black">: {siswa.kelas} ({siswa.jurusan})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Ranking Sekolah</td>
                <td className="py-0.5 font-bold text-black">
                  : {useProfilSekolah().tampilkanEligible ? `Peringkat #${rekapSiswa.rankSekolah} dari seluruh siswa` : "Menunggu Pengumuman Resmi"}
                </td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Status SNBP</td>
                <td className="py-0.5 font-medium text-black">
                  : {useProfilSekolah().tampilkanEligible
                    ? rekapSiswa.eligible === "Eligible"
                      ? "Eligible SNBP (Siswa Kuota 40% Teratas)"
                      : "Fokus Jalur UTBK-SNBT / Mandiri"
                    : "Menunggu Pengumuman Resmi Sekolah"}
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
            B. TARGET PROGRAM STUDI & KAMPUS
          </div>
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="w-32 py-0.5 text-neutral-600">Perguruan Tinggi</td>
                <td className="py-0.5 font-bold text-black">: {ptn.nama} ({ptn.singkatan})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Provinsi & Jenis</td>
                <td className="py-0.5 font-medium text-black">: {ptn.provinsi} · {ptn.jenis} (Akreditasi: {ptn.akreditasi})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Program Studi Target</td>
                <td className="py-0.5 font-bold text-black">: {prodi.nama} ({prodi.rumpun})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Nilai Ambang (Passing Grade)</td>
                <td className="py-0.5 font-bold text-black">: {a.ambang} Poin IRT</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Daya Tampung SNBT</td>
                <td className="py-0.5 font-medium text-black">: {prodi.kuotaSnbt} Kursi (Keketatan 1 : {a.rasio})</td>
              </tr>
              <tr>
                <td className="py-0.5 text-neutral-600">Jalur Masuk Utama</td>
                <td className="py-0.5 font-medium text-black">
                  : {ptn.jenis === "Kedinasan" ? "SPMB Dikdin (SKD CAT BKN)" : "UTBK-SNBT SNPMB"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. REKAPITULASI HISTORI TRY OUT & ANALISIS GAP */}
      <div className="mt-3 rounded border border-black/70 p-2.5 text-[9.5px] print-avoid-break">
        <div className="mb-2 flex items-center justify-between border-b border-black/30 pb-1">
          <span className="font-bold uppercase tracking-wider text-black">
            C. REKAPITULASI HISTORI TRY OUT & PROYEKSI KELOLOSAN
          </span>
          <span className="font-medium text-neutral-600">
            Standar Penskoran: Item Response Theory (IRT) Skala 0–1000
          </span>
        </div>

        {/* 4 Kotak Metrik Angka */}
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded border border-neutral-300 p-1.5">
            <span className="block text-[8.5px] uppercase text-neutral-500">Frekuensi Try Out</span>
            <strong className="text-[13px] text-black">{a.rekap.jumlah}× Simulasi</strong>
            <span className="block text-[8px] text-neutral-600">{a.rekap.frekuensiLabel}</span>
          </div>
          <div className="rounded border border-neutral-300 p-1.5">
            <span className="block text-[8.5px] uppercase text-neutral-500">Rata-rata / Tertinggi</span>
            <strong className="text-[13px] text-black">{a.rekap.rata} / {a.rekap.terbaik}</strong>
            <span className="block text-[8px] text-neutral-600">Terakhir: {a.rekap.terakhir}</span>
          </div>
          <div className="rounded border border-neutral-300 p-1.5">
            <span className="block text-[8.5px] uppercase text-neutral-500">Tren Poin per TO</span>
            <strong className={`text-[13px] ${a.rekap.slope >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
              {a.rekap.slope > 0 ? "+" : ""}{a.rekap.slope} Poin
            </strong>
            <span className="block text-[8px] text-neutral-600">Konsistensi: {a.rekap.konsistensi}%</span>
          </div>
          <div className="rounded border-2 border-black bg-neutral-100 p-1.5">
            <span className="block text-[8.5px] font-bold uppercase text-neutral-700">Proyeksi Skor UTBK</span>
            <strong className="text-[15px] font-black text-black">{a.rekap.proyeksi} Poin</strong>
            <span className="block text-[8px] text-neutral-600">±Persentil {a.persentilSiswa}% Nasional</span>
          </div>
        </div>

        {/* Baris Status Kelolosan & Gap */}
        <div className="mt-2.5 flex items-center justify-between border-y border-neutral-300 bg-neutral-50 px-2 py-1.5">
          <div>
            <span className="text-neutral-600">Status Kualifikasi: </span>
            <span className="ml-1 text-[11px] font-black uppercase text-black underline">
              {a.status}
            </span>
            <span className="ml-2 text-[8.5px] text-neutral-500">
              (Ambang Prodi: {a.ambang} · Persentil Ambang: ±{a.persentilAmbang}%)
            </span>
          </div>
          <div>
            <span className="text-neutral-600">Selisih (Gap Skor): </span>
            <span className={`ml-1 text-[12px] font-black ${a.gap >= 0 ? "text-emerald-800" : "text-rose-800"}`}>
              {a.gap > 0 ? "+" : ""}{a.gap} Poin
            </span>
            <span className="ml-1.5 text-[8.5px] text-neutral-500">
              {a.gap >= 0 ? "(Memenuhi nilai ambang)" : `(Kurang ${Math.abs(a.gap)} poin)`}
            </span>
          </div>
        </div>

        {/* Ulasan Analisis Guru BK */}
        <div className="mt-2 space-y-1 text-[9px] leading-relaxed text-neutral-800">
          <p>
            <strong>Evaluasi Bimbingan Konseling:</strong> {a.keterangan}
          </p>
          <p>
            <strong>Rekomendasi Strategis:</strong> {a.motivasi}
          </p>
        </div>
      </div>

      {/* 5. TABEL EVALUASI DIAGNOSTIK 7 SUBTES RESMI UTBK SNPMB */}
      <div className="mt-3 rounded border border-black/70 p-2.5 text-[9px] print-avoid-break">
        <div className="mb-1.5 border-b border-black/30 pb-1 text-[9.5px] font-bold uppercase tracking-wider text-black">
          D. ANALISIS DIAGNOSTIK 7 SUBTES RESMI UTBK SNPMB
        </div>
        <table className="w-full border-collapse border border-neutral-400 text-left">
          <thead className="bg-neutral-100 text-[8.5px] font-bold uppercase text-black">
            <tr>
              <th className="w-7 border border-neutral-400 px-2 py-1 text-center">No</th>
              <th className="w-12 border border-neutral-400 px-2 py-1 text-center">Kode</th>
              <th className="border border-neutral-400 px-2 py-1">Subtes UTBK</th>
              <th className="w-18 border border-neutral-400 px-2 py-1 text-center">Skor Terkini</th>
              <th className="w-20 border border-neutral-400 px-2 py-1 text-center">Target Ambang</th>
              <th className="w-18 border border-neutral-400 px-2 py-1 text-center">Selisih</th>
              <th className="border border-neutral-400 px-2 py-1">Status Kesiapan & Rekomendasi Belajar</th>
            </tr>
          </thead>
          <tbody>
            {a.targetSubtes.map((t, idx) => {
              const butuh = t.selisih;
              const statusSubtes =
                butuh > 60
                  ? "Prioritas Tinggi (Perlu drill bank soal terstruktur)"
                  : butuh > 0
                    ? "Cukup Berpeluang (Fokus pada akurasi & manajemen waktu)"
                    : "Aman / Melampaui Nilai Ambang Target";
              return (
                <tr key={t.key} className={idx % 2 === 0 ? "bg-white" : "bg-neutral-50/70"}>
                  <td className="border border-neutral-400 px-2 py-1 text-center font-medium">{idx + 1}</td>
                  <td className="border border-neutral-400 px-2 py-1 text-center font-bold text-black">{t.key}</td>
                  <td className="border border-neutral-400 px-2 py-1 font-medium">{t.nama}</td>
                  <td className="border border-neutral-400 px-2 py-1 text-center font-bold">{t.sekarang}</td>
                  <td className="border border-neutral-400 px-2 py-1 text-center">{t.target}</td>
                  <td
                    className={`border border-neutral-400 px-2 py-1 text-center font-bold ${butuh > 0 ? "text-rose-700" : "text-emerald-700"
                      }`}
                  >
                    {butuh > 0 ? `-${butuh}` : `+${Math.abs(butuh)}`}
                  </td>
                  <td className="border border-neutral-400 px-2 py-1 text-neutral-800">{statusSubtes}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 6. TABEL REKOMENDASI CADANGAN (PILIHAN 2 SNBT STRATEGIS) */}
      <div className="mt-3 rounded border border-black/70 p-2.5 text-[9px] print-avoid-break">
        <div className="mb-1.5 border-b border-black/30 pb-1 text-[9.5px] font-bold uppercase tracking-wider text-black">
          E. REKOMENDASI KAMPUS & PRODI CADANGAN (PILIHAN 2 SNBT STRATEGIS)
        </div>
        <table className="w-full border-collapse border border-neutral-400 text-left">
          <thead className="bg-neutral-100 text-[8.5px] font-bold uppercase text-black">
            <tr>
              <th className="w-7 border border-neutral-400 px-2 py-1 text-center">No</th>
              <th className="border border-neutral-400 px-2 py-1">Program Studi Alternatif</th>
              <th className="border border-neutral-400 px-2 py-1">Perguruan Tinggi (PTN)</th>
              <th className="w-16 border border-neutral-400 px-2 py-1 text-center">Ambang</th>
              <th className="w-16 border border-neutral-400 px-2 py-1 text-center">Surplus</th>
              <th className="w-16 border border-neutral-400 px-2 py-1 text-center">Kuota</th>
              <th className="border border-neutral-400 px-2 py-1">Status & Alasan Pertimbangan BK</th>
            </tr>
          </thead>
          <tbody>
            {rekomendasiCadangan.slice(0, 3).map((r, idx) => (
              <tr key={r.prodi.id} className={idx % 2 === 0 ? "bg-white" : "bg-neutral-50/70"}>
                <td className="border border-neutral-400 px-2 py-1 text-center font-medium">{idx + 1}</td>
                <td className="border border-neutral-400 px-2 py-1 font-bold text-black">{r.prodi.nama}</td>
                <td className="border border-neutral-400 px-2 py-1">{r.ptn.nama} ({r.ptn.singkatan})</td>
                <td className="border border-neutral-400 px-2 py-1 text-center font-medium">{r.ambang}</td>
                <td
                  className={`border border-neutral-400 px-2 py-1 text-center font-bold ${r.gap >= 0 ? "text-emerald-700" : "text-amber-700"
                    }`}
                >
                  {r.gap >= 0 ? `+${r.gap}` : r.gap}
                </td>
                <td className="border border-neutral-400 px-2 py-1 text-center">{r.prodi.kuotaSnbt} kursi</td>
                <td className="border border-neutral-400 px-2 py-1 text-neutral-800">
                  <span className="mr-1 font-semibold underline">{r.status}:</span>
                  {r.alasan} {r.adaAlumni ? `· (${r.jumlahAlumni} alumni di kampus ini)` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 7. RENCANA AKSI & TINDAK LANJUT SISWA */}
      <div className="mt-3 rounded border border-black/70 p-2.5 text-[9px] print-avoid-break">
        <div className="mb-1.5 border-b border-black/30 pb-1 text-[9.5px] font-bold uppercase tracking-wider text-black">
          F. RENCANA AKSI & TINDAK LANJUT PEMBINAAN SISWA
        </div>
        <ol className="list-decimal space-y-0.5 pl-4 text-neutral-800">
          {a.langkah.map((l, i) => (
            <li key={i} className="leading-snug">{l}</li>
          ))}
        </ol>
      </div>

      {/* 8. LEMBAR PENGESAHAN TIGA PIHAK (TANDA TANGAN RESMI) */}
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

        <div className="mt-2.5 border-t border-neutral-300 pt-1 text-center text-[8px] text-neutral-500">
          Dokumen ini diterbitkan oleh SMART SNBP AI Decision Support System — {profil.nama} {profil.kabupaten}.
        </div>
      </div>
    </div>
  );
}

function Baris({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold text-foreground">{value}</dd>
    </div>
  );
}

function FormTO({ siswaId }: { siswaId: string }) {
  const [nama, setNama] = useState("");
  const [tanggal, setTanggal] = useState("");
  const [skor, setSkor] = useState<Record<string, string>>({});

  const simpan = () => {
    const isi: Record<string, number> = {};
    SUBTES.forEach((s) => {
      const v = Number(skor[s.key]);
      if (!Number.isNaN(v) && skor[s.key] !== undefined && skor[s.key] !== "")
        isi[s.key] = Math.max(0, Math.min(1000, v));
    });
    if (!Object.keys(isi).length) return;
    tambahTO(siswaId, {
      nama: nama.trim() || `Simulasi TO ${new Date().toLocaleDateString("id-ID", { month: "short", year: "numeric" })}`,
      tanggal: tanggal || new Date().toISOString().slice(0, 10),
      skor: isi,
    });
    setNama("");
    setTanggal("");
    setSkor({});
  };

  const rerataInput = useMemo(() => {
    const vals = Object.values(skor)
      .map(Number)
      .filter((v) => !Number.isNaN(v) && v > 0);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }, [skor]);

  return (
    <div className="rounded-xl border border-border bg-muted/20 p-3.5">
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
            Nama Try Out / Penyelenggara
          </label>
          <Input
            placeholder="Misal: TO Akbar 4 / Ganesha"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
            Tanggal Ujian
          </label>
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </div>
      </div>

      <div className="mt-3">
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Nilai 7 Subtes UTBK (Skala IRT 0–1000)
        </label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SUBTES.map((s) => (
            <div key={s.key} className="rounded-lg border border-border/80 bg-card p-2 text-center">
              <div className="text-xs font-bold text-primary">{s.key}</div>
              <p className="mt-0.5 truncate text-[10px] text-muted-foreground" title={s.nama}>
                {s.nama}
              </p>
              <Input
                inputMode="numeric"
                placeholder="0–1000"
                className="mt-1.5 h-8 px-1.5 text-center text-xs font-semibold"
                value={skor[s.key] ?? ""}
                onChange={(e) => setSkor((p) => ({ ...p, [s.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
        <span className="text-xs text-muted-foreground">
          {rerataInput !== null ? (
            <>
              Estimasi Rata-rata Skor: <strong className="text-primary">{rerataInput}</strong> / 1000
            </>
          ) : (
            "Isi nilai subtes untuk melihat estimasi skor rata-rata."
          )}
        </span>
        <Button size="sm" onClick={simpan}>
          <Plus className="mr-1.5 size-4" /> Simpan Hasil Try Out
        </Button>
      </div>
    </div>
  );
}

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid var(--color-border)",
  background: "var(--color-card)",
  fontSize: 12,
};
