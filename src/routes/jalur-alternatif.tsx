// /jalur-alternatif — 5 Jalur Terstruktur Pasca-SNBP & 1-Click Auto CV Builder (A4 PDF) (v3.0).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, RefreshCw, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { PRODI_LIST, PTN_LIST, SISWA, getSiswaVersion, ptnById, subscribeSiswa, useProfilSekolah } from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getRekap } from "@/lib/analysis";
import { printReport } from "@/lib/export";
import { NAMA_TIPE, type Tipe } from "@/lib/riasec";
import { dengarHasilSiswa, type RiasecHasilDoc } from "@/lib/riasec-firestore";
import {
  BEASISWA_RESMI,
  PTS_MITRA_RESMI,
  rekomendasiBeasiswaUntukSiswa,
  resolveBeasiswaResmiList,
  type BeasiswaResmi,
  type ResolvedBeasiswa,
} from "@/data/beasiswa-resmi";
import {
  ATURAN_PTN_PTKIN_PTS,
  MATRIKS_LINTAS_JALUR_LULUS_SNBP,
} from "@/data/regulasi-snpmb";
import {
  dengarBeasiswaUpdates,
  dengarLiveProbeCache,
  jalankanProbePortalResmi,
  maybeAutoRefreshLiveUpdates,
  parseScholarshipAnnouncementLocally,
  simpanBeasiswaCustom,
  simpanBeasiswaOverride,
  type BeasiswaUpdateBundle,
} from "@/lib/live-sync";
import { mintaEkstrakPengumumanResmiAI } from "@/lib/gemini";
import { addCustomJadwal } from "@/lib/jadwal";
import {
  OFFICIAL_PTN_PROFILES,
  formatIpiRingkas,
  formatRupiah,
  formatRupiahJuta,
  formatUktRingkas,
  getKipkAndLivingProfile,
  getPddiktiUrlForPtn,
  normalizeWebsiteUrl,
  resolveFinanceOfProdi,
} from "@/lib/ptn-finance";
import {
  dengarPsikotesSiswa,
  dengarSemuaAlternativePathways,
  dengarSemuaParentAlignment,
  dengarSemuaProdiFinance,
  dengarSemuaSnbtPlans,
  simpanAlternativePathway,
} from "@/lib/v3-store";
import type {
  AlternativePathway,
  AlternativePrimaryPath,
  LiveProbeCacheDoc,
  ParentAlignment,
  PsikotesRecord,
  PtnProdiFinance,
  SnbtStrategyPlan,
} from "@/types/v3";

export const Route = createFileRoute("/jalur-alternatif")({ component: HalamanJalurAlternatif });

type FilterBeasiswa = "semua" | "buka_segera" | "camaba" | "ongoing" | "pemerintah_nu" | "bumn_ln";

function HalamanJalurAlternatif() {
  const { session } = useAuth();
  const profil = useProfilSekolah();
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
  const [altMap, setAltMap] = useState<Map<string, AlternativePathway>>(new Map());
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [parentMap, setParentMap] = useState<Map<string, ParentAlignment>>(new Map());
  const [snbtMap, setSnbtMap] = useState<Map<string, SnbtStrategyPlan>>(new Map());
  const [riasecDocs, setRiasecDocs] = useState<RiasecHasilDoc[]>([]);
  const [psiRec, setPsiRec] = useState<PsikotesRecord | undefined>();
  const [tab, setTab] = useState<"ptkin" | "mandiri" | "vokasi" | "pts" | "cv">("ptkin");
  const [filterBeasiswa, setFilterBeasiswa] = useState<FilterBeasiswa>("semua");
  const [showCvPrint, setShowCvPrint] = useState(false);

  const [primaryPath, setPrimaryPath] = useState<AlternativePrimaryPath>("PTKIN");
  const [scholarships, setScholarships] = useState<string[]>([]);
  const [physicalOk, setPhysicalOk] = useState(false);
  const [readiness, setReadiness] = useState<AlternativePathway["readinessStatus"]>("belum_mulai");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");

  const canManageUpdates = session?.role === "admin_bk" || session?.role === "wali_kelas";
  const [beasiswaBundle, setBeasiswaBundle] = useState<BeasiswaUpdateBundle>({
    overrides: {},
    customItems: [],
    updatedAt: "",
  });
  const [probeCache, setProbeCache] = useState<LiveProbeCacheDoc>({
    uktResults: {},
    beasiswaResults: {},
    autoIntervalHours: 24,
    updatedAt: "",
  });
  const [probingBeasiswa, setProbingBeasiswa] = useState(false);
  const [beasiswaSyncMsg, setBeasiswaSyncMsg] = useState("");
  const [editingBeasiswa, setEditingBeasiswa] = useState<ResolvedBeasiswa | null>(null);
  const [addingBeasiswaOpen, setAddingBeasiswaOpen] = useState(false);

  // State modal pembaruan beasiswa
  const [rawAnnText, setRawAnnText] = useState("");
  const [extractingBeaAi, setExtractingBeaAi] = useState(false);
  const [ovStatus, setOvStatus] = useState<"dibuka" | "segera" | "tutup" | "pantau">("dibuka");
  const [ovJadwal, setOvJadwal] = useState("");
  const [ovMulai, setOvMulai] = useState("");
  const [ovSelesai, setOvSelesai] = useState("");
  const [ovManfaat, setOvManfaat] = useState("");
  const [ovPortal, setOvPortal] = useState("");
  const [ovCatatan, setOvCatatan] = useState("");
  const [syncToKalender, setSyncToKalender] = useState(true);

  // State modal tambah beasiswa baru
  const [newNama, setNewNama] = useState("");
  const [newPenyelenggara, setNewPenyelenggara] = useState("");
  const [newKategori, setNewKategori] = useState<BeasiswaResmi["kategori"]>("Pemerintah Pusat");
  const [newTahap, setNewTahap] = useState<BeasiswaResmi["tahap"]>("Kelas XII / Camaba");
  const [newSifat, setNewSifat] = useState<BeasiswaResmi["sifatJaminan"]>("Full Funding (UKT + Biaya Hidup)");
  const [newManfaat, setNewManfaat] = useState("");
  const [newJadwal, setNewJadwal] = useState("");
  const [newPortal, setNewPortal] = useState("https://");

  useEffect(() => dengarSemuaAlternativePathways(setAltMap), []);
  useEffect(() => dengarSemuaProdiFinance(setFinanceMap), []);
  useEffect(() => dengarSemuaParentAlignment(setParentMap), []);
  useEffect(() => dengarSemuaSnbtPlans(setSnbtMap), []);
  useEffect(() => dengarBeasiswaUpdates(setBeasiswaBundle), []);
  useEffect(() => dengarLiveProbeCache(setProbeCache), []);
  useEffect(() => {
    if (canManageUpdates && tab === "pts") {
      void maybeAutoRefreshLiveUpdates("beasiswa");
    }
  }, [canManageUpdates, tab]);
  const activeAltSiswaId = rekap?.siswa.id;
  useEffect(() => (activeAltSiswaId ? dengarHasilSiswa(activeAltSiswaId, setRiasecDocs) : undefined), [activeAltSiswaId]);
  useEffect(() => (activeAltSiswaId ? dengarPsikotesSiswa(activeAltSiswaId, setPsiRec) : undefined), [activeAltSiswaId]);

  useEffect(() => {
    const a = altMap.get(siswaId);
    setPrimaryPath(a?.primaryPath ?? "PTKIN");
    setScholarships(a?.targetScholarships ?? []);
    setPhysicalOk(Boolean(a?.physicalChecklistOk));
    setReadiness(a?.readinessStatus ?? "belum_mulai");
    setNotes(a?.careerNotes ?? "");
  }, [siswaId, altMap]);

  const latestRiasec = riasecDocs.filter((h) => !h.flagTesUlang).at(-1);

  const ptkinProdis = useMemo(
    () => {
      void syncVer;
      return PRODI_LIST.filter((p) => ptnById(p.ptnId)?.jenis === "PTKIN")
        .slice(0, 12)
        .map((p) => ({ p, ptn: ptnById(p.ptnId)! }));
    },
    [syncVer],
  );

  const mandiriRamah = useMemo(
    () => {
      void syncVer;
      return PRODI_LIST.filter((p) => {
        const ptn = ptnById(p.ptnId);
        const fin = resolveFinanceOfProdi(financeMap, p, ptn);
        return (fin.ipiMandiriMin ?? 0) <= 15_000_000 && fin.acceptsKipk;
      })
        .slice(0, 12)
        .map((p) => ({ p, ptn: ptnById(p.ptnId)!, fin: resolveFinanceOfProdi(financeMap, p, ptnById(p.ptnId)) }));
    },
    [syncVer, financeMap],
  );

  const vokasiKedinasan = useMemo(
    () => {
      void syncVer;
      return PTN_LIST.filter((p) => p.jenis === "Politeknik" || p.jenis === "Kedinasan").slice(0, 14);
    },
    [syncVer],
  );
  const parentAlign = parentMap.get(siswaId);
  const snbtPlan = snbtMap.get(siswaId);

  const beasiswaDinamis = useMemo(
    () =>
      resolveBeasiswaResmiList({
        overrides: beasiswaBundle.overrides,
        customItems: beasiswaBundle.customItems,
        probeMap: probeCache.beasiswaResults,
      }),
    [beasiswaBundle, probeCache.beasiswaResults],
  );

  const beasiswaTerurut = useMemo(
    () =>
      rekomendasiBeasiswaUntukSiswa({
        hasKipk: parentAlign?.hasKipkEligibility,
        rataRapor: rekap?.skor ?? 0,
        isPtkinTarget: primaryPath === "PTKIN",
        isVokasiOrKerja: primaryPath === "VOKASI_KEDINASAN" || primaryPath === "KERJA_WIRAUSAHA",
        list: beasiswaDinamis,
      }),
    [parentAlign?.hasKipkEligibility, rekap?.skor, primaryPath, beasiswaDinamis],
  );

  const beasiswaFiltered = useMemo(() => {
    return beasiswaTerurut.filter((b: ResolvedBeasiswa) => {
      if (filterBeasiswa === "buka_segera") {
        return b.statusTerbaru === "dibuka" || b.statusTerbaru === "segera";
      }
      if (filterBeasiswa === "camaba") {
        return b.tahap === "Kelas XII / Camaba" || b.tahap === "Persiapan PTN (Kelas XI–XII)" || b.tahap === "Mahasiswa Baru (Sem 1)";
      }
      if (filterBeasiswa === "ongoing") return b.tahap === "Mahasiswa Aktif (Sem 2–5)";
      if (filterBeasiswa === "pemerintah_nu") {
        return b.kategori === "Pemerintah Pusat" || b.kategori === "Pemda Jabar / Zakat / NU";
      }
      if (filterBeasiswa === "bumn_ln") {
        return b.kategori === "BUMN & Korporasi" || b.kategori === "Luar Negeri";
      }
      return true;
    });
  }, [beasiswaTerurut, filterBeasiswa]);

  const radarOpsi = useMemo(() => {
    const names = beasiswaDinamis.map((b) => b.nama);
    const extras = scholarships.filter((s) => !names.includes(s));
    return [...names, ...extras];
  }, [scholarships, beasiswaDinamis]);

  function bukaEditorBeasiswa(b: ResolvedBeasiswa) {
    setEditingBeasiswa(b);
    setRawAnnText("");
    setOvStatus(b.statusTerbaru);
    setOvJadwal(b.estimasiJadwal);
    setOvMulai(b.mulaiISO ?? "");
    setOvSelesai(b.selesaiISO ?? "");
    setOvManfaat(b.ringkasanManfaat);
    setOvPortal(b.portalResmiUrl);
    setOvCatatan(b.catatanPembaruan ?? "");
    setSyncToKalender(Boolean(b.mulaiISO && b.selesaiISO));
  }

  async function simpanPembaruanBeasiswa() {
    if (!editingBeasiswa) return;
    await simpanBeasiswaOverride({
      id: editingBeasiswa.id,
      statusPendaftaran: ovStatus,
      estimasiJadwalBaru: ovJadwal.trim() || undefined,
      mulaiISO: ovMulai.trim() || undefined,
      selesaiISO: ovSelesai.trim() || undefined,
      ringkasanManfaatBaru: ovManfaat.trim() || undefined,
      portalResmiUrlBaru: ovPortal.trim().startsWith("https://") ? ovPortal.trim() : undefined,
      catatanPembaruan: ovCatatan.trim() || undefined,
      sumberVerifikasi: "Pembaruan Terverifikasi BK",
      updatedBy: session?.nama ?? session?.username ?? "Guru BK",
      updatedAt: new Date().toISOString(),
    });
    if (syncToKalender && ovMulai && ovSelesai) {
      addCustomJadwal({
        kategori: "Beasiswa",
        judul: editingBeasiswa.nama,
        periodeLabel: ovJadwal.trim() || `${ovMulai} – ${ovSelesai}`,
        mulaiISO: ovMulai,
        selesaiISO: ovSelesai,
        penting: true,
        penyelenggara: editingBeasiswa.penyelenggara,
        sasaran: editingBeasiswa.tahap,
        catatan: ovCatatan.trim() || editingBeasiswa.ringkasanManfaat,
        portalUrl: ovPortal.trim() || editingBeasiswa.portalResmiUrl,
      });
    }
    setBeasiswaSyncMsg(`Informasi ${editingBeasiswa.nama} diperbarui ke Firestore secara real-time.`);
    setEditingBeasiswa(null);
  }

  async function simpanBeasiswaBaru() {
    if (!newNama.trim() || !newPortal.trim().startsWith("https://")) {
      setBeasiswaSyncMsg("Nama beasiswa dan portal resmi HTTPS wajib diisi.");
      return;
    }
    const id = `custom-bea-${Date.now()}`;
    await simpanBeasiswaCustom({
      id,
      nama: newNama.trim(),
      penyelenggara: newPenyelenggara.trim() || "Instansi Resmi",
      kategori: newKategori,
      tahap: newTahap,
      sifatJaminan: newSifat,
      ringkasanManfaat: newManfaat.trim() || "Sesuai pengumuman resmi penyelenggara.",
      syaratUtama: ["Memenuhi persyaratan resmi pada portal instansi penyelenggara."],
      dokumenWajib: ["Identitas (KTP/KK), rapor/SKL, & dokumen sesuai pengumuman resmi"],
      estimasiJadwal: newJadwal.trim() || "Mengikuti pengumuman resmi siklus berjalan",
      bisaDobel: false,
      catatanPenting: "Ditambahkan langsung oleh Guru BK dari rujukan portal resmi.",
      portalResmiUrl: newPortal.trim(),
      cocokUntuk: ["Prestasi / Nilai Tinggi", "Ekonomi / DTKS"],
    });
    setBeasiswaSyncMsg(`Beasiswa resmi baru "${newNama.trim()}" dipublikasikan ke seluruh perangkat.`);
    setAddingBeasiswaOpen(false);
    setNewNama("");
    setNewManfaat("");
    setNewJadwal("");
  }

  function toggleBeasiswaRadar(nama: string) {
    setScholarships((prev) => (prev.includes(nama) ? prev.filter((x) => x !== nama) : [...prev, nama]));
  }

  async function simpanJalur() {
    await simpanAlternativePathway({
      siswaId,
      primaryPath,
      targetScholarships: scholarships,
      physicalChecklistOk: physicalOk,
      readinessStatus: readiness,
      careerNotes: notes,
      updatedAt: new Date().toISOString(),
    });
    setMsg("Rencana jalur alternatif & beasiswa tersimpan.");
  }

  const s = rekap.siswa;

  return (
    <AppShell>
      {/* Print-only atau Preview CV A4 Modern */}
      <div className={showCvPrint ? "mb-8 block" : "hidden print:block"}>
        <div className="mx-auto max-w-[210mm] rounded-xl border bg-white p-8 text-neutral-900 shadow-sm print:border-none print:shadow-none">
          <div className="flex items-start justify-between border-b-2 border-emerald-700 pb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950">{s.nama}</h2>
              <p className="text-xs text-neutral-600 mt-0.5">
                Lulusan {profil.nama} · Jurusan {s.jurusan} ({s.kelas})
              </p>
              <p className="text-xs text-neutral-600">
                {s.alamat} · HP: {s.hp || "—"} · NISN: {s.nisn}
              </p>
            </div>
            <div className="text-right text-xs">
              {latestRiasec && (
                <div className="rounded-lg bg-emerald-50 px-3 py-1.5 border border-emerald-200">
                  <span className="font-semibold text-emerald-900">Profil Minat Holland: {latestRiasec.kode}</span>
                  <div className="text-[11px] text-emerald-800">
                    {latestRiasec.kode
                      .split("")
                      .map((k) => NAMA_TIPE[k as Tipe]?.nama)
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2 text-xs">
            <div className="space-y-3">
              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1">
                Ringkasan Akademik &amp; Potensi
              </h3>
              <p>Rata-rata Nilai Rapor (S1–S4): <b>{rekap.skor.toFixed(1)}</b> ({rekap.trendLabel})</p>
              <p>Mapel Unggulan: <b>{rekap.terkuat.mapel}</b> ({rekap.terkuat.nilai})</p>
              {psiRec && (
                <p>
                  Gaya Belajar: <b>{psiRec.learningStyle}</b> · Bakat: <b>{psiRec.dominantAptitudes.join(", ")}</b>
                </p>
              )}

              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1 pt-2">
                Pengalaman Organisasi &amp; Kepemimpinan
              </h3>
              {s.organisasi.length ? (
                <ul className="list-disc pl-4 space-y-1">
                  {s.organisasi.map((o, i) => <li key={i}>{o}</li>)}
                </ul>
              ) : (
                <p className="text-neutral-500 italic">Aktif kegiatan belajar &amp; ekstrakurikuler sekolah.</p>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1">
                Prestasi &amp; Penghargaan
              </h3>
              {s.prestasi.length ? (
                <ul className="list-disc pl-4 space-y-1">
                  {s.prestasi.map((p, i) => <li key={i}>{p}</li>)}
                </ul>
              ) : (
                <p className="text-neutral-500 italic">Portofolio akademik siap dilengkapi dengan sertifikat pelatihan/BLK.</p>
              )}

              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1 pt-2">
                Fokus Rencana Karir &amp; Studi
              </h3>
              <p>Jalur Fokus: <b>{primaryPath}</b> · Kesiapan: <b>{readiness}</b></p>
              {notes && <p className="text-neutral-700">{notes}</p>}
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={() => setShowCvPrint(false)}>
              Tutup Preview
            </Button>
            <Button size="sm" onClick={printReport}>
              Cetak / Simpan CV A4 PDF
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-6 print:hidden">
        <PageHeader
          title="Jalur Alternatif Terstruktur & Auto CV Builder"
          description="Routing PTKIN, Mandiri Ramah Biaya, Vokasi/Kedinasan, PTS + Beasiswa, Kerja/Wirausaha, dan generator CV PDF 1-Klik."
          badge="5 Jalur + CV A4"
          actionsPlacement="below"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowCvPrint((v) => !v)}>
                {showCvPrint ? "Tutup Preview CV" : "1-Klik Buat CV A4 (PDF)"}
              </Button>
              <Button size="sm" onClick={simpanJalur}>
                Simpan Rencana Jalur
              </Button>
            </div>
          }
        />

        {!isSiswa && (
          <Panel compact title="Pilih Siswa">
            <select
              aria-label="Pilih siswa untuk jalur alternatif"
              value={siswaId}
              onChange={(e) => setSiswaId(e.target.value)}
              className="h-9 w-full max-w-md rounded-lg border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
            >
              {rekapAll.map((r) => (
                <option key={r.siswa.id} value={r.siswa.id}>
                  {r.siswa.nama} ({r.siswa.kelas})
                </option>
              ))}
            </select>
          </Panel>
        )}

        <Panel
          compact
          title="Penetapan Jalur Utama & Progres Siswa"
          description={
            parentAlign || snbtPlan
              ? `Hub Ortu: ${parentAlign ? `${parentAlign.parentExpectedPath} · Maks UKT ${formatRupiahJuta(parentAlign.maxAffordableUkt)}${parentAlign.hasKipkEligibility ? " (KIP-K)" : ""}` : "Belum diisi"} · Strategi SNBT: ${snbtPlan ? `${snbtPlan.choices.length} pilihan` : "Belum disusun"}`
              : undefined
          }
        >
          <div className="grid gap-3 md:grid-cols-3 text-xs">
            <label className="space-y-1">
              <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Jalur Alternatif Fokus</span>
              <select
                value={primaryPath}
                onChange={(e) => setPrimaryPath(e.target.value as AlternativePrimaryPath)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
              >
                <option value="PTKIN">SPAN-PTKIN &amp; UM-PTKIN</option>
                <option value="MANDIRI">Seleksi Mandiri PTN Ramah Biaya</option>
                <option value="VOKASI_KEDINASAN">Politeknik, Vokasi &amp; Kedinasan</option>
                <option value="PTS">PTS Unggulan &amp; Beasiswa</option>
                <option value="KERJA_WIRAUSAHA">Kerja, BLK, Sertifikasi &amp; Wirausaha</option>
                <option value="GAP_YEAR">Gap Year Terstruktur</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Status Kesiapan</span>
              <select
                value={readiness}
                onChange={(e) => setReadiness(e.target.value as AlternativePathway["readinessStatus"])}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
              >
                <option value="belum_mulai">Belum Mulai</option>
                <option value="proses">Sedang Riset &amp; Berkas</option>
                <option value="terdaftar">Sudah Mendaftar</option>
                <option value="diterima">Diterima</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Catatan Rencana Karir</span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="cth: Fokus UIN Cirebon & JFLS"
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
              />
            </label>
          </div>
          {msg && <p role="status" className="mt-2 text-xs font-medium text-emerald-700">{msg}</p>}
        </Panel>

        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ["ptkin", "1. PTKIN (SPAN & UM)"],
            ["mandiri", "2. Mandiri PTN Ramah Biaya"],
            ["vokasi", "3. Politeknik & Kedinasan (R/C/I)"],
            ["pts", "4. PTS & Radar Beasiswa"],
            ["cv", "5. Kerja, BLK, Wirausaha & CV PDF"],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-lg border px-3 py-2 font-semibold ${
                tab === k ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {tab === "ptkin" && (
          <Panel
            title="Jalur PTKIN (SPAN-PTKIN & UM-PTKIN)"
            description="Jembatan langsung menuju kampus Islam negeri berbasis PDSS & ujian SSE tanpa memengaruhi kuota SNBP."
            actions={
              !isSiswa ? (
                <Link to="/span" className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                  Buka Berkas PDSS SPAN (/span) →
                </Link>
              ) : undefined
            }
          >
            <div className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs space-y-1">
              <p className="font-bold text-foreground">
                Aturan Resmi SPAN-PTKIN &amp; UM-PTKIN Terbaru (Kemenag RI)
              </p>
              <p className="text-muted-foreground leading-relaxed">
                • <b>SPAN-PTKIN:</b> Bebas biaya daftar, memilih <b>maksimal 3 PTKIN</b> dengan <b>minimal 1 prodi</b>{" "}
                per PTKIN (menggantikan aturan lama 2 PTKIN &times; 2 prodi). Bila lolos bersamaan dengan SNBP, wajib
                memilih salah satu agar tidak mengganggu status PDDikti &amp; indeks sekolah.<br />
                • <b>UM-PTKIN &amp; KIP-K Kemenag:</b> Ujian tulis SSE untuk lulusan 3 tahun terakhir (maks. 3 prodi).
                Pendaftaran KIP-K Kemenag dikelola terpisah di <code>kip-kuliah.kemenag.go.id</code>.
              </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {ptkinProdis.map(({ p, ptn }) => {
                const fin = resolveFinanceOfProdi(financeMap, p, ptn);
                return (
                  <div key={p.id} className="rounded-lg border p-3 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="font-bold">{ptn.singkatan} · {ptn.provinsi}</p>
                      <Pill tone="success">KIP-K Kl.{fin.kipkLivingCluster ?? 2}</Pill>
                    </div>
                    <p className="font-medium text-sm">{p.nama}</p>
                    <p className="text-muted-foreground">
                      UKT: <b>{formatUktRingkas(fin)}</b> · {formatIpiRingkas(fin)}
                    </p>
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground pt-0.5">
                      <span>{fin.skRektorRef ?? "KMA RI No. 368/2024"}</span>
                      <a href={fin.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                        Portal ↗
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        )}

        {tab === "mandiri" && (
          <Panel
            title="Seleksi Mandiri PTN Ramah Biaya (IPI Terjangkau / KIP-K)"
            description="Menampilkan jalur mandiri dengan IPI awal terjangkau (≤ Rp 15 jt) atau kampus sistem UKT murni tanpa uang pangkal, didukung rujukan SK Rektor & KIP-K."
          >
            <div className="mb-3 grid gap-2.5 md:grid-cols-3 text-xs">
              {ATURAN_PTN_PTKIN_PTS.filter((r) => r.kategori === "PTN" || r.kategori === "KIP-K").map((rule) => (
                <div key={rule.id} className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-foreground">{rule.judul}</span>
                    <Pill tone={rule.kategori === "KIP-K" ? "success" : "info"}>{rule.kategori}</Pill>
                  </div>
                  <p className="text-muted-foreground leading-snug">{rule.aturanInti}</p>
                  <p className="text-[11px] font-medium text-primary/90">{rule.implikasiSiswa}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {mandiriRamah.map(({ p, ptn, fin }) => (
                <div key={p.id} className="rounded-lg border p-3 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold">{ptn.singkatan}</span>
                    <Pill tone="success">KIP-K {formatRupiah(fin.kipkLivingAllowanceMonthly ?? 950_000)}/bln</Pill>
                  </div>
                  <p className="font-medium text-sm">{p.nama}</p>
                  <p className="text-muted-foreground">
                    UKT <b>{formatUktRingkas(fin)}</b> · IPI: {formatIpiRingkas(fin)}
                  </p>
                  <div className="flex items-center justify-between text-[10.5px] text-muted-foreground pt-0.5">
                    <span className="truncate max-w-[190px]">{fin.skRektorRef ?? fin.dataSource}</span>
                    <a href={fin.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline shrink-0">
                      Portal ↗
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        )}

        {tab === "vokasi" && (
          <Panel
            title="Politeknik, Vokasi & Sekolah Kedinasan (R · C · I)"
            description="Cocok untuk profil Realistik, Konvensional, dan Investigatif dengan praktik kerja & ikatan dinas CPNS."
          >
            <label className="mb-3 flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" checked={physicalOk} onChange={(e) => setPhysicalOk(e.target.checked)} />
              Saya sudah memeriksa syarat fisik Kedinasan (tinggi badan, bebas buta warna, kesamaptaan &amp; latihan SKD TWK/TIU/TKP)
            </label>
            <div className="mb-4 rounded-xl border border-border/80 bg-muted/20 p-3 text-xs space-y-2">
              <p className="font-bold text-foreground">
                Aturan Terbaru DIKDIN BKN, Poltekkes Kemenkes, &amp; Dampak Lintas Jalur SNBP
              </p>
              {ATURAN_PTN_PTKIN_PTS.filter((r) => r.kategori === "Kedinasan/Poltekkes").map((rule) => (
                <div key={rule.id} className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-2.5 space-y-1">
                  <p className="font-bold text-foreground">{rule.judul}</p>
                  <p className="text-[11px] text-muted-foreground leading-snug">{rule.aturanInti}</p>
                </div>
              ))}
              <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                {MATRIKS_LINTAS_JALUR_LULUS_SNBP.map((m) => (
                  <div key={m.jalur} className="rounded-lg border bg-background p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-foreground">{m.jalur}</span>
                      <Pill tone={m.tone}>{m.statusSetelahLolosSnbp}</Pill>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">{m.penjelasan}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {vokasiKedinasan.map((ptn) => {
                const prof = OFFICIAL_PTN_PROFILES[ptn.id];
                const living = getKipkAndLivingProfile(ptn);
                const firstBand = prof ? Object.values(prof.bands)[0] : undefined;
                return (
                  <div key={ptn.id} className="rounded-lg border p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <Pill tone={ptn.jenis === "Kedinasan" ? "warning" : "info"}>{ptn.jenis}</Pill>
                      {ptn.jenis === "Kedinasan" ? (
                        <Pill tone="success">Gratis Kuliah APBN</Pill>
                      ) : (
                        <Pill tone="muted">KIP-K Kl.{living.cluster}</Pill>
                      )}
                    </div>
                    <p className="font-bold text-sm">{ptn.nama}</p>
                    <p className="text-muted-foreground">{ptn.provinsi} · Akreditasi {ptn.akreditasi}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {ptn.jenis === "Kedinasan"
                        ? (prof?.bktNote ?? "Kuliah dibiayai penuh APBN & ikatan dinas CPNS.")
                        : firstBand
                          ? `UKT ${formatRupiahJuta(firstBand[0])} – ${formatRupiahJuta(firstBand[1])} · IPI Mandiri ${firstBand[2] === 0 ? "Rp 0" : formatRupiahJuta(firstBand[2])}`
                          : `Acuan SSBOPT Vokasi · Est. hidup ${formatRupiah(living.estimatedMonthlyLivingCost)}/bln`}
                    </p>
                    <div className="flex items-center gap-3 text-[10.5px]">
                      <a href={prof?.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                        Portal Resmi ↗
                      </a>
                      <a href={getPddiktiUrlForPtn(ptn)} target="_blank" rel="noopener noreferrer" className="text-sky-700 dark:text-sky-300 hover:underline">
                        Cek PDDikti ↗
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        )}

        {tab === "pts" && (
          <div className="space-y-4">
            <Panel
              title="Direktori Beasiswa Resmi & Terpercaya Multi-Sumber (Auto-Update Siklus & Portal Live)"
              description="Dikurasi dari portal resmi kementerian (.go.id), Pemprov Jabar (JFLS), PBNU/LP Ma'arif, BAZNAS, BUMN/Perbankan (BCA & APERTI), serta pemerintah negara tujuan. Status siklus bergulir otomatis dan pembaruan tersinkron real-time."
            >
              <div className="mb-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                <b>Verifikasi Keamanan &amp; Anti-Penipuan:</b> Seluruh beasiswa resmi di bawah <b>tidak pernah memungut biaya pengurusan pribadi / transfer ke rekening perorangan</b>. Pendaftaran wajib langsung lewat domain resmi instansi (<code>.go.id</code>, <code>.or.id</code>, <code>.ac.id</code>, atau portal korporasi resmi) serta perhatikan aturan larangan dobel beasiswa sejenis.
              </div>

              {/* Panel Status Cek Portal Resmi Otomatis (Live Edge + Firestore) */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/20 p-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    Pemantauan Siklus &amp; Portal Beasiswa Resmi ({beasiswaDinamis[0]?.siklusLabel ?? "Siklus Aktif"})
                  </p>
                  <p className="text-muted-foreground">
                    Terakhir cek otomatis portal resmi:{" "}
                    <b>
                      {probeCache.lastAutoBeasiswaCheckAt
                        ? new Date(probeCache.lastAutoBeasiswaCheckAt).toLocaleString("id-ID")
                        : "Dicek otomatis per 24 jam"}
                    </b>{" "}
                    · {Object.keys(probeCache.beasiswaResults).length} portal dipantau · Jadwal tutup/lewat otomatis diperbarui setiap hari.
                  </p>
                  {beasiswaSyncMsg && (
                    <p className="font-medium text-emerald-700 dark:text-emerald-300">{beasiswaSyncMsg}</p>
                  )}
                </div>
                {canManageUpdates && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={probingBeasiswa}
                      onClick={async () => {
                        setProbingBeasiswa(true);
                        const ids = beasiswaFiltered.slice(0, 8).map((x) => x.id);
                        const res = await jalankanProbePortalResmi({
                          kind: "beasiswa",
                          targetIds: ids.length ? ids : undefined,
                          batchSize: 8,
                        });
                        setBeasiswaSyncMsg(res.message);
                        setProbingBeasiswa(false);
                      }}
                    >
                      {probingBeasiswa ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 size-3.5" />}
                      Cek Portal Resmi (Live)
                    </Button>
                    <Button type="button" size="sm" onClick={() => setAddingBeasiswaOpen(true)}>
                      <Plus className="mr-1 size-3.5" /> Tambah Beasiswa Baru
                    </Button>
                  </div>
                )}
              </div>

              <div className="mb-4 flex flex-wrap gap-1.5 text-xs">
                {([
                  ["semua", `Semua (${beasiswaDinamis.length})`],
                  ["buka_segera", "Sedang / Segera Dibuka"],
                  ["camaba", "Untuk Kelas XII / Maba"],
                  ["ongoing", "Mahasiswa Aktif (Sem 2–5)"],
                  ["pemerintah_nu", "Pemerintah, Jabar & NU/BAZNAS"],
                  ["bumn_ln", "BCA, BUMN, Swasta & Luar Negeri"],
                ] as const).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterBeasiswa(k)}
                    className={`rounded-lg border px-2.5 py-1.5 font-semibold transition-colors ${
                      filterBeasiswa === k ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 md:grid-cols-2 text-xs">
                {beasiswaFiltered.map((b) => {
                  const chosen = scholarships.includes(b.nama);
                  const probe = b.portalProbe;
                  return (
                    <div
                      key={b.id}
                      className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                        chosen ? "border-emerald-600/60 bg-emerald-500/5" : "bg-card"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-foreground">{b.nama}</p>
                          <p className="text-[11px] text-muted-foreground">{b.penyelenggara}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {canManageUpdates && (
                            <button
                              type="button"
                              onClick={() => bukaEditorBeasiswa(b)}
                              className="rounded-md border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                            >
                              Perbarui
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleBeasiswaRadar(b.nama)}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold shrink-0 ${
                              chosen
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "bg-background hover:bg-muted"
                            }`}
                          >
                            {chosen ? "✓ Di Radar" : "+ Pilih Radar"}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        <Pill
                          tone={
                            b.statusTerbaru === "dibuka"
                              ? "success"
                              : b.statusTerbaru === "segera"
                                ? "warning"
                                : b.statusTerbaru === "tutup"
                                  ? "danger"
                                  : "info"
                          }
                        >
                          {b.statusBadgeLabel}
                        </Pill>
                        <Pill tone="info">{b.tahap}</Pill>
                        <Pill tone="success">{b.sifatJaminan}</Pill>
                        <Pill tone={b.bisaDobel ? "primary" : "muted"}>
                          {b.bisaDobel ? "Bisa Pendamping" : "Eksklusif (Non-Dobel)"}
                        </Pill>
                      </div>

                      <p className="leading-relaxed text-foreground/90">{b.ringkasanManfaat}</p>
                      {b.catatanPembaruan && (
                        <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-950 dark:text-emerald-200">
                          <b>Update Terbaru BK:</b> {b.catatanPembaruan}
                        </p>
                      )}

                      <div className="rounded-lg bg-muted/40 p-2.5 space-y-1 text-[11px]">
                        <p className="font-semibold text-foreground">Syarat Utama:</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                          {b.syaratUtama.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ul>
                        <p className="pt-1 text-muted-foreground">
                          <b>Dokumen Pokok:</b> {b.dokumenWajib.join(" · ")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px]">
                        <span className="text-muted-foreground">
                          <b>Jadwal ({b.siklusLabel}):</b> {b.estimasiJadwal}
                        </span>
                        <span className="flex items-center gap-2">
                          {probe && (
                            <span className="text-[10px] text-muted-foreground">
                              {probe.reachable
                                ? `Portal Live (${probe.detectedYears.slice(0, 2).join(", ") || "Aktif"})`
                                : "Cek Manual"}
                            </span>
                          )}
                          <a
                            href={b.portalResmiUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-primary hover:underline shrink-0"
                          >
                            Portal Resmi ↗
                          </a>
                        </span>
                      </div>
                      <p className="text-[10.5px] text-muted-foreground leading-snug">{b.catatanPenting}</p>
                    </div>
                  );
                })}
              </div>
            </Panel>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="PTS Mitra Unggulan, BUMN & Jejak Alumni Kaplongan"
                description="Seluruh PTS di bawah memiliki akreditasi resmi dan menerima jalur KIP-Kuliah maupun beasiswa yayasan/tahfidz/prestasi."
              >
                <div className="mb-3 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-[11px] space-y-1.5">
                  <p className="font-bold text-xs text-foreground">
                    Aturan Seleksi Perguruan Tinggi Swasta (PTS / LLDIKTI), APERTI BUMN, &amp; FK PTS
                  </p>
                  {ATURAN_PTN_PTKIN_PTS.filter((r) => r.kategori === "PTS").map((rule) => (
                    <p key={rule.id} className="text-muted-foreground leading-snug">
                      <b>{rule.judul}:</b> {rule.aturanInti}
                    </p>
                  ))}
                  <p className="text-emerald-800 dark:text-emerald-300 font-medium">
                    • <b>Status Lulus SNBP vs PTS:</b> Larangan SNPMB tidak memblokir pendaftaran ke PTS, namun peserta yang sudah daftar ulang di PTN SNBP lalu memilih pindah ke PTS wajib mengurus pengunduran diri resmi PTN agar NIM tidak ganda di PDDikti.
                  </p>
                </div>
                <div className="space-y-2.5 text-xs">
                  {PTS_MITRA_RESMI.map((pts) => (
                    <div key={pts.id} className="rounded-lg border p-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm">{pts.nama}</p>
                          <p className="text-[11px] text-muted-foreground">{pts.kota}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {pts.terimaKipk && <Pill tone="success">Terima KIP-K</Pill>}
                          <a
                            href={pts.portalPmbUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded border px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-muted"
                          >
                            PMB Resmi ↗
                          </a>
                        </div>
                      </div>
                      <p className="text-muted-foreground">
                        <b>Prodi Utama:</b> {pts.klusterUnggulan}
                      </p>
                      <p className="text-muted-foreground">
                        <b>Skema Beasiswa:</b> {pts.jalurBeasiswa.join(" · ")}
                      </p>
                      {pts.jalurMasukResmi && pts.jalurMasukResmi.length > 0 && (
                        <p className="text-muted-foreground">
                          <b>Jalur Masuk PTS:</b> {pts.jalurMasukResmi.join(" · ")}
                        </p>
                      )}
                      {pts.aturanKhusus && (
                        <p className="text-[10.5px] text-amber-800 dark:text-amber-300">
                          <b>Aturan Khusus:</b> {pts.aturanKhusus}
                        </p>
                      )}
                      {pts.jejakAlumniKaplongan && (
                        <p className="text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300">
                          ✓ {pts.jejakAlumniKaplongan}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel
                title="Radar Target Beasiswa Siswa"
                description="Centang program beasiswa yang ditargetkan untuk disimpan ke rencana karir siswa & dipantau Guru BK (klik Simpan Rencana di atas)."
              >
                <div className="max-h-[420px] overflow-auto space-y-1.5 pr-1 text-xs">
                  {radarOpsi.map((nama) => {
                    const meta = BEASISWA_RESMI.find((x) => x.nama === nama);
                    return (
                      <label
                        key={nama}
                        className="flex items-start gap-2 rounded-lg border p-2.5 cursor-pointer hover:bg-muted/30"
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={scholarships.includes(nama)}
                          onChange={() => toggleBeasiswaRadar(nama)}
                        />
                        <div className="min-w-0">
                          <span className="font-medium block">{nama}</span>
                          {meta && (
                            <span className="text-[10.5px] text-muted-foreground">
                              {meta.tahap} · {meta.sifatJaminan}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </Panel>
            </div>
          </div>
        )}

        {tab === "cv" && (
          <Panel
            title="Jalur Kerja, BLK, Sertifikasi, Wirausaha & CV Siap Lamar"
            description="Gunakan tombol di bawah untuk mencetak atau menyimpan CV Portofolio modern (A4 PDF) yang ditarik otomatis dari biodata, prestasi, dan kekuatan RIASEC."
          >
            <div className="space-y-3 text-sm">
              <ul className="list-disc pl-5 text-xs space-y-1 text-muted-foreground">
                <li><b>Balai Latihan Kerja (BLK) &amp; Sertifikasi BNSP:</b> Teknologi Informasi, Otomotif, Desain Grafis, Administrasi Perkantoran, Kesehatan.</li>
                <li><b>Gap Year Terstruktur:</b> Magang/sertifikasi skill 6–12 bulan sambil sprint target IRT UTBK tahun depan.</li>
                <li><b>Wirausaha Pemula:</b> Memanfaatkan kekuatan profil <i>Enterprising (E)</i> / <i>Realistic (R)</i> melalui inkubasi UMKM lokal.</li>
              </ul>
              <Button size="sm" onClick={() => setShowCvPrint(true)}>
                Pratinjau &amp; Cetak CV Portofolio (A4 PDF)
              </Button>
            </div>
          </Panel>
        )}
      </div>

      {/* Modal Pembaruan Informasi Beasiswa Resmi (Real-Time Firestore) */}
      <Dialog open={Boolean(editingBeasiswa)} onOpenChange={(o) => { if (!o) setEditingBeasiswa(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Perbarui Informasi Beasiswa Resmi</DialogTitle>
            <DialogDescription>
              {editingBeasiswa?.nama} — Perubahan langsung disinkronkan ke semua siswa &amp; wali kelas via Cloud Firestore.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="rounded-lg border bg-muted/30 p-2.5 space-y-2">
              <p className="font-semibold">Ekstrak Otomatis dari Pengumuman Resmi (Lokal / Gemini AI)</p>
              <textarea
                rows={3}
                value={rawAnnText}
                onChange={(e) => setRawAnnText(e.target.value)}
                placeholder="Tempel pengumuman resmi terbaru dari situs .go.id/.or.id (misal: Pendaftaran dibuka 20 - 24 Agustus 2027, bantuan UKT penuh + Rp 1,4 jt/bln...)"
                className="w-full rounded-md border bg-background p-2"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!rawAnnText.trim() || extractingBeaAi}
                onClick={async () => {
                  setExtractingBeaAi(true);
                  const local = parseScholarshipAnnouncementLocally(rawAnnText);
                  const ai = await mintaEkstrakPengumumanResmiAI({ rawText: rawAnnText, mode: "beasiswa" });
                  const statusAi = ai?.statusPendaftaran;
                  if (statusAi === "dibuka" || statusAi === "segera" || statusAi === "tutup" || statusAi === "pantau") {
                    setOvStatus(statusAi);
                  } else if (local.statusPendaftaran) {
                    setOvStatus(local.statusPendaftaran);
                  }
                  if (typeof ai?.estimasiJadwalBaru === "string" && ai.estimasiJadwalBaru) setOvJadwal(ai.estimasiJadwalBaru);
                  else if (local.estimasiJadwalBaru) setOvJadwal(local.estimasiJadwalBaru);
                  if (typeof ai?.mulaiISO === "string" && ai.mulaiISO) setOvMulai(ai.mulaiISO);
                  else if (local.mulaiISO) setOvMulai(local.mulaiISO);
                  if (typeof ai?.selesaiISO === "string" && ai.selesaiISO) setOvSelesai(ai.selesaiISO);
                  else if (local.selesaiISO) setOvSelesai(local.selesaiISO);
                  if (typeof ai?.ringkasanManfaatBaru === "string" && ai.ringkasanManfaatBaru) setOvManfaat(ai.ringkasanManfaatBaru);
                  else if (local.ringkasanManfaatBaru) setOvManfaat(local.ringkasanManfaatBaru);
                  if (typeof ai?.portalUrl === "string" && ai.portalUrl.startsWith("https://")) setOvPortal(ai.portalUrl);
                  else if (local.portalUrl) setOvPortal(local.portalUrl);
                  setExtractingBeaAi(false);
                }}
              >
                {extractingBeaAi ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Sparkles className="mr-1.5 size-3.5" />}
                Ekstrak Jadwal &amp; Nominal Otomatis
              </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="font-semibold text-muted-foreground">Status Pendaftaran Terbaru</span>
                <select
                  value={ovStatus}
                  onChange={(e) => setOvStatus(e.target.value as typeof ovStatus)}
                  className="w-full rounded-md border bg-background px-2.5 py-2"
                >
                  <option value="dibuka">Dibuka Resmi</option>
                  <option value="segera">Segera Dibuka</option>
                  <option value="pantau">Masa Persiapan / Pantau</option>
                  <option value="tutup">Ditutup / Selesai</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-muted-foreground">Label Periode Terbaru</span>
                <input
                  value={ovJadwal}
                  onChange={(e) => setOvJadwal(e.target.value)}
                  placeholder="misal: 20 – 24 Agustus 2027"
                  className="w-full rounded-md border bg-background px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-muted-foreground">Tanggal Mulai (Opsional)</span>
                <input type="date" value={ovMulai} onChange={(e) => setOvMulai(e.target.value)} className="w-full rounded-md border bg-background px-2.5 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-muted-foreground">Tanggal Tutup (Opsional)</span>
                <input type="date" value={ovSelesai} onChange={(e) => setOvSelesai(e.target.value)} className="w-full rounded-md border bg-background px-2.5 py-2" />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">Ringkasan Manfaat Terbaru</span>
              <textarea rows={2} value={ovManfaat} onChange={(e) => setOvManfaat(e.target.value)} className="w-full rounded-md border bg-background p-2" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">URL Portal Resmi</span>
              <input value={ovPortal} onChange={(e) => setOvPortal(e.target.value)} className="w-full rounded-md border bg-background px-2.5 py-2" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">Catatan Pembaruan BK / Sumber</span>
              <input
                value={ovCatatan}
                onChange={(e) => setOvCatatan(e.target.value)}
                placeholder="misal: Gelombang I 2027 dibuka per pengumuman resmi Puslapdik"
                className="w-full rounded-md border bg-background px-2.5 py-2"
              />
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={syncToKalender} onChange={(e) => setSyncToKalender(e.target.checked)} />
              Sinkronkan tanggal buka–tutup ke Kalender Jadwal (/jadwal)
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditingBeasiswa(null)}>Batal</Button>
            <Button type="button" onClick={simpanPembaruanBeasiswa}>Simpan &amp; Publikasikan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Tambah Beasiswa Resmi Baru */}
      <Dialog open={addingBeasiswaOpen} onOpenChange={setAddingBeasiswaOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tambah Program Beasiswa Resmi Baru</DialogTitle>
            <DialogDescription>
              Hanya tambahkan beasiswa terverifikasi dari domain resmi instansi (.go.id / .or.id / .ac.id / korporasi resmi).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">Nama Beasiswa</span>
              <input value={newNama} onChange={(e) => setNewNama(e.target.value)} placeholder="misal: Beasiswa Pemkab Indramayu 2027" className="w-full rounded-md border bg-background px-2.5 py-2" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">Penyelenggara Resmi</span>
              <input value={newPenyelenggara} onChange={(e) => setNewPenyelenggara(e.target.value)} placeholder="misal: Pemkab Indramayu / BAZNAS" className="w-full rounded-md border bg-background px-2.5 py-2" />
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="font-semibold text-muted-foreground">Kategori</span>
                <select value={newKategori} onChange={(e) => setNewKategori(e.target.value as BeasiswaResmi["kategori"])} className="w-full rounded-md border bg-background px-2 py-2">
                  <option value="Pemerintah Pusat">Pemerintah Pusat</option>
                  <option value="Pemda Jabar / Zakat / NU">Pemda Jabar / Zakat / NU</option>
                  <option value="BUMN & Korporasi">BUMN &amp; Korporasi</option>
                  <option value="Luar Negeri">Luar Negeri</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-muted-foreground">Tahap</span>
                <select value={newTahap} onChange={(e) => setNewTahap(e.target.value as BeasiswaResmi["tahap"])} className="w-full rounded-md border bg-background px-2 py-2">
                  <option value="Kelas XII / Camaba">Kelas XII / Camaba</option>
                  <option value="Persiapan PTN (Kelas XI–XII)">Persiapan PTN (XI–XII)</option>
                  <option value="Mahasiswa Baru (Sem 1)">Maba (Sem 1)</option>
                  <option value="Mahasiswa Aktif (Sem 2–5)">Aktif (Sem 2–5)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-muted-foreground">Jaminan</span>
                <select value={newSifat} onChange={(e) => setNewSifat(e.target.value as BeasiswaResmi["sifatJaminan"])} className="w-full rounded-md border bg-background px-2 py-2">
                  <option value="Full Funding (UKT + Biaya Hidup)">Full Funding</option>
                  <option value="Ikatan Kerja + Kuliah Gratis">Ikatan Kerja</option>
                  <option value="Full UKT / SPP + Tunjangan">Full UKT + Tunjangan</option>
                  <option value="Subsidi UKT / Dana Stimulan">Subsidi UKT</option>
                  <option value="Dana Persiapan PTN + Bimbel">Dana Persiapan</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">Ringkasan Manfaat</span>
              <textarea rows={2} value={newManfaat} onChange={(e) => setNewManfaat(e.target.value)} placeholder="Subsidi UKT / biaya hidup sesuai juknis resmi..." className="w-full rounded-md border bg-background p-2" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">Jadwal Pembukaan</span>
              <input value={newJadwal} onChange={(e) => setNewJadwal(e.target.value)} placeholder="misal: Mei – Juli 2027" className="w-full rounded-md border bg-background px-2.5 py-2" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-muted-foreground">Portal Resmi (wajib HTTPS)</span>
              <input value={newPortal} onChange={(e) => setNewPortal(e.target.value)} placeholder="https://..." className="w-full rounded-md border bg-background px-2.5 py-2" />
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddingBeasiswaOpen(false)}>Batal</Button>
            <Button type="button" onClick={simpanBeasiswaBaru}>Simpan Beasiswa Resmi</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
