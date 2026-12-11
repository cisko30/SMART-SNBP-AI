// /persiapan-snbt — Smart 4-Choice SNPMB 2027 Builder, Rapid Transition, & Adaptive 7-Subtest Study Sprint (v3.0).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { PRODI_LIST, SISWA, getSiswaVersion, ptnById, subscribeSiswa } from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getPilihanTargetSiswa, subscribeTargetPilihan } from "@/lib/adapter-v1";
import { getRekap } from "@/lib/analysis";
import { skorKongruensi } from "@/lib/riasec";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import { dengarHasilSiswa, dengarKodeProdi, getCachedProdiOverrides, type KodeProdiOverride, type RiasecHasilDoc } from "@/lib/riasec-firestore";
import { getTO, getTOVersion, loadTO, subscribeTO, SUBTES } from "@/lib/tryout";
import {
  deteksiJenjangProdi,
  formatIpiRingkas,
  formatRupiah,
  formatRupiahJuta,
  formatUktRingkas,
  getPddiktiUrlForPtn,
  hitungPrioritasSubtesSnbt,
  normalizeWebsiteUrl,
  resolveFinanceOfProdi,
  targetIrtOfProdi,
  validasiKomposisiSnbt,
} from "@/lib/ptn-finance";
import { dengarSemuaParentAlignment, dengarSemuaProdiFinance, dengarSemuaSnbtPlans, simpanSnbtPlan } from "@/lib/v3-store";
import type { ParentAlignment, PtnProdiFinance, SnbtStrategyChoice, SnbtStrategyPlan, SubtesSnbtKey } from "@/types/v3";

export const Route = createFileRoute("/persiapan-snbt")({ component: HalamanPersiapanSnbt });

const HABIT_LIBRARY: Record<SubtesSnbtKey, string[]> = {
  PU: ["15 soal penalaran deduktif/induktif harian (20 menit)", "Ringkas pola logika silogisme sebelum tidur"],
  PPU: ["Baca 1 artikel opini & identifikasi gagasan utama", "Latih 10 soal sinonim & asosiasi makna kata"],
  PBM: ["Koreksi EYD & kalimat efektif dari 2 paragraf bacaan", "15 soal pemahaman bacaan bertimer 15 menit"],
  PK: ["10 soal aljabar & geometri dasar tanpa kalkulator", "Catat 3 rumus cepat kuantitatif hari ini"],
  LBI: ["Bedah 2 teks panjang penalaran paragraf", "Uji inferensi informasi tersirat (15 menit)"],
  LBE: ["Baca 1 short academic passage bahasa Inggris", "10 soal main idea & tone of passage"],
  PM: ["5 soal cerita penalaran matematika kontekstual", "Review kesalahan konversi grafik/tabel pekan ini"],
};

function HalamanPersiapanSnbt() {
  const { session } = useAuth();
  const [syncVer, setSyncVer] = useState(
    () => getSiswaVersion() + getNilaiVersion() + getTOVersion(),
  );
  useEffect(() => {
    loadTO();
    const bump = () => setSyncVer(getSiswaVersion() + getNilaiVersion() + getTOVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    const u3 = subscribeTO(bump);
    const u4 = subscribeTargetPilihan(bump);
    return () => {
      u1();
      u2();
      u3();
      u4();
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
  const [msg, setMsg] = useState("");

  useEffect(() => dengarSemuaSnbtPlans(setPlans), []);
  useEffect(() => dengarKodeProdi((m) => setKodeOverrides(new Map(m))), []);
  useEffect(() => dengarSemuaProdiFinance(setFinanceMap), []);
  useEffect(() => dengarSemuaParentAlignment(setParentMap), []);
  useEffect(() => (rekap ? dengarHasilSiswa(rekap.siswa.id, setRiasecDocs) : undefined), [rekap?.siswa.id]);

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
  const [choices, setChoices] = useState<SnbtStrategyChoice[]>(existing?.choices ?? []);
  const [completedHabits, setCompletedHabits] = useState<string[]>(existing?.completedHabits ?? []);
  const [pickerProdiId, setPickerProdiId] = useState(PRODI_LIST[0]?.id ?? "");

  useEffect(() => {
    const p = plans.get(siswaId);
    const fallbackCohort: SnbtStrategyPlan["cohortGroup"] =
      rekap?.eligible === "Eligible" ? "transisi_gagal_snbp" : "non_eligible_awal";
    setCohortGroup(p?.cohortGroup ?? fallbackCohort);
    setSprintMode(p?.sprintMode ?? (fallbackCohort === "transisi_gagal_snbp" ? "emergency_4w" : "regular_12w"));
    setRegStatus(p?.utbkRegistrationStatus ?? "belum");
    setChoices(p?.choices ?? []);
    setCompletedHabits(p?.completedHabits ?? []);
  }, [siswaId, plans, rekap?.eligible]);

  const kodeRiasec = riasecDocs.filter((h) => !h.flagTesUlang).at(-1)?.kode ?? null;
  const toList = useMemo(() => {
    void syncVer;
    return getTO(siswaId);
  }, [siswaId, syncVer]);
  const lastTo = toList.at(-1);
  const parentAlign = parentMap.get(siswaId);
  const savedTargetPrediksi = useMemo(() => {
    void syncVer;
    return getPilihanTargetSiswa(siswaId);
  }, [siswaId, syncVer]);
  const rataTo = useMemo(() => {
    if (!lastTo) return null;
    const vals = SUBTES.map((s) => Number(lastTo.skor[s.key] ?? 0)).filter((v) => v > 0);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }, [lastTo]);

  const validasi = useMemo(() => validasiKomposisiSnbt(choices), [choices]);
  const prioritasSubtes = useMemo(
    () =>
      hitungPrioritasSubtesSnbt(
        lastTo?.skor as Partial<Record<SubtesSnbtKey, number>> | undefined,
        rekap?.siswa.jurusan === "IPS" ? "Soshum" : "Saintek",
      ),
    [lastTo, rekap?.siswa.jurusan],
  );

  const overrides = kodeOverrides;

  const prodiPickerOptions = useMemo(() => {
    void syncVer;
    return PRODI_LIST.slice(0, 600).map((p) => {
      const ptn = ptnById(p.ptnId);
      return {
        id: p.id,
        label: `[${deteksiJenjangProdi(p)}] ${ptn?.singkatan ?? p.ptnId.toUpperCase()} — ${p.nama} (Target ~${targetIrtOfProdi(p, ptn)} IRT)`,
      };
    });
  }, [syncVer]);

  function buildChoiceFromProdiId(prodiId: string, order: 1 | 2 | 3 | 4): SnbtStrategyChoice | null {
    const pr = PRODI_LIST.find((p) => p.id === prodiId);
    if (!pr) return null;
    const ptn = ptnById(pr.ptnId);
    const kodeP = overrides.get(pr.id)?.kodeRiasec ?? tebakKodeProdi(pr.nama);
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
      setMsg("Target Pilihan 1 & 2 diimpor dari AI Prediksi SNBP.");
    }
  }

  function tambahPilihan() {
    if (choices.length >= 4 || choices.some((c) => c.prodiId === pickerProdiId)) return;
    const c = buildChoiceFromProdiId(pickerProdiId, (choices.length + 1) as 1 | 2 | 3 | 4);
    if (!c) return;
    setChoices([...choices, c]);
  }

  function hapusPilihan(order: number) {
    setChoices(
      choices
        .filter((c) => c.order !== order)
        .map((c, idx) => ({ ...c, order: (idx + 1) as 1 | 2 | 3 | 4 })),
    );
  }

  function aktifkanRapidTransition() {
    setCohortGroup("transisi_gagal_snbp");
    setSprintMode("emergency_4w");
    setMsg("Rapid Transition Mode aktif (Sprint Intensif 4 Minggu berbasis profil RIASEC & gap subtes TO).");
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
      utbkRegistrationStatus: regStatus,
      updatedAt: new Date().toISOString(),
    });
    setMsg("Rencana 4 Pilihan SNBT & Sprint Belajar tersimpan ke Firestore.");
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Persiapan UTBK-SNBT & Jalur Akselerasi Potensi"
          description="Smart 4-Choice SNPMB 2027 Validator, Rapid Transition Mode pasca-SNBP, dan Adaptive 7-Subtest Study Sprint."
          badge={
            cohortGroup === "non_eligible_awal"
              ? "Jalur Akselerasi Tes & Potensi (12–16 Mg)"
              : "Rapid Transition Mode (4–6 Mg)"
          }
          actions={
            <div className="flex flex-wrap gap-2">
              {savedTargetPrediksi?.p1ProdiId && (
                <Button variant="outline" size="sm" onClick={imporTargetDariPrediksi}>
                  Impor Target dari Prediksi
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={aktifkanRapidTransition}>
                1-Klik Rapid Transition Mode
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
          <Panel title="Pilih Siswa">
            <select
              value={siswaId}
              onChange={(e) => setSiswaId(e.target.value)}
              className="w-full max-w-md rounded-md border bg-background px-3 py-2 text-sm"
            >
              {rekapAll.map((r) => (
                <option key={r.siswa.id} value={r.siswa.id}>
                  {r.siswa.nama} ({r.siswa.kelas} · Skor Rapor {r.skor.toFixed(1)})
                </option>
              ))}
            </select>
          </Panel>
        )}

        <div className="grid gap-3 sm:grid-cols-4">
          <StatCard label="Skor TO Terakhir" value={rataTo != null ? String(rataTo) : "Belum TO"} hint="Skala IRT 0–1000" />
          <StatCard label="Target Pilihan 1" value={choices[0] ? String(choices[0].targetIrtScore) : "—"} hint={choices[0] && rataTo != null ? `Gap: ${choices[0].targetIrtScore - rataTo} poin` : "Pilih Prodi"} />
          <StatCard label="Validitas 4 Pilihan" value={validasi.valid ? "Sah SNPMB" : "Cek Aturan"} hint={`S1: ${validasi.s1Count} · D4: ${validasi.d4Count} · D3: ${validasi.d3Count}`} />
          <StatCard label="Profil RIASEC" value={kodeRiasec ?? "Belum Tes"} hint={prioritasSubtes.length ? `Fokus: ${prioritasSubtes.join(", ")}` : ""} />
        </div>

        <Panel
          title="Smart 4-Choice Builder (Validator Aturan SNPMB 2027)"
          description="Maksimal 2 prodi S1; jika memilih 4 program studi wajib menyertakan minimal 1 D3 dan 2 vokasi (D4/D3)."
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-sm">
              <select
                value={pickerProdiId}
                onChange={(e) => setPickerProdiId(e.target.value)}
                className="min-w-72 flex-1 rounded-md border bg-background px-3 py-2 text-xs"
              >
                {prodiPickerOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <Button type="button" size="sm" disabled={choices.length >= 4} onClick={tambahPilihan}>
                + Tambah ke Pilihan ({choices.length}/4)
              </Button>
            </div>

            {!validasi.valid && choices.length > 0 && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-900 dark:text-rose-200">
                <b>Peringatan Regulasi SNPMB:</b>
                <ul className="mt-1 list-disc pl-4">
                  {validasi.alasan.map((a) => <li key={a}>{a}</li>)}
                </ul>
              </div>
            )}

            {parentAlign && !parentAlign.hasKipkEligibility && choices.some((c) => {
              const pr = PRODI_LIST.find((p) => p.id === c.prodiId);
              const fin = pr ? resolveFinanceOfProdi(financeMap, pr, ptnById(pr.ptnId)) : null;
              return fin && parentAlign.maxAffordableUkt > 0 && fin.uktMax > parentAlign.maxAffordableUkt * 1.5;
            }) && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200">
                <b>Selisih Anggaran Orang Tua:</b> Salah satu pilihan melebihi kesanggupan UKT orang tua ({formatRupiah(parentAlign.maxAffordableUkt)}/sem tanpa KIP-K).{" "}
                <Link to="/parent-align" search={{ siswa: siswaId }} className="underline font-semibold">
                  Diskusikan di Hub Orang Tua ↗
                </Link>
              </div>
            )}
            {validasi.saranSlot.length > 0 && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                <b>Saran Kalibrasi Slot:</b>
                <ul className="mt-1 list-disc pl-4">
                  {validasi.saranSlot.map((s) => <li key={s}>{s}</li>)}
                </ul>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              {choices.map((c) => {
                const prodiObj = PRODI_LIST.find((p) => p.id === c.prodiId);
                const ptnObj = prodiObj ? ptnById(prodiObj.ptnId) : undefined;
                const fin = prodiObj ? resolveFinanceOfProdi(financeMap, prodiObj, ptnObj) : null;
                return (
                  <div key={c.prodiId} className="rounded-lg border p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">
                        Pilihan {c.order} · {c.ptnSingkatan}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Pill tone="info">{c.jenjang}</Pill>
                        {c.acceptsKipk ? <Pill tone="success">KIP-K Kl.{fin?.kipkLivingCluster ?? 2}</Pill> : <Pill tone="warning">APBN</Pill>}
                        <button onClick={() => hapusPilihan(c.order)} className="text-destructive underline">
                          Hapus
                        </button>
                      </div>
                    </div>
                    <p className="text-sm font-semibold">{c.prodiNama}</p>
                    <p className="text-muted-foreground">
                      Target IRT: <b>{c.targetIrtScore}</b> · Kongruensi RIASEC: <b>{c.riasecCongruence}%</b>
                      {c.requiresPortfolio && " · Wajib Portofolio"}
                    </p>
                    {fin && (
                      <div className="space-y-0.5 text-[11px] text-muted-foreground">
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
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel
            title="Adaptive 7-Subtest Study Sprint & Micro-Habit"
            description="Mengambil data Try Out terbaru dan memfokuskan latihan anti-burnout pada 3 subtes paling prioritas."
          >
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {SUBTES.map((s) => {
                  const val = lastTo?.skor[s.key] ?? 0;
                  const isPrio = prioritasSubtes.includes(s.key as SubtesSnbtKey);
                  return (
                    <div
                      key={s.key}
                      className={`rounded-md border p-2 ${isPrio ? "border-amber-500 bg-amber-500/10" : "bg-muted/30"}`}
                    >
                      <div className="font-bold">{s.key}</div>
                      <div className="mt-0.5 text-sm font-semibold">{val || "—"}</div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2 pt-2">
                <p className="font-semibold">Micro-Habit Mingguan ({sprintMode === "emergency_4w" ? "Sprint 4–6 Minggu" : "Sprint 12–16 Minggu"}):</p>
                {prioritasSubtes.map((sub) => (
                  <div key={sub} className="rounded-lg border p-2.5 space-y-1">
                    <p className="font-semibold text-primary">Prioritas Subtes {sub}</p>
                    {HABIT_LIBRARY[sub].map((h) => {
                      const key = `${sub}:${h}`;
                      const checked = completedHabits.includes(key);
                      return (
                        <label key={key} className="flex items-center gap-2 cursor-pointer">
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
                          />
                          <span className={checked ? "line-through text-muted-foreground" : ""}>{h}</span>
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </Panel>

          <Panel title="Status Administrasi & Registrasi UTBK">
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-muted-foreground font-semibold">Mode Pendampingan</span>
                <select
                  value={cohortGroup}
                  onChange={(e) => setCohortGroup(e.target.value as SnbtStrategyPlan["cohortGroup"])}
                  className="w-full rounded-md border bg-background px-2.5 py-2"
                >
                  <option value="non_eligible_awal">Jalur Akselerasi Tes &amp; Potensi (Start Awal 12–16 Mg)</option>
                  <option value="transisi_gagal_snbp">Rapid Transition Mode (Pasca-SNBP 4–6 Mg)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-muted-foreground font-semibold">Progres Pendaftaran UTBK-SNBT</span>
                <select
                  value={regStatus}
                  onChange={(e) => setRegStatus(e.target.value as SnbtStrategyPlan["utbkRegistrationStatus"])}
                  className="w-full rounded-md border bg-background px-2.5 py-2"
                >
                  <option value="belum">Belum Daftar Akun</option>
                  <option value="akun_aktif">Akun SNPMB Permanen</option>
                  <option value="terdaftar">Sudah Terdaftar UTBK &amp; Pilih Pusat</option>
                  <option value="kartu_cetak">Kartu Ujian Sudah Dicetak</option>
                </select>
              </label>

              {msg && <p role="status" className="font-medium text-emerald-700">{msg}</p>}
            </div>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
