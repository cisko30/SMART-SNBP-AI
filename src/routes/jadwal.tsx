import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Search,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Input } from "@/components/ui/input";
import {
  JADWAL_PTN_PTS,
  evaluateStatusJadwal,
  type KategoriJadwal,
} from "@/lib/jadwal";

export const Route = createFileRoute("/jadwal")({
  head: () => ({
    meta: [
      { title: "Jadwal Pendaftaran PTN & PTS — SMART SNBP AI SMA NU Kaplongan" },
      {
        name: "description",
        content:
          "Kalender lengkap jadwal pendaftaran PTN (SNBP, UTBK-SNBT, SPAN-PTKIN, UM-PTKIN, KIP-Kuliah, Mandiri) dan gelombang PMB PTS.",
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
  "KIP-K",
  "Mandiri PTN",
  "PTS",
];

function HalamanJadwal() {
  const [kategori, setKategori] = useState<"Semua" | KategoriJadwal>("Semua");
  const [cari, setCari] = useState("");

  const items = useMemo(() => {
    const q = cari.toLowerCase().trim();
    return JADWAL_PTN_PTS.filter((item) => {
      if (kategori !== "Semua" && item.kategori !== kategori) return false;
      if (!q) return true;
      return (
        item.judul.toLowerCase().includes(q) ||
        item.kategori.toLowerCase().includes(q) ||
        item.penyelenggara.toLowerCase().includes(q) ||
        item.catatan.toLowerCase().includes(q)
      );
    }).map((item) => ({ item, evalRes: evaluateStatusJadwal(item) }));
  }, [kategori, cari]);

  const allEvaluated = useMemo(
    () => JADWAL_PTN_PTS.map((item) => ({ item, evalRes: evaluateStatusJadwal(item) })),
    [],
  );

  const countBerlangsung = allEvaluated.filter((x) => x.evalRes.status === "Sedang Berlangsung").length;
  const countAkanDatang = allEvaluated.filter((x) => x.evalRes.status === "Akan Datang").length;
  const countPts = JADWAL_PTN_PTS.filter((x) => x.kategori === "PTS").length;

  return (
    <AppShell>
      <PageHeader
        title="Jadwal Penting Pendaftaran PTN & PTS"
        description="Kalender resmi seleksi nasional PTN (SNPMB SNBP, UTBK-SNBT, PTKIN, KIP-Kuliah, Mandiri) serta siklus gelombang PMB Perguruan Tinggi Swasta (PTS)."
      />

      {/* Statistik Ringkas */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-5">
        <StatCard
          label="Total Agenda Seleksi"
          value={JADWAL_PTN_PTS.length}
          hint="PTN Nasional, PTKIN, Mandiri & PTS"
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
          label="Gelombang PMB PTS"
          value={`${countPts} Tahap`}
          hint="Gelombang 1 (Dini), 2 (Reguler), 3 (Akhir)"
          icon={<Sparkles className="size-4" />}
          tone="warning"
        />
      </div>

      {/* Filter & Pencarian */}
      <Panel className="mb-5">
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

      {/* Catatan Penting PTS & Mandiri */}
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-950 dark:text-amber-200">
        <Info className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="leading-relaxed">
          <strong>Catatan Jadwal PTS & Jalur Mandiri PTN:</strong> Jadwal SNBP, UTBK-SNBT, SPAN-PTKIN, UM-PTKIN, dan KIP-Kuliah mengikuti kalender nasional 2026. Sedangkan jadwal <strong>PTS</strong> (Gelombang 1–3) dan <strong>Mandiri PTN</strong> ditetapkan oleh masing-masing kampus — selalu cek laman PMB resmi kampus tujuan secara berkala.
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
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10.5px] font-bold text-primary">
                      {item.kategori}
                    </span>
                    {item.penting && (
                      <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                        Wajib Pantau
                      </span>
                    )}
                  </div>
                  <Pill tone={statusTone}>{evalRes.status}</Pill>
                </div>

                <h3 className="text-sm font-bold text-foreground leading-snug">{item.judul}</h3>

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
        <Panel className="text-center py-8 text-sm text-muted-foreground">
          Tidak ada jadwal yang cocok dengan filter pencarian saat ini.
        </Panel>
      )}
    </AppShell>
  );
}
