import { createFileRoute, Link } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  GraduationCap,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { ImportNilaiPanel } from "@/components/ImportNilaiPanel";
import { TkaStudentCard } from "@/components/TkaStudentCard";
import { EligibleBadge, PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/routes/siswa/index";
import { getRekap, getRekapVersion, subscribeRekap } from "@/lib/analysis";
import { getActiveJadwal, evaluateStatusJadwal, loadCustomJadwal, subscribeJadwal } from "@/lib/jadwal";
import { getNilaiVersion, setNilaiManual, subscribeNilai } from "@/lib/import-nilai";
import {
  SISWA,
  formatNilaiRapor,
  getSiswaVersion,
  mapelOf,
  perluDiperbaiki,
  subscribeSiswa,
  updateSiswa,
  useProfilSekolah,
} from "@/lib/data";
import { exportCSV, exportExcel } from "@/lib/export";
import { useAuth, type UserSession } from "@/lib/auth";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/nilai")({
  head: () => ({
    meta: [
      { title: "Nilai Murni Semester 1-5 — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Tabel nilai murni seluruh mata pelajaran semester 1 sampai 5 siswa kelas XII, lengkap dengan filter jurusan, kelas, mapel, dan ekspor data.",
      },
      { property: "og:title", content: "Nilai Murni Semester 1-5 — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Filter dan ekspor nilai murni tiap mata pelajaran, bukan nilai rata-rata.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HalamanNilai,
});

const KELAS = [...new Set(SISWA.map((s) => s.kelas))];

function HalamanNilai() {
  const { session } = useAuth();
  const isSiswa = session?.role === "siswa";
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);

  const [semester, setSemester] = useState("5");
  const [jurusan, setJurusan] = useState("Semua");
  const [kelas, setKelas] = useState("Semua");
  const [status, setStatus] = useState("Semua");
  const [q, setQ] = useState("");
  const deferredQ = useDeferredValue(q);
  const [sortMapel, setSortMapel] = useState("Ranking");
  const [editMode, setEditMode] = useState(false);

  // Paginasi Cerdas untuk Performa Super Cepat
  const [halaman, setHalaman] = useState(1);
  const [perHalaman, setPerHalaman] = useState<number | "Semua">(25);

  const [nilaiVersion, setNilaiVersion] = useState(
    () => getNilaiVersion() + getSiswaVersion() + getRekapVersion(),
  );
  useEffect(() => {
    const bump = () => setNilaiVersion(getNilaiVersion() + getSiswaVersion() + getRekapVersion());
    const unsubNilai = subscribeNilai(bump);
    const unsubSiswa = subscribeSiswa(bump);
    const unsubRekap = subscribeRekap(bump);
    return () => {
      unsubNilai();
      unsubSiswa();
      unsubRekap();
    };
  }, []);

  const rekap = useMemo(() => (nilaiVersion >= 0 ? getRekap() : []), [nilaiVersion]);

  // Jika yang login adalah Siswa, tampilkan Transkrip Nilai Mandiri (Privat)
  if (isSiswa && session) {
    return (
      <AppShell>
        <TranskripNilaiSiswaMandiri session={session} rekap={rekap} />
      </AppShell>
    );
  }
  const semuaMapel = mapelOf(jurusan === "Semua" ? undefined : (jurusan as "IPA" | "IPS"));
  const sem = Number(semester);
  const kelasOptions = useMemo(
    () => [
      "Semua",
      ...(jurusan === "Semua"
        ? KELAS
        : [...new Set(SISWA.filter((s) => s.jurusan === jurusan).map((s) => s.kelas))]),
    ],
    [jurusan],
  );

  const [mapelAktif, setMapelAktif] = useState<string[]>(() => mapelOf());
  const mapels = useMemo(
    () => semuaMapel.filter((m) => mapelAktif.includes(m)),
    [semuaMapel, mapelAktif],
  );
  const effectiveSortMapel =
    sortMapel === "Ranking" || mapels.includes(sortMapel) ? sortMapel : "Ranking";

  const rows = useMemo(() => {
    const term = deferredQ.trim().toLowerCase();
    const out = rekap.filter((r) => {
      if (jurusan !== "Semua" && r.siswa.jurusan !== jurusan) return false;
      if (kelas !== "Semua" && r.siswa.kelas !== kelas) return false;
      if (status !== "Semua" && r.eligible !== status) return false;
      if (term && !r.siswa.nama.toLowerCase().includes(term)) return false;
      return true;
    });
    if (effectiveSortMapel !== "Ranking") {
      out.sort(
        (a, b) =>
          (b.siswa.nilai[sem]?.[effectiveSortMapel] ?? 0) -
          (a.siswa.nilai[sem]?.[effectiveSortMapel] ?? 0),
      );
    }
    return out;
  }, [rekap, jurusan, kelas, status, deferredQ, effectiveSortMapel, sem]);

  // Reset ke halaman 1 saat filter pencarian berubah
  useEffect(() => {
    setHalaman(1);
  }, [deferredQ, jurusan, kelas, status, sortMapel, perHalaman]);

  const totalSiswa = rows.length;
  const totalHalaman = perHalaman === "Semua" ? 1 : Math.max(1, Math.ceil(totalSiswa / perHalaman));
  const currentPage = Math.min(halaman, totalHalaman);

  const paginatedRows = useMemo(() => {
    if (perHalaman === "Semua") return rows;
    const start = (currentPage - 1) * perHalaman;
    return rows.slice(start, start + perHalaman);
  }, [rows, currentPage, perHalaman]);

  const tableRows = rows.map((r) => ({
    Ranking: r.rankSekolah,
    Nama: r.siswa.nama,
    Kelas: r.siswa.kelas,
    ...Object.fromEntries(mapels.map((m) => [m, r.siswa.nilai[sem]?.[m] ?? ""])),
    Status: r.eligible,
  }));

  return (
    <AppShell>
      <PageHeader
        title="Nilai Murni per Mata Pelajaran"
        description="Rekapitulasi nilai rapor murni semester 1 sampai 5."
        badge="Nilai Murni"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportCSV(`nilai-semester-${sem}-${jurusan}`, tableRows)}
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
            >
              <Download className="size-3.5 text-emerald-600 mr-1" />
              <span>Ekspor CSV</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportExcel(`nilai-semester-${sem}-${jurusan}`, tableRows)}
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
            >
              <Download className="size-3.5 text-emerald-600 mr-1" />
              <span>Ekspor Excel</span>
            </Button>
          </div>
        }
      />

      {isSiswa && session && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-foreground flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <GraduationCap className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-emerald-950 dark:text-emerald-200">
                Halo, {session.nama} ({session.kelas} · NIS {session.nis})
              </p>
              <p className="text-muted-foreground text-[11px]">
                Anda melihat rekapitulasi nilai murni seluruh mapel untuk referensi pemeringkatan & eligible SNBP.
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
            Nilai Terbaca
          </span>
        </div>
      )}

      {!isSiswa && (
        <ImportNilaiPanel semester={sem} jurusan={jurusan as "Semua" | "IPA" | "IPS"} />
      )}

      <Panel compact className="mb-5">
        <search aria-label="Filter nilai murni siswa">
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
                  placeholder="Cari nama siswa..."
                  className="bg-card pl-9 focus:border-emerald-500 focus:ring-emerald-500/20"
                />
              </div>
            </label>
            <Select label="Semester" value={semester} onChange={setSemester} options={["1", "2", "3", "4", "5"]} />
            <Select
              label="Jurusan"
              value={jurusan}
              onChange={(nextJurusan) => {
                setJurusan(nextJurusan);
                if (nextJurusan !== "Semua" && kelas !== "Semua") {
                  const allowed = new Set(SISWA.filter((s) => s.jurusan === nextJurusan).map((s) => s.kelas));
                  if (!allowed.has(kelas)) setKelas("Semua");
                }
              }}
              options={["Semua", "IPA", "IPS"]}
            />
            <Select label="Kelas" value={kelas} onChange={setKelas} options={kelasOptions} />
            <Select
              label="Status Eligible"
              value={status}
              onChange={setStatus}
              options={["Semua", "Eligible", "Cadangan", "Belum Eligible"]}
            />
          </div>
        </search>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-border/50 pt-3">
          <div className="w-full sm:w-72">
            <Select
              label="Urutkan berdasarkan mapel"
              value={effectiveSortMapel}
              onChange={setSortMapel}
              options={["Ranking", ...mapels]}
            />
          </div>
          <p className="text-xs text-muted-foreground pb-1.5">
            Menampilkan <b className="text-foreground tabular-nums">{rows.length}</b> siswa · Semester{" "}
            <b className="text-foreground tabular-nums">{sem}</b>
          </p>
        </div>

        <div className="mt-3 border-t border-border/60 pt-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-2">
              <span>Filter Mata Pelajaran Aktif</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                {mapels.length} dari {semuaMapel.length} mapel
              </span>
            </p>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMapelAktif(semuaMapel)}
                className="h-7 text-xs border-border/80"
              >
                Pilih Semua
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMapelAktif([])}
                className="h-7 text-xs border-border/80"
              >
                Kosongkan
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {semuaMapel.map((m) => {
              const aktif = mapelAktif.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setMapelAktif((prev) =>
                      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
                    )
                  }
                  className={
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-150 " +
                    (aktif
                      ? "border-emerald-600/40 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 font-semibold shadow-2xs"
                      : "border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground")
                  }
                >
                  {aktif && <Check className="size-3 text-emerald-600" />}
                  <span>{m}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel
        title={`Rekapitulasi Nilai Semester ${sem} — Jurusan ${jurusan}`}
        description={`${rows.length} siswa ditampilkan${!isSiswa && editMode ? " · Mode edit aktif: ubah nilai langsung di kotak tabel" : ""}`}
        actions={
          !isSiswa ? (
            <Button
              variant={editMode ? "default" : "outline"}
              size="sm"
              onClick={() => setEditMode((v) => !v)}
              className={
                editMode
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "border-border/80 hover:bg-muted"
              }
            >
              <Pencil className="size-3.5 mr-1" />
              <span>{editMode ? "Selesai Edit" : "Input / Edit Nilai"}</span>
            </Button>
          ) : undefined
        }
      >
        {sem === 5 && !rows.some((r) => Object.keys(r.siswa.nilai[5] ?? {}).length > 0) && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
            <ClipboardList className="size-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Nilai Semester 5 Belum Dimasukkan:</strong> Nilai rapor semester 5 masih kosong. Gunakan tombol <strong>Input / Edit Nilai</strong> untuk mengisi langsung atau unggah file rapor di atas.
            </span>
          </div>
        )}

        <div tabIndex={0} role="region" aria-label="Tabel nilai murni per mata pelajaran" className="overflow-x-auto rounded-xl border border-border/80 shadow-2xs">
          <table className="w-full min-w-[1100px] text-sm text-left border-collapse">
            <thead className="bg-muted/95">
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                <th className="sticky left-0 z-10 bg-muted/95 px-3.5 py-3 border-r border-border/60">
                  Nama Siswa
                </th>
                <th className="px-3 py-3">Kelas</th>
                {mapels.map((m) => (
                  <th key={m} className="px-2.5 py-3 text-center whitespace-nowrap">
                    {m}
                  </th>
                ))}
                <th className="px-3.5 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginatedRows.map((r, idx) => {
                const isMe = isSiswa && session?.siswaId === r.siswa.id;
                return (
                  <tr
                    key={r.siswa.id}
                    className={
                      "hover:bg-muted/30 transition-colors " +
                      (isMe
                        ? "bg-emerald-500/10 font-medium"
                        : idx % 2 === 0
                          ? "bg-card"
                          : "bg-muted/[0.15]")
                    }
                  >
                    <td className="sticky left-0 z-10 bg-inherit px-3.5 py-2.5 border-r border-border/60">
                      {isSiswa ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className={
                              isMe
                                ? "font-bold text-emerald-800 dark:text-emerald-300"
                                : "font-medium text-foreground"
                            }
                          >
                            {r.siswa.nama}
                          </span>
                          {isMe && (
                            <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[9.5px] text-white font-bold uppercase">
                              Anda
                            </span>
                          )}
                        </div>
                      ) : (
                        <Link
                          to="/siswa/$siswaId"
                          params={{ siswaId: r.siswa.id }}
                          className="font-medium text-foreground hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline transition-colors"
                        >
                          {r.siswa.nama}
                        </Link>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground font-medium">
                      {r.siswa.kelas}
                    </td>
                    {mapels.map((m) => {
                      const v = r.siswa.nilai[sem]?.[m];
                      const merah = perluDiperbaiki(v);
                      const isHigh = typeof v === "number" && v >= 90;
                      return (
                        <td
                          key={m}
                          className="px-2 py-2 text-center text-xs"
                          title={
                            typeof v !== "number"
                              ? "Nilai belum diisi"
                              : v < 75
                                ? "Di bawah KKM (<75)"
                                : undefined
                          }
                        >
                          {editMode && !isSiswa ? (
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.01}
                              defaultValue={typeof v === "number" ? v : ""}
                              key={`${r.siswa.id}-${sem}-${m}-${nilaiVersion}`}
                              onBlur={(e) => {
                                const raw = e.target.value.trim().replace(",", ".");
                                const num = raw === "" ? null : Number(raw);
                                if (
                                  num !== null &&
                                  (!Number.isFinite(num) || num < 0 || num > 100)
                                ) {
                                  e.target.value = typeof v === "number" ? String(v) : "";
                                  return;
                                }
                                if (num !== (typeof v === "number" ? v : null)) {
                                  setNilaiManual(r.siswa.id, sem, m, num);
                                }
                              }}
                              className="w-16 rounded-lg border border-border bg-background px-1.5 py-1 text-center text-xs font-semibold outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                            />
                          ) : typeof v === "number" ? (
                            <span
                              className={cn(
                                "inline-block px-1.5 py-0.5 rounded-md font-mono font-semibold text-xs",
                                merah && "bg-rose-500/15 text-rose-700 dark:text-rose-300",
                                isHigh && "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold",
                                !merah && !isHigh && "text-foreground",
                              )}
                            >
                              {formatNilaiRapor(v)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/50 font-mono">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3.5 py-2.5 text-center">
                      {showEligible ? (
                        <EligibleBadge status={r.eligible} />
                      ) : (
                        <Pill tone="muted">Disembunyikan</Pill>
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={mapels.length + 3} className="px-4 py-8 text-center text-xs text-muted-foreground">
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
    </AppShell>
  );
}

function TranskripNilaiSiswaMandiri({
  session,
  rekap,
}: {
  session: UserSession;
  rekap: ReturnType<typeof getRekap>;
}) {
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);
  const [activeSem, setActiveSem] = useState<number | "Semua">("Semua");
  const [jadwalVer, setJadwalVer] = useState(0);
  useEffect(() => {
    loadCustomJadwal();
    return subscribeJadwal(() => setJadwalVer((v) => v + 1));
  }, []);
  const jadwalAktif = useMemo(() => {
    void jadwalVer;
    return getActiveJadwal().items.slice(0, 4);
  }, [jadwalVer]);
  const [inputPrestasi, setInputPrestasi] = useState("");
  const [prestasiSavedMsg, setPrestasiSavedMsg] = useState<string | null>(null);

  const myRekap = useMemo(() => {
    return (
      rekap.find((r) => r.siswa.id === session.siswaId || r.siswa.nis === session.nis) ||
      rekap[0]
    );
  }, [rekap, session]);

  const s = myRekap.siswa;
  const mapels = useMemo(() => mapelOf(s.jurusan), [s.jurusan]);

  const handleTambahPrestasiSiswa = (e: React.FormEvent) => {
    e.preventDefault();
    const val = inputPrestasi.trim();
    if (!val) return;
    if (s.prestasi.includes(val)) {
      setInputPrestasi("");
      return;
    }
    updateSiswa(s.id, { prestasi: [...s.prestasi, val] });
    setInputPrestasi("");
    setPrestasiSavedMsg("Prestasi berhasil ditambahkan & siap dicek oleh Guru BK.");
    setTimeout(() => setPrestasiSavedMsg(null), 2500);
  };

  const handleHapusPrestasiSiswa = (idx: number) => {
    updateSiswa(s.id, { prestasi: s.prestasi.filter((_, i) => i !== idx) });
  };

  // Hitung rata-rata per semester untuk grafik
  const trendData = useMemo(() => {
    return [1, 2, 3, 4, 5].map((semNum) => {
      const scores = Object.values(s.nilai[semNum] ?? {}).filter(
        (v): v is number => typeof v === "number",
      );
      const avg = scores.length
        ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2))
        : null;
      return {
        sem: `Sem ${semNum}`,
        rataRata: avg,
      };
    });
  }, [s.nilai]);

  // Hitung jumlah mapel tuntas (nilai rata-rata mapel >= 75)
  const mapelStats = useMemo(() => {
    let tuntas = 0;
    mapels.forEach((m) => {
      const vals = [1, 2, 3, 4, 5]
        .map((semNum) => s.nilai[semNum]?.[m])
        .filter((v): v is number => typeof v === "number");
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      if (avg >= 75) tuntas++;
    });
    return { tuntas, total: mapels.length };
  }, [mapels, s.nilai]);

  const handleExportCSV = () => {
    const data = mapels.map((m) => {
      const row: Record<string, string | number> = { "Mata Pelajaran": m };
      [1, 2, 3, 4, 5].forEach((semNum) => {
        const val = s.nilai[semNum]?.[m];
        row[`Semester ${semNum}`] = typeof val === "number" ? val : "-";
      });
      const vals = [1, 2, 3, 4, 5]
        .map((semNum) => s.nilai[semNum]?.[m])
        .filter((v): v is number => typeof v === "number");
      row["Rata-rata Mapel"] = vals.length
        ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1))
        : "-";
      return row;
    });
    exportCSV(`transkrip-nilai-${s.nis}-${s.nama.replace(/\s+/g, "_")}`, data);
  };

  return (
    <>
      <PageHeader
        title="Transkrip Nilai Rapor Mandiri"
        description={`Kartu hasil studi nilai murni semester 1 sampai 5 milik Anda (${s.nama} · ${s.kelas}).`}
        badge="Portal Siswa"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="border-border/80 hover:bg-muted font-medium"
            >
              <Download className="size-3.5 text-emerald-600 mr-1" />
              <span>Unduh Nilai Saya (CSV)</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="border-border/80 hover:bg-muted font-medium print:hidden"
            >
              <Printer className="size-3.5 text-emerald-600 mr-1" />
              <span>Cetak Transkrip</span>
            </Button>
          </div>
        }
      />

      {/* Banner Privasi Terjamin */}
      <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-950 dark:text-emerald-200">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-xs">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <p className="font-semibold text-foreground">
              Privasi Data Akademik Terjamin
            </p>
            <p className="text-muted-foreground text-[11px]">
              Anda masuk sebagai <strong>{s.nama}</strong> ({s.kelas} · NIS {s.nis}). Hanya Anda dan Guru BK yang memiliki izin melihat nilai ini.
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 font-semibold text-[11px] text-emerald-800 dark:text-emerald-300">
          <span className="size-2 rounded-full bg-emerald-600 animate-pulse" />
          Akun Privat Aktif
        </div>
      </div>

      {/* 4 Kartu Statistik Siswa */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Skor Akademik Rapor"
          value={myRekap.skor ? myRekap.skor.toFixed(2) : "-"}
          hint="Dihitung dari seluruh semester aktif"
        />
        <StatCard
          label="Status Eligible SNBP"
          value={
            showEligible ? (
              <EligibleBadge status={myRekap.eligible} />
            ) : (
              <Pill tone="muted">Belum Diumumkan</Pill>
            )
          }
          hint={showEligible ? "Berdasarkan kuota 40% akreditasi A" : "Menunggu pengumuman resmi Guru BK"}
        />
        <StatCard
          label="Peringkat Paralel Angkatan"
          value={showEligible ? `#${myRekap.rankSekolah}` : "—"}
          hint={showEligible ? `Dari total ${rekap.length} siswa kelas XII` : "Menunggu pengumuman resmi"}
        />
        <StatCard
          label="Mapel Tuntas (≥75)"
          value={`${mapelStats.tuntas} / ${mapelStats.total}`}
          hint="Memenuhi Kriteria Ketuntasan Minimal"
        />
      </div>

      {/* Ringkasan & Rincian Nilai TKA Resmi DKHTKA 2026 Siswa */}
      <TkaStudentCard siswaId={s.id} jurusan={s.jurusan} className="mb-6" />

      {/* Grafik Tren Nilai Per Semester */}
      <Panel
        title="Tren Perkembangan Rata-rata Semester"
        description="Pantau fluktuasi grafik konsistensi nilai rapor Anda dari Semester 1 sampai Semester 5"
        className="mb-6"
      >
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="sem" tick={{ fontSize: 11 }} />
              <YAxis domain={[70, 100]} tick={{ fontSize: 11 }} />
              <ChartTooltip
                formatter={(val: any) => [val !== null ? `${val}` : "Belum Ada Data", "Rata-rata Nilai"]}
              />
              <Line
                type="monotone"
                dataKey="rataRata"
                stroke="#059669"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#059669" }}
                activeDot={{ r: 6 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Tabel Transkrip Nilai Mandiri */}
      <Panel
        title={`Daftar Nilai Murni Mata Pelajaran — ${s.jurusan}`}
        description="Nilai rapor murni Anda per mata pelajaran tanpa pembobotan"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveSem("Semua")}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                activeSem === "Semua"
                  ? "bg-emerald-600 text-white"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              Semua Semester
            </button>
            {[1, 2, 3, 4, 5].map((semNum) => (
              <button
                key={semNum}
                type="button"
                onClick={() => setActiveSem(semNum)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                  activeSem === semNum
                    ? "bg-emerald-600 text-white"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                Sem {semNum}
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto rounded-xl border border-border/80 shadow-2xs">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-muted/70">
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                <th className="px-3.5 py-3">No</th>
                <th className="px-3.5 py-3">Mata Pelajaran</th>
                {activeSem === "Semua" ? (
                  <>
                    <th className="px-2.5 py-3 text-center">Sem 1</th>
                    <th className="px-2.5 py-3 text-center">Sem 2</th>
                    <th className="px-2.5 py-3 text-center">Sem 3</th>
                    <th className="px-2.5 py-3 text-center">Sem 4</th>
                    <th className="px-2.5 py-3 text-center">Sem 5</th>
                    <th className="px-3.5 py-3 text-center font-bold">Rata-rata</th>
                  </>
                ) : (
                  <>
                    <th className="px-3.5 py-3 text-center font-bold">Nilai Semester {activeSem}</th>
                  </>
                )}
                <th className="px-3.5 py-3 text-center">Predikat / Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {mapels.map((m, idx) => {
                const vals = [1, 2, 3, 4, 5]
                  .map((semNum) => s.nilai[semNum]?.[m])
                  .filter((v): v is number => typeof v === "number");
                const avgMapel = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
                const isUnder = avgMapel < 75 && vals.length > 0;
                const isSuperior = avgMapel >= 90;

                return (
                  <tr key={m} className={idx % 2 === 0 ? "bg-card" : "bg-muted/[0.15]"}>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground font-mono">{idx + 1}</td>
                    <td className="px-3.5 py-2.5 font-medium text-foreground">{m}</td>
                    {activeSem === "Semua" ? (
                      <>
                        {[1, 2, 3, 4, 5].map((semNum) => {
                          const val = s.nilai[semNum]?.[m];
                          const hasVal = typeof val === "number";
                          return (
                            <td key={semNum} className="px-2.5 py-2.5 text-center text-xs">
                              {hasVal ? (
                                <span
                                  className={cn(
                                    "font-semibold",
                                    val >= 90
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : val < 75
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-foreground",
                                  )}
                                >
                                  {val}
                                </span>
                              ) : (
                                <span className="text-muted-foreground/50 font-mono text-[11px]">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-3.5 py-2.5 text-center text-xs font-bold text-foreground">
                          {avgMapel ? formatNilaiRapor(avgMapel) : "—"}
                        </td>
                      </>
                    ) : (
                      <td className="px-3.5 py-2.5 text-center text-xs">
                        {typeof s.nilai[activeSem]?.[m] === "number" ? (
                          <span
                            className={cn(
                              "font-bold text-sm",
                              (s.nilai[activeSem]?.[m] ?? 0) >= 90
                                ? "text-emerald-700 dark:text-emerald-400"
                                : (s.nilai[activeSem]?.[m] ?? 0) < 75
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-foreground",
                            )}
                          >
                            {s.nilai[activeSem]?.[m]}
                          </span>
                        ) : (
                          <span className="text-muted-foreground/60 text-xs italic">Belum Diinput</span>
                        )}
                      </td>
                    )}
                    <td className="px-3.5 py-2.5 text-center text-xs">
                      {vals.length === 0 ? (
                        <span className="text-muted-foreground text-[11px]">Belum Ada Data</span>
                      ) : isSuperior ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
                          Sangat Baik
                        </span>
                      ) : isUnder ? (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-bold text-rose-800 dark:text-rose-300">
                          Perlu Ditingkatkan
                        </span>
                      ) : (
                        <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-blue-800 dark:text-blue-300">
                          Tuntas (KKM)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Prestasi Mandiri Siswa (Dicek Guru BK) & Status SP (Read-Only) */}
      <div className="grid gap-5 lg:grid-cols-2 mb-5">
        <Panel
          title="Prestasi & Sertifikat Kejuaraan Saya"
          description="Masukkan sertifikat/kejuaraan asli Anda untuk diperiksa & diverifikasi oleh Guru BK"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                Total tercatat: <strong className="text-foreground">{s.prestasi.length} prestasi</strong>
              </span>
              <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                +{Math.min(6, s.prestasi.length * 2.5).toFixed(1)} Poin SNBP
              </span>
            </div>

            {s.prestasi.length > 0 ? (
              <ul className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {s.prestasi.map((p, idx) => (
                  <li
                    key={`${p}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2 text-xs text-foreground"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Award className="size-3.5 shrink-0 text-amber-600" />
                      <span className="truncate font-medium">{p}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleHapusPrestasiSiswa(idx)}
                      className="shrink-0 rounded p-1 text-muted-foreground hover:bg-rose-500/20 hover:text-rose-600 transition-colors"
                      title="Hapus prestasi ini"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground italic">
                Belum ada prestasi yang tercatat. Jika memiliki piagam lomba/kejuaraan resmi, silakan tambahkan di bawah untuk dicek Guru BK.
              </p>
            )}

            <form onSubmit={handleTambahPrestasiSiswa} className="flex gap-2">
              <Input
                value={inputPrestasi}
                onChange={(e) => setInputPrestasi(e.target.value)}
                placeholder="Contoh: Juara 1 OSN Matematika Kab. Indramayu 2025"
                className="text-xs"
              />
              <Button type="submit" size="sm" className="shrink-0 gap-1">
                <Plus className="size-3.5" /> Tambah
              </Button>
            </form>

            {prestasiSavedMsg && (
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="size-3.5 shrink-0" /> {prestasiSavedMsg}
              </p>
            )}
          </div>
        </Panel>

        <Panel
          title="Status Kedisiplinan & Surat Peringatan (SP)"
          description="Data kedisiplinan resmi sekolah (hanya dapat diisi atau diubah oleh Guru BK)"
        >
          <div className="space-y-3 text-xs">
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 ${
                (s.statusSP ?? "Tidak Ada") === "Tidak Ada"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200"
              }`}
            >
              {(s.statusSP ?? "Tidak Ada") === "Tidak Ada" ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              ) : (
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-rose-600" />
              )}
              <div className="space-y-1">
                <p className="font-bold">
                  Status SP: {s.statusSP ?? "Tidak Ada"} ({s.jumlahPelanggaran ?? 0} poin pelanggaran)
                </p>
                {s.catatanPelanggaran ? (
                  <p className="opacity-90">Catatan: {s.catatanPelanggaran}</p>
                ) : (
                  <p className="opacity-85">
                    {(s.statusSP ?? "Tidak Ada") === "Tidak Ada"
                      ? "Anda berstatus bebas SP dan memenuhi syarat kedisiplinan kuota eligible SNBP."
                      : "Terdapat catatan kedisiplinan dari Guru BK."}
                  </p>
                )}
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground leading-relaxed">
              🔒 <strong>Terkunci untuk Siswa:</strong> Status SP dan poin pelanggaran tidak dapat diedit oleh siswa. Jika ada kekeliruan data kedisiplinan, silakan konfirmasi langsung ke Guru BK.
            </p>
          </div>
        </Panel>
      </div>

      {/* Ringkasan Jadwal Penting PTN & PTS untuk Akun Siswa */}
      <Panel
        title="Jadwal Penting Pendaftaran PTN & PTS"
        description="Agenda seleksi nasional (SNBP, UTBK-SNBT, PTKIN, KIP-Kuliah) dan gelombang PMB PTS yang wajib dipantau siswa"
        actions={
          <Link to="/jadwal" className="text-xs font-semibold text-primary hover:underline">
            Lihat Semua Jadwal →
          </Link>
        }
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {jadwalAktif.map((j) => {
            const st = evaluateStatusJadwal(j);
            return (
              <Link
                key={j.id}
                to="/jadwal"
                className="rounded-xl border border-border/80 bg-muted/30 p-3 text-xs transition-all hover:border-primary/50 hover:bg-muted/60"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    {j.kategori}
                  </span>
                  <span className="text-[10px] font-medium text-muted-foreground">{st.status}</span>
                </div>
                <p className="font-semibold text-foreground line-clamp-1">{j.judul}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <CalendarDays className="size-3" /> {j.periodeLabel}
                </p>
              </Link>
            );
          })}
        </div>
      </Panel>
    </>
  );
}
