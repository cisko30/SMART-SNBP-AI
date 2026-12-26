import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo, useEffect } from "react";
import * as XLSX from "xlsx";
import {
  Building2,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FileText,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Save,
  School,
  Table2,
  Trash2,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { FirebaseBackupPanel } from "@/components/FirebaseBackupPanel";
import { PageHeader, Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/routes/siswa/index";
import { getRekap } from "@/lib/analysis";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import {
  exportCSV,
  exportExcel,
  exportWord,
  printReport,
  waLink,
} from "@/lib/export";
import {
  useProfilSekolah,
  saveProfilSekolah,
  saveProfilSekolahAsync,
  resetProfilSekolah,
  getSiswaVersion,
  subscribeSiswa,
  type ProfilSekolah,
  DEFAULT_PROFIL_SEKOLAH,
} from "@/lib/data";
import { DEFAULT_WALI_KELAS } from "@/lib/profil-sekolah";
import { useDataV2 } from "@/lib/use-data-v2";
import { bangunLaporanRiset, buatPaketEksporRiset } from "@/lib/riset-engine";

export const Route = createFileRoute("/laporan")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab:
      search.tab === "profil" || search.tab === "backup" || search.tab === "laporan"
        ? (search.tab as "laporan" | "profil" | "backup")
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Laporan, Profil Sekolah & Export — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Manajemen profil sekolah, sinkronisasi database utama Firebase, backup Google Drive & Google Colab, serta ekspor laporan eligible siswa kelas XII.",
      },
      { property: "og:title", content: "Laporan, Profil Sekolah & Export" },
      {
        property: "og:description",
        content:
          "Atur identitas resmi sekolah, koneksi Firebase real-time, backup Google Drive/Colab, dan cetak laporan monitoring kelayakan SNBP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Laporan,
});

function Laporan() {
  const { tab: searchTab } = Route.useSearch();
  const [tabAktif, setTabAktif] = useState<"laporan" | "profil" | "backup">(
    () => searchTab || "laporan",
  );
  useEffect(() => {
    if (searchTab) setTabAktif(searchTab);
  }, [searchTab]);

  const [, setSyncVer] = useState(() => getSiswaVersion() + getNilaiVersion());
  useEffect(() => {
    const bump = () => setSyncVer(getSiswaVersion() + getNilaiVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    return () => {
      u1();
      u2();
    };
  }, []);
  const [jurusan, setJurusan] = useState("Semua");
  const [status, setStatus] = useState("Semua");
  const [waNumber, setWaNumber] = useState("085700000000");
  const [showPreviewLaporan, setShowPreviewLaporan] = useState(false);

  const profil = useProfilSekolah();
  const v2 = useDataV2();
  const [draftProfil, setDraftProfil] = useState<ProfilSekolah>(profil);
  const [pesanTersimpan, setPesanTersimpan] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // State untuk Tambah Kelas & Wali Kelas Baru
  const [showTambahKelas, setShowTambahKelas] = useState(false);
  const [kelasBaruNama, setKelasBaruNama] = useState("");
  const [kelasBaruWali, setKelasBaruWali] = useState("");
  const [kelasBaruNip, setKelasBaruNip] = useState("");
  const [tambahKelasError, setTambahKelasError] = useState("");

  // Sync draft saat profil dari Cloud/storage termuat pertama kali (hanya jika pengguna belum mulai mengetik)
  useEffect(() => {
    if (!isEditing) {
      setDraftProfil(profil);
    }
  }, [profil, isEditing]);

  const rekapAll = getRekap();
  const rekap = useMemo(() => {
    return rekapAll.filter((r) => {
      if (jurusan !== "Semua" && r.siswa.jurusan !== jurusan) return false;
      if (status !== "Semua" && r.eligible !== status) return false;
      return true;
    });
  }, [rekapAll, jurusan, status]);

  const eligible = rekap.filter((r) => r.eligible === "Eligible");
  const cadangan = rekap.filter((r) => r.eligible === "Cadangan");
  const diskualifikasi = rekap.filter((r) => r.eligible === "Diskualifikasi (Ada SP)");
  const risiko = rekap.filter((r) => r.risiko);

  const rows = rekap.map((r) => ({
    Ranking: r.rankSekolah,
    NIS: r.siswa.nis,
    Nama: r.siswa.nama,
    Kelas: r.siswa.kelas,
    Jurusan: r.siswa.jurusan,
    "Wali Kelas": r.siswa.waliKelas,
    Skor: r.skor,
    Tren: r.trend,
    Konsistensi: r.konsistensi,
    Kedisiplinan: r.bebasPelanggaran ? "Bebas SP" : r.statusSP !== "Tidak Ada" ? r.statusSP : "Ada Pelanggaran",
    Status: r.eligible,
  }));

  const ringkasan = `Laporan SMART SNBP AI — ${profil.nama}
Tahun Pelajaran ${profil.tahunPelajaran} (${profil.semester})
Filter: Jurusan ${jurusan} · Status ${status}
Total siswa: ${rekap.length}
Eligible (Bebas SP & Masuk Kuota): ${eligible.length}
Cadangan: ${cadangan.length}
Didiskualifikasi (Ada SP/Pelanggaran): ${diskualifikasi.length}
Siswa berisiko (Early Warning): ${risiko.length}`;

  const wordBody = `<p>${ringkasan.replace(/\n/g, "<br/>")}</p><table border="1" cellspacing="0" cellpadding="4"><tr>${Object.keys(
    rows[0] ?? {},
  )
    .map((h) => `<th>${h}</th>`)
    .join("")}</tr>${rows
    .slice(0, 100)
    .map((r) => `<tr>${Object.values(r).map((v) => `<td>${v}</td>`).join("")}</tr>`)
    .join("")}</table>`;

  const handleTambahKelas = () => {
    const k = kelasBaruNama.trim();
    const w = kelasBaruWali.trim();
    if (!k) {
      setTambahKelasError("Nama kelas wajib diisi (contoh: XII IPA 3 atau XII IPS 3).");
      return;
    }
    if (!w) {
      setTambahKelasError("Nama wali kelas wajib diisi.");
      return;
    }
    const currentList = draftProfil.daftarWaliKelas || DEFAULT_WALI_KELAS;
    if (currentList.some((item) => item.kelas.toLowerCase() === k.toLowerCase())) {
      setTambahKelasError(`Kelas "${k}" sudah ada dalam daftar.`);
      return;
    }
    const updated = [
      ...currentList,
      { kelas: k, nama: w, nip: kelasBaruNip.trim() || "-" },
    ];
    updateDraft({ daftarWaliKelas: updated });
    setKelasBaruNama("");
    setKelasBaruWali("");
    setKelasBaruNip("");
    setTambahKelasError("");
    setShowTambahKelas(false);
  };

  const handleHapusKelas = (idx: number) => {
    const currentList = draftProfil.daftarWaliKelas || DEFAULT_WALI_KELAS;
    if (currentList.length <= 1) {
      alert("Minimal harus tersisa 1 kelas.");
      return;
    }
    const target = currentList[idx];
    if (confirm(`Yakin ingin menghapus kelas "${target.kelas}" (${target.nama})?`)) {
      const updated = currentList.filter((_, i) => i !== idx);
      updateDraft({ daftarWaliKelas: updated });
    }
  };

  const handleResetWaliKelas = () => {
    if (confirm("Kembalikan daftar kelas ke 4 kelas standar (XII IPA 1, XII IPA 3, XII IPS 2, XII IPS 4)?")) {
      updateDraft({ daftarWaliKelas: [...DEFAULT_WALI_KELAS] });
    }
  };

  const updateDraft = (patch: Partial<ProfilSekolah>) => {
    setIsEditing(true);
    setDraftProfil((prev) => ({ ...prev, ...patch }));
  };

  const simpanProfil = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    await saveProfilSekolahAsync(draftProfil);
    setIsSaving(false);
    setIsEditing(false);
    setPesanTersimpan(true);
    setTimeout(() => setPesanTersimpan(false), 4000);
  };

  const kembalikanDefault = async () => {
    if (confirm("Kembalikan profil sekolah ke setelan default SMA NU Kaplongan?")) {
      setIsSaving(true);
      const def = resetProfilSekolah();
      setDraftProfil(def);
      setIsEditing(false);
      await saveProfilSekolahAsync(def);
      setIsSaving(false);
      setPesanTersimpan(true);
      setTimeout(() => setPesanTersimpan(false), 4000);
    }
  };

  return (
    <AppShell>
      {/* ============================================================== */}
      {/* 1. DOKUMEN CETAK RESMI (MUNCUL SAAT PRINT ATAU PREVIEW)        */}
      {/* ============================================================== */}
      <div className={showPreviewLaporan ? "mb-8 block" : "hidden print:block"}>
        <LembarCetakLaporan
          profil={profil}
          rekap={rekap}
          jurusan={jurusan}
          status={status}
          onClose={showPreviewLaporan ? () => setShowPreviewLaporan(false) : undefined}
        />
      </div>

      {/* ============================================================== */}
      {/* 2. TAMPILAN DASHBOARD WEB (DISEMBUNYIKAN SAAT DICETAK)         */}
      {/* ============================================================== */}
      <div className="print:hidden">
        <PageHeader
          title="Laporan, Profil Sekolah & Export"
          description="Cetak dokumen resmi, berita acara, dan pengaturan profil sekolah."
          badge="Laporan & Profil"
          actions={
            tabAktif === "laporan" ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPreviewLaporan((p) => !p)}
                  className="border-border/80 font-medium shadow-2xs"
                >
                  <FileText className="mr-1.5 size-4 text-emerald-600" />
                  {showPreviewLaporan ? "Tutup Preview Cetak" : "Preview Dokumen Resmi"}
                </Button>
                <Button
                  size="sm"
                  onClick={printReport}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-2xs"
                >
                  <Printer className="mr-1.5 size-4" /> Cetak Berita Acara
                </Button>
              </div>
            ) : tabAktif === "profil" ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={kembalikanDefault}
                  disabled={isSaving}
                  className="border-border/80 text-muted-foreground hover:text-foreground shadow-2xs text-xs"
                >
                  <RotateCcw className="mr-1.5 size-3.5" /> Reset Default
                </Button>
                <Button
                  size="sm"
                  type="submit"
                  form="form-profil-sekolah"
                  disabled={isSaving}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-2xs text-xs"
                >
                  <Save className="mr-1.5 size-3.5" />
                  {isSaving ? "Menyimpan..." : "Simpan Profil"}
                </Button>
              </div>
            ) : null
          }
        />

        {/* Tab Navigasi Sekunder */}
        <div className="mb-5 flex flex-wrap border-b border-border/70">
          <button
            type="button"
            onClick={() => setTabAktif("laporan")}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-all ${
              tabAktif === "laporan"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileSpreadsheet className="size-4" />
            Laporan Eligible & Rekapitulasi Siswa
          </button>
          <button
            type="button"
            onClick={() => setTabAktif("profil")}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-all ${
              tabAktif === "profil"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Building2 className="size-4" />
            Profil Lembaga & Identitas Kop Surat
          </button>
          <button
            type="button"
            onClick={() => setTabAktif("backup")}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-all ${
              tabAktif === "backup"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Database className="size-4" />
            Database Firebase & Backup Drive/Colab
          </button>
        </div>

        {/* ============================================================== */}
        {/* TAB 1: LAPORAN & MONITORING ELIGIBLE                           */}
        {/* ============================================================== */}
        {tabAktif === "laporan" && (
          <>
            <Panel compact className="mb-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Filter Jurusan"
                  value={jurusan}
                  onChange={setJurusan}
                  options={["Semua", "IPA", "IPS"]}
                />
                <Select
                  label="Filter Status Kelayakan"
                  value={status}
                  onChange={setStatus}
                  options={["Semua", "Eligible", "Cadangan", "Belum Eligible", "Diskualifikasi (Ada SP)"]}
                />
              </div>
            </Panel>

            <div className="grid gap-5 lg:grid-cols-3">
              <Panel title="Ringkasan Angkatan & Opsi Ekspor" className="lg:col-span-2">
                <pre className="whitespace-pre-wrap rounded-xl bg-muted/50 p-4 font-mono text-xs leading-relaxed text-foreground">
                  {ringkasan}
                </pre>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => exportCSV(`laporan-snbp-${jurusan.toLowerCase()}`, rows)}
                  >
                    <Table2 className="mr-1 size-3.5" /> CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => exportExcel(`laporan-snbp-${jurusan.toLowerCase()}`, rows)}
                  >
                    <FileSpreadsheet className="mr-1 size-3.5" /> Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      exportWord(
                        `laporan-snbp-${jurusan.toLowerCase()}`,
                        `Laporan SNBP ${profil.nama}`,
                        wordBody,
                      )
                    }
                  >
                    <FileText className="mr-1 size-3.5" /> Word
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowPreviewLaporan((p) => !p)}
                  >
                    <FileText className="mr-1 size-3.5" />
                    {showPreviewLaporan ? "Tutup Preview" : "Preview Format Cetak"}
                  </Button>
                  <Button size="sm" onClick={printReport}>
                    <Printer className="mr-1 size-3.5" /> Cetak / Simpan PDF
                  </Button>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Format cetak otomatis menggunakan Kop Surat resmi <strong>{profil.nama}</strong> dan kolom tanda tangan Guru BK & Kepala Sekolah.
                </p>

                <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs space-y-2">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                    Ekspor Riset RIASEC, Psikotes &amp; Ruang Pemantauan (v3.0)
                  </p>
                  <p className="text-muted-foreground">
                    Tes RIASEC tercatat: <strong>{v2.baris.filter((b) => b.kodeRiasec).length}</strong>/{v2.baris.length} siswa · Psikotes: <strong>{v2.psikotesRecords.size}</strong> siswa · Parent Hub: <strong>{v2.parentAlignments.size}</strong> respon.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const report = bangunLaporanRiset({
                          baris: v2.baris,
                          siswa: v2.siswa,
                          hasil: v2.hasil,
                          persetujuan: v2.persetujuan,
                          psikotes: v2.psikotes,
                          psikotesRecords: v2.psikotesRecords,
                          parentAlignments: v2.parentAlignments,
                          wellbeingBk: v2.wellbeingBk,
                          snbtPlans: v2.snbtPlans,
                          altPathways: v2.altPathways,
                          prodiFinance: v2.prodiFinance,
                          filter: {
                            angkatan: [],
                            jurusan: jurusan === "Semua" ? [] : [jurusan as "IPA" | "IPS"],
                            hanyaSetuju: false,
                            modeKelompok: "eligible",
                            sertakanProyeksiEligible: true,
                          },
                        });
                        const paket = buatPaketEksporRiset(report);
                        const wb = XLSX.utils.book_new();
                        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.dataAnonim), "Data_Anonim");
                        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.komparasiSheet), "Komparasi");
                        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.korelasiSheet), "Korelasi");
                        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.psikometrikDanRegresiSheet), "Reliabilitas_Regresi");
                        XLSX.writeFile(wb, `ekspor-riset-snbp-${new Date().toISOString().slice(0, 10)}.xlsx`);
                      }}
                    >
                      <FileSpreadsheet className="mr-1 size-3.5" /> Ekspor Riset Anonim (.xlsx)
                    </Button>
                    <Link to="/riasec/riset" className="inline-flex items-center rounded-md border px-3 py-1.5 font-medium hover:bg-muted">
                      Buka Pusat Riset →
                    </Link>
                    <Link to="/pemantauan" className="inline-flex items-center rounded-md border px-3 py-1.5 font-medium hover:bg-muted">
                      Buka Ruang Pemantauan →
                    </Link>
                  </div>
                </div>
              </Panel>

              <Panel title="Kirim via WhatsApp" description={`Pengirim: ${profil.guruBK}`}>
                <p className="text-xs text-muted-foreground">
                  Kirim ringkasan monitoring langsung ke WhatsApp Guru BK atau Wali Kelas.
                </p>
                <div className="mt-3">
                  <label className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Nomor WhatsApp Tujuan:
                  </label>
                  <Input
                    value={waNumber}
                    onChange={(e) => setWaNumber(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="mt-1 text-xs"
                  />
                </div>
                <Button asChild className="mt-3 w-full" size="sm">
                  <a href={waLink(waNumber, ringkasan)} target="_blank" rel="noreferrer">
                    <Phone className="mr-1.5 size-4" /> Kirim Ringkasan via WA
                  </a>
                </Button>
                <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">Pratinjau Pesan WA:</p>
                  <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-2.5 text-[11px]">
                    {ringkasan}
                  </pre>
                </div>
              </Panel>
            </div>

            <Panel className="mt-5" title="Pratinjau Laporan Siswa" description={`${rekap.length} siswa ditampilkan`}>
              <div tabIndex={0} role="region" aria-label="Tabel pratinjau laporan siswa" className="max-h-[60vh] overflow-auto rounded-xl border border-border">
                <table className="w-full min-w-[800px] text-sm">
                  <thead className="sticky top-0 bg-muted/95">
                    <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-3 py-2.5">Rank</th>
                      <th className="px-3 py-2.5">NIS</th>
                      <th className="px-3 py-2.5">Nama</th>
                      <th className="px-3 py-2.5">Kelas / Jurusan</th>
                      <th className="px-3 py-2.5">Wali Kelas</th>
                      <th className="px-3 py-2.5">Skor Murni</th>
                      <th className="px-3 py-2.5">Kedisiplinan</th>
                      <th className="px-3 py-2.5">Status SNBP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rekap.map((r) => (
                      <tr key={r.siswa.id} className="border-t border-border/70 hover:bg-muted/30">
                        <td className="px-3 py-2 font-bold text-primary">#{r.rankSekolah}</td>
                        <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{r.siswa.nis}</td>
                        <td className="px-3 py-2 font-medium">{r.siswa.nama}</td>
                        <td className="px-3 py-2 text-xs">
                          {r.siswa.kelas} ({r.siswa.jurusan})
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">{r.siswa.waliKelas}</td>
                        <td className="px-3 py-2 font-semibold">{r.skor.toFixed(2)}</td>
                        <td className="px-3 py-2 text-xs">
                          {r.statusSP === "SP 2" || r.statusSP === "SP 3" ? (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              {r.statusSP} (Gugur)
                            </span>
                          ) : r.statusSP === "SP 1" ? (
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              SP 1 (Bisa Eligible)
                            </span>
                          ) : !r.bebasPelanggaran ? (
                            <span className="text-amber-700 dark:text-amber-400">Ada Catatan</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">Bebas SP</span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <Pill
                            tone={
                              r.eligible === "Eligible"
                                ? "success"
                                : r.eligible === "Cadangan"
                                ? "warning"
                                : r.eligible.includes("Diskualifikasi")
                                ? "danger"
                                : "muted"
                            }
                          >
                            {r.eligible}
                          </Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 2: PROFIL SEKOLAH & PENGATURAN KOP SURAT CETAK            */}
        {/* ============================================================== */}
        {tabAktif === "profil" && (
          <div className="space-y-6">
            {pesanTersimpan && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 shadow-sm animate-in fade-in">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                <span>
                  Perubahan profil sekolah berhasil disimpan permanen ke Cloud! Data otomatis diperbarui di seluruh perangkat (HP, laptop, dan dokumen cetak).
                </span>
              </div>
            )}

            <form id="form-profil-sekolah" onSubmit={simpanProfil} className="space-y-6">
              {/* Card 1: Identitas Lembaga & Yayasan */}
              <Panel
                title="1. Identitas Lembaga, Akreditasi & Logo Resmi"
                description="Informasi nama resmi sekolah dan lambang resmi yang tercantum pada kop surat dan berkas dinas"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-border/80 bg-muted/20 p-3">
                    <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Logo Resmi Satuan Pendidikan (Aktif pada Header Web, Sidebar, dan Dokumen Cetak)
                    </label>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="relative flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-emerald-800 bg-white p-1 shadow-sm">
                        <img
                          src={draftProfil.logoUrl || "/logo-smanu.jpg"}
                          alt={`Logo ${draftProfil.nama}`}
                          className="size-full object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-[200px]">
                        <p className="text-xs font-semibold text-foreground">Lambang Resmi SMA NU Kaplongan Kab. Indramayu</p>
                        <p className="text-[11px] text-muted-foreground">
                          Logo otomatis digunakan pada Kop Surat Cetak Analisis Try Out, Laporan Monitoring SNBP, serta logo sidebar web.
                        </p>
                        <Input
                          value={draftProfil.logoUrl}
                          onChange={(e) => updateDraft({ logoUrl: e.target.value })}
                          placeholder="/logo-smanu.jpg"
                          className="mt-1.5 h-8 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nama Yayasan Penyelenggara
                    </label>
                    <Input
                      value={draftProfil.yayasan}
                      onChange={(e) => updateDraft({ yayasan: e.target.value })}
                      placeholder="Yayasan Darul Ma'arif Kaplongan"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nama Satuan Pendidikan (Sekolah)
                    </label>
                    <Input
                      value={draftProfil.nama}
                      onChange={(e) => updateDraft({ nama: e.target.value })}
                      placeholder="SMA NU Kaplongan"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Peringkat Akreditasi
                    </label>
                    <select
                      value={draftProfil.akreditasi}
                      onChange={(e) =>
                        updateDraft({
                          akreditasi: e.target.value as ProfilSekolah["akreditasi"],
                        })
                      }
                      className="h-10 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                    >
                      <option value="A">A (Unggul) — Kuota SNBP 40%</option>
                      <option value="Unggul">Unggul — Kuota SNBP 40%</option>
                      <option value="B">B — Kuota SNBP 25%</option>
                      <option value="C">C — Kuota SNBP 5%</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nomor Pokok Sekolah Nasional (NPSN)
                    </label>
                    <Input
                      value={draftProfil.npsn}
                      onChange={(e) => updateDraft({ npsn: e.target.value })}
                      placeholder="20216200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nomor Statistik Sekolah (NSS)
                    </label>
                    <Input
                      value={draftProfil.nss}
                      onChange={(e) => updateDraft({ nss: e.target.value })}
                      placeholder="302021207010"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nomor SK Akreditasi BAN-S/M
                    </label>
                    <Input
                      value={draftProfil.skAkreditasi}
                      onChange={(e) => updateDraft({ skAkreditasi: e.target.value })}
                      placeholder="BAN-S/M No. 1347/BAN-SM/SK/2021"
                    />
                  </div>
                </div>
              </Panel>

              {/* Card 2: Alamat & Kontak Resmi */}
              <Panel
                title="2. Alamat & Kontak Resmi Sekolah"
                description="Alamat kantor dan kanal informasi resmi yang tertera pada catatan kaki kop surat"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Jalan & Nomor Bangunan
                    </label>
                    <Input
                      value={draftProfil.alamat}
                      onChange={(e) => updateDraft({ alamat: e.target.value })}
                      placeholder="Jl. Raya Kaplongan No. 28"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Kelurahan / Desa
                    </label>
                    <Input
                      value={draftProfil.kelurahan}
                      onChange={(e) => updateDraft({ kelurahan: e.target.value })}
                      placeholder="Kaplongan"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Kecamatan
                    </label>
                    <Input
                      value={draftProfil.kecamatan}
                      onChange={(e) => updateDraft({ kecamatan: e.target.value })}
                      placeholder="Karangampel"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Kabupaten / Kota
                    </label>
                    <Input
                      value={draftProfil.kabupaten}
                      onChange={(e) => updateDraft({ kabupaten: e.target.value })}
                      placeholder="Indramayu"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Provinsi & Kode Pos
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={draftProfil.provinsi}
                        onChange={(e) => updateDraft({ provinsi: e.target.value })}
                        placeholder="Jawa Barat"
                      />
                      <Input
                        value={draftProfil.kodePos}
                        onChange={(e) => updateDraft({ kodePos: e.target.value })}
                        placeholder="45283"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nomor Telepon / Fax
                    </label>
                    <Input
                      value={draftProfil.telepon}
                      onChange={(e) => updateDraft({ telepon: e.target.value })}
                      placeholder="(0234) 351419"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Pos-el (Email) Resmi
                    </label>
                    <Input
                      value={draftProfil.email}
                      onChange={(e) => updateDraft({ email: e.target.value })}
                      placeholder="smanukaplongan@gmail.com"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Laman Web (Website) Resmi
                    </label>
                    <Input
                      value={draftProfil.website}
                      onChange={(e) => updateDraft({ website: e.target.value })}
                      placeholder="https://smanukaplongan.sch.id"
                    />
                  </div>
                </div>
              </Panel>

              {/* Card 3: Pimpinan & Pengesahan Cetak */}
              <Panel
                title="3. Pimpinan Sekolah, Tim BK & Titimangsa Dokumen"
                description="Pejabat penandatangan lembar hasil analisis try out, prediksi, dan laporan kelayakan"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nama Kepala Sekolah
                    </label>
                    <Input
                      value={draftProfil.kepalaSekolah}
                      onChange={(e) => updateDraft({ kepalaSekolah: e.target.value })}
                      placeholder="Drs. H. Toufik Zaenal Mustofa, M.Pd.I."
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      NIP Kepala Sekolah
                    </label>
                    <Input
                      value={draftProfil.nipKepalaSekolah}
                      onChange={(e) => updateDraft({ nipKepalaSekolah: e.target.value })}
                      placeholder="19690815 199403 1 004"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Nama Koordinator Guru BK
                    </label>
                    <Input
                      value={draftProfil.guruBK}
                      onChange={(e) => updateDraft({ guruBK: e.target.value })}
                      placeholder="Hj. Zulaikha, S.Pd., Kons."
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      NIP Guru BK
                    </label>
                    <Input
                      value={draftProfil.nipGuruBK}
                      onChange={(e) => updateDraft({ nipGuruBK: e.target.value })}
                      placeholder="19780412 200501 2 008"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Tahun Pelajaran Berjalan
                    </label>
                    <Input
                      value={draftProfil.tahunPelajaran}
                      onChange={(e) => updateDraft({ tahunPelajaran: e.target.value })}
                      placeholder="2026/2027"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Semester Aktif
                    </label>
                    <select
                      value={draftProfil.semester}
                      onChange={(e) =>
                        updateDraft({
                          semester: e.target.value as "Ganjil" | "Genap",
                        })
                      }
                      className="h-10 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                    >
                      <option value="Ganjil">Semester Ganjil</option>
                      <option value="Genap">Semester Genap</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Kuota Siswa Eligible SNBP (%)
                    </label>
                    <Input
                      type="number"
                      value={draftProfil.kuotaSnbpPersen}
                      onChange={(e) =>
                        updateDraft({ kuotaSnbpPersen: Number(e.target.value) || 40 })
                      }
                      placeholder="40"
                    />
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
                      <span>Standar A:</span>
                      <button
                        type="button"
                        onClick={() => updateDraft({ kuotaSnbpPersen: 40 })}
                        className="rounded border px-1.5 py-0.5 font-medium hover:bg-muted"
                      >
                        40% Reguler
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDraft({ kuotaSnbpPersen: 45 })}
                        className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                      >
                        45% (+5% e-Rapor PDSS)
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground">
                      Kota Titimangsa Tanda Tangan
                    </label>
                    <Input
                      value={draftProfil.kotaTandaTangan}
                      onChange={(e) => updateDraft({ kotaTandaTangan: e.target.value })}
                      placeholder="Indramayu"
                    />
                  </div>
                </div>
              </Panel>

              {/* Card 4: Sinkronisasi Data Seluruh Wali Kelas XII */}
              <Panel
                title="4. Sinkronisasi Data Wali Kelas XII (Seluruh Rombel)"
                description="Secara standar kelas 12 memiliki 4 kelas (XII IPA 1, XII IPA 3, XII IPS 2, XII IPS 4). Anda dapat mengedit nama/NIP wali kelas, mengedit nama kelas, menambah kelas baru, atau menghapus kelas."
                headerIcon={<Users className="size-4" />}
                actions={
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleResetWaliKelas}
                      className="h-8 text-xs border-border/80 text-muted-foreground hover:text-foreground"
                    >
                      <RotateCcw className="mr-1 size-3.5" /> 4 Kelas Standar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setShowTambahKelas(!showTambahKelas);
                        setTambahKelasError("");
                      }}
                      className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs"
                    >
                      <Plus className="mr-1 size-3.5" /> Tambah Kelas
                    </Button>
                  </div>
                }
              >
                {/* Form Tambah Kelas Baru */}
                {showTambahKelas && (
                  <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/[0.04] p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between border-b border-border/70 pb-2">
                      <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Plus className="size-4 text-emerald-600" />
                        <span>Tambah Kelas & Wali Kelas Baru</span>
                      </p>
                      <span className="text-[11px] text-muted-foreground">Otomatis sinkron ke seluruh menu</span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
                          Nama Kelas <span className="text-destructive">*</span>
                        </label>
                        <Input
                          value={kelasBaruNama}
                          onChange={(e) => setKelasBaruNama(e.target.value)}
                          placeholder="Contoh: XII IPA 3 atau XII IPS 3"
                          className="h-8 text-xs bg-background"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
                          Nama Wali Kelas & Gelar <span className="text-destructive">*</span>
                        </label>
                        <Input
                          value={kelasBaruWali}
                          onChange={(e) => setKelasBaruWali(e.target.value)}
                          placeholder="Nama Lengkap, S.Pd."
                          className="h-8 text-xs bg-background"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
                          NIP / NUPTK (Opsional)
                        </label>
                        <Input
                          value={kelasBaruNip}
                          onChange={(e) => setKelasBaruNip(e.target.value)}
                          placeholder="1985... atau -"
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </div>
                    </div>

                    {tambahKelasError && (
                      <p className="text-xs text-destructive font-medium">{tambahKelasError}</p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowTambahKelas(false)}
                        className="h-7 text-xs"
                      >
                        Batal
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleTambahKelas}
                        className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        Simpan Kelas Baru
                      </Button>
                    </div>
                  </div>
                )}

                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4">
                  {(draftProfil.daftarWaliKelas || DEFAULT_WALI_KELAS).map((walas, idx) => (
                    <div
                      key={`${walas.kelas}-${idx}`}
                      className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2.5 shadow-2xs transition-all hover:border-emerald-500/40 hover:bg-muted/30"
                    >
                      <div className="flex items-center justify-between border-b border-border/60 pb-1.5 gap-2">
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <Input
                            value={walas.kelas}
                            onChange={(e) => {
                              const updated = [...(draftProfil.daftarWaliKelas || DEFAULT_WALI_KELAS)];
                              updated[idx] = { ...updated[idx], kelas: e.target.value };
                              updateDraft({ daftarWaliKelas: updated });
                            }}
                            placeholder="Nama Kelas..."
                            className="h-7 text-xs font-bold text-primary bg-background/80 py-0 px-2"
                            title="Klik untuk mengubah nama kelas"
                          />
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            Wali Kelas
                          </span>
                          <button
                            type="button"
                            onClick={() => handleHapusKelas(idx)}
                            title={`Hapus kelas ${walas.kelas}`}
                            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
                          Nama Lengkap & Gelar
                        </label>
                        <Input
                          value={walas.nama}
                          onChange={(e) => {
                            const updated = [...(draftProfil.daftarWaliKelas || DEFAULT_WALI_KELAS)];
                            updated[idx] = { ...updated[idx], nama: e.target.value };
                            updateDraft({ daftarWaliKelas: updated });
                          }}
                          placeholder="Nama Wali Kelas..."
                          className="h-8 text-xs bg-background/80"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
                          NIP / NUPTK
                        </label>
                        <Input
                          value={walas.nip}
                          onChange={(e) => {
                            const updated = [...(draftProfil.daftarWaliKelas || DEFAULT_WALI_KELAS)];
                            updated[idx] = { ...updated[idx], nip: e.target.value };
                            updateDraft({ daftarWaliKelas: updated });
                          }}
                          placeholder="NIP Wali Kelas..."
                          className="h-8 text-xs font-mono bg-background/80"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>

              {/* Card 5: Pratinjau Kop Surat Cetak */}
              <Panel
                title="5. Pratinjau Tampilan Kop Surat Cetak Resmi"
                description="Hasil render kop surat yang akan muncul di bagian teratas seluruh lembar laporan dinas"
              >
                <div className="rounded-xl border border-neutral-300 bg-white p-5 text-black shadow-inner">
                  <div className="border-b-4 border-double border-black pb-2.5 text-center">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-300 bg-white p-1 shadow-sm">
                        <img
                          src={draftProfil.logoUrl || "/logo-smanu.jpg"}
                          alt={`Logo ${draftProfil.nama}`}
                          className="size-full object-contain"
                        />
                      </div>

                      <div className="flex-1 text-center leading-tight">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-800">
                          {draftProfil.yayasan}
                        </p>
                        <h2 className="mt-0.5 text-[16px] font-black uppercase tracking-tight text-black sm:text-[18px]">
                          {draftProfil.nama}
                        </h2>
                        <p className="mt-0.5 text-[9.5px] font-semibold text-neutral-800">
                          STATUS TERAKREDITASI "{draftProfil.akreditasi}" · {draftProfil.skAkreditasi} · NPSN:{" "}
                          {draftProfil.npsn} · NSS: {draftProfil.nss}
                        </p>
                        <p className="text-[9px] text-neutral-700">
                          {draftProfil.alamat}, Kec. {draftProfil.kecamatan}, {draftProfil.kabupaten},{" "}
                          {draftProfil.provinsi} {draftProfil.kodePos} · Telp. {draftProfil.telepon}
                        </p>
                        <p className="text-[8.5px] text-neutral-600">
                          Laman: {draftProfil.website} · Pos-el: {draftProfil.email} · Tim Bimbingan Konseling
                        </p>
                      </div>

                      <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl border border-neutral-300 bg-neutral-50 p-1 text-center text-neutral-700">
                        <div>
                          <div className="text-[8.5px] font-black uppercase text-neutral-800">SMART</div>
                          <div className="text-[7.5px] font-bold text-emerald-800">SNBP·SNBT</div>
                          <div className="mt-0.5 text-[6.5px] text-neutral-500">TP {draftProfil.tahunPelajaran}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[10px] text-neutral-700">
                    <div>
                      Penandatangan Guru BK: <strong>{draftProfil.guruBK}</strong> (NIP. {draftProfil.nipGuruBK})
                    </div>
                    <div>
                      Penandatangan Kepala Sekolah: <strong>{draftProfil.kepalaSekolah}</strong> (NIP.{" "}
                      {draftProfil.nipKepalaSekolah})
                    </div>
                  </div>
                </div>
              </Panel>

              {/* Tombol Simpan & Reset */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                <Button type="button" variant="outline" size="sm" onClick={kembalikanDefault}>
                  <RotateCcw className="mr-1.5 size-4" /> Reset ke Default
                </Button>
                <div className="flex items-center gap-2">
                  <Button type="submit" size="sm" disabled={isSaving}>
                    <Save className="mr-1.5 size-4" />
                    {isSaving ? "Menyimpan ke Cloud..." : "Simpan Perubahan Profil Sekolah"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: DATABASE UTAMA FIREBASE & BACKUP GOOGLE DRIVE / COLAB  */}
        {/* ============================================================== */}
        {tabAktif === "backup" && <FirebaseBackupPanel />}
      </div>
    </AppShell>
  );
}

// =====================================================================
// DOKUMEN CETAK RESMI LAPORAN MONITORING ELIGIBLE SNBP (A4 PORTRAIT)
// =====================================================================
function LembarCetakLaporan({
  profil,
  rekap,
  jurusan,
  status,
  onClose,
}: {
  profil: ProfilSekolah;
  rekap: ReturnType<typeof getRekap>;
  jurusan: string;
  status: string;
  onClose?: () => void;
}) {
  const tanggalHariIni = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const eligible = rekap.filter((r) => r.eligible === "Eligible");
  const cadangan = rekap.filter((r) => r.eligible === "Cadangan");

  return (
    <div className="mx-auto max-w-[210mm] rounded-xl border border-neutral-300 bg-white p-6 text-black shadow-lg print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none">
      {onClose && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 print:hidden">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>Mode Preview Dokumen Laporan SNBP — Format presisi cetak A4 / PDF.</span>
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

      {/* 1. KOP SURAT RESMI */}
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
              STATUS TERAKREDITASI "{profil.akreditasi}" · {profil.skAkreditasi} · NPSN: {profil.npsn} · NSS: {profil.nss}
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

      {/* 2. JUDUL DOKUMEN LAPORAN */}
      <div className="my-3 text-center">
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-black underline decoration-2 underline-offset-2">
          LAPORAN REKAPITULASI PEMETAAN KELAYAKAN SISWA ELIGIBLE SNBP
        </h2>
        <p className="mt-0.5 text-[10.5px] font-medium text-neutral-800">
          SELEKSI NASIONAL PENERIMAAN MAHASISWA BARU (SNPMB) — TAHUN AJARAN {profil.tahunPelajaran} ({profil.semester})
        </p>
        <p className="mt-0.5 font-mono text-[9px] text-neutral-600">
          Nomor Dokumen: 421.3 / BK-SMANU / LAP-SNBP / {new Date().getFullYear()} / REG-01
        </p>
      </div>

      {/* 3. METRIK REKAPITULASI ANGKATAN */}
      <div className="mb-3 grid grid-cols-4 gap-2 rounded border border-black/70 p-2 text-center text-[9.5px] print-avoid-break">
        <div className="border-r border-neutral-300 pr-2">
          <span className="block text-[8.5px] uppercase text-neutral-500">Total Peserta Didik</span>
          <strong className="text-[12.5px] text-black">{rekap.length} Siswa</strong>
          <span className="block text-[8px] text-neutral-600">Filter: {jurusan}</span>
        </div>
        <div className="border-r border-neutral-300 pr-2">
          <span className="block text-[8.5px] uppercase text-neutral-500">Kuota Eligible ({profil.kuotaSnbpPersen}%)</span>
          <strong className="text-[12.5px] text-emerald-800">{eligible.length} Siswa</strong>
          <span className="block text-[8px] text-neutral-600">Akreditasi {profil.akreditasi}</span>
        </div>
        <div className="border-r border-neutral-300 pr-2">
          <span className="block text-[8.5px] uppercase text-neutral-500">Siswa Cadangan</span>
          <strong className="text-[12.5px] text-amber-800">{cadangan.length} Siswa</strong>
          <span className="block text-[8px] text-neutral-600">Siap Substitusi</span>
        </div>
        <div>
          <span className="block text-[8.5px] uppercase text-neutral-500">Fokus UTBK-SNBT</span>
          <strong className="text-[12.5px] text-neutral-800">{rekap.length - eligible.length} Siswa</strong>
          <span className="block text-[8px] text-neutral-600">Jalur Tes Mandiri</span>
        </div>
      </div>

      {/* 4. TABEL DATA SISWA */}
      <div className="rounded border border-black/70 p-2.5 text-[9px]">
        <div className="mb-1.5 flex items-center justify-between border-b border-black/30 pb-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-black">
            DAFTAR PERINGKAT DAN STATUS KELAYAKAN SISWA
          </span>
          <span className="text-neutral-600">Status: {status}</span>
        </div>
        <table className="w-full border-collapse border border-neutral-400 text-left">
          <thead className="bg-neutral-100 text-[8px] font-bold uppercase text-black">
            <tr>
              <th className="w-8 border border-neutral-400 px-2 py-1 text-center">Rank</th>
              <th className="w-16 border border-neutral-400 px-2 py-1 text-center">NIS</th>
              <th className="border border-neutral-400 px-2 py-1">Nama Peserta Didik</th>
              <th className="w-20 border border-neutral-400 px-2 py-1">Kelas</th>
              <th className="w-28 border border-neutral-400 px-2 py-1">Wali Kelas</th>
              <th className="w-16 border border-neutral-400 px-2 py-1 text-center">Skor Rapor</th>
              <th className="w-14 border border-neutral-400 px-2 py-1 text-center">Tren</th>
              <th className="w-20 border border-neutral-400 px-2 py-1 text-center">Status SNBP</th>
            </tr>
          </thead>
          <tbody>
            {rekap.slice(0, 35).map((r) => (
              <tr key={r.siswa.id} className="border-b border-neutral-300">
                <td className="border border-neutral-400 px-2 py-1 text-center font-bold text-black">
                  #{r.rankSekolah}
                </td>
                <td className="border border-neutral-400 px-2 py-1 text-center font-mono text-[8px]">
                  {r.siswa.nis}
                </td>
                <td className="border border-neutral-400 px-2 py-1 font-bold text-black">{r.siswa.nama}</td>
                <td className="border border-neutral-400 px-2 py-1">
                  {r.siswa.kelas} ({r.siswa.jurusan})
                </td>
                <td className="border border-neutral-400 px-2 py-1 text-neutral-700">{r.siswa.waliKelas}</td>
                <td className="border border-neutral-400 px-2 py-1 text-center font-bold">{r.skor.toFixed(2)}</td>
                <td
                  className={`border border-neutral-400 px-2 py-1 text-center font-semibold ${
                    r.trend > 0 ? "text-emerald-700" : r.trend < 0 ? "text-rose-700" : "text-neutral-600"
                  }`}
                >
                  {r.trend > 0 ? `+${r.trend}` : r.trend}
                </td>
                <td className="border border-neutral-400 px-2 py-1 text-center font-bold">
                  {r.eligible === "Eligible" ? (
                    <span className="text-emerald-800 underline">ELIGIBLE</span>
                  ) : r.eligible === "Cadangan" ? (
                    <span className="text-amber-800">CADANGAN</span>
                  ) : r.eligible.includes("Diskualifikasi") ? (
                    <span className="text-rose-700 font-bold text-[8px]">DISKUALIFIKASI (SP)</span>
                  ) : (
                    <span className="text-neutral-500">REGULER</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-1 flex items-center justify-between text-[8px] text-neutral-600">
          <span>
            * Syarat Mutlak Eligible: Siswa dengan SP 1 tetap berhak masuk kuota eligible (dalam pembinaan). Siswa bersanksi SP 2/3 didiskualifikasi dari kuota eligible.
          </span>
          {rekap.length > 35 && (
            <span>* Menampilkan 35 siswa teratas pada halaman 1 lembar laporan resmi.</span>
          )}
        </div>
      </div>

      {/* 5. LEMBAR PENGESAHAN TIGA PIHAK (TANDA TANGAN RESMI) */}
      <div className="mt-4 pt-2 text-[9.5px] print-avoid-break">
        <div className="mb-2 text-right text-neutral-800">
          {profil.kotaTandaTangan}, {tanggalHariIni}
        </div>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="font-medium text-neutral-700">Koordinator Wali Kelas XII,</p>
            <div className="h-16" />
            <p className="font-bold text-black underline">
              {profil.daftarWaliKelas?.[0]?.nama || "Drs. Abdul Rozak"}
            </p>
            <p className="text-[8.5px] text-neutral-600">
              NIP. {profil.daftarWaliKelas?.[0]?.nip || "19740510 200301 1 005"}
            </p>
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

        <div className="mt-3 border-t border-neutral-300 pt-1 text-center text-[8px] text-neutral-500">
          Dokumen ini diterbitkan oleh SMART SNBP AI Decision Support System — {profil.nama} {profil.kabupaten}.
        </div>
      </div>
    </div>
  );
}
