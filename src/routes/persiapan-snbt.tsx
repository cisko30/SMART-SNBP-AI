// /persiapan-snbt — Smart 4-Choice SNPMB 2027 Builder, Rapid Transition, Roadmap, & Adaptive 7-Subtest Study Sprint (v3.1).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  ExternalLink,
  Layers,
  ListChecks,
  MapPin,
  Search,
  Sparkles,
  Target,
  Trash2,
  Wand2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { PRODI_BY_PTN, PRODI_LIST, PTN_LIST, SISWA, getSiswaVersion, ptnById, subscribeSiswa } from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getPilihanTargetSiswa, subscribeTargetPilihan } from "@/lib/adapter-v1";
import { getRekap } from "@/lib/analysis";
import { buildCycleJadwal, formatLocalISODate } from "@/lib/jadwal";
import { skorKongruensi } from "@/lib/riasec";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import {
  dengarHasilSiswa,
  dengarKodeProdi,
  getCachedProdiOverrides,
  type KodeProdiOverride,
  type RiasecHasilDoc,
} from "@/lib/riasec-firestore";
import { getTO, getTOVersion, loadTO, rekapTO, subscribeTO, SUBTES } from "@/lib/tryout";
import { getTKAVersion, loadTKA, rataTKA, subscribeTKA } from "@/lib/tka";
import {
  deteksiJenjangProdi,
  formatIpiRingkas,
  formatRupiah,
  formatUktRingkas,
  getPddiktiUrlForPtn,
  hitungPrioritasSubtesSnbt,
  normalizeWebsiteUrl,
  resolveFinanceOfProdi,
  targetIrtOfProdi,
  validasiKomposisiSnbt,
} from "@/lib/ptn-finance";
import {
  ERROR_LOG_CATEGORIES,
  PORTOFOLIO_BIDANG,
  PUSAT_UTBK_JABAR,
  SNBT_CLUSTER_BENCHMARKS,
  SNBT_OFFICIAL_FACTS,
  STUDY_SPRINT_ROADMAPS,
  TWO_PASS_PROTOCOL,
  UTBK_ADMIN_STEPS,
  UTBK_SUBTEST_SPECS,
  UTBK_TOTAL_MENIT,
  UTBK_TOTAL_SOAL,
  estimasiBaselineNonTo,
  hitungDistribusiWaktuMingguan,
  labelPeranSlotSnbt,
  rekomendasikanStrategi4Pilihan,
} from "@/data/snbt-strategy";
import {
  dengarSemuaParentAlignment,
  dengarSemuaProdiFinance,
  dengarSemuaSnbtPlans,
  simpanSnbtPlan,
} from "@/lib/v3-store";
import type {
  ParentAlignment,
  PtnProdiFinance,
  SnbtStrategyChoice,
  SnbtStrategyPlan,
  SubtesSnbtKey,
} from "@/types/v3";

export const Route = createFileRoute("/persiapan-snbt")({ component: HalamanPersiapanSnbt });

type TabSnbt = "pilihan" | "subtes" | "sprint" | "administrasi";

function HalamanPersiapanSnbt() {
  const { session } = useAuth();
  const [syncVer, setSyncVer] = useState(
    () => getSiswaVersion() + getNilaiVersion() + getTOVersion() + getTKAVersion(),
  );
  useEffect(() => {
    loadTO();
    loadTKA();
    const bump = () => setSyncVer(getSiswaVersion() + getNilaiVersion() + getTOVersion() + getTKAVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    const u3 = subscribeTO(bump);
    const u4 = subscribeTargetPilihan(bump);
    const u5 = subscribeTKA(bump);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  const rekapAll = useMemo(() => {
    void syncVer;
    return getRekap();
  }, [syncVer]);
  const isSiswa = session?.role === "siswa";

  const [siswaId, setSiswaId] = useState(() =>
    isSiswa && session?.siswaId ? session.siswaId : (SISWA[0]?.id ?? ""),
  );
  useEffect(() => {
    if (isSiswa && session?.siswaId) setSiswaId(session.siswaId);
  }, [isSiswa, session?.siswaId]);

  const rekap = rekapAll.find((r) => r.siswa.id === siswaId) ?? rekapAll[0];
  const [plans, setPlans] = useState<Map<string, SnbtStrategyPlan>>(new Map());
  const [riasecDocs, setRiasecDocs] = useState<RiasecHasilDoc[]>([]);
  const [kodeOverrides, setKodeOverrides] = useState<Map<string, KodeProdiOverride>>(() => getCachedProdiOverrides());
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [parentMap, setParentMap] = useState<Map<string, ParentAlignment>>(new Map());
  const [tab, setTab] = useState<TabSnbt>("pilihan");
  const [msg, setMsg] = useState("");
  const [showSemuaSubtesHabit, setShowSemuaSubtesHabit] = useState(false);

  // Filter Pemilih 5.165 Prodi / 154 PTN (menggantikan slice(0, 600) yang sebelumnya terpotong)
  const [filterWilayahPicker, setFilterWilayahPicker] = useState<"semua" | "jabar">("semua");
  const [filterJenjangPicker, setFilterJenjangPicker] = useState<"Semua" | "S1" | "D4" | "D3">("Semua");
  const [filterPtnPicker, setFilterPtnPicker] = useState<string>("semua");
  const [searchProdiText, setSearchProdiText] = useState("");
  const [pickerProdiId, setPickerProdiId] = useState(PRODI_LIST[0]?.id ?? "");

  const activeRekapSiswaId = rekap?.siswa.id;
  useEffect(() => dengarSemuaSnbtPlans(setPlans), []);
  useEffect(() => dengarKodeProdi((m) => setKodeOverrides(new Map(m))), []);
  useEffect(() => dengarSemuaProdiFinance(setFinanceMap), []);
  useEffect(() => dengarSemuaParentAlignment(setParentMap), []);
  useEffect(() => (activeRekapSiswaId ? dengarHasilSiswa(activeRekapSiswaId, setRiasecDocs) : undefined), [activeRekapSiswaId]);

  const existing = plans.get(siswaId);
  const defaultCohort: SnbtStrategyPlan["cohortGroup"] =
    rekap?.eligible === "Eligible" ? "transisi_gagal_snbp" : "non_eligible_awal";

  const [cohortGroup, setCohortGroup] = useState<SnbtStrategyPlan["cohortGroup"]>(
    existing?.cohortGroup ?? defaultCohort,
  );
  const [sprintMode, setSprintMode] = useState<SnbtStrategyPlan["sprintMode"]>(
    existing?.sprintMode ?? (defaultCohort === "transisi_gagal_snbp" ? "emergency_4w" : "regular_12w"),
  );
  const [regStatus, setRegStatus] = useState<SnbtStrategyPlan["utbkRegistrationStatus"]>(
    existing?.utbkRegistrationStatus ?? "belum",
  );
  const [pusatUtbk, setPusatUtbk] = useState<string>(existing?.pusatUtbkPilihan ?? PUSAT_UTBK_JABAR[0].id);
  const [choices, setChoices] = useState<SnbtStrategyChoice[]>(existing?.choices ?? []);
  const [completedHabits, setCompletedHabits] = useState<string[]>(existing?.completedHabits ?? []);
  const [completedMilestones, setCompletedMilestones] = useState<string[]>(existing?.completedMilestones ?? []);

  useEffect(() => {
    const p = plans.get(siswaId);
    const fallbackCohort: SnbtStrategyPlan["cohortGroup"] =
      rekap?.eligible === "Eligible" ? "transisi_gagal_snbp" : "non_eligible_awal";
    setCohortGroup(p?.cohortGroup ?? fallbackCohort);
    setSprintMode(p?.sprintMode ?? (fallbackCohort === "transisi_gagal_snbp" ? "emergency_4w" : "regular_12w"));
    setRegStatus(p?.utbkRegistrationStatus ?? "belum");
    setPusatUtbk(p?.pusatUtbkPilihan ?? PUSAT_UTBK_JABAR[0].id);
    setChoices(p?.choices ?? []);
    setCompletedHabits(p?.completedHabits ?? []);
    setCompletedMilestones(p?.completedMilestones ?? []);
  }, [siswaId, plans, rekap?.eligible]);

  const kodeRiasec = riasecDocs.filter((h) => !h.flagTesUlang).at(-1)?.kode ?? null;
  const toList = useMemo(() => {
    void syncVer;
    return getTO(siswaId);
  }, [siswaId, syncVer]);
  const toSummary = useMemo(() => {
    void syncVer;
    return rekapTO(siswaId);
  }, [siswaId, syncVer]);
  const lastTo = toList.at(-1);
  const parentAlign = parentMap.get(siswaId);
  const savedTargetPrediksi = useMemo(() => {
    void syncVer;
    return getPilihanTargetSiswa(siswaId);
  }, [siswaId, syncVer]);

  const rataTka = useMemo(() => {
    void syncVer;
    if (!rekap) return null;
    return rataTKA(rekap.siswa.id, rekap.siswa.jurusan);
  }, [rekap, syncVer]);

  const rataTo = useMemo(() => {
    if (!lastTo) return null;
    const vals = SUBTES.map((s) => Number(lastTo.skor[s.key] ?? 0)).filter((v) => v > 0);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }, [lastTo]);

  const baselineNonTo = useMemo(
    () => estimasiBaselineNonTo(rekap?.skor ?? 80, rataTka),
    [rekap?.skor, rataTka],
  );
  const skorAcuanSiswa = toSummary.jumlah > 0 ? toSummary.proyeksi : baselineNonTo.estimasiIrt;

  const validasi = useMemo(() => validasiKomposisiSnbt(choices), [choices]);
  const prioritasSubtes = useMemo(
    () =>
      hitungPrioritasSubtesSnbt(
        lastTo?.skor as Partial<Record<SubtesSnbtKey, number>> | undefined,
        rekap?.siswa.jurusan === "IPS" ? "Soshum" : "Saintek",
      ),
    [lastTo, rekap?.siswa.jurusan],
  );
  const waktuMingguan = useMemo(
    () => hitungDistribusiWaktuMingguan(sprintMode, prioritasSubtes),
    [sprintMode, prioritasSubtes],
  );
  const roadmapAktif = STUDY_SPRINT_ROADMAPS[sprintMode];

  const ptnPickerList = useMemo(() => {
    const filtered =
      filterWilayahPicker === "jabar" ? PTN_LIST.filter((p) => p.provinsi === "Jawa Barat") : PTN_LIST;
    return [...filtered].sort((a, b) => {
      if (a.provinsi === "Jawa Barat" && b.provinsi !== "Jawa Barat") return -1;
      if (b.provinsi === "Jawa Barat" && a.provinsi !== "Jawa Barat") return 1;
      return a.singkatan.localeCompare(b.singkatan);
    });
  }, [filterWilayahPicker]);

  const prodiPickerOptions = useMemo(() => {
    void syncVer;
    const basePool =
      filterPtnPicker !== "semua"
        ? (PRODI_BY_PTN[filterPtnPicker] ?? [])
        : filterWilayahPicker === "jabar"
          ? PRODI_LIST.filter((p) => ptnById(p.ptnId)?.provinsi === "Jawa Barat")
          : PRODI_LIST;

    const query = searchProdiText.trim().toLowerCase();
    const hasil = basePool.filter((p) => {
      if (filterJenjangPicker !== "Semua" && deteksiJenjangProdi(p) !== filterJenjangPicker) return false;
      if (!query) return true;
      const ptn = ptnById(p.ptnId);
      const hay = `${p.nama} ${ptn?.singkatan ?? ""} ${ptn?.nama ?? ""} ${p.rumpun}`.toLowerCase();
      return hay.includes(query);
    });

    return {
      totalCocok: hasil.length,
      items: hasil.slice(0, 150).map((p) => {
        const ptn = ptnById(p.ptnId);
        return {
          id: p.id,
          label: `[${deteksiJenjangProdi(p)}] ${ptn?.singkatan ?? p.ptnId.toUpperCase()} — ${p.nama} (Target ~${targetIrtOfProdi(p, ptn)} IRT)`,
        };
      }),
    };
  }, [filterPtnPicker, filterWilayahPicker, filterJenjangPicker, searchProdiText, syncVer]);

  useEffect(() => {
    if (prodiPickerOptions.items.length > 0 && !prodiPickerOptions.items.some((x) => x.id === pickerProdiId)) {
      setPickerProdiId(prodiPickerOptions.items[0].id);
    }
  }, [prodiPickerOptions.items, pickerProdiId]);

  const jadwalSnbtAktif = useMemo(() => {
    const todayStr = formatLocalISODate();
    return buildCycleJadwal().filter(
      (j) =>
        (j.kategori === "SNBT" || j.kategori === "KIP-K" || j.id.includes("snbp-pengumuman")) &&
        (!j.selesaiISO || j.selesaiISO >= todayStr),
    );
  }, []);

  function buildChoiceFromProdiId(prodiId: string, order: 1 | 2 | 3 | 4): SnbtStrategyChoice | null {
    const pr = PRODI_LIST.find((p) => p.id === prodiId);
    if (!pr) return null;
    const ptn = ptnById(pr.ptnId);
    const kodeP = kodeOverrides.get(pr.id)?.kodeRiasec ?? tebakKodeProdi(pr.nama);
    const kong = kodeRiasec && kodeP ? Math.round((skorKongruensi(kodeRiasec, kodeP) / 3) * 100) : 0;
    const fin = resolveFinanceOfProdi(financeMap, pr, ptn, kodeP ?? "");
    return {
      order,
      prodiId: pr.id,
      prodiNama: pr.nama,
      ptnSingkatan: ptn?.singkatan ?? pr.ptnId.toUpperCase(),
      jenjang: deteksiJenjangProdi(pr),
      riasecCongruence: kong,
      targetIrtScore: targetIrtOfProdi(pr, ptn),
      requiresPortfolio: Boolean(pr.portofolio),
      acceptsKipk: fin.acceptsKipk,
    };
  }

  function imporTargetDariPrediksi() {
    const t = getPilihanTargetSiswa(siswaId);
    if (!t?.p1ProdiId) {
      setMsg("Siswa belum memilih target PTN di menu AI Prediksi.");
      return;
    }
    const baru: SnbtStrategyChoice[] = [];
    const c1 = buildChoiceFromProdiId(t.p1ProdiId, 1);
    if (c1) baru.push(c1);
    if (t.p2ProdiId && t.p2ProdiId !== t.p1ProdiId) {
      const c2 = buildChoiceFromProdiId(t.p2ProdiId, 2);
      if (c2) baru.push(c2);
    }
    if (baru.length) {
      setChoices(baru);
      setMsg("Target Pilihan 1 & 2 diimpor dari AI Prediksi SNBP. Tambahkan atau gunakan Auto-Susun untuk melengkapi Vokasi.");
    }
  }

  function autoSusunPiramida() {
    const p1Id = choices[0]?.prodiId ?? savedTargetPrediksi?.p1ProdiId ?? null;
    const rekom = rekomendasikanStrategi4Pilihan({
      jurusanSiswa: rekap?.siswa.jurusan ?? "IPA",
      kodeRiasec,
      proyeksiSkorIrt: skorAcuanSiswa,
      pilihan1SaatIniProdiId: p1Id,
      kodeOverrides,
      financeMap,
      parentAlign,
    });
    if (rekom.length) {
      setChoices(rekom);
      setTab("pilihan");
      setMsg(
        "Formasi Piramida Terbalik 4 Pilihan (2 S1 + 1 D4 + 1 D3) disusun otomatis sesuai regulasi SNPMB, RIASEC, & skor target.",
      );
    }
  }

  function tambahPilihan() {
    if (choices.length >= 4 || choices.some((c) => c.prodiId === pickerProdiId)) return;
    const c = buildChoiceFromProdiId(pickerProdiId, (choices.length + 1) as 1 | 2 | 3 | 4);
    if (!c) return;
    setChoices([...choices, c]);
    setMsg("");
  }

  function hapusPilihan(order: number) {
    setChoices(
      choices
        .filter((c) => c.order !== order)
        .map((c, idx) => ({ ...c, order: (idx + 1) as 1 | 2 | 3 | 4 })),
    );
  }

  function geserUrutan(order: number, arah: -1 | 1) {
    const idx = order - 1;
    const targetIdx = idx + arah;
    if (targetIdx < 0 || targetIdx >= choices.length) return;
    const next = [...choices];
    const tmp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = tmp;
    setChoices(next.map((c, i) => ({ ...c, order: (i + 1) as 1 | 2 | 3 | 4 })));
  }

  function toggleModeSprint() {
    if (sprintMode === "emergency_4w") {
      setCohortGroup("non_eligible_awal");
      setSprintMode("regular_12w");
      setMsg("Beralih ke Jalur Akselerasi Reguler (12–16 Minggu, 4 Fase Penuh).");
    } else {
      setCohortGroup("transisi_gagal_snbp");
      setSprintMode("emergency_4w");
      setMsg("Rapid Transition Mode aktif (Sprint Intensif 4–6 Minggu berbasis triage 3 subtes prioritas & profil RIASEC).");
    }
  }

  function toggleMilestone(key: string) {
    setCompletedMilestones((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key],
    );
  }

  async function simpanRencana() {
    await simpanSnbtPlan({
      siswaId,
      cohortGroup,
      choices,
      isCompositionValid: validasi.valid,
      prioritySubtests: prioritasSubtes,
      sprintMode,
      completedHabits,
      completedMilestones,
      pusatUtbkPilihan: pusatUtbk,
      utbkRegistrationStatus: regStatus,
      updatedAt: new Date().toISOString(),
    });
    setMsg("Rencana 4 Pilihan SNBT, Checklist Roadmap, & Sprint Belajar tersimpan ke Firestore.");
  }

  const gapPilihan1 = choices[0] ? choices[0].targetIrtScore - skorAcuanSiswa : null;
  const subtesHabitTampil = showSemuaSubtesHabit
    ? (UTBK_SUBTEST_SPECS.map((s) => s.key) as SubtesSnbtKey[])
    : prioritasSubtes;

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          title="Persiapan UTBK-SNBT & Jalur Akselerasi Potensi"
          description="Pembangun 4 Pilihan SNPMB, Peta 7 Subtes IRT (160 Soal · 195 Menit), Roadmap Strategi Sprint, & Panduan Pusat UTBK."
          actionsPlacement="below"
          badge={
            cohortGroup === "non_eligible_awal"
              ? "Jalur Akselerasi Tes & Potensi (12–16 Mg)"
              : "Rapid Transition Mode (4–6 Mg)"
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {savedTargetPrediksi?.p1ProdiId && (
                <Button variant="outline" size="sm" onClick={imporTargetDariPrediksi}>
                  Impor Target Prediksi
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={toggleModeSprint}>
                {sprintMode === "emergency_4w" ? "Mode Reguler (12–16 Mg)" : "1-Klik Rapid Transition Mode"}
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/tryout">Input Try Out ↗</Link>
              </Button>
              <Button size="sm" onClick={simpanRencana}>
                Simpan Strategi SNBT
              </Button>
            </div>
          }
        />

        {!isSiswa && (
          <Panel compact title="Pilih Siswa">
            <select
              aria-label="Pilih siswa untuk strategi UTBK-SNBT"
              value={siswaId}
              onChange={(e) => setSiswaId(e.target.value)}
              className="h-9 w-full max-w-md rounded-lg border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
            >
              {rekapAll.map((r) => (
                <option key={r.siswa.id} value={r.siswa.id}>
                  {r.siswa.nama} ({r.siswa.kelas} · Skor Rapor {r.skor.toFixed(1)})
                </option>
              ))}
            </select>
          </Panel>
        )}

        {/* Banner Konteks Kelayakan SNBP & Baseline Diagnostik */}
        {rekap && (
          <div className="grid gap-3 md:grid-cols-2">
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                rekap.eligible.startsWith("Eligible")
                  ? "border-sky-500/40 bg-sky-500/10 text-sky-950 dark:text-sky-100"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100"
              }`}
            >
              <p className="font-bold flex items-center gap-1.5">
                <Sparkles className="size-3.5" />
                {rekap.eligible.startsWith("Eligible")
                  ? `Status SNBP: ${rekap.eligible} — Aturan Penguncian SNPMB`
                  : `Jalur Akselerasi Tes & Potensi (${rekap.eligible})`}
              </p>
              <p className="mt-1 leading-relaxed">
                {rekap.eligible.startsWith("Eligible")
                  ? "Siswa yang lulus SNBP otomatis terkunci tidak dapat mendaftar UTBK-SNBT & Jalur Mandiri PTN. Selama pengumuman SNBP (akhir Maret) belum keluar, tetap persiapkan akun SNPMB & latihan 7 subtes agar siap beralih cepat jika diperlukan."
                  : "UTBK-SNBT menilai 100% dari skor tes terstandar IRT (tanpa melihat nilai rapor/ranking sekolah maupun status SP). Mulai sprint reguler 12–16 minggu lebih awal memberi keunggulan waktu atas peserta yang baru belajar pasca-pengumuman SNBP."}
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-100">
              <p className="font-bold flex items-center gap-1.5">
                <Target className="size-3.5" />
                {rataTo != null
                  ? `Kalibrasi Progres Try Out (${toSummary.jumlah}× TO · Tren ${toSummary.slope >= 0 ? "+" : ""}${toSummary.slope}/TO)`
                  : "Belum Ada Skor Try Out — Gunakan Baseline Diagnostik Sementara"}
              </p>
              <p className="mt-1 leading-relaxed">
                {rataTo != null ? (
                  <>
                    Rata-rata TO terakhir <b>{rataTo}</b>, proyeksi saat UTBK <b>{toSummary.proyeksi}</b> (konsistensi{" "}
                    {toSummary.konsistensi}%). Gunakan tab <b>Peta 7 Subtes</b> untuk membedah gap tiap subtes.
                  </>
                ) : (
                  <>
                    Estimasi jangkar awal dari Rapor {rekap.skor.toFixed(1)}
                    {rataTka != null ? ` + TKA ${rataTka.toFixed(1)}` : ""}: <b>~{baselineNonTo.estimasiIrt} IRT</b>.{" "}
                    {baselineNonTo.klasterSaran}.{" "}
                    <Link to="/tryout" className="font-semibold underline">
                      Ikuti &amp; input TO perdana →
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label={rataTo != null ? "Skor TO Terakhir" : "Estimasi Awal (Pra-TO)"}
            value={rataTo != null ? String(rataTo) : `~${baselineNonTo.estimasiIrt}`}
            hint={rataTo != null ? `Proyeksi UTBK: ${toSummary.proyeksi} (IRT)` : baselineNonTo.sumberLabel}
          />
          <StatCard
            label="Target Pilihan 1"
            value={choices[0] ? String(choices[0].targetIrtScore) : "—"}
            hint={
              choices[0] && gapPilihan1 != null
                ? gapPilihan1 > 0
                  ? `Perlu +${gapPilihan1} poin vs acuan ${skorAcuanSiswa}`
                  : `Surplus +${Math.abs(gapPilihan1)} poin vs acuan ${skorAcuanSiswa}`
                : "Pilih Prodi / Klik Auto-Susun"
            }
          />
          <StatCard
            label="Validitas 4 Pilihan"
            value={validasi.valid ? "Sah SNPMB" : "Cek Aturan"}
            hint={`S1: ${validasi.s1Count} · D4: ${validasi.d4Count} · D3: ${validasi.d3Count}`}
          />
          <StatCard
            label="Profil RIASEC & Prioritas"
            value={kodeRiasec ?? "Belum Tes"}
            hint={prioritasSubtes.length ? `3 Fokus Utama: ${prioritasSubtes.join(", ")}` : ""}
          />
        </div>

        {/* Navigasi Tab Strategi Lengkap */}
        <div className="flex flex-wrap gap-2 border-b pb-2">
          {([
            ["pilihan", "1. Strategi 4 Pilihan & Portofolio", Layers],
            ["subtes", "2. Peta 7 Subtes, IRT & Taktik", Compass],
            ["sprint", "3. Roadmap Belajar & Sprint", ListChecks],
            ["administrasi", "4. Langkah Daftar & Pusat UTBK", MapPin],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                tab === key
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>

        {msg && (
          <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200">
            {msg}
          </div>
        )}

        {/* ==================== TAB 1: 4 PILIHAN & PORTOFOLIO ==================== */}
        {tab === "pilihan" && (
          <div className="space-y-4">
            <Panel
              title="Smart 4-Choice Builder (Validator Aturan SNPMB 2027 · 154 PTN / 5.165 Prodi)"
              description="Komposisi sah 4 pilihan wajib mencampur S1 & Vokasi (maks 2 S1 + min 1 D3; tidak boleh 4 S1 atau 4 Vokasi semuanya). Susun dengan pola Piramida Terbalik karena sistem mengevaluasi dari Pilihan 1 → 4."
              actions={
                <Button type="button" size="sm" variant="secondary" onClick={autoSusunPiramida}>
                  <Wand2 className="mr-1.5 size-3.5" />
                  Auto-Susun 4 Pilihan Ideal
                </Button>
              }
            >
              <div className="space-y-4">
                {/* Filter lengkap PTN + Jenjang + Pencarian tanpa pemotongan 600 */}
                <div className="grid gap-2 rounded-lg border bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold text-muted-foreground">Wilayah PTN</span>
                    <select
                      value={filterWilayahPicker}
                      onChange={(e) => {
                        setFilterWilayahPicker(e.target.value as "semua" | "jabar");
                        setFilterPtnPicker("semua");
                      }}
                      className="w-full rounded-md border bg-background px-2.5 py-1.5"
                    >
                      <option value="semua">Semua 154 PTN se-Indonesia</option>
                      <option value="jabar">Prioritas Jawa Barat</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-muted-foreground">Kampus PTN</span>
                    <select
                      value={filterPtnPicker}
                      onChange={(e) => setFilterPtnPicker(e.target.value)}
                      className="w-full rounded-md border bg-background px-2.5 py-1.5"
                    >
                      <option value="semua">Semua PTN ({ptnPickerList.length})</option>
                      {ptnPickerList.map((ptn) => (
                        <option key={ptn.id} value={ptn.id}>
                          {ptn.singkatan} — {ptn.nama} ({ptn.provinsi})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-muted-foreground">Jenjang Prodi</span>
                    <select
                      value={filterJenjangPicker}
                      onChange={(e) => setFilterJenjangPicker(e.target.value as "Semua" | "S1" | "D4" | "D3")}
                      className="w-full rounded-md border bg-background px-2.5 py-1.5"
                    >
                      <option value="Semua">Semua Jenjang (S1 / D4 / D3)</option>
                      <option value="S1">S1 (Sarjana)</option>
                      <option value="D4">D4 (Sarjana Terapan)</option>
                      <option value="D3">D3 (Diploma Tiga)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-muted-foreground flex items-center gap-1">
                      <Search className="size-3" /> Cari Nama Prodi / PTN
                    </span>
                    <input
                      type="text"
                      value={searchProdiText}
                      onChange={(e) => setSearchProdiText(e.target.value)}
                      placeholder="misal: Teknik, Polindra, Akuntansi..."
                      className="w-full rounded-md border bg-background px-2.5 py-1.5"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <select
                    value={pickerProdiId}
                    onChange={(e) => setPickerProdiId(e.target.value)}
                    className="min-w-72 flex-1 rounded-md border bg-background px-3 py-2 text-xs"
                  >
                    {prodiPickerOptions.items.length === 0 ? (
                      <option value="">Tidak ada prodi cocok — ubah kata kunci/filter</option>
                    ) : (
                      prodiPickerOptions.items.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))
                    )}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={choices.length >= 4 || !pickerProdiId || prodiPickerOptions.items.length === 0}
                    onClick={tambahPilihan}
                  >
                    + Tambah ke Pilihan ({choices.length}/4)
                  </Button>
                  <span className="text-[11px] text-muted-foreground">
                    Menampilkan {prodiPickerOptions.items.length} dari {prodiPickerOptions.totalCocok} prodi cocok
                  </span>
                </div>

                {!validasi.valid && choices.length > 0 && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-900 dark:text-rose-200">
                    <b className="flex items-center gap-1.5">
                      <AlertTriangle className="size-3.5" /> Peringatan Regulasi SNPMB:
                    </b>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {validasi.alasan.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {parentAlign &&
                  !parentAlign.hasKipkEligibility &&
                  choices.some((c) => {
                    const pr = PRODI_LIST.find((p) => p.id === c.prodiId);
                    const fin = pr ? resolveFinanceOfProdi(financeMap, pr, ptnById(pr.ptnId)) : null;
                    return fin && parentAlign.maxAffordableUkt > 0 && fin.uktMax > parentAlign.maxAffordableUkt * 1.5;
                  }) && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200">
                      <b>Selisih Anggaran Orang Tua:</b> Salah satu pilihan melebihi kesanggupan UKT orang tua (
                      {formatRupiah(parentAlign.maxAffordableUkt)}/sem tanpa KIP-K).{" "}
                      <Link to="/parent-align" search={{ siswa: siswaId }} className="underline font-semibold">
                        Diskusikan di Hub Orang Tua ↗
                      </Link>
                    </div>
                  )}

                {validasi.saranSlot.length > 0 && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                    <b>Saran Kalibrasi Slot &amp; Hierarki:</b>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {validasi.saranSlot.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {choices.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground space-y-2">
                    <p>
                      Belum ada prodi dipilih. Tambahkan prodi satu per satu atau klik{" "}
                      <b>Auto-Susun 4 Pilihan Ideal</b> untuk membuat formasi Piramida Terbalik (2 S1 + 1 D4 + 1 D3).
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {choices.map((c, idx) => {
                      const prodiObj = PRODI_LIST.find((p) => p.id === c.prodiId);
                      const ptnObj = prodiObj ? ptnById(prodiObj.ptnId) : undefined;
                      const fin = prodiObj ? resolveFinanceOfProdi(financeMap, prodiObj, ptnObj) : null;
                      const selisihSlot = c.targetIrtScore - skorAcuanSiswa;
                      return (
                        <div key={c.prodiId} className="rounded-lg border p-3.5 text-xs space-y-2 bg-card">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div>
                              <span className="font-bold text-sm">
                                {labelPeranSlotSnbt(c.order, c.jenjang)}
                              </span>
                              <p className="text-[11px] text-muted-foreground">{ptnObj?.nama ?? c.ptnSingkatan}</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <Pill tone="info">{c.jenjang}</Pill>
                              {c.acceptsKipk ? (
                                <Pill tone="success">KIP-K Kl.{fin?.kipkLivingCluster ?? 2}</Pill>
                              ) : (
                                <Pill tone="warning">APBN</Pill>
                              )}
                            </div>
                          </div>

                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold">{c.prodiNama}</p>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => geserUrutan(c.order, -1)}
                                title="Naikkan prioritas"
                                className="rounded border p-1 hover:bg-muted disabled:opacity-30"
                              >
                                <ArrowUp className="size-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === choices.length - 1}
                                onClick={() => geserUrutan(c.order, 1)}
                                title="Turunkan prioritas"
                                className="rounded border p-1 hover:bg-muted disabled:opacity-30"
                              >
                                <ArrowDown className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => hapusPilihan(c.order)}
                                title="Hapus pilihan"
                                className="rounded border p-1 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="size-3" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span>
                              Target IRT: <b>{c.targetIrtScore}</b>
                            </span>
                            <Pill tone={selisihSlot <= 0 ? "success" : selisihSlot <= 40 ? "info" : "warning"}>
                              {selisihSlot <= 0 ? `Surplus +${Math.abs(selisihSlot)}` : `Gap -${selisihSlot} poin`}
                            </Pill>
                            <span>
                              Kongruensi RIASEC: <b>{c.riasecCongruence}%</b>
                            </span>
                            {c.requiresPortfolio && <Pill tone="warning">Wajib Portofolio</Pill>}
                          </div>

                          {fin && (
                            <div className="space-y-1 border-t pt-2 text-[11px] text-muted-foreground">
                              <p>
                                UKT SNBT: <b className="text-foreground">{formatUktRingkas(fin)}</b>
                                {fin.acceptsKipk && fin.kipkLivingAllowanceMonthly
                                  ? ` · KIP-K Hidup ${formatRupiah(fin.kipkLivingAllowanceMonthly)}/bln`
                                  : ""}
                                {!fin.acceptsKipk ? ` · ${formatIpiRingkas(fin)}` : ""}
                              </p>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                                <span>{fin.skRektorRef ?? fin.dataSource}</span>
                                <span className="flex gap-2">
                                  <a
                                    href={fin.officialFeeUrl ?? normalizeWebsiteUrl(ptnObj?.website)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary hover:underline"
                                  >
                                    Portal ↗
                                  </a>
                                  <a
                                    href={fin.pddiktiSearchUrl ?? getPddiktiUrlForPtn(ptnObj)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-sky-700 dark:text-sky-300 hover:underline"
                                  >
                                    PDDikti ↗
                                  </a>
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Panel>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Matriks Aturan Kombinasi & Estimasi Ambang Skor Klaster"
                description="Acuan taktis memetakan Pilihan 1 (Impian), 2 (Rasional), 3 (Vokasi D4), dan 4 (Jangkar D3)."
              >
                <div className="space-y-3 text-xs">
                  <div className="rounded-lg border bg-muted/30 p-3 space-y-1">
                    <p className="font-semibold">Aturan Resmi Pilihan 1–4 SNPMB:</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                      <li><b>1 atau 2 Pilihan:</b> Bebas kombinasi (boleh S1 semua, Vokasi semua, atau campuran).</li>
                      <li><b>3 Pilihan:</b> Kombinasi Akademik + Vokasi (2 S1 + 1 Vokasi, 1 S1 + 2 Vokasi), atau 3 Vokasi wajib min. 1 D3.</li>
                      <li><b>4 Pilihan:</b> Wajib min. 1 S1 &amp; maks. 2 S1 + min. 2 Vokasi dengan wajib minimal 1 D3.</li>
                    </ul>
                  </div>
                  <div className="space-y-2">
                    {SNBT_CLUSTER_BENCHMARKS.map((b) => (
                      <div key={b.tier} className="rounded-lg border p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{b.tier}</span>
                          <Pill tone="info">{b.rentangAman}</Pill>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">{b.contohKampusProdi}</p>
                        <p className="mt-1 text-[11px]">{b.targetTaktis}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>

              <Panel
                title="Daftar 11 Kelompok Portofolio Resmi SNPMB"
                description="Wajib diunggah dengan template resmi snpmb.id jika memilih prodi Seni atau Olahraga."
              >
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {PORTOFOLIO_BIDANG.map((bid) => (
                      <span key={bid} className="rounded-md border bg-muted/30 px-2 py-1 text-[11px] font-medium">
                        {bid}
                      </span>
                    ))}
                  </div>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] space-y-1">
                    <p className="font-semibold">Checklist Validasi Portofolio:</p>
                    <p>1. Gunakan template file terbaru yang diunduh langsung dari <b>snpmb.id</b>.</p>
                    <p>2. Jika memilih 2 prodi berbeda berportofolio (misal Olahraga &amp; Film), siapkan 2 dokumen terpisah.</p>
                    <p>3. Selesaikan rekaman/karya paling lambat H-7 penutupan pendaftaran SNBT agar terverifikasi bersih.</p>
                  </div>
                </div>
              </Panel>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: PETA 7 SUBTES, IRT & TAKTIK ==================== */}
        {tab === "subtes" && (
          <div className="space-y-4">
            <Panel
              title={`Arsitektur Resmi UTBK-SNBT: ${UTBK_TOTAL_SOAL} Soal · ${UTBK_TOTAL_MENIT} Menit (3 Jam 15 Menit)`}
              description="Tes berlangsung kontinu tanpa jeda istirahat dengan timer terkunci per subtes/blok. Fokus pada 3 subtes prioritas yang ditandai kuning."
            >
              <div className="space-y-4 text-xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left">
                    <thead>
                      <tr className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                        <th className="p-2">Subtes</th>
                        <th className="p-2">Kelompok</th>
                        <th className="p-2 text-center">Soal</th>
                        <th className="p-2 text-center">Durasi</th>
                        <th className="p-2 text-center">Tempo</th>
                        <th className="p-2 text-center">Skor TO</th>
                        <th className="p-2">Peran ({rekap?.siswa.jurusan === "IPS" ? "Soshum" : "Saintek"})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {UTBK_SUBTEST_SPECS.map((s) => {
                        const skor = lastTo?.skor[s.key] ?? 0;
                        const isPrio = prioritasSubtes.includes(s.key);
                        const rumpun = rekap?.siswa.jurusan === "IPS" ? "Soshum" : "Saintek";
                        return (
                          <tr
                            key={s.key}
                            className={`border-b ${isPrio ? "bg-amber-500/10" : "hover:bg-muted/20"}`}
                          >
                            <td className="p-2 font-semibold">
                              <span className="inline-block w-9 font-bold text-primary">{s.key}</span>
                              {s.nama}
                              {isPrio && <Pill tone="warning">Prioritas</Pill>}
                            </td>
                            <td className="p-2 text-muted-foreground">{s.kelompok}</td>
                            <td className="p-2 text-center font-medium">{s.jumlahSoal}</td>
                            <td className="p-2 text-center font-medium">{s.durasiMenit} mnt</td>
                            <td className="p-2 text-center">{s.detikPerSoal} dtk/soal</td>
                            <td className="p-2 text-center font-bold">{skor > 0 ? skor : "—"}</td>
                            <td className="p-2">{s.peranRumpun[rumpun]}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {UTBK_SUBTEST_SPECS.map((s) => {
                    const isPrio = prioritasSubtes.includes(s.key);
                    return (
                      <div
                        key={s.key}
                        className={`rounded-lg border p-3 space-y-1.5 ${
                          isPrio ? "border-amber-500/50 bg-amber-500/5" : "bg-card"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">
                            {s.key} · {s.nama}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {s.jumlahSoal} soal · {s.durasiMenit} mnt
                          </span>
                        </div>
                        {s.subBlokInfo && (
                          <p className="rounded bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-950 dark:text-amber-200">
                            {s.subBlokInfo}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          <b>Bentuk Soal:</b> {s.bentukSoal.join(" · ")}
                        </p>
                        <p className="text-[11px]">
                          <b>Fokus Materi:</b> {s.fokusUji}
                        </p>
                        <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                          <b>Taktik Eksekusi:</b> {s.taktikHariH}
                        </p>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300">
                          <b>Jebakan Umum:</b> {s.jebakanUmum}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Panel>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Protokol Pengerjaan Hari-H: Two-Pass System"
                description="Memaksimalkan skor IRT pada subtes bertimer terkunci tanpa kehilangan poin soal mudah."
              >
                <div className="space-y-2.5 text-xs">
                  {TWO_PASS_PROTOCOL.map((step) => (
                    <div key={step.tahap} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-primary">{step.judul}</span>
                        <Pill tone="info">{step.tahap}</Pill>
                      </div>
                      <p className="mt-1 text-muted-foreground leading-relaxed">{step.detail}</p>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel
                title="Fakta Resmi Regulasi & Mekanisme IRT 3-PL"
                description="Mengoreksi miskonsepsi umum soal bobot prodi, sistem minus, dan pilihan SNBT."
              >
                <div className="space-y-2.5 text-xs">
                  {SNBT_OFFICIAL_FACTS.map((f) => (
                    <div key={f.id} className="rounded-lg border p-3 space-y-1">
                      <p className="font-bold">{f.judul}</p>
                      <p className="text-muted-foreground">{f.inti}</p>
                      <p className="text-primary font-medium">Aksi: {f.dampakStrategis}</p>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: ROADMAP & SPRINT BELAJAR ==================== */}
        {tab === "sprint" && (
          <div className="space-y-4">
            <Panel
              title="Alokasi Waktu & Strategi Kohor Belajar"
              description="Sesuaikan intensitas belajar dengan sisa waktu menuju UTBK serta pantau pembagian waktu 3 subtes prioritas."
            >
              <div className="grid gap-4 md:grid-cols-3 text-xs">
                <label className="block space-y-1">
                  <span className="font-semibold text-muted-foreground">Mode Pendampingan Aktif</span>
                  <select
                    value={sprintMode}
                    onChange={(e) => {
                      const mode = e.target.value as SnbtStrategyPlan["sprintMode"];
                      setSprintMode(mode);
                      setCohortGroup(mode === "emergency_4w" ? "transisi_gagal_snbp" : "non_eligible_awal");
                    }}
                    className="w-full rounded-md border bg-background px-2.5 py-2"
                  >
                    <option value="regular_12w">Jalur Akselerasi Awal (12–16 Minggu · 4 Fase Penuh)</option>
                    <option value="emergency_4w">Rapid Transition Mode (4–6 Minggu · Triage 80/20)</option>
                  </select>
                </label>

                <div className="rounded-lg border bg-muted/20 p-3 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Clock className="size-3.5 text-primary" /> Target Volume Belajar
                  </p>
                  <p className="text-sm font-bold">{waktuMingguan.totalJamMingguan}</p>
                  <p className="text-[11px] text-muted-foreground">{waktuMingguan.fokusPrioritasText}</p>
                </div>

                <div className="rounded-lg border bg-muted/20 p-3 space-y-1">
                  <p className="font-semibold">Proporsi Sesi Mingguan</p>
                  <p>
                    • <b>{waktuMingguan.porsiPrioritasPersen}%</b> Drill 3 Subtes Prioritas ({prioritasSubtes.join(", ")})
                  </p>
                  <p>
                    • <b>{waktuMingguan.porsiPemeliharaanPersen}%</b> Pemeliharaan 4 Subtes Lainnya
                  </p>
                  <p>
                    • <b>{waktuMingguan.porsiSimulasiErrorLogPersen}%</b> Try Out Bertimer &amp; Bedah Error Log
                  </p>
                </div>
              </div>
            </Panel>

            <Panel
              title={`Roadmap 4 Fase (${sprintMode === "emergency_4w" ? "Rapid Transition 4–6 Minggu" : "Jalur Akselerasi 12–16 Minggu"})`}
              description="Centang langkah yang sudah diselesaikan lalu klik Simpan Strategi SNBT untuk menyimpan progres."
            >
              <div className="grid gap-3 md:grid-cols-2 text-xs">
                {roadmapAktif.map((fase) => (
                  <div key={fase.id} className="rounded-lg border p-3.5 space-y-2 bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-primary">{fase.faseLabel}</span>
                      <Pill tone="info">{fase.periode}</Pill>
                    </div>
                    <p className="text-muted-foreground">{fase.fokusUtama}</p>
                    <p className="rounded bg-muted/40 px-2 py-1 text-[11px]">
                      <b>Target Output:</b> {fase.targetOutput}
                    </p>
                    <div className="space-y-1.5 pt-1">
                      {fase.aksiKonkret.map((aksi, i) => {
                        const key = `phase:${fase.id}:${i}`;
                        const checked = completedMilestones.includes(key);
                        return (
                          <label key={key} className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleMilestone(key)}
                              className="mt-0.5"
                            />
                            <span className={checked ? "line-through text-muted-foreground" : ""}>{aksi}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </Panel>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Adaptive 7-Subtest Micro-Habit Tracker"
                description="Latihan harian terukur anti-burnout menggunakan Pomodoro, Active Recall, & Spaced Repetition."
                actions={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowSemuaSubtesHabit((v) => !v)}
                  >
                    {showSemuaSubtesHabit ? "Tampilkan 3 Prioritas Saja" : "Tampilkan Semua 7 Subtes"}
                  </Button>
                }
              >
                <div className="space-y-3 text-xs">
                  {subtesHabitTampil.map((subKey) => {
                    const spec = UTBK_SUBTEST_SPECS.find((s) => s.key === subKey);
                    if (!spec) return null;
                    const isPrio = prioritasSubtes.includes(subKey);
                    return (
                      <div
                        key={subKey}
                        className={`rounded-lg border p-3 space-y-1.5 ${
                          isPrio ? "border-amber-500/40 bg-amber-500/5" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-primary">
                            {spec.key} — {spec.nama}
                          </span>
                          {isPrio && <Pill tone="warning">Prioritas Utama</Pill>}
                        </div>
                        {spec.microHabits.map((h) => {
                          const key = `${subKey}:${h}`;
                          const checked = completedHabits.includes(key);
                          return (
                            <label key={key} className="flex items-start gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setCompletedHabits(
                                    e.target.checked
                                      ? [...completedHabits, key]
                                      : completedHabits.filter((x) => x !== key),
                                  )
                                }
                                className="mt-0.5"
                              />
                              <span className={checked ? "line-through text-muted-foreground" : ""}>{h}</span>
                            </label>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </Panel>

              <Panel
                title="Protokol Error Log & Spaced Repetition (H+1 · H+3 · H+7 · H+14)"
                description="Setiap 1 jam mengerjakan Try Out harus diikuti 1,5–2 jam membedah soal salah ke dalam 4 kategori."
              >
                <div className="space-y-2.5 text-xs">
                  {ERROR_LOG_CATEGORIES.map((cat) => (
                    <div key={cat.kode} className="rounded-lg border p-3 space-y-1">
                      <p className="font-bold">
                        Kode [{cat.kode}] · {cat.nama}
                      </p>
                      <p className="text-muted-foreground">{cat.tindakan}</p>
                    </div>
                  ))}
                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <BookOpen className="size-3.5" /> Siklus Pengulangan Terjadwal (Spaced Repetition):
                    </p>
                    <p className="text-[11px] leading-relaxed">
                      Jangan hanya membaca kunci jawaban! Tutup pembahasan, catat nomor yang salah, lalu kerjakan ulang
                      tanpa melihat catatan pada <b>Hari ke-1 (H+1)</b>, <b>Hari ke-3 (H+3)</b>, <b>Hari ke-7 (H+7)</b>,
                      dan <b>Hari ke-14 (H+14)</b> sampai 2 kali berturut-turut benar.
                    </p>
                  </div>
                </div>
              </Panel>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: ADMINISTRASI & PUSAT UTBK ==================== */}
        {tab === "administrasi" && (
          <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Checklist 6 Langkah Resmi Pendaftaran UTBK-SNBT"
                description="Alur resmi di portal.snpmb.id agar terhindar dari gagal simpan permanen atau keterlambatan pembayaran."
              >
                <div className="space-y-2.5 text-xs">
                  {UTBK_ADMIN_STEPS.map((st) => {
                    const key = `admin:${st.id}`;
                    const checked = completedMilestones.includes(key);
                    return (
                      <div
                        key={st.id}
                        className={`rounded-lg border p-3 space-y-1 ${checked ? "bg-emerald-500/5 border-emerald-500/30" : ""}`}
                      >
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMilestone(key)}
                            className="mt-0.5"
                          />
                          <div className="space-y-1">
                            <p className={`font-bold ${checked ? "line-through text-muted-foreground" : ""}`}>
                              Langkah {st.urutan}: {st.judul}
                            </p>
                            <p className="text-muted-foreground">{st.ringkas}</p>
                            <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                              Aturan Penting: {st.syaratPenting}
                            </p>
                          </div>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </Panel>

              <div className="space-y-4">
                <Panel
                  title="Status Registrasi & Pilihan Pusat UTBK"
                  description="Simpan progres pendaftaran dan target wilayah tes UTBK agar Guru BK mudah memantau."
                >
                  <div className="space-y-3 text-xs">
                    <label className="block space-y-1">
                      <span className="font-semibold text-muted-foreground">Progres Pendaftaran UTBK-SNBT</span>
                      <select
                        value={regStatus}
                        onChange={(e) => setRegStatus(e.target.value as SnbtStrategyPlan["utbkRegistrationStatus"])}
                        className="w-full rounded-md border bg-background px-2.5 py-2"
                      >
                        <option value="belum">1. Belum Daftar / Siapkan Akun</option>
                        <option value="akun_aktif">2. Akun SNPMB Sudah Simpan Permanen</option>
                        <option value="terdaftar">3. Sudah Daftar Prodi &amp; Bayar / Verifikasi KIP-K</option>
                        <option value="kartu_cetak">4. Kartu Peserta UTBK Sudah Dicetak</option>
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="font-semibold text-muted-foreground">
                        Rencana Pusat UTBK Terdekat (Domisili Indramayu / Jawa Barat)
                      </span>
                      <select
                        value={pusatUtbk}
                        onChange={(e) => setPusatUtbk(e.target.value)}
                        className="w-full rounded-md border bg-background px-2.5 py-2"
                      >
                        {PUSAT_UTBK_JABAR.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama} — {p.estimasiDariIndramayu}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="space-y-2 pt-1">
                      {PUSAT_UTBK_JABAR.map((p) => (
                        <div
                          key={p.id}
                          className={`rounded-lg border p-2.5 ${
                            pusatUtbk === p.id ? "border-primary bg-primary/5" : "bg-muted/20"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{p.nama}</span>
                            <a
                              href={p.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline shrink-0"
                            >
                              Portal <ExternalLink className="size-3" />
                            </a>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {p.wilayah} · Tempuh: <b>{p.estimasiDariIndramayu}</b>
                          </p>
                          <p className="mt-0.5 text-[11px]">{p.catatan}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </Panel>

                <Panel
                  title="Jadwal Penting UTBK-SNBT & KIP-Kuliah Aktif"
                  description="Tersinkron otomatis dengan kalender dinamis aplikasi (/jadwal)."
                >
                  <div className="space-y-2 text-xs">
                    {jadwalSnbtAktif.slice(0, 6).map((j) => (
                      <div key={j.id} className="flex items-start justify-between gap-2 rounded-lg border p-2.5">
                        <div>
                          <p className="font-semibold flex items-center gap-1.5">
                            <Calendar className="size-3.5 text-primary" />
                            {j.judul}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{j.catatan}</p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <Pill tone={j.penting ? "warning" : "info"}>{j.periodeLabel}</Pill>
                          {j.portalUrl && (
                            <div>
                              <a
                                href={j.portalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-primary hover:underline"
                              >
                                Buka Portal ↗
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    <div className="pt-1 flex flex-wrap gap-3 text-[11px]">
                      <a href="https://snpmb.id" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                        Informasi Resmi snpmb.id ↗
                      </a>
                      <a href="https://portal.snpmb.id" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                        Portal Pendaftaran SNPMB ↗
                      </a>
                      <Link to="/jadwal" className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline">
                        Lihat Semua Jadwal PTN &amp; PTS →
                      </Link>
                    </div>
                  </div>
                </Panel>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
