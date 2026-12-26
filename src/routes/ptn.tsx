import { createFileRoute, Link } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  ExternalLink,
  GraduationCap,
  Info,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/routes/siswa/index";
import { useAuth } from "@/lib/auth";
import {
  ALUMNI,
  PRODI_LIST,
  PTN_LIST,
  deletePTN,
  deleteProdi,
  getSiswaVersion,
  loadMasterDataLocal,
  ptnById,
  subscribeSiswa,
  upsertPTN,
  upsertProdi,
  type JurusanPTN,
  type PTN,
} from "@/lib/data";
import { kategoriKongruensi, ringkasProfil, skorKongruensi, type Skor } from "@/lib/riasec";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import {
  dengarHasilSiswa,
  dengarKodeProdi,
  getCachedProdiOverrides,
  setKodeProdi,
  type KodeProdiOverride,
  type RiasecHasilDoc,
} from "@/lib/riasec-firestore";
import {
  KIPK_PORTAL_URL,
  PDDIKTI_PORTAL_URL,
  formatIpiRingkas,
  formatRupiah,
  formatRupiahJuta,
  formatUktRingkas,
  getCampusStatusLabel,
  getPddiktiUrlForPtn,
  labelSumberResmi,
  normalizeWebsiteUrl,
  resolveFinanceOfProdi,
} from "@/lib/ptn-finance";
import {
  dengarSemuaProdiFinance,
  dengarStagingLiveSync,
  setStatusStaging,
  simpanProdiFinance,
  tambahStagingLiveSync,
} from "@/lib/v3-store";
import {
  dengarLiveProbeCache,
  jalankanProbePortalResmi,
  maybeAutoRefreshLiveUpdates,
  parseFeeAnnouncementLocally,
  setAutoCheckIntervalHours,
} from "@/lib/live-sync";
import { mintaEkstrakPengumumanResmiAI } from "@/lib/gemini";
import type { LiveProbeCacheDoc, LiveSyncStagingItem, PtnProdiFinance } from "@/types/v3";
import { exportCSV } from "@/lib/export";
import { ATURAN_PTN_PTKIN_PTS } from "@/data/regulasi-snpmb";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/ptn")({
  head: () => ({
    meta: [
      { title: "Database PTN & Jurusan — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Data perguruan tinggi negeri lengkap dengan komparasi peminat, keketatan, dan patokan grade tahun sebelumnya & tahun sekarang.",
      },
      { property: "og:title", content: "Database PTN & Jurusan — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Patokan jumlah peminat, rasio keketatan, dan passing grade rapor multi-tahun.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HalamanPTN,
});

type ModeTahun = "komparasi" | "2026" | "2025";
type SortBy = "ketat" | "peminat" | "tren" | "grade" | "kuota" | "nama";

function HalamanPTN() {
  const { session } = useAuth();
  const canManage = session?.role === "admin_bk" || session?.role === "wali_kelas";

  const [masterVer, setMasterVer] = useState(getSiswaVersion());
  const [kodeOverrides, setKodeOverrides] = useState<Map<string, KodeProdiOverride>>(
    () => getCachedProdiOverrides(),
  );
  const [riasecDocs, setRiasecDocs] = useState<RiasecHasilDoc[]>([]);
  const [hanyaCocokRiasec, setHanyaCocokRiasec] = useState(false);
  const [tabPtn, setTabPtn] = useState<"katalog" | "pembiayaan" | "sync">("katalog");
  const [wajibKipk, setWajibKipk] = useState(false);
  const [maksUktJuta, setMaksUktJuta] = useState<string>("semua");
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [stagingList, setStagingList] = useState<LiveSyncStagingItem[]>([]);
  const [probeCache, setProbeCache] = useState<LiveProbeCacheDoc>({
    uktResults: {},
    beasiswaResults: {},
    autoIntervalHours: 24,
    updatedAt: "",
  });
  const [probingLive, setProbingLive] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [rawSkText, setRawSkText] = useState("");
  const [draftStagingProdiId, setDraftStagingProdiId] = useState("");
  const [draftUktMin, setDraftUktMin] = useState("");
  const [draftUktMax, setDraftUktMax] = useState("");
  const [draftIpiMin, setDraftIpiMin] = useState("");
  const [draftIpiMax, setDraftIpiMax] = useState("");
  const [draftSkRef, setDraftSkRef] = useState("");
  const [draftAcceptsKipk, setDraftAcceptsKipk] = useState(true);
  const [extractingSkAi, setExtractingSkAi] = useState(false);

  useEffect(() => {
    loadMasterDataLocal();
    const u1 = subscribeSiswa(() => setMasterVer(getSiswaVersion()));
    const u2 = dengarKodeProdi((m) => setKodeOverrides(new Map(m)));
    const u3 = dengarSemuaProdiFinance(setFinanceMap);
    const u4 = dengarStagingLiveSync(setStagingList);
    const u5 = dengarLiveProbeCache(setProbeCache);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  useEffect(() => {
    if (canManage && (tabPtn === "pembiayaan" || tabPtn === "sync")) {
      void maybeAutoRefreshLiveUpdates("ukt");
    }
  }, [canManage, tabPtn]);

  useEffect(() => {
    if (session?.role === "siswa" && session.siswaId) {
      return dengarHasilSiswa(session.siswaId, setRiasecDocs);
    }
    return undefined;
  }, [session?.role, session?.siswaId]);

  const siswaKodeRiasec = useMemo(() => {
    const last = riasecDocs.filter((h) => !h.flagTesUlang).at(-1);
    return last ? ringkasProfil(last.skor as Skor, last.skorMentah as Skor).kode : null;
  }, [riasecDocs]);

  const getKodeRiasec = (p: JurusanPTN) => {
    const ov = kodeOverrides.get(p.id);
    if (ov?.kodeRiasec) return { kode: ov.kodeRiasec, sumber: ov.kodeRiasecSumber };
    const auto = tebakKodeProdi(p.nama);
    return { kode: auto, sumber: auto ? ("otomatis" as const) : null };
  };

  // State Modal PTN (Tambah / Edit)
  const [ptnModalOpen, setPtnModalOpen] = useState(false);
  const [ptnEditTargetId, setPtnEditTargetId] = useState<string>("__new__");
  const [ptnIdInput, setPtnIdInput] = useState("");
  const [ptnNama, setPtnNama] = useState("");
  const [ptnSingkatan, setPtnSingkatan] = useState("");
  const [ptnProvinsi, setPtnProvinsi] = useState("Jawa Barat");
  const [ptnJenis, setPtnJenis] = useState<PTN["jenis"]>("Universitas");
  const [ptnAkreditasi, setPtnAkreditasi] = useState<PTN["akreditasi"]>("Unggul");
  const [ptnWebsite, setPtnWebsite] = useState("");
  const [ptnSaving, setPtnSaving] = useState(false);
  const [ptnMsg, setPtnMsg] = useState<string | null>(null);

  // State Modal Prodi (Tambah / Edit)
  const [prodiModalOpen, setProdiModalOpen] = useState(false);
  const [prodiEditId, setProdiEditId] = useState<string | undefined>(undefined);
  const [prodiPtnId, setProdiPtnId] = useState(() => PTN_LIST[0]?.id ?? "upi");
  const [prodiNama, setProdiNama] = useState("");
  const [prodiRumpun, setProdiRumpun] = useState<"Saintek" | "Soshum">("Saintek");
  const [prodiJenjang, setProdiJenjang] = useState("S1");
  const [prodiAkreditasi, setProdiAkreditasi] = useState<"Unggul" | "A" | "B">("Unggul");
  const [prodiKuota, setProdiKuota] = useState("40");
  const [prodiPeminat, setProdiPeminat] = useState("600");
  const [prodiGrade, setProdiGrade] = useState("86.5");
  const [prodiMapel, setProdiMapel] = useState("Matematika, Fisika");
  const [prodiPortofolio, setProdiPortofolio] = useState("");
  const [prodiKodeRiasec, setProdiKodeRiasec] = useState("");
  const [prodiSaving, setProdiSaving] = useState(false);
  const [prodiMsg, setProdiMsg] = useState<string | null>(null);

  const openPtnModal = (targetId = "__new__") => {
    setPtnEditTargetId(targetId);
    setPtnMsg(null);
    if (targetId === "__new__") {
      setPtnIdInput("");
      setPtnNama("");
      setPtnSingkatan("");
      setPtnProvinsi("Jawa Barat");
      setPtnJenis("Universitas");
      setPtnAkreditasi("Unggul");
      setPtnWebsite("");
    } else {
      const existing = PTN_LIST.find((p) => p.id === targetId);
      if (existing) {
        setPtnIdInput(existing.id);
        setPtnNama(existing.nama);
        setPtnSingkatan(existing.singkatan);
        setPtnProvinsi(existing.provinsi);
        setPtnJenis(existing.jenis);
        setPtnAkreditasi(existing.akreditasi);
        setPtnWebsite(existing.website || "");
      }
    }
    setPtnModalOpen(true);
  };

  const openProdiModal = (existing?: JurusanPTN) => {
    setProdiMsg(null);
    if (existing) {
      setProdiEditId(existing.id);
      setProdiPtnId(existing.ptnId);
      setProdiNama(existing.nama);
      setProdiRumpun(existing.rumpun);
      setProdiJenjang(existing.jenjang || "S1");
      setProdiAkreditasi(existing.akreditasi);
      setProdiKuota(String(existing.kuotaSnbp));
      setProdiPeminat(String(existing.peminatSekarang));
      setProdiGrade(String(existing.gradeSekarang));
      setProdiMapel(existing.mapelPendukung.join(", "));
      setProdiPortofolio(existing.portofolio || "");
      setProdiKodeRiasec(getKodeRiasec(existing).kode ?? "");
    } else {
      setProdiEditId(undefined);
      setProdiPtnId(PTN_LIST[0]?.id ?? "upi");
      setProdiNama("");
      setProdiRumpun("Saintek");
      setProdiJenjang("S1");
      setProdiAkreditasi("Unggul");
      setProdiKuota("40");
      setProdiPeminat("600");
      setProdiGrade("86.5");
      setProdiMapel("Matematika, Fisika");
      setProdiPortofolio("");
      setProdiKodeRiasec("");
    }
    setProdiModalOpen(true);
  };

  const handleSavePtn = async () => {
    if (!ptnNama.trim() || !ptnSingkatan.trim()) {
      setPtnMsg("Nama PTN dan Singkatan wajib diisi.");
      return;
    }
    const cleanId =
      ptnEditTargetId !== "__new__"
        ? ptnEditTargetId
        : (ptnIdInput.trim() || ptnSingkatan.trim())
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "");
    if (!cleanId) {
      setPtnMsg("ID / Singkatan PTN tidak valid.");
      return;
    }
    setPtnSaving(true);
    setPtnMsg(null);
    const synced = await upsertPTN({
      id: cleanId,
      nama: ptnNama.trim(),
      singkatan: ptnSingkatan.trim().toUpperCase(),
      provinsi: ptnProvinsi.trim() || "Jawa Barat",
      jenis: ptnJenis,
      akreditasi: ptnAkreditasi,
      website: ptnWebsite.trim() || `https://pmb.${cleanId}.ac.id`,
    });
    setPtnSaving(false);
    setPtnMsg(
      synced
        ? "Data PTN berhasil diperbarui & tersinkron ke seluruh perangkat!"
        : "Data PTN tersimpan di perangkat ini (menunggu koneksi Firebase).",
    );
    setTimeout(() => {
      setPtnModalOpen(false);
      setPtnMsg(null);
    }, 900);
  };

  const handleSaveProdi = async () => {
    if (!prodiNama.trim() || !prodiPtnId) {
      setProdiMsg("Kampus PTN dan Nama Program Studi wajib diisi.");
      return;
    }
    setProdiSaving(true);
    setProdiMsg(null);
    const res = await upsertProdi({
      id: prodiEditId,
      ptnId: prodiPtnId,
      nama: prodiNama.trim(),
      rumpun: prodiRumpun,
      jenjang: prodiJenjang,
      akreditasi: prodiAkreditasi,
      kuotaSnbp: Number(prodiKuota) || 30,
      peminat: Number(prodiPeminat) || 300,
      gradeSekarang: Number(prodiGrade) || 85,
      mapelPendukung: prodiMapel
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      portofolio: prodiPortofolio.trim() || undefined,
    });
    const cleanRiasec = prodiKodeRiasec.trim().toUpperCase().replace(/[^RIASEC]/g, "").slice(0, 3);
    if (cleanRiasec.length >= 1) {
      await setKodeProdi(res.prodiId, cleanRiasec, "manual");
    }
    setProdiSaving(false);
    setProdiMsg(
      res.synced
        ? "Program Studi berhasil diperbarui & tersinkron real-time ke seluruh perangkat!"
        : "Program Studi tersimpan di perangkat ini (menunggu koneksi Firebase).",
    );
    setTimeout(() => {
      setProdiModalOpen(false);
      setProdiMsg(null);
    }, 900);
  };
  const [q, setQ] = useState("");
  const deferredQ = useDeferredValue(q);
  const [jenis, setJenis] = useState("Semua");
  const [rumpun, setRumpun] = useState("Semua");
  const [provinsi, setProvinsi] = useState("Semua");
  const [modeTahun, setModeTahun] = useState<ModeTahun>("komparasi");
  const [sortBy, setSortBy] = useState<SortBy>("ketat");

  // Paginasi instan untuk rendering super cepat
  const [halaman, setHalaman] = useState(1);
  const [perHalaman, setPerHalaman] = useState<number>(50);

  const provinsiList = useMemo(() => {
    void masterVer;
    return [...new Set(PTN_LIST.map((p) => p.provinsi))];
  }, [masterVer]);

  // Reset ke halaman 1 saat filter berubah
  useEffect(() => {
    setHalaman(1);
  }, [deferredQ, jenis, rumpun, provinsi, sortBy, perHalaman, hanyaCocokRiasec, wajibKipk, maksUktJuta]);

  const getFinance = (p: JurusanPTN, ptn: PTN): PtnProdiFinance => {
    const k = getKodeRiasec(p).kode ?? "";
    return resolveFinanceOfProdi(financeMap, p, ptn, k);
  };

  // Aggregated Stats (sekali iterasi agar tidak mengulang loop ribuan prodi di setiap render)
  const stats = useMemo(() => {
    const totalProdi = masterVer >= 0 ? PRODI_LIST.length : 0;
    let sumGradeS = 0;
    let sumGradeL = 0;
    let sumPemS = 0;
    let sumPemL = 0;
    let saintekCount = 0;
    let soshumCount = 0;
    for (const p of PRODI_LIST) {
      sumGradeS += p.gradeSekarang;
      sumGradeL += p.gradeLalu;
      sumPemS += p.peminatSekarang;
      sumPemL += p.peminatLalu;
      if (p.rumpun === "Saintek") saintekCount++;
      else soshumCount++;
    }
    const avgGradeSekarang = sumGradeS / (totalProdi || 1);
    const avgGradeLalu = sumGradeL / (totalProdi || 1);
    const univCount = PTN_LIST.filter((p) => p.jenis === "Universitas").length;
    const trenTotalPeminat = ((sumPemS - sumPemL) / (sumPemL || 1)) * 100;

    return {
      totalProdi,
      saintekCount,
      soshumCount,
      univCount,
      avgGradeSekarang: avgGradeSekarang.toFixed(1),
      avgGradeLalu: avgGradeLalu.toFixed(1),
      avgPeminatSekarang: Math.round(sumPemS / (totalProdi || 1)),
      avgPeminatLalu: Math.round(sumPemL / (totalProdi || 1)),
      trenTotalPeminat: trenTotalPeminat.toFixed(1),
    };
  }, [masterVer]);

  const rows = useMemo(() => {
    const query = deferredQ.trim().toLowerCase();
    return PRODI_LIST.filter((p) => {
      const ptn = ptnById(p.ptnId);
      if (!ptn) return false;
      if (jenis !== "Semua" && ptn.jenis !== jenis) return false;
      if (rumpun !== "Semua" && p.rumpun !== rumpun) return false;
      if (provinsi !== "Semua" && ptn.provinsi !== provinsi) return false;
      if (query && !`${p.nama} ${ptn.nama} ${ptn.singkatan}`.toLowerCase().includes(query))
        return false;
      if (hanyaCocokRiasec && siswaKodeRiasec) {
        const k = getKodeRiasec(p).kode;
        if (!k || skorKongruensi(siswaKodeRiasec, k) < 1.5) return false;
      }
      if (wajibKipk || maksUktJuta !== "semua") {
        const fin = getFinance(p, ptn);
        if (wajibKipk && !fin.acceptsKipk) return false;
        if (maksUktJuta !== "semua" && fin.uktMax > Number(maksUktJuta) * 1_000_000) return false;
      }
      return true;
    })
      .map((p) => ({ prodi: p, ptn: ptnById(p.ptnId)! }))
      .sort((a, b) => {
        if (sortBy === "ketat") {
          return b.prodi.keketatanSekarang - a.prodi.keketatanSekarang;
        }
        if (sortBy === "peminat") {
          return b.prodi.peminatSekarang - a.prodi.peminatSekarang;
        }
        if (sortBy === "tren") {
          return b.prodi.trenPeminatPersen - a.prodi.trenPeminatPersen;
        }
        if (sortBy === "grade") {
          return b.prodi.gradeSekarang - a.prodi.gradeSekarang;
        }
        if (sortBy === "kuota") {
          return b.prodi.kuotaSnbp - a.prodi.kuotaSnbp;
        }
        if (sortBy === "nama") {
          return a.prodi.nama.localeCompare(b.prodi.nama);
        }
        return 0;
      });
  }, [deferredQ, jenis, rumpun, provinsi, sortBy, masterVer, hanyaCocokRiasec, siswaKodeRiasec, wajibKipk, maksUktJuta, financeMap, kodeOverrides]);

  const totalProdi = rows.length;
  const totalHalaman = Math.max(1, Math.ceil(totalProdi / perHalaman));
  const currentPage = Math.min(halaman, totalHalaman);

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * perHalaman;
    return rows.slice(start, start + perHalaman);
  }, [rows, currentPage, perHalaman]);

  return (
    <AppShell>
      <PageHeader
        title="Database PTN & Daya Tampung SNBP"
        description="Data acuan resmi sinkronisasi SNPMB BPPP Kemdiktisaintek (https://snpmb.id/snbp/daya-tampung-snbp): daya tampung SNBP, mapel pendukung Kepmendikdasmen 102/M/2025, UKT/IPI Mandiri, &amp; KIP-K DTSEN."
        badge="Data Acuan Resmi SNPMB"
        actionsPlacement="below"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-semibold border-primary/40 text-primary hover:bg-primary/10"
                  onClick={() => openPtnModal("__new__")}
                >
                  <Landmark className="size-3.5 mr-1" /> Kelola / Tambah PTN
                </Button>
                <Button
                  size="sm"
                  className="h-8 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => openProdiModal()}
                >
                  <Plus className="size-3.5 mr-1" /> Tambah Prodi
                </Button>
              </>
            )}
            <a
              href="https://snpmb.id/snbp/daya-tampung-snbp"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 shadow-2xs transition-colors"
            >
              <ExternalLink className="size-3.5" /> Sumber Resmi SNPMB ↗
            </a>
            <a
              href={PDDIKTI_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-sky-600/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-semibold hover:bg-sky-500/20 shadow-2xs transition-colors"
            >
              <ExternalLink className="size-3.5" /> Portal PDDikti ↗
            </a>
            <a
              href={KIPK_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-amber-600/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20 shadow-2xs transition-colors"
            >
              <ExternalLink className="size-3.5" /> KIP-Kuliah ↗
            </a>
            <Button
              variant="outline"
              size="sm"
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium h-8 text-xs"
              onClick={() =>
                exportCSV(
                  "database-ptn-prodi-komparasi",
                  rows.map(({ prodi, ptn }) => {
                    const fin = getFinance(prodi, ptn);
                    return {
                      PTN: ptn.nama,
                      Singkatan: ptn.singkatan,
                      Status_Kelembagaan: fin.campusStatusLabel ?? getCampusStatusLabel(ptn),
                      Jenis: ptn.jenis,
                      Provinsi: ptn.provinsi,
                      Prodi: prodi.nama,
                      Jenjang: prodi.jenjang ?? "S1",
                      Rumpun: prodi.rumpun,
                      "Kuota SNBP": prodi.kuotaSnbp,
                      "Kuota SNBT": prodi.kuotaSnbt,
                      "Kuota Mandiri": prodi.kuotaMandiri,
                      "Peminat 2026/2027 (Sekarang)": prodi.peminatSekarang,
                      "Peminat 2025/2026 (Lalu)": prodi.peminatLalu,
                      "Tren Peminat (%)": `${prodi.trenPeminatPersen > 0 ? "+" : ""}${prodi.trenPeminatPersen}%`,
                      "Keketatan 2026/2027": `${prodi.keketatanSekarang}:1`,
                      "Keketatan 2025/2026": `${prodi.keketatanLalu}:1`,
                      "Patokan Grade 2026/2027": prodi.gradeSekarang,
                      "Patokan Grade 2025/2026": prodi.gradeLalu,
                      "UKT Min (Rp)": fin.uktMin,
                      "UKT Maks (Rp)": fin.uktMax,
                      "IPI Mandiri Min (Rp)": fin.ipiMandiriMin ?? 0,
                      "IPI Mandiri Maks (Rp)": fin.ipiMandiriMax ?? 0,
                      "Terima KIP-K": fin.acceptsKipk ? "Ya" : "Tidak (APBN/Ikatan Dinas)",
                      "Klaster Biaya Hidup KIP-K": fin.kipkLivingCluster ?? "",
                      "Bantuan KIP-K/Bln (Rp)": fin.kipkLivingAllowanceMonthly ?? "",
                      "Estimasi Biaya Hidup/Bln (Rp)": fin.estimatedMonthlyLivingCost,
                      "Sumber Resmi": fin.skRektorRef ?? fin.dataSource,
                      "Portal Biaya Resmi": fin.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website),
                      "Mapel Pendukung": prodi.mapelPendukung.join(" | "),
                    };
                  }),
                )
              }
            >
              <Download className="size-3.5 text-emerald-600 mr-1" /> Ekspor Komparasi CSV
            </Button>
          </div>
        }
      />

      {/* Tab Switcher Database PTN v3 (Katalog / Pembiayaan / Live Sync Staging) */}
      <div className="mb-4 flex flex-wrap gap-2 border-b border-border/70 pb-2.5 text-xs">
        <button
          type="button"
          onClick={() => setTabPtn("katalog")}
          className={cn(
            "rounded-lg px-3.5 py-2 font-semibold transition-colors",
            tabPtn === "katalog" ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:bg-muted",
          )}
        >
          Katalog Daya Tampung &amp; RIASEC
        </button>
        <button
          type="button"
          onClick={() => setTabPtn("pembiayaan")}
          className={cn(
            "rounded-lg px-3.5 py-2 font-semibold transition-colors",
            tabPtn === "pembiayaan" ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:bg-muted",
          )}
        >
          Pembiayaan Kampus (UKT, IPI &amp; KIP-K)
        </button>
        {session?.role === "admin_bk" && (
          <button
            type="button"
            onClick={() => setTabPtn("sync")}
            className={cn(
              "rounded-lg px-3.5 py-2 font-semibold transition-colors",
              tabPtn === "sync" ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:bg-muted",
            )}
          >
            Staging Live Sync ({stagingList.filter((x) => x.status === "pending").length} Pending)
          </button>
        )}
      </div>

      {/* Ringkasan Patokan Statistik */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Kampus PTN"
          value={PTN_LIST.length}
          hint={`${stats.univCount} Universitas & Institut`}
          icon={<GraduationCap className="size-4" />}
        />
        <StatCard
          label="Total Program Studi"
          value={PRODI_LIST.length}
          hint={`${stats.saintekCount} Saintek · ${stats.soshumCount} Soshum`}
          tone="info"
          icon={<Building2 className="size-4" />}
        />
        <StatCard
          label="Rata-rata Patokan Grade"
          value={`${stats.avgGradeSekarang}`}
          hint={`Thn Ini: ${stats.avgGradeSekarang} · Thn Lalu: ${stats.avgGradeLalu}`}
          tone="default"
          icon={<TrendingUp className="size-4" />}
        />
        <StatCard
          label="Rata-rata Peminat / Prodi"
          value={`${stats.avgPeminatSekarang.toLocaleString()}`}
          hint={`Thn Lalu: ${stats.avgPeminatLalu.toLocaleString()} (${Number(stats.trenTotalPeminat) >= 0 ? "+" : ""}${stats.trenTotalPeminat}%)`}
          tone="success"
          icon={<ShieldCheck className="size-4" />}
        />
      </div>

      {/* Panduan Patokan Multi-Tahun */}
      <div className="mb-5 rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/20 dark:text-sky-200">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-sky-100 p-2 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
            <Info className="size-5 shrink-0" />
          </div>
          <div className="text-xs space-y-1">
            <p className="font-semibold text-sm text-sky-900 dark:text-sky-100">
              Panduan Patokan Peminat & Grade Rapor (Tahun Sebelumnya vs Tahun Sekarang)
            </p>
            <p className="text-sky-800/90 dark:text-sky-300/90">
              <strong>1. Peminat:</strong> Mengukur pergeseran antusiasme siswa antara tahun 2025/2026 dan tahun 2026/2027. Indikator <span className="inline-flex items-center text-rose-600 font-semibold"><ArrowUpRight className="size-3 inline" /> +%</span> menandakan persaingan meningkat pesat.
            </p>
            <p className="text-sky-800/90 dark:text-sky-300/90">
              <strong>2. Patokan Grade:</strong> Estimasi passing grade nilai rata-rata rapor semester 1-5 yang aman untuk menembus prodi target berdasarkan tren historis penerimaan.
            </p>
            <p className="text-sky-800/90 dark:text-sky-300/90">
              <strong>3. Keketatan:</strong> Rasio persaingan (1 : N). Misal <span className="font-semibold">30.4 : 1</span> artinya 1 kursi diperebutkan oleh 30 orang pendaftar.
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Kontrol Tampilan */}
      <Panel className="mb-5">
        <div className="space-y-3">
          {/* Baris Switcher Tahun & Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/60 bg-muted/60 p-1">
              <span className="flex items-center gap-1 px-2 text-xs font-medium text-muted-foreground">
                <Calendar className="size-3.5" aria-hidden="true" /> Tampilan Patokan:
              </span>
              <button
                type="button"
                onClick={() => setModeTahun("komparasi")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  modeTahun === "komparasi"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:bg-background/70 hover:text-foreground",
                )}
              >
                Komparasi 2 Tahun (Lengkap)
              </button>
              <button
                type="button"
                onClick={() => setModeTahun("2026")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  modeTahun === "2026"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:bg-background/70 hover:text-foreground",
                )}
              >
                Tahun Sekarang (2026/2027)
              </button>
              <button
                type="button"
                onClick={() => setModeTahun("2025")}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  modeTahun === "2025"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:bg-background/70 hover:text-foreground",
                )}
              >
                Tahun Sebelumnya (2025/2026)
              </button>
            </div>

            {/* Urutkan */}
            <label className="flex items-center gap-2 text-xs">
              <span className="font-medium text-muted-foreground">Urutkan:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium text-foreground shadow-2xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
              >
                <option value="ketat">Keketatan Tertinggi (Paling Kompetitif)</option>
                <option value="peminat">Peminat Terbanyak (Paling Favorit)</option>
                <option value="tren">Kenaikan Peminat Tertinggi (+%)</option>
                <option value="grade">Patokan Grade Tertinggi</option>
                <option value="kuota">Kuota SNBP Terbanyak</option>
                <option value="nama">Nama Prodi (A-Z)</option>
              </select>
            </label>
          </div>

          {/* Baris Filter Input */}
          <search aria-label="Filter PTN dan program studi" className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="grid gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Cari PTN / Prodi
              </span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cari PTN / prodi target..."
                  className="pl-9"
                />
              </div>
            </label>
            <Select
              label="Jenis Kampus"
              value={jenis}
              onChange={setJenis}
              options={["Semua", "Universitas", "Politeknik", "PTKIN", "Kedinasan"]}
            />
            <Select label="Rumpun" value={rumpun} onChange={setRumpun} options={["Semua", "Saintek", "Soshum"]} />
            <Select label="Provinsi" value={provinsi} onChange={setProvinsi} options={["Semua", ...provinsiList]} />
          </search>
          <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-2.5 text-xs">
            <label className="flex min-h-8 cursor-pointer items-center gap-2 font-medium">
              <input type="checkbox" checked={wajibKipk} onChange={(e) => setWajibKipk(e.target.checked)} />
              Hanya Prodi Terima KIP-K
            </label>
            <label className="flex items-center gap-2 font-medium">
              <span className="text-muted-foreground">Batas UKT Maks:</span>
              <select
                value={maksUktJuta}
                onChange={(e) => setMaksUktJuta(e.target.value)}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs text-foreground shadow-2xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
              >
                <option value="semua">Semua UKT</option>
                <option value="5">≤ Rp 5 jt / semester</option>
                <option value="8">≤ Rp 8 jt / semester</option>
                <option value="12">≤ Rp 12 jt / semester</option>
              </select>
            </label>
          </div>
          {siswaKodeRiasec && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
              <span className="text-muted-foreground">
                Kode RIASEC Anda: <strong className="text-foreground">{siswaKodeRiasec}</strong>
              </span>
              <button
                type="button"
                onClick={() => setHanyaCocokRiasec((v) => !v)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                  hanyaCocokRiasec
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
              >
                {hanyaCocokRiasec ? "✓ Cocok dengan kode RIASEC saya" : "Cocok dengan kode RIASEC saya"}
              </button>
            </div>
          )}
        </div>
      </Panel>

      {/* Tabel Pembiayaan Kampus atau Staging Live Sync */}
      {tabPtn === "pembiayaan" ? (
        <Panel
          title="Pembiayaan Resmi Kampus (UKT, IPI Mandiri, Biaya Hidup & KIP-Kuliah)"
          description={`${rows.length} prodi ditampilkan · Dihimpun dari SK Rektor PTN, KMA RI No. 368/2024 (PTKIN), Kepmendikbudristek No. 54/P/2024 (SSBOPT/BKT), Puslapdik KIP-K, & PDDikti Kemdiktisaintek.`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs text-muted-foreground leading-relaxed">
            <span>
              <strong className="text-foreground">Acuan Multi-Sumber Resmi:</strong> Jalur <b>SNBP &amp; SNBT tidak memungut IPI/uang pangkal</b> (hanya UKT per semester sesuai kemampuan ekonomi). Khusus <b>Sekolah Kedinasan</b> dibiayai penuh APBN (UKT Rp0; hanya biaya seleksi awal SKD CAT BKN). Bantuan biaya hidup KIP-K Puslapdik dibagi dalam <b>5 klaster kota kampus (Rp800 rb – Rp1,4 jt/bln)</b> berbasis indeks kemahalan wilayah BPS, dengan prioritas penerima <b>DTSEN Desil 1–4</b>.
            </span>
            <Link
              to="/jalur-alternatif"
              className="rounded-md border border-emerald-600/30 bg-background px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 shrink-0"
            >
              Direktori 18 Beasiswa Resmi →
            </Link>
          </div>
          <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-[11px]">
            {ATURAN_PTN_PTKIN_PTS.filter((a) => a.kategori === "PTN" || a.kategori === "KIP-K").map((rule) => (
              <div key={rule.id} className="rounded-xl border border-border/80 bg-muted/20 p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-foreground">{rule.judul}</span>
                  <Pill tone={rule.kategori === "KIP-K" ? "success" : "info"}>{rule.kategori}</Pill>
                </div>
                <p className="text-muted-foreground leading-snug">{rule.aturanInti}</p>
              </div>
            ))}
          </div>
          <div tabIndex={0} role="region" aria-label="Tabel pembiayaan resmi PTN" className="max-h-[70vh] overflow-auto rounded-xl border border-border">
            <table className="w-full min-w-[1060px] text-xs">
              <thead className="sticky top-0 bg-muted z-10 text-left">
                <tr>
                  <th className="p-2.5">PTN &amp; Status</th>
                  <th className="p-2.5">Program Studi</th>
                  <th className="p-2.5">UKT Min – Maks / Sem</th>
                  <th className="p-2.5">IPI (Khusus Mandiri)</th>
                  <th className="p-2.5">Biaya Hidup &amp; KIP-K</th>
                  <th className="p-2.5">Rujukan Resmi &amp; Verifikasi</th>
                  {session?.role === "admin_bk" && <th className="p-2.5 text-right">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {paginatedRows.map(({ prodi, ptn }) => {
                  const fin = getFinance(prodi, ptn);
                  const probe = probeCache.uktResults[ptn.id];
                  const portalUrl = fin.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website);
                  const pddiktiUrl = fin.pddiktiSearchUrl ?? getPddiktiUrlForPtn(ptn);
                  return (
                    <tr key={prodi.id} className="hover:bg-muted/30 align-top">
                      <td className="p-2.5">
                        <b>{ptn.singkatan}</b>
                        <span className="block text-[11px] font-medium text-primary/80">
                          {fin.campusStatusLabel ?? getCampusStatusLabel(ptn)}
                        </span>
                        <span className="block text-muted-foreground">{ptn.provinsi}</span>
                        {probe && (
                          <span
                            className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              probe.reachable
                                ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {probe.reachable
                              ? `Portal Live (${probe.detectedYears.slice(0, 2).join(", ") || "Online"})`
                              : "Cek Portal Manual"}
                          </span>
                        )}
                      </td>
                      <td className="p-2.5">
                        <span className="font-semibold text-foreground">{prodi.nama}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {prodi.jenjang ?? "S1"} · Akreditasi {prodi.akreditasi}
                        </span>
                      </td>
                      <td className="p-2.5 tabular-nums">
                        <span className="font-semibold text-foreground">{formatUktRingkas(fin)}</span>
                        {fin.golonganUktCount ? (
                          <span className="block text-[11px] text-muted-foreground">
                            {fin.golonganUktCount} golongan UKT
                          </span>
                        ) : (
                          <span className="block text-[11px] text-emerald-700 dark:text-emerald-300">
                            Ikatan Dinas APBN
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 tabular-nums">
                        <span>{formatIpiRingkas(fin)}</span>
                        <span className="block text-[10.5px] text-muted-foreground">
                          SNBP/SNBT: Rp 0
                        </span>
                      </td>
                      <td className="p-2.5 tabular-nums space-y-1">
                        <div>Est. Hidup: <b>{formatRupiah(fin.estimatedMonthlyLivingCost)}</b>/bln</div>
                        {fin.acceptsKipk ? (
                          <Pill tone="success">
                            KIP-K Kl. {fin.kipkLivingCluster ?? 2} ({formatRupiah(fin.kipkLivingAllowanceMonthly ?? 950_000)}/bln)
                          </Pill>
                        ) : (
                          <Pill tone="warning">APBN Ikatan Dinas</Pill>
                        )}
                      </td>
                      <td className="p-2.5 space-y-1 max-w-[270px]">
                        <div className="font-medium text-foreground">{labelSumberResmi(fin)}</div>
                        <div className="text-[11px] text-muted-foreground leading-snug">
                          {fin.skRektorRef ?? fin.dataSource}
                        </div>
                        {fin.bktNote && (
                          <div className="text-[10.5px] text-muted-foreground/90 leading-snug">
                            {fin.bktNote}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-0.5 text-[11px]">
                          <a
                            href={portalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-primary hover:underline font-medium"
                          >
                            Portal Kampus <ExternalLink className="size-2.5" />
                          </a>
                          <a
                            href={pddiktiUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-300 hover:underline font-medium"
                          >
                            PDDikti <ExternalLink className="size-2.5" />
                          </a>
                        </div>
                      </td>
                      {session?.role === "admin_bk" && (
                        <td className="p-2.5 text-right space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              const nextUkt = window.prompt(`UKT Maksimal (Rupiah) untuk ${ptn.singkatan} · ${prodi.nama}:`, String(fin.uktMax));
                              if (nextUkt != null && Number.isFinite(Number(nextUkt))) {
                                void simpanProdiFinance({
                                  ...fin,
                                  uktMax: Number(nextUkt),
                                  verificationTier: "manual_bk",
                                  lastSyncedAt: new Date().toISOString(),
                                  dataSource: "Pembaruan Manual BK (SK Kampus)",
                                });
                              }
                            }}
                            className="rounded border px-2 py-0.5 hover:bg-muted block ml-auto"
                          >
                            Edit UKT
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextIpi = window.prompt(`IPI Maksimal Mandiri (Rupiah) untuk ${ptn.singkatan} · ${prodi.nama}:`, String(fin.ipiMandiriMax ?? 0));
                              if (nextIpi != null && Number.isFinite(Number(nextIpi))) {
                                void simpanProdiFinance({
                                  ...fin,
                                  ipiMandiriMax: Number(nextIpi),
                                  verificationTier: "manual_bk",
                                  lastSyncedAt: new Date().toISOString(),
                                  dataSource: "Pembaruan Manual BK (SK Kampus)",
                                });
                              }
                            }}
                            className="rounded border px-2 py-0.5 hover:bg-muted block ml-auto"
                          >
                            Edit IPI
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : tabPtn === "sync" && session?.role === "admin_bk" ? (
        <Panel
          title="Auto-Sync Portal Resmi UKT & Staging Verifikasi BK"
          description="Mengecek pembaruan portal UKT kampus (.ac.id/.go.id) secara berkala melalui Cloudflare Edge & Firestore, mengekstrak SK Rektor terbaru, lalu mempublikasikannya ke seluruh pengguna."
        >
          <div className="space-y-4 text-sm">
            {/* Kontrol Otomatisasi & Live Edge Probe */}
            <div className="rounded-xl border bg-muted/20 p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-foreground">
                    Pembaruan Otomatis Portal Resmi Kampus (Cloudflare Edge + Firestore)
                  </p>
                  <p className="text-muted-foreground">
                    Terakhir cek otomatis:{" "}
                    <b>
                      {probeCache.lastAutoUktCheckAt
                        ? new Date(probeCache.lastAutoUktCheckAt).toLocaleString("id-ID")
                        : "Belum pernah dijalankan"}
                    </b>{" "}
                    · {Object.keys(probeCache.uktResults).length} kampus tercatat di cache live.
                  </p>
                </div>
                <label className="flex items-center gap-1.5">
                  <span className="text-muted-foreground font-medium">Interval Cek:</span>
                  <select
                    value={String(probeCache.autoIntervalHours)}
                    onChange={(e) => void setAutoCheckIntervalHours(Number(e.target.value) as 0 | 12 | 24 | 72)}
                    className="rounded-md border bg-background px-2 py-1"
                  >
                    <option value="12">Otomatis 12 Jam</option>
                    <option value="24">Otomatis Harian (24 Jam)</option>
                    <option value="72">Otomatis 3 Hari</option>
                    <option value="0">Manual Saja</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  disabled={probingLive}
                  onClick={async () => {
                    setProbingLive(true);
                    const uniquePtns = [...new Set(rows.map((r) => r.ptn.id))].slice(0, 8);
                    const res = await jalankanProbePortalResmi({
                      kind: "ukt",
                      targetIds: uniquePtns.length ? uniquePtns : undefined,
                      batchSize: 8,
                    });
                    setSyncMsg(res.message);
                    setProbingLive(false);
                  }}
                >
                  {probingLive ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 size-3.5" />}
                  Cek Portal UKT Resmi Sekarang (Live Edge)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const targets = rows.slice(0, 8).map(({ prodi: p, ptn }) => {
                      const fresh = getFinance(p, ptn);
                      const probe = probeCache.uktResults[ptn.id];
                      return {
                        prodiId: p.id,
                        ptnSingkatan: ptn.singkatan,
                        prodiNama: p.nama,
                        uktMinBaru: fresh.uktMin,
                        uktMaxBaru: fresh.uktMax,
                        ipiMandiriMinBaru: fresh.ipiMandiriMin,
                        ipiMandiriMaxBaru: fresh.ipiMandiriMax,
                        acceptsKipkBaru: fresh.acceptsKipk,
                        dataSource: probe?.reachable
                          ? `Probe Portal Resmi (${probe.detectedYears.join(", ") || "Online"})`
                          : fresh.dataSource,
                        skRektorRef:
                          probe?.detectedHints?.[0] ?? fresh.skRektorRef,
                        stagedAt: new Date().toISOString(),
                        status: "pending" as const,
                      };
                    });
                    if (targets.length === 0) return;
                    await tambahStagingLiveSync(targets);
                    setSyncMsg(`${targets.length} rujukan resmi pembiayaan PTN ditambahkan ke antrean staging untuk diverifikasi.`);
                  }}
                >
                  + Muat Filter Aktif ke Antrean Staging
                </Button>
              </div>

              {syncMsg && <p className="font-medium text-emerald-700 dark:text-emerald-300">{syncMsg}</p>}

              {Object.keys(probeCache.uktResults).length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 pt-1">
                  {Object.values(probeCache.uktResults)
                    .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))
                    .slice(0, 8)
                    .map((pr) => (
                      <div key={pr.id} className="rounded-lg border bg-card p-2 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold truncate">{pr.nama}</span>
                          <Pill tone={pr.reachable ? "success" : "warning"}>
                            {pr.reachable ? `HTTP ${pr.httpStatus}` : "Blok/Timeout"}
                          </Pill>
                        </div>
                        {pr.pageTitle && <p className="text-muted-foreground line-clamp-1">{pr.pageTitle}</p>}
                        {pr.detectedYears.length > 0 && (
                          <p className="text-primary font-medium">Tahun: {pr.detectedYears.join(", ")}</p>
                        )}
                        {pr.detectedHints.length > 0 && (
                          <p className="text-[10.5px] text-muted-foreground line-clamp-2">
                            Terdeteksi: {pr.detectedHints.join(" · ")}
                          </p>
                        )}
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>{new Date(pr.checkedAt).toLocaleDateString("id-ID")}</span>
                          <a href={pr.portalUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                            Buka ↗
                          </a>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Ekstraktor Pengumuman Resmi / SK Rektor UKT */}
            <div className="rounded-xl border p-3.5 space-y-3 text-xs bg-card">
              <div>
                <p className="font-bold text-foreground">
                  Ekstraktor Pengumuman Resmi &amp; SK Rektor UKT/IPI Terbaru
                </p>
                <p className="text-muted-foreground">
                  Tempel salinan pengumuman biaya kuliah / SK Rektor PTN terbaru, klik Ekstrak Otomatis (menggunakan AI Gemini bila API key aktif atau parser lokal), periksa angkanya, lalu ajukan ke staging.
                </p>
              </div>
              <textarea
                rows={3}
                value={rawSkText}
                onChange={(e) => setRawSkText(e.target.value)}
                placeholder="Contoh: Berdasarkan SK Rektor No. 12/2027, UKT Kedokteran jalur SNBP/SNBT Rp 500.000 s.d. Rp 20.500.000/semester, IPI Mandiri Rp 150 jt – Rp 250 jt, menerima KIP-Kuliah..."
                className="w-full rounded-md border bg-background p-2 text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!rawSkText.trim() || extractingSkAi}
                  onClick={async () => {
                    setExtractingSkAi(true);
                    const local = parseFeeAnnouncementLocally(rawSkText);
                    const ai = await mintaEkstrakPengumumanResmiAI({ rawText: rawSkText, mode: "ukt" });
                    const uMin = typeof ai?.uktMin === "number" ? ai.uktMin : local.uktMin;
                    const uMax = typeof ai?.uktMax === "number" ? ai.uktMax : local.uktMax;
                    const iMin = typeof ai?.ipiMin === "number" ? ai.ipiMin : local.ipiMin;
                    const iMax = typeof ai?.ipiMax === "number" ? ai.ipiMax : local.ipiMax;
                    const sk = typeof ai?.skRektorRef === "string" && ai.skRektorRef ? ai.skRektorRef : local.skRektorRef;
                    const kipk = typeof ai?.acceptsKipk === "boolean" ? ai.acceptsKipk : local.acceptsKipk;
                    if (uMin != null) setDraftUktMin(String(uMin));
                    if (uMax != null) setDraftUktMax(String(uMax));
                    if (iMin != null) setDraftIpiMin(String(iMin));
                    if (iMax != null) setDraftIpiMax(String(iMax));
                    if (sk) setDraftSkRef(sk);
                    if (kipk != null) setDraftAcceptsKipk(kipk);
                    setSyncMsg(ai ? "Teks pengumuman berhasil diekstrak dengan Gemini AI." : "Teks pengumuman berhasil diekstrak secara lokal.");
                    setExtractingSkAi(false);
                  }}
                >
                  {extractingSkAi ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Sparkles className="mr-1.5 size-3.5" />}
                  Ekstrak Angka &amp; SK Otomatis
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
                <label className="lg:col-span-2 space-y-1">
                  <span className="font-semibold text-muted-foreground">Target Prodi</span>
                  <select
                    value={draftStagingProdiId || rows[0]?.prodi.id || ""}
                    onChange={(e) => setDraftStagingProdiId(e.target.value)}
                    className="w-full rounded-md border bg-background px-2 py-1.5"
                  >
                    {rows.slice(0, 80).map(({ prodi: p, ptn }) => (
                      <option key={p.id} value={p.id}>
                        {ptn.singkatan} — {p.nama}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-muted-foreground">UKT Min (Rp)</span>
                  <input value={draftUktMin} onChange={(e) => setDraftUktMin(e.target.value)} placeholder="500000" className="w-full rounded-md border bg-background px-2 py-1.5" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-muted-foreground">UKT Maks (Rp)</span>
                  <input value={draftUktMax} onChange={(e) => setDraftUktMax(e.target.value)} placeholder="12500000" className="w-full rounded-md border bg-background px-2 py-1.5" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-muted-foreground">IPI Maks (Rp)</span>
                  <input value={draftIpiMax} onChange={(e) => setDraftIpiMax(e.target.value)} placeholder="0" className="w-full rounded-md border bg-background px-2 py-1.5" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-muted-foreground">No. SK / Rujukan</span>
                  <input value={draftSkRef} onChange={(e) => setDraftSkRef(e.target.value)} placeholder="SK Rektor 2027" className="w-full rounded-md border bg-background px-2 py-1.5" />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={draftAcceptsKipk} onChange={(e) => setDraftAcceptsKipk(e.target.checked)} />
                  Menerima KIP-Kuliah
                </label>
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    const targetId = draftStagingProdiId || rows[0]?.prodi.id;
                    const pr = PRODI_LIST.find((p) => p.id === targetId);
                    if (!pr) return;
                    const ptn = ptnById(pr.ptnId);
                    await tambahStagingLiveSync([
                      {
                        prodiId: pr.id,
                        ptnSingkatan: ptn?.singkatan ?? pr.ptnId.toUpperCase(),
                        prodiNama: pr.nama,
                        uktMinBaru: draftUktMin ? Number(draftUktMin) : undefined,
                        uktMaxBaru: draftUktMax ? Number(draftUktMax) : undefined,
                        ipiMandiriMinBaru: draftIpiMin ? Number(draftIpiMin) : undefined,
                        ipiMandiriMaxBaru: draftIpiMax ? Number(draftIpiMax) : undefined,
                        acceptsKipkBaru: draftAcceptsKipk,
                        skRektorRef: draftSkRef.trim() || undefined,
                        dataSource: "Pembaruan SK Kampus Terverifikasi BK",
                        stagedAt: new Date().toISOString(),
                        status: "pending",
                      },
                    ]);
                    setSyncMsg(`Pembaruan ${ptn?.singkatan} · ${pr.nama} masuk antrean staging.`);
                  }}
                >
                  + Ajukan Pembaruan ke Antrean Staging
                </Button>
              </div>
            </div>

            {stagingList.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada antrean staging pembaruan data PTN.</p>
            ) : (
              <div className="overflow-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-muted text-left">
                    <tr>
                      <th className="p-2">PTN · Prodi</th>
                      <th className="p-2">Kuota Baru</th>
                      <th className="p-2">Peminat Baru</th>
                      <th className="p-2">UKT / IPI Baru</th>
                      <th className="p-2">Sumber &amp; Waktu</th>
                      <th className="p-2">Status</th>
                      <th className="p-2 text-right">Verifikasi BK</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {stagingList.map((st) => (
                      <tr key={st.id}>
                        <td className="p-2 font-medium">{st.ptnSingkatan} · {st.prodiNama}</td>
                        <td className="p-2">{st.kuotaBaru ?? "—"}</td>
                        <td className="p-2">{st.peminatBaru?.toLocaleString() ?? "—"}</td>
                        <td className="p-2">
                          {st.uktMinBaru != null || st.uktMaxBaru != null
                            ? `${st.uktMinBaru != null ? formatRupiahJuta(st.uktMinBaru) : "—"} – ${st.uktMaxBaru != null ? formatRupiahJuta(st.uktMaxBaru) : "—"}`
                            : "—"}
                          {st.ipiMandiriMaxBaru != null && st.ipiMandiriMaxBaru > 0
                            ? ` (IPI ≤ ${formatRupiahJuta(st.ipiMandiriMaxBaru)})`
                            : ""}
                        </td>
                        <td className="p-2 text-muted-foreground">
                          {st.skRektorRef ?? st.dataSource} · {new Date(st.stagedAt).toLocaleDateString("id-ID")}
                        </td>
                        <td className="p-2">
                          <Pill tone={st.status === "approved" ? "success" : st.status === "rejected" ? "danger" : "warning"}>
                            {st.status}
                          </Pill>
                        </td>
                        <td className="p-2 text-right space-x-1">
                          {st.status === "pending" && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  const orig = PRODI_LIST.find((p) => p.id === st.prodiId);
                                  if (orig) {
                                    await upsertProdi({
                                      id: orig.id,
                                      ptnId: orig.ptnId,
                                      nama: orig.nama,
                                      rumpun: orig.rumpun,
                                      kuotaSnbp: st.kuotaBaru ?? orig.kuotaSnbp,
                                      peminat: st.peminatBaru ?? orig.peminat,
                                      gradeSekarang: orig.gradeSekarang,
                                      mapelPendukung: orig.mapelPendukung,
                                      portofolio: orig.portofolio,
                                      akreditasi: st.akreditasiBaru ?? orig.akreditasi,
                                      jenjang: orig.jenjang ?? "S1",
                                    });
                                    const ptn = ptnById(orig.ptnId);
                                    const baseFin = getFinance(orig, ptn!);
                                    await simpanProdiFinance({
                                      ...baseFin,
                                      uktMin: st.uktMinBaru ?? baseFin.uktMin,
                                      uktMax: st.uktMaxBaru ?? baseFin.uktMax,
                                      ipiMandiriMin: st.ipiMandiriMinBaru ?? baseFin.ipiMandiriMin,
                                      ipiMandiriMax: st.ipiMandiriMaxBaru ?? baseFin.ipiMandiriMax,
                                      acceptsKipk: st.acceptsKipkBaru ?? baseFin.acceptsKipk,
                                      skRektorRef: st.skRektorRef ?? baseFin.skRektorRef,
                                      lastSyncedAt: new Date().toISOString(),
                                      dataSource: st.dataSource,
                                    });
                                  }
                                  await setStatusStaging(st.id, "approved");
                                  setSyncMsg(`${st.prodiNama} dipublikasikan ke katalog aktif.`);
                                }}
                                className="rounded bg-emerald-600 px-2 py-0.5 text-white hover:bg-emerald-700"
                              >
                                Publikasikan
                              </button>
                              <button
                                type="button"
                                onClick={() => setStatusStaging(st.id, "rejected")}
                                className="rounded border px-2 py-0.5 hover:bg-muted"
                              >
                                Tolak
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Panel>
      ) : (
      /* Tabel Utama Program Studi */
      <Panel
        title="Daftar Program Studi & Patokan Kelolosan"
        description={`${rows.length} prodi ditampilkan • Mode: ${modeTahun === "komparasi"
          ? "Komparasi 2 Tahun (Tahun Sekarang vs Tahun Lalu)"
          : modeTahun === "2026"
            ? "Tahun Sekarang (2026/2027)"
            : "Tahun Sebelumnya (2025/2026)"
          }`}
      >
        <div tabIndex={0} role="region" aria-label="Tabel perbandingan prodi PTN" className="max-h-[70vh] overflow-auto rounded-xl border border-border">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 shadow-2xs">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-3">PTN</th>
                <th className="px-3 py-3">Program Studi</th>
                <th className="px-3 py-3">Rumpun</th>
                <th className="px-3 py-3 text-center">Kuota SNBP</th>

                {/* Kolom Peminat */}
                {modeTahun === "komparasi" && (
                  <th className="px-3 py-3">
                    <div>Jumlah Peminat</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">
                      2026 (Kini) vs 2025 (Lalu)
                    </div>
                  </th>
                )}
                {modeTahun === "2026" && (
                  <th className="px-3 py-3">
                    <div>Peminat 2026/2027</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">Tahun Sekarang</div>
                  </th>
                )}
                {modeTahun === "2025" && (
                  <th className="px-3 py-3">
                    <div>Peminat 2025/2026</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">Tahun Sebelumnya</div>
                  </th>
                )}

                {/* Kolom Keketatan */}
                {modeTahun === "komparasi" && (
                  <th className="px-3 py-3 text-center">
                    <div>Rasio Keketatan</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">Kini vs Lalu</div>
                  </th>
                )}
                {modeTahun === "2026" && (
                  <th className="px-3 py-3 text-center">
                    <div>Keketatan 2026/2027</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">Persaingan 1 : N</div>
                  </th>
                )}
                {modeTahun === "2025" && (
                  <th className="px-3 py-3 text-center">
                    <div>Keketatan 2025/2026</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">Persaingan 1 : N</div>
                  </th>
                )}

                {/* Kolom Patokan Grade */}
                {modeTahun === "komparasi" && (
                  <th className="px-3 py-3">
                    <div>Patokan Grade Rapor</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">
                      2026 (Baru) vs 2025 (Lalu)
                    </div>
                  </th>
                )}
                {modeTahun === "2026" && (
                  <th className="px-3 py-3">
                    <div>Patokan Grade 2026/2027</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">Nilai Ambang Aman</div>
                  </th>
                )}
                {modeTahun === "2025" && (
                  <th className="px-3 py-3">
                    <div>Patokan Grade 2025/2026</div>
                    <div className="text-[10px] lowercase text-muted-foreground font-normal">Passing Histori</div>
                  </th>
                )}

                <th className="px-3 py-3">Mapel Pendukung SNBP</th>
                <th className="px-3 py-3">Kode RIASEC</th>
                {canManage && <th className="px-3 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {paginatedRows.map(({ prodi, ptn }) => {
                const ketatSekarang = prodi.keketatanSekarang;
                const ketatLalu = prodi.keketatanLalu;
                const deltaGrade = Number((prodi.gradeSekarang - prodi.gradeLalu).toFixed(1));

                const finRow = getFinance(prodi, ptn);
                const portalUrl = finRow.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website);
                const pddiktiUrl = finRow.pddiktiSearchUrl ?? getPddiktiUrlForPtn(ptn);

                return (
                  <tr key={prodi.id} className="hover:bg-muted/40 transition-colors">
                    {/* PTN */}
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <p className="font-bold text-foreground">{ptn.singkatan}</p>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openPtnModal(ptn.id)}
                            title={`Edit data PTN ${ptn.singkatan}`}
                            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-primary"
                          >
                            <Pencil className="size-3" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {ptn.provinsi} · {finRow.campusStatusLabel ?? ptn.jenis}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-[10.5px]">
                        <a href={portalUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                          Portal ↗
                        </a>
                        <a href={pddiktiUrl} target="_blank" rel="noopener noreferrer" className="text-sky-700 dark:text-sky-300 hover:underline">
                          PDDikti ↗
                        </a>
                      </div>
                    </td>

                    {/* Prodi */}
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-foreground">{prodi.nama}</p>
                        {prodi.portofolio && (
                          <span
                            className="rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 text-[10px] font-semibold border border-amber-500/20"
                            title={`Wajib Portofolio: ${prodi.portofolio}`}
                          >
                            Porto: {prodi.portofolio}
                          </span>
                        )}
                        {prodi.kodeProdi && (
                          <span className="text-[10px] text-muted-foreground font-mono">
                            #{prodi.kodeProdi}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted-foreground flex-wrap">
                        <span>SNBT: {prodi.kuotaSnbt}</span>
                        <span>•</span>
                        <span>Mandiri: {prodi.kuotaMandiri}</span>
                        <span>•</span>
                        <span title={finRow.skRektorRef ?? finRow.dataSource}>
                          {finRow.verificationTier === "ikatan_dinas_apbn"
                            ? "Gratis Kuliah (APBN)"
                            : `UKT ${formatUktRingkas(finRow)}`}
                        </span>
                        {finRow.acceptsKipk ? (
                          <span className="rounded bg-emerald-500/15 px-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            KIP-K Kl.{finRow.kipkLivingCluster ?? 2}
                          </span>
                        ) : (
                          <span className="rounded bg-amber-500/15 px-1 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                            Ikatan Dinas
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Rumpun */}
                    <td className="px-3 py-2.5">
                      <Pill tone={prodi.rumpun === "Saintek" ? "info" : "primary"}>{prodi.rumpun}</Pill>
                    </td>

                    {/* Kuota SNBP */}
                    <td className="px-3 py-2.5 text-center font-bold text-foreground">
                      <span className="inline-block rounded-md bg-muted px-2 py-0.5 text-xs font-semibold">
                        {prodi.kuotaSnbp}
                      </span>
                    </td>

                    {/* Peminat */}
                    {modeTahun === "komparasi" && (
                      <td className="px-3 py-2.5">
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold text-foreground">
                            {prodi.peminatSekarang.toLocaleString()}
                          </span>
                          <span className="text-xs text-muted-foreground line-through">
                            {prodi.peminatLalu.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          {prodi.trenPeminatPersen >= 0 ? (
                            <span className="inline-flex items-center text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                              <ArrowUpRight className="size-3 mr-0.5" />+{prodi.trenPeminatPersen}%
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <ArrowDownRight className="size-3 mr-0.5" />{prodi.trenPeminatPersen}%
                            </span>
                          )}
                          <span className="text-[10px] text-muted-foreground">vs thn lalu</span>
                        </div>
                      </td>
                    )}
                    {modeTahun === "2026" && (
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-foreground">{prodi.peminatSekarang.toLocaleString()}</span>
                        <p className="text-[11px] text-muted-foreground">Peminat 2026</p>
                      </td>
                    )}
                    {modeTahun === "2025" && (
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-foreground">{prodi.peminatLalu.toLocaleString()}</span>
                        <p className="text-[11px] text-muted-foreground">Peminat 2025</p>
                      </td>
                    )}

                    {/* Keketatan */}
                    {modeTahun === "komparasi" && (
                      <td className="px-3 py-2.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Pill
                            tone={
                              ketatSekarang > 20 ? "danger" : ketatSekarang > 10 ? "warning" : "success"
                            }
                          >
                            {ketatSekarang.toFixed(1)} : 1
                          </Pill>
                          <span className="text-xs text-muted-foreground">({ketatLalu.toFixed(1)})</span>
                        </div>
                        <span className="block text-[10px] text-muted-foreground mt-0.5">
                          {ketatSekarang > ketatLalu ? "Persaingan naik" : "Persaingan turun"}
                        </span>
                      </td>
                    )}
                    {modeTahun === "2026" && (
                      <td className="px-3 py-2.5 text-center">
                        <Pill
                          tone={
                            ketatSekarang > 20 ? "danger" : ketatSekarang > 10 ? "warning" : "success"
                          }
                        >
                          {ketatSekarang.toFixed(1)} : 1
                        </Pill>
                      </td>
                    )}
                    {modeTahun === "2025" && (
                      <td className="px-3 py-2.5 text-center">
                        <Pill tone={ketatLalu > 20 ? "danger" : ketatLalu > 10 ? "warning" : "success"}>
                          {ketatLalu.toFixed(1)} : 1
                        </Pill>
                      </td>
                    )}

                    {/* Patokan Grade */}
                    {modeTahun === "komparasi" && (
                      <td className="px-3 py-2.5">
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold text-base text-foreground">
                            {prodi.gradeSekarang.toFixed(1)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            (Thn lalu: {prodi.gradeLalu.toFixed(1)})
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px]">
                          {deltaGrade > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 font-medium">
                              +{deltaGrade} poin
                            </span>
                          ) : deltaGrade < 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              {deltaGrade} poin
                            </span>
                          ) : (
                            <span className="text-muted-foreground">Sama persis</span>
                          )}
                          <span className="text-[10px] text-muted-foreground">ambang aman</span>
                        </div>
                      </td>
                    )}
                    {modeTahun === "2026" && (
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-base text-foreground">
                          {prodi.gradeSekarang.toFixed(1)}
                        </span>
                        <p className="text-[11px] text-muted-foreground">Ambang Aman 2026</p>
                      </td>
                    )}
                    {modeTahun === "2025" && (
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-base text-foreground">
                          {prodi.gradeLalu.toFixed(1)}
                        </span>
                        <p className="text-[11px] text-muted-foreground">Passing Histori 2025</p>
                      </td>
                    )}

                    {/* Mapel Pendukung */}
                    <td className="px-3 py-2.5 text-xs text-muted-foreground max-w-[200px]">
                      <span className="font-medium text-foreground/90">
                        {prodi.mapelPendukung.join(", ")}
                      </span>
                    </td>
                    {/* Kode RIASEC */}
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                      {(() => {
                        const info = getKodeRiasec(prodi);
                        const kong = siswaKodeRiasec && info.kode ? kategoriKongruensi(skorKongruensi(siswaKodeRiasec, info.kode)) : null;
                        return (
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-md border border-border bg-muted/60 px-1.5 py-0.5 font-mono font-bold text-foreground">
                              {info.kode ?? "—"}
                            </span>
                            {kong && (
                              <Pill tone={kong === "Tinggi" ? "success" : kong === "Sedang" ? "warning" : "muted"}>
                                {kong}
                              </Pill>
                            )}
                            {session?.role === "admin_bk" && (
                              <button
                                type="button"
                                title="Edit kode RIASEC prodi (manual)"
                                onClick={() => {
                                  const next = window.prompt(
                                    `Kode RIASEC 3 huruf (R/I/A/S/E/C) untuk ${prodi.nama}:`,
                                    info.kode ?? "",
                                  );
                                  if (next != null) {
                                    const clean = next.trim().toUpperCase().replace(/[^RIASEC]/g, "").slice(0, 3);
                                    if (clean) void setKodeProdi(prodi.id, clean, "manual");
                                  }
                                }}
                                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-primary"
                              >
                                <Pencil className="size-3" />
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    {canManage && (
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-primary hover:bg-primary/10"
                            onClick={() => openProdiModal(prodi)}
                            title="Edit Prodi"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10"
                            onClick={() => {
                              if (window.confirm(`Hapus prodi ${prodi.nama} di ${ptn.singkatan}?`)) {
                                void deleteProdi(prodi.id);
                              }
                            }}
                            title="Hapus Prodi"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 9 : 8} className="px-4 py-12 text-center text-xs text-muted-foreground">
                    Tidak ada data program studi atau kampus yang sesuai kriteria pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Bar Navigasi Paginasi Cepat */}
        {totalProdi > 0 && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/60 pt-3 text-xs">
            <div className="flex items-center gap-2 text-muted-foreground">
              <span>
                Menampilkan{" "}
                <strong className="text-foreground">
                  {((currentPage - 1) * perHalaman + 1).toLocaleString()}
                </strong>{" "}
                –{" "}
                <strong className="text-foreground">
                  {Math.min(currentPage * perHalaman, totalProdi).toLocaleString()}
                </strong>{" "}
                dari <strong className="text-foreground">{totalProdi.toLocaleString()}</strong> prodi
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <span className="text-[11px]">Tampilkan:</span>
                <select
                  value={perHalaman}
                  onChange={(e) => {
                    setPerHalaman(Number(e.target.value));
                    setHalaman(1);
                  }}
                  className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-medium text-foreground outline-none focus:border-emerald-500"
                >
                  <option value={25}>25 baris</option>
                  <option value={50}>50 baris</option>
                  <option value={100}>100 baris</option>
                </select>
              </div>

              {totalHalaman > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setHalaman(1)}
                    className="h-7 w-7 p-0"
                    title="Halaman Pertama"
                  >
                    <ChevronsLeft className="size-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setHalaman((p) => Math.max(1, p - 1))}
                    className="h-7 w-7 p-0"
                    title="Halaman Sebelumnya"
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>

                  <div className="flex items-center px-2 text-xs font-medium text-muted-foreground">
                    Hal <span className="mx-1 font-bold text-foreground">{currentPage}</span> / {totalHalaman}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalHalaman}
                    onClick={() => setHalaman((p) => Math.min(totalHalaman, p + 1))}
                    className="h-7 w-7 p-0"
                    title="Halaman Selanjutnya"
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalHalaman}
                    onClick={() => setHalaman(totalHalaman)}
                    className="h-7 w-7 p-0"
                    title="Halaman Terakhir"
                  >
                    <ChevronsRight className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Panel>
      )}

      {/* Jejak Alumni */}
      <Panel
        className="mt-5"
        title="Jejak Alumni SMA NU Kaplongan"
        description={`Rekam jejak ${ALUMNI.length} alumni SMA NU Kaplongan (2023–2026) di PTN, PTKIN, Poltekkes, Kedinasan, PTS, dan Luar Negeri`}
      >
        <div className="overflow-auto rounded-xl border border-border">
          <table className="w-full min-w-[600px] text-sm">
            <thead className="bg-muted/70">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2.5">Nama Alumni</th>
                <th className="px-3 py-2.5">Tahun Masuk</th>
                <th className="px-3 py-2.5">PTN</th>
                <th className="px-3 py-2.5">Prodi</th>
                <th className="px-3 py-2.5">Jalur Seleksi</th>
                <th className="px-3 py-2.5">Nilai Rapor Masuk</th>
              </tr>
            </thead>
            <tbody>
              {ALUMNI.map((a, idx) => (
                <tr key={`${a.nama}-${a.tahun}-${a.ptn}-${a.jalur}-${idx}`} className="border-t border-border/70 hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium">{a.nama}</td>
                  <td className="px-3 py-2">{a.tahun}</td>
                  <td className="px-3 py-2 font-semibold text-primary">{a.ptn}</td>
                  <td className="px-3 py-2">{a.prodi}</td>
                  <td className="px-3 py-2">
                    <Pill tone="primary">{a.jalur}</Pill>
                  </td>
                  <td className="px-3 py-2 font-bold text-foreground">{a.nilai > 0 ? a.nilai : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Modal Tambah / Edit PTN */}
      <Dialog open={ptnModalOpen} onOpenChange={setPtnModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Kelola &amp; Perbarui Data PTN</DialogTitle>
            <DialogDescription>
              Perubahan PTN langsung tersinkron real-time ke seluruh perangkat dan halaman Prediksi PTN.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2 text-xs">
            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Pilih PTN untuk Diedit atau Tambah Baru</span>
              <select
                value={ptnEditTargetId}
                onChange={(e) => openPtnModal(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
              >
                <option value="__new__">+ Tambah PTN Baru</option>
                {PTN_LIST.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.singkatan} — {p.nama} ({p.provinsi})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Singkatan PTN *</span>
                <Input placeholder="Misal: UPI / ITB" value={ptnSingkatan} onChange={(e) => setPtnSingkatan(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Jenis Kampus</span>
                <select
                  value={ptnJenis}
                  onChange={(e) => setPtnJenis(e.target.value as PTN["jenis"])}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
                >
                  <option value="Universitas">Universitas</option>
                  <option value="Politeknik">Politeknik</option>
                  <option value="PTKIN">PTKIN</option>
                  <option value="Kedinasan">Kedinasan</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Nama Lengkap PTN *</span>
              <Input placeholder="Universitas Pendidikan Indonesia" value={ptnNama} onChange={(e) => setPtnNama(e.target.value)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Provinsi</span>
                <Input placeholder="Jawa Barat" value={ptnProvinsi} onChange={(e) => setPtnProvinsi(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Akreditasi</span>
                <select
                  value={ptnAkreditasi}
                  onChange={(e) => setPtnAkreditasi(e.target.value as PTN["akreditasi"])}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
                >
                  <option value="Unggul">Unggul</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Website Resmi</span>
              <Input placeholder="https://..." value={ptnWebsite} onChange={(e) => setPtnWebsite(e.target.value)} />
            </label>
            {ptnMsg && (
              <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {ptnMsg}
              </p>
            )}
          </div>
          <DialogFooter className="flex-wrap justify-between gap-2">
            {ptnEditTargetId !== "__new__" && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={ptnSaving}
                onClick={async () => {
                  if (window.confirm(`Hapus PTN ${ptnSingkatan} beserta semua prodinya?`)) {
                    setPtnSaving(true);
                    await deletePTN(ptnEditTargetId);
                    setPtnSaving(false);
                    setPtnModalOpen(false);
                  }
                }}
              >
                <Trash2 className="mr-1 size-3.5" /> Hapus PTN
              </Button>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="outline" size="sm" onClick={() => setPtnModalOpen(false)}>
                Batal
              </Button>
              <Button size="sm" disabled={ptnSaving} onClick={handleSavePtn}>
                {ptnSaving ? "Menyimpan..." : "Simpan & Sinkronkan"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Tambah / Edit Prodi */}
      <Dialog open={prodiModalOpen} onOpenChange={setProdiModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{prodiEditId ? "Edit Data Program Studi" : "Tambah Program Studi Baru"}</DialogTitle>
            <DialogDescription>
              Perubahan prodi (kuota, peminat, passing grade, mapel) otomatis memperbarui analisis prediksi &amp; Firebase.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2 text-xs">
            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Perguruan Tinggi Negeri (PTN) *</span>
              <select
                value={prodiPtnId}
                onChange={(e) => setProdiPtnId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
              >
                {PTN_LIST.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.singkatan} — {p.nama}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Nama Program Studi *</span>
              <Input placeholder="Misal: Teknik Industri" value={prodiNama} onChange={(e) => setProdiNama(e.target.value)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Rumpun</span>
                <select
                  value={prodiRumpun}
                  onChange={(e) => setProdiRumpun(e.target.value as "Saintek" | "Soshum")}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
                >
                  <option value="Saintek">Saintek</option>
                  <option value="Soshum">Soshum</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Jenjang</span>
                <select
                  value={prodiJenjang}
                  onChange={(e) => setProdiJenjang(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
                >
                  <option value="S1">S1</option>
                  <option value="D4">D4</option>
                  <option value="D3">D3</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Akreditasi</span>
                <select
                  value={prodiAkreditasi}
                  onChange={(e) => setProdiAkreditasi(e.target.value as "Unggul" | "A" | "B")}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
                >
                  <option value="Unggul">Unggul</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Daya Tampung SNBP</span>
                <Input type="number" value={prodiKuota} onChange={(e) => setProdiKuota(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Jumlah Peminat</span>
                <Input type="number" value={prodiPeminat} onChange={(e) => setProdiPeminat(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Patokan Grade Rapor</span>
                <Input type="number" step="0.1" value={prodiGrade} onChange={(e) => setProdiGrade(e.target.value)} />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Mapel Pendukung (pisahkan koma)</span>
              <Input
                placeholder="Matematika, Fisika"
                value={prodiMapel}
                onChange={(e) => setProdiMapel(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Portofolio Khusus (Opsional)</span>
              <Input
                placeholder="Kosongkan jika tidak perlu (misal: Seni Rupa / Olahraga)"
                value={prodiPortofolio}
                onChange={(e) => setProdiPortofolio(e.target.value)}
              />
            </label>
            {session?.role === "admin_bk" && (
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Kode RIASEC Prodi (3 Huruf R/I/A/S/E/C)</span>
                <Input
                  placeholder="Misal: RIC / ISR (kosongkan untuk otomatis)"
                  value={prodiKodeRiasec}
                  maxLength={3}
                  onChange={(e) => setProdiKodeRiasec(e.target.value.toUpperCase())}
                />
              </label>
            )}
            {prodiMsg && (
              <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {prodiMsg}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setProdiModalOpen(false)}>
              Batal
            </Button>
            <Button size="sm" disabled={prodiSaving} onClick={handleSaveProdi}>
              {prodiSaving ? "Menyimpan..." : "Simpan & Sinkronkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
