import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Undo2,
  UserX,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EligibleBadge, PageHeader, Panel, Pill } from "@/components/kit";
import { useAuth } from "@/lib/auth";
import { getRekap, getRekapVersion, subscribeRekap } from "@/lib/analysis";
import {
  DAFTAR_KELAS_STANDAR,
  SISWA,
  getDaftarWaliKelas,
  getDaftarSiswaTerhapus,
  getJumlahSiswaTerhapus,
  getNamaWali,
  hapusBanyakSiswa,
  hapusSiswa,
  pulihkanSemuaSiswa,
  pulihkanSiswa,
  saveProfilSekolah,
  subscribeSiswa,
  updateBanyakSiswa,
  updateSiswa,
  useProfilSekolah,
  type Jurusan,
  type Siswa,
  type StatusSP,
} from "@/lib/data";
import { exportCSV } from "@/lib/export";
import { dengarPersetujuan, simpanPersetujuan, type PersetujuanDoc } from "@/lib/riasec-firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/siswa/")({
  head: () => ({
    meta: [
      { title: "Data Siswa Kelas XII — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Database siswa kelas XII SMA NU Kaplongan lengkap dengan ranking, status eligible, tren nilai murni, penghapusan data, dan prestasi.",
      },
      { property: "og:title", content: "Data Siswa Kelas XII — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Filter, cari, urutkan, kelola, hapus, dan ekspor data siswa beserta status eligible SNBP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DaftarSiswa,
});

function DaftarSiswa() {
  const { session } = useAuth();
  const isGuruBK = session?.role === "admin_bk";
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);
  const [persen, setPersen] = useState(profil.kuotaSnbpPersen || 40);
  useEffect(() => {
    setPersen(profil.kuotaSnbpPersen || 40);
  }, [profil.kuotaSnbpPersen]);
  const [q, setQ] = useState("");
  const deferredQ = useDeferredValue(q);
  const [jurusan, setJurusan] = useState("Semua");
  const [kelas, setKelas] = useState("Semua");
  const [wali, setWali] = useState("Semua");
  const [status, setStatus] = useState("Semua");
  const [sort, setSort] = useState<"rank" | "nama" | "trend">("rank");

  // Paginasi Cerdas
  const [halaman, setHalaman] = useState(1);
  const [perHalaman, setPerHalaman] = useState<number | "Semua">(25);

  // Reaktivitas terhadap perubahan/penghapusan siswa
  const [siswaVersion, setSiswaVersion] = useState(0);
  const [persetujuanMap, setPersetujuanMap] = useState<Map<string, PersetujuanDoc>>(new Map());
  useEffect(() => {
    if (!isGuruBK) return;
    return dengarPersetujuan(setPersetujuanMap);
  }, [isGuruBK]);
  useEffect(() => {
    const bump = () => setSiswaVersion((v) => v + 1 + getRekapVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeRekap(bump);
    return () => {
      u1();
      u2();
    };
  }, []);

  // Multi-selection (Checkbox)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Dialog konfirmasi hapus satuan & banyak
  const [siswaAkanDihapus, setSiswaAkanDihapus] = useState<Siswa | null>(null);
  const [showBatchDeleteModal, setShowBatchDeleteModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [lastDeletedSiswa, setLastDeletedSiswa] = useState<Siswa | null>(null);

  // State untuk Edit Siswa Satuan (Jurusan & Kelas & Status Kedisiplinan/SP)
  const [siswaDiedit, setSiswaDiedit] = useState<Siswa | null>(null);
  const [editJurusan, setEditJurusan] = useState<Jurusan>("IPA");
  const [editKelas, setEditKelas] = useState("XII IPA 1");
  const [editNama, setEditNama] = useState("");
  const [editNis, setEditNis] = useState("");
  const [editNamaOrtu, setEditNamaOrtu] = useState("");
  const [editNisn, setEditNisn] = useState("");
  const [editStatusSP, setEditStatusSP] = useState<StatusSP>("Tidak Ada");
  const [editJumlahPelanggaran, setEditJumlahPelanggaran] = useState(0);
  const [editCatatanPelanggaran, setEditCatatanPelanggaran] = useState("");
  const [editPrestasi, setEditPrestasi] = useState<string[]>([]);
  const [inputPrestasiBaru, setInputPrestasiBaru] = useState("");
  const [customKelasInput, setCustomKelasInput] = useState("");
  const [editSukses, setEditSukses] = useState(false);

  // State untuk Batch Edit (Ubah Jurusan & Kelas Banyak Siswa Sekaligus)
  const [showBatchEditModal, setShowBatchEditModal] = useState(false);
  const [batchJurusan, setBatchJurusan] = useState<Jurusan>("IPA");
  const [batchKelas, setBatchKelas] = useState("XII IPA 1");
  const [batchCustomKelas, setBatchCustomKelas] = useState("");

  const bukaModalEdit = (s: Siswa) => {
    setSiswaDiedit(s);
    setEditJurusan(s.jurusan);
    setEditKelas(s.kelas);
    setEditNama(s.nama);
    setEditNamaOrtu(s.namaOrtu ?? "");
    setEditNis(s.nis);
    setEditNisn(s.nisn);
    setEditStatusSP(s.statusSP ?? "Tidak Ada");
    setEditJumlahPelanggaran(s.jumlahPelanggaran ?? 0);
    setEditCatatanPelanggaran(s.catatanPelanggaran ?? "");
    setEditPrestasi(s.prestasi ? [...s.prestasi] : []);
    setInputPrestasiBaru("");
    setCustomKelasInput("");
    setEditSukses(false);
  };

  const handleSimpanEditSiswa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siswaDiedit) return;
    const kelasFinal = editKelas === "LAINNYA" ? customKelasInput.trim() || siswaDiedit.kelas : editKelas;
    updateSiswa(siswaDiedit.id, {
      nama: editNama.trim() || siswaDiedit.nama,
      namaOrtu: editNamaOrtu.trim(),
      nis: editNis.trim() || siswaDiedit.nis,
      nisn: editNisn.trim() || siswaDiedit.nisn,
      jurusan: editJurusan,
      kelas: kelasFinal,
      ...(isGuruBK
        ? {
            statusSP: editStatusSP,
            jumlahPelanggaran: Number(editJumlahPelanggaran) || 0,
            catatanPelanggaran: editCatatanPelanggaran.trim(),
          }
        : {}),
      prestasi: editPrestasi,
    });
    setEditSukses(true);
    setTimeout(() => {
      setEditSukses(false);
      setSiswaDiedit(null);
    }, 800);
  };

  const handleSimpanBatchEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIds.length) return;
    const kelasFinal = batchKelas === "LAINNYA" ? batchCustomKelas.trim() || "XII IPA 1" : batchKelas;
    updateBanyakSiswa(selectedIds, {
      jurusan: batchJurusan,
      kelas: kelasFinal,
    });
    setShowBatchEditModal(false);
    setSelectedIds([]);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rekap = useMemo(() => getRekap(persen), [persen, siswaVersion]);
  const kelasList = useMemo(() => {
    const sumberKelas =
      jurusan === "Semua"
        ? [...getDaftarWaliKelas().map((w) => w.kelas), ...SISWA.map((s) => s.kelas)]
        : SISWA.filter((s) => s.jurusan === jurusan).map((s) => s.kelas);
    const set = new Set(sumberKelas);
    const order = ["XII IPA 1", "XII IPA 3", "XII IPS 2", "XII IPS 4"];
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [siswaVersion, jurusan]);
  const waliList = useMemo(() => [...new Set(SISWA.map((s) => s.waliKelas))], [siswaVersion]);
  const jumlahTerhapus = getJumlahSiswaTerhapus();

  const rows = useMemo(() => {
    const term = deferredQ.trim().toLowerCase();
    const out = rekap.filter((r) => {
      const s = r.siswa;
      if (term && !`${s.nama} ${s.nis} ${s.nisn}`.toLowerCase().includes(term)) return false;
      if (jurusan !== "Semua" && s.jurusan !== jurusan) return false;
      if (kelas !== "Semua" && s.kelas !== kelas) return false;
      if (wali !== "Semua" && s.waliKelas !== wali) return false;
      if (status !== "Semua" && r.eligible !== status) return false;
      return true;
    });
    if (sort === "nama") out.sort((a, b) => a.siswa.nama.localeCompare(b.siswa.nama));
    if (sort === "trend") out.sort((a, b) => b.trend - a.trend);
    return out;
  }, [rekap, deferredQ, jurusan, kelas, wali, status, sort]);

  useEffect(() => {
    setHalaman(1);
  }, [deferredQ, jurusan, kelas, wali, status, sort, perHalaman]);

  const totalSiswa = rows.length;
  const totalHalaman = perHalaman === "Semua" ? 1 : Math.max(1, Math.ceil(totalSiswa / perHalaman));
  const currentPage = Math.min(halaman, totalHalaman);

  const paginatedRows = useMemo(() => {
    if (perHalaman === "Semua") return rows;
    const start = (currentPage - 1) * perHalaman;
    return rows.slice(start, start + perHalaman);
  }, [rows, currentPage, perHalaman]);

  // Handle seleksi checkbox
  const isAllSelected = rows.length > 0 && rows.every((r) => selectedIds.includes(r.siswa.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r.siswa.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  // Eksekusi hapus siswa satuan
  const handleKonfirmasiHapus = () => {
    if (!siswaAkanDihapus) return;
    const target = siswaAkanDihapus;
    hapusSiswa(target.id);
    setSelectedIds((prev) => prev.filter((id) => id !== target.id));
    setSiswaAkanDihapus(null);
    setLastDeletedSiswa(target);
    setTimeout(() => {
      setLastDeletedSiswa((curr) => (curr?.id === target.id ? null : curr));
    }, 6000);
  };

  // Eksekusi hapus banyak siswa
  const handleKonfirmasiHapusBanyak = () => {
    if (selectedIds.length === 0) return;
    hapusBanyakSiswa(selectedIds);
    setSelectedIds([]);
    setShowBatchDeleteModal(false);
  };

  return (
    <AppShell>
      <PageHeader
        title="Data Siswa Kelas XII"
        description="Daftar peserta didik kelas XII, pemetaan rombel, dan profil akademik."
        badge="Data Siswa"
        actionsPlacement="below"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isGuruBK && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => saveProfilSekolah({ tampilkanEligible: !showEligible })}
                className={`shadow-2xs font-medium ${
                  showEligible
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                }`}
              >
                {showEligible ? (
                  <>
                    <EyeOff className="size-3.5 mr-1" /> Sembunyikan Eligible
                  </>
                ) : (
                  <>
                    <Eye className="size-3.5 mr-1" /> Tampilkan Eligible
                  </>
                )}
              </Button>
            )}
            {jumlahTerhapus > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowRestoreModal(true)}
                className="border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 shadow-2xs font-medium"
              >
                <RotateCcw className="size-3.5 mr-1" /> Data Terhapus ({jumlahTerhapus})
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
              onClick={() =>
                exportCSV(
                  "data-siswa-kelas-xii",
                  rows.map((r) => ({
                    Ranking: showEligible ? r.rankSekolah : "-",
                    NIS: r.siswa.nis,
                    NISN: r.siswa.nisn,
                    Nama: r.siswa.nama,
                    JK: r.siswa.jenisKelamin,
                    Jurusan: r.siswa.jurusan,
                    Kelas: r.siswa.kelas,
                    "Wali Kelas": r.siswa.waliKelas,
                    Skor: r.skor,
                    Tren: r.trend,
                    Konsistensi: r.konsistensi,
                    Status: showEligible ? r.eligible : "Belum Diumumkan",
                    Prestasi: r.siswa.prestasi.join(" | "),
                  })),
                )
              }
            >
              <Download className="size-3.5 text-emerald-600 mr-1" /> Ekspor CSV
            </Button>
          </div>
        }
      />

      {/* Banner Notifikasi Undo Hapus */}
      {lastDeletedSiswa && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-foreground shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>
              Data siswa <strong>{lastDeletedSiswa.nama}</strong> ({lastDeletedSiswa.kelas} · NIS {lastDeletedSiswa.nis}) berhasil dihapus.
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs border-emerald-500/40 hover:bg-emerald-500/20"
            onClick={() => {
              pulihkanSiswa(lastDeletedSiswa.id);
              setLastDeletedSiswa(null);
            }}
          >
            <Undo2 className="size-3 mr-1" /> Urungkan Hapus
          </Button>
        </div>
      )}

      {/* Bar Aksi Massal jika Ada yang Dicentang */}
      {selectedIds.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <span className="flex size-6 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-xs">
              {selectedIds.length}
            </span>
            <span className="font-semibold text-foreground">
              {selectedIds.length} siswa dipilih untuk tindakan cepat
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold border-emerald-600/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/15"
              onClick={() => {
                setBatchJurusan("IPA");
                setBatchKelas("XII IPA 1");
                setBatchCustomKelas("");
                setShowBatchEditModal(true);
              }}
            >
              <Pencil className="size-3.5 mr-1 text-emerald-600" />
              Ubah Jurusan & Kelas ({selectedIds.length})
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="h-8 text-xs font-medium"
              onClick={() => setShowBatchDeleteModal(true)}
            >
              <Trash2 className="size-3.5 mr-1" />
              Hapus Siswa Terpilih
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setSelectedIds([])}
            >
              Batal Pilihan
            </Button>
          </div>
        </div>
      )}

      {/* Filter & Pencarian */}
      <Panel compact className="mb-5">
        <search aria-label="Filter dan pencarian data siswa">
          <div className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-6">
            <label className="block xl:col-span-2">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Cari Siswa
              </span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cari nama / NIS / NISN..."
                  className="bg-card pl-9"
                />
              </div>
            </label>
            <Select
              value={jurusan}
              onChange={(nextJurusan) => {
                setJurusan(nextJurusan);
                if (nextJurusan !== "Semua" && kelas !== "Semua") {
                  const allowed = new Set(SISWA.filter((s) => s.jurusan === nextJurusan).map((s) => s.kelas));
                  if (!allowed.has(kelas)) setKelas("Semua");
                }
              }}
              options={["Semua", "IPA", "IPS"]}
              label="Jurusan"
            />
            <Select value={kelas} onChange={setKelas} options={["Semua", ...kelasList]} label="Kelas" />
            <Select value={wali} onChange={setWali} options={["Semua", ...waliList]} label="Wali Kelas" />
            <Select
              value={status}
              onChange={setStatus}
              options={["Semua", "Eligible", "Cadangan", "Belum Eligible", "Diskualifikasi (Ada SP)"]}
              label="Status"
            />
          </div>
        </search>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 border-t border-border/50 pt-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Urutkan</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
              >
                <option value="rank">Ranking sekolah</option>
                <option value="nama">Nama A-Z</option>
                <option value="trend">Kenaikan nilai</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Kuota eligible</span>
              <input
                type="range"
                min={10}
                max={75}
                step={5}
                value={persen}
                onChange={(e) => setPersen(Number(e.target.value))}
                className="w-28 accent-[var(--color-primary)]"
              />
              <span className="font-semibold tabular-nums text-primary">{persen}%</span>
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Menampilkan <b className="tabular-nums text-foreground">{rows.length}</b> siswa
          </p>
        </div>
      </Panel>

      {/* Tabel Data Siswa dengan Aksi Hapus */}
      <Panel>
        <div tabIndex={0} role="region" aria-label="Tabel data siswa kelas XII" className="overflow-auto rounded-xl border border-border">
          <table className="w-full min-w-[950px] text-sm">
            <thead className="bg-muted/70">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleSelectAll}
                    title="Pilih seluruh siswa di tabel"
                    className="size-3.5 rounded border-border accent-primary cursor-pointer"
                  />
                </th>
                <th className="px-3 py-2.5">Rank</th>
                <th className="px-3 py-2.5">Nama Siswa</th>
                <th className="px-3 py-2.5">NIS</th>
                <th className="px-3 py-2.5">Kelas</th>
                <th className="px-3 py-2.5">Wali Kelas</th>
                <th className="px-3 py-2.5">Skor Murni</th>
                <th className="px-3 py-2.5">Tren</th>
                <th className="px-3 py-2.5">Mapel Terkuat</th>
                <th className="px-3 py-2.5">Kedisiplinan</th>
                <th className="px-3 py-2.5">Status SNBP</th>
                {isGuruBK && <th className="px-3 py-2.5">Persetujuan Ortu</th>}
                <th className="px-3 py-2.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((r) => {
                const isSelected = selectedIds.includes(r.siswa.id);
                return (
                  <tr
                    key={r.siswa.id}
                    className={cn(
                      "border-t border-border/70 hover:bg-muted/40 transition-colors",
                      isSelected && "bg-destructive/5 font-medium",
                    )}
                  >
                    <td className="w-10 px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(r.siswa.id)}
                        className="size-3.5 rounded border-border accent-primary cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-2 font-semibold text-muted-foreground">
                      {showEligible ? r.rankSekolah : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        to="/siswa/$siswaId"
                        params={{ siswaId: r.siswa.id }}
                        className="font-medium text-primary hover:underline"
                      >
                        {r.siswa.nama}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground font-mono text-xs">{r.siswa.nis}</td>
                    <td className="px-3 py-2">{r.siswa.kelas}</td>
                    <td className="px-3 py-2 text-muted-foreground">{r.siswa.waliKelas}</td>
                    <td className="px-3 py-2 font-semibold">{r.skor.toFixed(2)}</td>
                    <td className="px-3 py-2">
                      <Pill
                        tone={
                          r.trendLabel === "Naik"
                            ? "success"
                            : r.trendLabel === "Turun"
                              ? "danger"
                              : "muted"
                        }
                      >
                        {r.trend > 0 ? "+" : ""}
                        {r.trend}
                      </Pill>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground text-xs">
                      {r.terkuat.mapel} ({r.terkuat.nilai})
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {r.statusSP === "SP 2" || r.statusSP === "SP 3" ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                          title={`Sanksi Berat: ${r.statusSP} (Didiskualifikasi dari Eligible)`}
                        >
                          <AlertTriangle className="size-3 shrink-0" />
                          {r.statusSP} (Gugur)
                        </span>
                      ) : r.statusSP === "SP 1" ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                          title="SP 1: Tetap berhak masuk Eligible SNBP (Dalam Pembinaan)"
                        >
                          <CheckCircle2 className="size-3 shrink-0 text-amber-600" />
                          SP 1 (Bisa Eligible)
                        </span>
                      ) : !r.bebasPelanggaran ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
                          title={r.catatanPelanggaran ? `Catatan: ${r.catatanPelanggaran}` : undefined}
                        >
                          Ada Catatan
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="size-3 shrink-0" /> Bebas SP
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {showEligible ? (
                        <EligibleBadge status={r.eligible} />
                      ) : (
                        <Pill tone="muted">Disembunyikan</Pill>
                      )}
                    </td>
                    {isGuruBK && (
                      <td className="px-3 py-2">
                        {(() => {
                          const p = persetujuanMap.get(r.siswa.id);
                          const disetujui = Boolean(p?.ortuSetuju);
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                void simpanPersetujuan(r.siswa.id, {
                                  ortuSetuju: !disetujui,
                                  cakupan: ["konseling", "riset"],
                                })
                              }
                              title="Klik untuk mencatat / mengubah status persetujuan orang tua (Konseling & Riset)"
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                disetujui
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  : "border-border bg-muted/60 text-muted-foreground hover:bg-muted"
                              }`}
                            >
                              {disetujui ? "✓ Setuju Ortu" : "Belum Setuju"}
                            </button>
                          );
                        })()}
                      </td>
                    )}
                    <td className="px-3 py-2 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => bukaModalEdit(r.siswa)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-600 transition-colors"
                          title={`Edit Jurusan & Kelas ${r.siswa.nama}`}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          asChild
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                          title="Lihat detail & rapor siswa"
                        >
                          <Link to="/siswa/$siswaId" params={{ siswaId: r.siswa.id }}>
                            <Eye className="size-3.5" />
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setSiswaAkanDihapus(r.siswa)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                          title={`Hapus ${r.siswa.nama}`}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={isGuruBK ? 13 : 12} className="px-4 py-8 text-center text-xs text-muted-foreground">
                    Tidak ada siswa yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Bar Navigasi Paginasi Cepat */}
        {totalSiswa > 0 && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/60 pt-3 text-xs">
            <div className="flex items-center gap-2 text-muted-foreground">
              <span>
                Menampilkan{" "}
                <strong className="text-foreground">
                  {perHalaman === "Semua" ? 1 : (currentPage - 1) * perHalaman + 1}
                </strong>{" "}
                –{" "}
                <strong className="text-foreground">
                  {perHalaman === "Semua"
                    ? totalSiswa
                    : Math.min(currentPage * perHalaman, totalSiswa)}
                </strong>{" "}
                dari <strong className="text-foreground">{totalSiswa}</strong> siswa
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <span className="text-[11px]">Tampilkan:</span>
                <select
                  value={perHalaman}
                  onChange={(e) => {
                    const val = e.target.value === "Semua" ? "Semua" : Number(e.target.value);
                    setPerHalaman(val as number | "Semua");
                  }}
                  className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-medium text-foreground outline-none focus:border-emerald-500"
                >
                  <option value={25}>25 baris</option>
                  <option value={50}>50 baris</option>
                  <option value="Semua">Semua ({totalSiswa})</option>
                </select>
              </div>

              {perHalaman !== "Semua" && totalHalaman > 1 && (
                <div className="flex items-center gap-1">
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

                  {Array.from({ length: totalHalaman }, (_, i) => i + 1).map((num) => {
                    const isActive = num === currentPage;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setHalaman(num)}
                        className={cn(
                          "h-7 min-w-7 rounded-md px-1.5 text-xs font-semibold transition-colors",
                          isActive
                            ? "bg-emerald-600 text-white shadow-2xs"
                            : "border border-border/80 bg-background text-foreground hover:bg-muted",
                        )}
                      >
                        {num}
                      </button>
                    );
                  })}

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalHalaman}
                    onClick={() => setHalaman((p) => Math.min(totalHalaman, p + 1))}
                    className="h-7 w-7 p-0"
                    title="Halaman Berikutnya"
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Panel>

      {/* ============================================================== */}
      {/* MODAL KONFIRMASI HAPUS SISWA SATUAN                            */}
      {/* ============================================================== */}
      {siswaAkanDihapus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
              <Trash2 className="size-6" />
            </div>

            <h3 className="mt-4 text-center font-display text-base font-bold text-foreground">
              Hapus Data Siswa?
            </h3>
            <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
              Apakah Anda yakin ingin menghapus <strong>{siswaAkanDihapus.nama}</strong> (NIS:{" "}
              {siswaAkanDihapus.nis} · {siswaAkanDihapus.kelas}) dari sistem?
            </p>

            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="size-3.5 shrink-0" /> Perhatian:
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Siswa akan dihilangkan dari ranking angkatan, pemetaan eligible SNBP, simulasi try out, dan dokumen cetak laporan. Anda tetap dapat memulihkan data ini kapan saja.
              </p>
            </div>

            <div className="mt-5 flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSiswaAkanDihapus(null)}
              >
                Batal
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleKonfirmasiHapus}
              >
                <Trash2 className="size-3.5 mr-1" />
                Ya, Hapus Siswa
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL KONFIRMASI HAPUS BANYAK SISWA                            */}
      {/* ============================================================== */}
      {showBatchDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
              <UserX className="size-6" />
            </div>

            <h3 className="mt-4 text-center font-display text-base font-bold text-foreground">
              Hapus {selectedIds.length} Siswa Terpilih?
            </h3>
            <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
              Tindakan ini akan menghapus sekaligus <strong>{selectedIds.length} siswa</strong> yang Anda pilih dari sistem dan menghitung ulang ranking sekolah.
            </p>

            <div className="mt-5 flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowBatchDeleteModal(false)}
              >
                Batal
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleKonfirmasiHapusBanyak}
              >
                <Trash2 className="size-3.5 mr-1" />
                Hapus {selectedIds.length} Siswa
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL KELOLA & PEMULIHAN SISWA TERHAPUS                        */}
      {/* ============================================================== */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-border/80 pb-3">
              <div className="flex items-center gap-2">
                <RotateCcw className="size-5 text-amber-600" />
                <h3 className="font-display text-sm font-bold text-foreground">
                  Daftar Siswa Terhapus ({getDaftarSiswaTerhapus().length})
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowRestoreModal(false)}
                className="h-7 w-7 p-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              Berikut daftar siswa yang saat ini dihapus dari database aktif. Anda dapat memulihkan siswa secara individual atau sekaligus.
            </p>

            <div className="mt-3 flex-1 overflow-y-auto custom-scrollbar divide-y divide-border/60 rounded-xl border border-border/70 p-1">
              {getDaftarSiswaTerhapus().map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-2.5 text-xs hover:bg-muted/40 transition-colors"
                >
                  <div>
                    <p className="font-semibold text-foreground">{s.nama}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {s.kelas} · NIS: {s.nis} · Wali: {s.waliKelas}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                    onClick={() => pulihkanSiswa(s.id)}
                  >
                    <RotateCcw className="size-3 mr-1" /> Pulihkan
                  </Button>
                </div>
              ))}
              {getDaftarSiswaTerhapus().length === 0 && (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Tidak ada data siswa yang berstatus terhapus.
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border/80 pt-3">
              {getDaftarSiswaTerhapus().length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    pulihkanSemuaSiswa();
                    setShowRestoreModal(false);
                  }}
                  className="text-xs"
                >
                  <RotateCcw className="size-3.5 mr-1" />
                  Pulihkan Semua Siswa
                </Button>
              )}
              <Button
                variant="default"
                size="sm"
                className="ml-auto text-xs"
                onClick={() => setShowRestoreModal(false)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* ============================================================== */}
      {/* MODAL EDIT JURUSAN (IPA/IPS) & KELAS SISWA SATUAN              */}
      {/* ============================================================== */}
      {siswaDiedit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div className="relative my-auto flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            {/* Header Modal - Tetap di Atas */}
            <div className="flex items-center justify-between border-b border-border/70 p-4 sm:p-5 shrink-0 bg-card">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <Pencil className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-foreground leading-tight">
                    Edit Data Siswa & Prestasi
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Perubahan akan otomatis sinkron ke ranking, eligible, dan prediksi prodi PTN
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSiswaDiedit(null)}
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted transition-colors"
                title="Tutup"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Body Form - Scrollable */}
            <form id="form-edit-siswa-satuan" onSubmit={handleSimpanEditSiswa} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Nama Lengkap Siswa
                </label>
                <Input
                  type="text"
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  placeholder="Nama lengkap siswa"
                  required
                  className="text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Nama Orang Tua / Wali
                </label>
                <Input
                  type="text"
                  value={editNamaOrtu}
                  onChange={(e) => setEditNamaOrtu(e.target.value)}
                  placeholder="Nama ayah / ibu / wali siswa"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    NIS
                  </label>
                  <Input
                    type="text"
                    value={editNis}
                    onChange={(e) => setEditNis(e.target.value)}
                    placeholder="Nomor Induk Siswa"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    NISN
                  </label>
                  <Input
                    type="text"
                    value={editNisn}
                    onChange={(e) => setEditNisn(e.target.value)}
                    placeholder="NISN Nasional"
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              {/* Pilihan Jurusan (IPA / IPS) */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Pilih Jurusan Siswa
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditJurusan("IPA");
                      if (!editKelas.toUpperCase().includes("IPA")) {
                        setEditKelas("XII IPA 1");
                      }
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${editJurusan === "IPA"
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 shadow-2xs"
                        : "border-border bg-card text-muted-foreground hover:bg-muted"
                      }`}
                  >
                    <span>🔬 IPA (Saintek)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditJurusan("IPS");
                      if (!editKelas.toUpperCase().includes("IPS")) {
                        setEditKelas("XII IPS 2");
                      }
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${editJurusan === "IPS"
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 shadow-2xs"
                        : "border-border bg-card text-muted-foreground hover:bg-muted"
                      }`}
                  >
                    <span>📚 IPS (Soshum)</span>
                  </button>
                </div>
              </div>

              {/* Pilihan Kelas */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Kelas / Rombel
                </label>
                <select
                  value={editKelas}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditKelas(val);
                    if (val.toUpperCase().includes("IPA")) {
                      setEditJurusan("IPA");
                    } else if (val.toUpperCase().includes("IPS")) {
                      setEditJurusan("IPS");
                    }
                  }}
                  className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  <optgroup label="Kelas IPA">
                    <option value="XII IPA 1">XII IPA 1</option>
                    <option value="XII IPA 3">XII IPA 3</option>
                  </optgroup>
                  <optgroup label="Kelas IPS">
                    <option value="XII IPS 2">XII IPS 2</option>
                    <option value="XII IPS 4">XII IPS 4</option>
                  </optgroup>
                  {kelasList.filter((k) => !["XII IPA 1", "XII IPA 3", "XII IPS 2", "XII IPS 4"].includes(k)).length > 0 && (
                    <optgroup label="Kelas Lainnya">
                      {kelasList
                        .filter((k) => !["XII IPA 1", "XII IPA 3", "XII IPS 2", "XII IPS 4"].includes(k))
                        .map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  <optgroup label="Format Lain / Custom">
                    <option value="LAINNYA">+ Ketik Kelas Lain...</option>
                  </optgroup>
                </select>

                {editKelas === "LAINNYA" && (
                  <Input
                    type="text"
                    value={customKelasInput}
                    onChange={(e) => setCustomKelasInput(e.target.value)}
                    placeholder="Contoh: XII IPA 4 atau XII IPS 5"
                    className="mt-2 text-xs"
                    required
                  />
                )}

                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Wali Kelas Terhubung: <strong className="text-foreground">{getNamaWali(editKelas === "LAINNYA" ? customKelasInput || editKelas : editKelas)}</strong>
                </p>
              </div>

              {/* Status Kedisiplinan & Pelanggaran (Khusus Guru BK) */}
              <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-foreground">
                    Kedisiplinan & Sanksi (Syarat Mutlak Eligible SNBP)
                  </label>
                  <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full">
                    {isGuruBK ? "Khusus Guru BK" : "Terkunci (Hanya Guru BK)"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Status Surat Peringatan (SP)
                    </label>
                    <select
                      value={editStatusSP}
                      disabled={!isGuruBK}
                      onChange={(e) => setEditStatusSP(e.target.value as StatusSP)}
                      className={`h-9 w-full rounded-lg border px-2.5 text-xs font-semibold focus:outline-none focus:ring-2 disabled:opacity-60 disabled:cursor-not-allowed ${editStatusSP !== "Tidak Ada"
                          ? "border-rose-500 bg-rose-500/10 text-rose-800 dark:text-rose-300 focus:ring-rose-500/40"
                          : "border-input bg-card text-foreground focus:ring-emerald-500/40"
                        }`}
                    >
                      <option value="Tidak Ada">Tidak Ada (Bebas SP)</option>
                      <option value="SP 1">SP 1 (Surat Peringatan 1)</option>
                      <option value="SP 2">SP 2 (Surat Peringatan 2)</option>
                      <option value="SP 3">SP 3 (Surat Peringatan 3)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Poin / Jumlah Pelanggaran
                    </label>
                    <Input
                      type="number"
                      min={0}
                      disabled={!isGuruBK}
                      value={editJumlahPelanggaran}
                      onChange={(e) => setEditJumlahPelanggaran(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="h-9 font-mono text-xs disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                    Catatan Pelanggaran Tata Tertib (Opsional)
                  </label>
                  <Input
                    type="text"
                    disabled={!isGuruBK}
                    value={editCatatanPelanggaran}
                    onChange={(e) => setEditCatatanPelanggaran(e.target.value)}
                    placeholder="Contoh: Terlambat berulang, pelanggaran tata tertib, dll."
                    className="h-9 text-xs disabled:opacity-60"
                  />
                </div>

                {editStatusSP === "SP 2" || editStatusSP === "SP 3" || editJumlahPelanggaran >= 50 ? (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-900 dark:text-rose-200">
                    <AlertTriangle className="size-4 shrink-0 text-rose-600 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Sanksi Berat ({editStatusSP}):</strong> Siswa yang memiliki <strong>SP 2 atau SP 3</strong> otomatis <strong>DIDISKUALIFIKASI</strong> dari kuota eligible SNBP sekolah. Slot eligible akan dialihkan ke siswa peringkat berikutnya.
                    </p>
                  </div>
                ) : editStatusSP === "SP 1" ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                    <CheckCircle2 className="size-4 shrink-0 text-amber-600 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Peringatan Pertama (SP 1):</strong> Siswa <strong>MASIH BISA MASUK KUOTA ELIGIBLE SNBP</strong> selama nilai akademiknya memenuhi kuota 40% (dalam pemantauan & pembinaan guru BK/wali kelas).
                    </p>
                  </div>
                ) : editJumlahPelanggaran > 0 || editCatatanPelanggaran.trim() ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="size-3.5 shrink-0 text-amber-600 mt-0.5" />
                    <span>Catatan pembinaan ringan ({editJumlahPelanggaran} poin). Siswa <strong>tetap berhak eligible</strong> selama tidak menerima SP 2/3.</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                    <span>Siswa <strong>bebas SP & pelanggaran</strong>. Memenuhi syarat perilaku untuk kuota eligible SNBP.</span>
                  </div>
                )}
              </div>

              {/* Prestasi & Piagam Kejuaraan (Poin Tambah SNBP) */}
              <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Award className="size-4 text-amber-500" />
                    <label className="block text-xs font-bold text-foreground">
                      Prestasi & Sertifikat Kejuaraan
                    </label>
                  </div>
                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    +{Math.min(6, editPrestasi.length * 2.5).toFixed(1)} Poin SNBP
                  </span>
                </div>

                {/* Daftar Prestasi Terdaftar */}
                {editPrestasi.length > 0 ? (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {editPrestasi.map((p, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-2.5 py-1.5 text-xs text-foreground"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                            {idx + 1}
                          </span>
                          <span className="font-medium truncate">{p}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditPrestasi(editPrestasi.filter((_, i) => i !== idx));
                          }}
                          className="shrink-0 rounded p-1 text-muted-foreground hover:bg-rose-500/20 hover:text-rose-600 transition-colors"
                          title="Hapus prestasi ini"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground italic">
                    Belum ada prestasi kejuaraan yang dicatat untuk siswa ini.
                  </p>
                )}

                {/* Form Input Prestasi Baru */}
                <div className="flex gap-2">
                  <Input
                    type="text"
                    value={inputPrestasiBaru}
                    onChange={(e) => setInputPrestasiBaru(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (inputPrestasiBaru.trim()) {
                          setEditPrestasi([...editPrestasi, inputPrestasiBaru.trim()]);
                          setInputPrestasiBaru("");
                        }
                      }
                    }}
                    placeholder="Contoh: Juara 1 KSN Matematika Kab. Indramayu 2025"
                    className="h-8 text-xs bg-card"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (inputPrestasiBaru.trim()) {
                        setEditPrestasi([...editPrestasi, inputPrestasiBaru.trim()]);
                        setInputPrestasiBaru("");
                      }
                    }}
                    disabled={!inputPrestasiBaru.trim()}
                    className="h-8 text-xs font-semibold shrink-0 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/20 border-emerald-600/30"
                  >
                    <Plus className="size-3 mr-1" />
                    Tambah
                  </Button>
                </div>

                {/* Rekomendasi Cepat Prestasi */}
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-muted-foreground">Pilihan Cepat (Klik untuk menambahkan):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Juara 1 KSN Matematika Kab. Indramayu",
                      "Juara 2 FLS2N Seni Kriya Provinsi Jabar",
                      "Juara 1 O2SN Atletik Tingkat Kabupaten",
                      "Juara 1 MTQ & Tahfidz Quran Kab. Indramayu",
                      "Juara 1 LKTI Riset Sains Pelajar",
                    ].map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => {
                          if (!editPrestasi.includes(sug)) {
                            setEditPrestasi([...editPrestasi, sug]);
                          }
                        }}
                        className="rounded-md border border-border/70 bg-card px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                      >
                        + {sug}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {editSukses && (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>Data siswa berhasil diperbarui & tersinkronisasi!</span>
                </div>
              )}

            </form>

            {/* Footer Modal - Sticky di Bawah, Selalu Terlihat */}
            <div className="flex items-center justify-end gap-2.5 border-t border-border/70 bg-muted/40 p-3.5 px-5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSiswaDiedit(null)}
                className="font-medium shadow-2xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                form="form-edit-siswa-satuan"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs px-4"
              >
                <Save className="size-3.5 mr-1.5" />
                Simpan Perubahan
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL UBAH JURUSAN & KELAS SEKALIGUS (BATCH EDIT)              */}
      {/* ============================================================== */}
      {showBatchEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div className="relative w-full max-w-md max-h-[92vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95">
            {/* Header Modal - Sticky */}
            <div className="flex items-center justify-between border-b border-border/70 p-4 sm:p-5 shrink-0 bg-card">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
                  <Users className="size-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Ubah Jurusan & Kelas Sekaligus
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Terapkan ke {selectedIds.length} siswa terpilih
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchEditModal(false)}
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted transition-colors"
                title="Tutup Modal"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Isi Form Modal - Scrollable */}
            <form id="form-batch-edit-siswa" onSubmit={handleSimpanBatchEdit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Pilih Jurusan Baru
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBatchJurusan("IPA");
                      if (!batchKelas.toUpperCase().includes("IPA")) setBatchKelas("XII IPA 1");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${batchJurusan === "IPA"
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 shadow-2xs"
                        : "border-border bg-card text-muted-foreground hover:bg-muted"
                      }`}
                  >
                    <span>🔬 IPA</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBatchJurusan("IPS");
                      if (!batchKelas.toUpperCase().includes("IPS")) setBatchKelas("XII IPS 2");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${batchJurusan === "IPS"
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 shadow-2xs"
                        : "border-border bg-card text-muted-foreground hover:bg-muted"
                      }`}
                  >
                    <span>📚 IPS</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Pilih Kelas Baru
                </label>
                <select
                  value={batchKelas}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBatchKelas(val);
                    if (val.toUpperCase().includes("IPA")) setBatchJurusan("IPA");
                    else if (val.toUpperCase().includes("IPS")) setBatchJurusan("IPS");
                  }}
                  className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  <optgroup label="Kelas IPA">
                    <option value="XII IPA 1">XII IPA 1</option>
                    <option value="XII IPA 3">XII IPA 3</option>
                  </optgroup>
                  <optgroup label="Kelas IPS">
                    <option value="XII IPS 2">XII IPS 2</option>
                    <option value="XII IPS 4">XII IPS 4</option>
                  </optgroup>
                  {kelasList.filter((k) => !["XII IPA 1", "XII IPA 3", "XII IPS 2", "XII IPS 4"].includes(k)).length > 0 && (
                    <optgroup label="Kelas Lainnya">
                      {kelasList
                        .filter((k) => !["XII IPA 1", "XII IPA 3", "XII IPS 2", "XII IPS 4"].includes(k))
                        .map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  <optgroup label="Format Lain / Custom">
                    <option value="LAINNYA">+ Ketik Kelas Lain...</option>
                  </optgroup>
                </select>

                {batchKelas === "LAINNYA" && (
                  <Input
                    type="text"
                    value={batchCustomKelas}
                    onChange={(e) => setBatchCustomKelas(e.target.value)}
                    placeholder="Contoh: XII IPA 4 atau XII IPS 5"
                    className="mt-2 text-xs"
                    required
                  />
                )}

                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Wali Kelas Baru: <strong className="text-foreground">{getNamaWali(batchKelas === "LAINNYA" ? batchCustomKelas || batchKelas : batchKelas)}</strong>
                </p>
              </div>
            </form>

            {/* Footer Modal - Sticky di Bawah */}
            <div className="flex items-center justify-end gap-2.5 border-t border-border/70 bg-muted/40 p-3.5 px-5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowBatchEditModal(false)}
                className="font-medium shadow-2xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                form="form-batch-edit-siswa"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs px-4"
              >
                Terapkan ke {selectedIds.length} Siswa
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export function Select({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  label: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
