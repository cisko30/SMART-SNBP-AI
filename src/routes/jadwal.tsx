import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Plus,
  Search,
  Sparkles,
  Trash2,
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
import { useAuth } from "@/lib/auth";
import {
  addCustomJadwal,
  evaluateStatusJadwal,
  formatLocalISODate,
  getActiveJadwal,
  loadCustomJadwal,
  removeCustomJadwal,
  subscribeJadwal,
  type KategoriJadwal,
} from "@/lib/jadwal";

export const Route = createFileRoute("/jadwal")({
  head: () => ({
    meta: [
      { title: "Jadwal Pendaftaran PTN & PTS — SMART SNBP AI SMA NU Kaplongan" },
      {
        name: "description",
        content:
          "Kalender lengkap jadwal pendaftaran PTN (SNBP, UTBK-SNBT, SPAN-PTKIN, UM-PTKIN, KIP-Kuliah, Mandiri) dan gelombang PMB PTS yang diperbarui otomatis.",
      },
    ],
  }),
  component: HalamanJadwal,
});

const KATEGORI_TABS: ("Semua" | KategoriJadwal)[] = [
  "Semua",
  "SNBP",
  "SNBT",
  "PTKIN",
  "Poltekkes",
  "Kedinasan",
  "KIP-K",
  "Beasiswa",
  "Mandiri PTN",
  "PTS",
];

function formatPeriodeLabel(mulaiISO: string, selesaiISO: string): string {
  const fmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const m = new Date(`${mulaiISO}T00:00:00`);
  const s = new Date(`${selesaiISO}T00:00:00`);
  if (mulaiISO === selesaiISO) return fmt.format(m);
  return `${fmt.format(m)} – ${fmt.format(s)}`;
}

function HalamanJadwal() {
  const { session } = useAuth();
  const canManage = session?.role === "admin_bk" || session?.role === "wali_kelas";

  const [kategori, setKategori] = useState<"Semua" | KategoriJadwal>("Semua");
  const [cari, setCari] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [version, setVersion] = useState(0);

  // State modal tambah jadwal pembukaan PTN / PTS
  const [modalOpen, setModalOpen] = useState(false);
  const [formKategori, setFormKategori] = useState<KategoriJadwal>("PTS");
  const [formJudul, setFormJudul] = useState("");
  const [formPenyelenggara, setFormPenyelenggara] = useState("");
  const [formMulai, setFormMulai] = useState(() => formatLocalISODate(new Date()));
  const [formSelesai, setFormSelesai] = useState(() => formatLocalISODate(new Date()));
  const [formSasaran, setFormSasaran] = useState("Siswa Kelas XII");
  const [formPortal, setFormPortal] = useState("");
  const [formCatatan, setFormCatatan] = useState("");
  const [formPenting, setFormPenting] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    loadCustomJadwal(new Date());
    const unsub = subscribeJadwal(() => setVersion((v) => v + 1));

    const refreshClock = () => setNow(new Date());
    const timer = window.setInterval(refreshClock, 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshClock();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshClock);

    return () => {
      unsub();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshClock);
    };
  }, []);

  const activeData = useMemo(() => {
    void version;
    return getActiveJadwal(now);
  }, [now, version]);

  const items = useMemo(() => {
    const q = cari.toLowerCase().trim();
    return activeData.items
      .filter((item) => {
        if (kategori !== "Semua" && item.kategori !== kategori) return false;
        if (!q) return true;
        return (
          item.judul.toLowerCase().includes(q) ||
          item.kategori.toLowerCase().includes(q) ||
          item.penyelenggara.toLowerCase().includes(q) ||
          item.catatan.toLowerCase().includes(q)
        );
      })
      .map((item) => ({ item, evalRes: evaluateStatusJadwal(item, now) }));
  }, [activeData.items, kategori, cari, now]);

  const allEvaluated = useMemo(
    () => activeData.items.map((item) => ({ item, evalRes: evaluateStatusJadwal(item, now) })),
    [activeData.items, now],
  );

  const countBerlangsung = allEvaluated.filter((x) => x.evalRes.status === "Sedang Berlangsung").length;
  const countAkanDatang = allEvaluated.filter((x) => x.evalRes.status === "Akan Datang").length;
  const countPts = activeData.items.filter((x) => x.kategori === "PTS").length;

  const handleSimpanJadwal = () => {
    if (!formJudul.trim()) {
      setFormError("Judul pembukaan jadwal wajib diisi.");
      return;
    }
    if (!formMulai || !formSelesai) {
      setFormError("Tanggal mulai dan tanggal selesai wajib diisi.");
      return;
    }
    if (formSelesai < formMulai) {
      setFormError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    const todayStr = formatLocalISODate(new Date());
    if (formSelesai < todayStr) {
      setFormError("Tanggal selesai sudah terlewat dari hari ini.");
      return;
    }

    addCustomJadwal({
      kategori: formKategori,
      judul: formJudul.trim(),
      periodeLabel: formatPeriodeLabel(formMulai, formSelesai),
      mulaiISO: formMulai,
      selesaiISO: formSelesai,
      penting: formPenting,
      penyelenggara: formPenyelenggara.trim() || (formKategori === "PTS" ? "PMB PTS" : "Panitia PMB PTN"),
      sasaran: formSasaran.trim() || "Siswa Kelas XII",
      catatan:
        formCatatan.trim() ||
        "Informasi pembukaan pendaftaran terbaru. Silakan pantau dan lengkapi berkas sebelum batas akhir.",
      portalUrl: formPortal.trim() || undefined,
    });

    setFormJudul("");
    setFormPenyelenggara("");
    setFormPortal("");
    setFormCatatan("");
    setFormError(null);
    setModalOpen(false);
  };

  return (
    <AppShell>
      <PageHeader
        title="Jadwal Penting Pendaftaran PTN & PTS"
        description={`Kalender seleksi PTN & PTS tahun pelajaran ${activeData.cycleLabel} yang diperbarui otomatis; agenda yang tanggalnya terlewat akan terhapus otomatis.`}
        actions={
          canManage ? (
            <Button
              size="sm"
              onClick={() => {
                const today = formatLocalISODate(new Date());
                setFormMulai(today);
                setFormSelesai(today);
                setFormError(null);
                setModalOpen(true);
              }}
            >
              <Plus className="mr-1.5 size-4" />
              Tambah Pembukaan PTN / PTS
            </Button>
          ) : undefined
        }
      />

      {/* Statistik Ringkas */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Agenda Aktif & Mendatang"
          value={activeData.items.length}
          hint={
            activeData.expiredCount > 0
              ? `${activeData.expiredCount} agenda lewat otomatis dihapus`
              : `Siklus aktif ${activeData.cycleLabel}`
          }
          icon={<CalendarDays className="size-4" />}
          tone="default"
        />
        <StatCard
          label="Sedang Berlangsung"
          value={countBerlangsung}
          hint="Aktif sesuai kalender tanggal hari ini"
          icon={<Clock className="size-4" />}
          tone="success"
        />
        <StatCard
          label="Agenda Akan Datang"
          value={countAkanDatang}
          hint="Tahapan terjadwal berikutnya"
          icon={<CalendarClock className="size-4" />}
          tone="info"
        />
        <StatCard
          label="Pembukaan PMB PTS"
          value={`${countPts} Agenda`}
          hint="Gelombang & info pembukaan PTS aktif"
          icon={<Sparkles className="size-4" />}
          tone="warning"
        />
      </div>

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-sky-600" />
        <span>
          <strong className="text-foreground">Acuan Regulasi Resmi SNPMB 2027, KIP-K, PTKIN, &amp; PTS:</strong> Seluruh
          tahapan jadwal SNBP &amp; UTBK-SNBT di <code>snpmb.id</code> (Permendiktisaintek No. 3/2026) <b>dimulai dan diakhiri pukul 15.00 WIB</b>.
          Kuota sekolah Akreditasi A 40% (B naik jadi 30%, C naik jadi 20%) + bonus <b>+5% e-Rapor</b> (tersedia <b>PDSS Hybrid</b>).
          KIP-K beracuan <b>Permendiktisaintek No. 2/2026</b> (DTSEN Desil 1–4 BPS) dan mencakup prodi terakreditasi di PTN maupun PTS.
        </span>
      </div>

      {/* Filter & Pencarian */}
      <Panel compact className="mb-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {KATEGORI_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setKategori(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  kategori === tab
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari jadwal SNBP, SNBT, KIP, PTS..."
              className="pl-9"
            />
          </div>
        </div>
      </Panel>

      {/* Catatan Otomatisasi & Pembaruan Jadwal */}
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-950 dark:text-emerald-200">
        <Info className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p className="leading-relaxed">
          <strong>Kalender Otomatis Siklus {activeData.cycleLabel}:</strong> Daftar ini selalu menampilkan jadwal pembukaan PTN &amp; PTS yang masih berlaku atau akan datang. Setiap agenda yang melewati batas tanggal selesai <strong>otomatis terhapus</strong> dari daftar agar tampilan tetap bersih. Guru BK &amp; Wali Kelas dapat menambahkan pengumuman pembukaan PTN Mandiri/PTS baru kapan saja.
        </p>
      </div>

      {/* Daftar Jadwal */}
      <div className="grid gap-3.5 md:grid-cols-2">
        {items.map(({ item, evalRes }) => {
          const statusTone =
            evalRes.status === "Sedang Berlangsung"
              ? "success"
              : evalRes.status === "Akan Datang"
                ? "info"
                : evalRes.status === "Fleksibel / Gelombang"
                  ? "warning"
                  : "muted";

          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                item.penting
                  ? "border-emerald-500/35 bg-card shadow-xs"
                  : "border-border/80 bg-card/70"
              }`}
            >
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10.5px] font-bold text-primary">
                      {item.kategori}
                    </span>
                    {item.penting && (
                      <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                        Wajib Pantau
                      </span>
                    )}
                    {item.isCustom && (
                      <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        Info Sekolah / Terbaru
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Pill tone={statusTone}>{evalRes.status}</Pill>
                    {canManage && item.isCustom && (
                      <button
                        type="button"
                        onClick={() => removeCustomJadwal(item.id)}
                        title="Hapus jadwal kustom"
                        className="rounded-lg p-1 text-destructive/80 hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="text-sm font-bold leading-snug text-foreground">{item.judul}</h3>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <CalendarDays className="size-3.5" />
                    {item.periodeLabel}
                  </span>
                  <span className="text-[11px] text-muted-foreground">· {evalRes.infoWaktu}</span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">{item.catatan}</p>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px]">
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <CheckCircle2 className="size-3.5 text-emerald-600" />
                  {item.sasaran}
                </span>
                {item.portalUrl ? (
                  <a
                    href={item.portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    Portal Resmi <ExternalLink className="size-3" />
                  </a>
                ) : (
                  <span className="text-muted-foreground/80">{item.penyelenggara}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!items.length && (
        <Panel className="py-8 text-center text-sm text-muted-foreground">
          Tidak ada jadwal aktif yang cocok dengan filter pencarian saat ini.
        </Panel>
      )}

      {/* Modal Tambah Jadwal Pembukaan PTN / PTS (Guru BK & Wali Kelas) */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Jadwal Pembukaan PTN / PTS</DialogTitle>
            <DialogDescription>
              Pengumuman akan tersinkron ke seluruh perangkat siswa dan otomatis terhapus setelah tanggal selesai terlewat.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 py-2 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Kategori Jalur</span>
                <select
                  value={formKategori}
                  onChange={(e) => setFormKategori(e.target.value as KategoriJadwal)}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                >
                  <option value="PTS">PTS (Swasta)</option>
                  <option value="Mandiri PTN">Mandiri PTN</option>
                  <option value="SNBP">SNBP</option>
                  <option value="SNBT">SNBT</option>
                  <option value="PTKIN">PTKIN</option>
                  <option value="Poltekkes">Poltekkes Kemenkes</option>
                  <option value="Kedinasan">Sekolah Kedinasan</option>
                  <option value="KIP-K">KIP-K</option>
                  <option value="Beasiswa">Beasiswa Resmi</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Penyelenggara / Kampus</span>
                <Input
                  placeholder="Misal: Telkom Univ / UNPAD"
                  value={formPenyelenggara}
                  onChange={(e) => setFormPenyelenggara(e.target.value)}
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Judul Pembukaan / Agenda *</span>
              <Input
                placeholder="Misal: Pembukaan Beasiswa Rapor Telkom University Gel. 1"
                value={formJudul}
                onChange={(e) => setFormJudul(e.target.value)}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Tanggal Buka *</span>
                <Input type="date" value={formMulai} onChange={(e) => setFormMulai(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Tanggal Tutup *</span>
                <Input type="date" value={formSelesai} onChange={(e) => setFormSelesai(e.target.value)} />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Sasaran Peserta</span>
                <Input
                  placeholder="Misal: Siswa Kelas XII"
                  value={formSasaran}
                  onChange={(e) => setFormSasaran(e.target.value)}
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold text-muted-foreground">Link Portal Resmi (Opsional)</span>
                <Input
                  placeholder="https://..."
                  value={formPortal}
                  onChange={(e) => setFormPortal(e.target.value)}
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block font-semibold text-muted-foreground">Catatan / Syarat Singkat</span>
              <Input
                placeholder="Misal: Bebas biaya pendaftaran, jalur nilai rapor semester 1-4"
                value={formCatatan}
                onChange={(e) => setFormCatatan(e.target.value)}
              />
            </label>

            <label className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={formPenting}
                onChange={(e) => setFormPenting(e.target.checked)}
                className="size-4 rounded border-input accent-emerald-600"
              />
              <span className="font-medium text-foreground">Tandai sebagai "Wajib Pantau"</span>
            </label>

            {formError && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                {formError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button size="sm" onClick={handleSimpanJadwal}>
              Simpan &amp; Publikasikan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
