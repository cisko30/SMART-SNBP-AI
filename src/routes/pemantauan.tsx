// /pemantauan — Ruang Pemantauan Terpadu & Sinkronisasi Semua Data (PRD 9).
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Timestamp } from "firebase/firestore";
import { Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/kit";
import {
  PRODI_LIST,
  PTN_LIST,
  SEMESTERS,
  SISWA,
  getSiswaVersion,
  ptnById,
  saveProfilSekolah,
  subscribeSiswa,
  useProfilSekolah,
} from "@/lib/data";
import { syncPemetaanSnbpDenganEligible } from "@/lib/pemetaan";
import { savePilihanTargetSiswa, getPilihanTargetSiswa, subscribeTargetPilihan } from "@/lib/adapter-v1";
import { useDataV2 } from "@/lib/use-data-v2";
import {
  terapkanFilter,
  keURL,
  dariURL,
  jumlahFilterAktif,
  ringkasan,
  RUANG_BAWAAN,
  tautanWA,
  TEMPLAT_WA,
  type FilterPemantauan,
  type BarisPemantauan,
  type StatusKonseling,
} from "@/lib/pemantauan-filter";
import {
  TAHAP_SELEKSI,
  JALUR,
  LABEL_SUBKELOMPOK,
  bolehPindah,
  hitungEligible,
  hitungTargetSemesterAktif,
  type TahapSeleksi,
  type SubKelompok,
  type StatusEligible,
} from "@/lib/seleksi";
import { TIPE } from "@/lib/riasec";
import {
  ubahTahap,
  ubahJalur,
  tambahKonseling,
  ubahStatusKonseling,
  simpanRuang,
  hapusRuang,
  dengarRuang,
  simpanEligibleMassal,
  koreksiEligibleManual,
  koreksiEligibleMassal,
  resetKoreksiEligibleManual,
  setHasilAkhirSeleksi,
  simpanPersetujuan,
  simpanPersetujuanMassal,
  toMillisSafe,
  type RuangTersimpanDoc,
  type KonselingDoc,
  type PsikotesDoc,
} from "@/lib/riasec-firestore";
import { MultiPilih } from "@/components/riasec/MultiPilih";

export const Route = createFileRoute("/pemantauan")({
  validateSearch: (s: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(s).map(([k, v]) => [k, String(v)])) as Record<string, string>,
  component: HalamanPemantauan,
});

const SUB: SubKelompok[] = ["A", "B1", "B2", "B3", "C"];
const SUBTES = ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"] as const;

function HalamanPemantauan() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pemantauan" });
  return (
    <KontenPemantauan
      search={search}
      onReplaceSearch={(next) => navigate({ search: next, replace: true })}
    />
  );
}

export function KontenPemantauan({
  search,
  onReplaceSearch,
}: {
  search: Record<string, string>;
  onReplaceSearch: (next: Record<string, string>) => void;
}) {
  const { user, baris, seleksi, siswa, konseling, persetujuan, psikotes, loading } = useDataV2();
  const filter = useMemo(() => dariURL(search), [search]);
  const setFilter = (f: FilterPemantauan) => onReplaceSearch(Object.fromEntries(keURL(f)));
  const [tampilan, setTampilan] = useState<"tabel" | "kanban">("tabel");
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  const [ruang, setRuang] = useState<RuangTersimpanDoc[]>([]);
  const [inspeksiId, setInspeksiId] = useState<string | null>(null);

  const profil = useProfilSekolah();
  const isBK = user?.peran === "admin_bk";
  const basis = useMemo(() => {
    if (!user || user.peran === "siswa") return [];
    return isBK ? baris : baris.filter((b) => user.rombelBinaan?.includes(b.rombel));
  }, [baris, isBK, user]);
  const subCounts = useMemo(() => {
    const counts: Record<SubKelompok, number> = { A: 0, B1: 0, B2: 0, B3: 0, C: 0 };
    for (const row of basis) {
      counts[row.subKelompok] = (counts[row.subKelompok] ?? 0) + 1;
    }
    return counts;
  }, [basis]);
  const manualCount = useMemo(
    () => basis.filter((b) => b.sumberStatus === "manual").length,
    [basis],
  );

  useEffect(() => {
    if (!user) return;
    const u = dengarRuang(user.uid, setRuang);
    return () => u.forEach((x) => x());
  }, [user]);

  if (!user || user.peran === "siswa") {
    return (
      <AppShell>
        <p className="p-6">Halaman ini untuk Guru BK dan Wali Kelas.</p>
      </AppShell>
    );
  }

  const hasil = terapkanFilter(baris, filter, {
    peran: user.peran,
    rombelBinaan: user.rombelBinaan,
  });
  const opsi = (f: (b: BarisPemantauan) => string | null | undefined) =>
    [...new Set(basis.map(f).filter(Boolean) as string[])].sort();
  const sum = ringkasan(hasil);
  const terpilih = hasil.filter((b) => pilih.has(b.siswaId));
  const upd = (p: Partial<FilterPemantauan>) => setFilter({ ...filter, ...p });

  const siswaInspeksi = inspeksiId ? hasil.find((b) => b.siswaId === inspeksiId) ?? basis.find((b) => b.siswaId === inspeksiId) : undefined;
  const sumberInspeksi = inspeksiId ? siswa.find((s) => s.siswaId === inspeksiId) : undefined;

  return (
    <AppShell>
      <div className="flex flex-col gap-4 lg:flex-row">
        <aside className="w-full shrink-0 space-y-4 lg:w-72" aria-label="Filter siswa">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">
              Filter{" "}
              {jumlahFilterAktif(filter) > 0 && (
                <span className="text-sm text-muted-foreground">
                  ({jumlahFilterAktif(filter)} aktif)
                </span>
              )}
            </h2>
            <button onClick={() => setFilter({})} className="text-xs underline">
              Hapus semua
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label="Cari siswa, NIS, NISN, atau PTN/Prodi"
              placeholder="Cari nama, NIS, NISN, PTN/Prodi"
              value={filter.q ?? ""}
              onChange={(e) => upd({ q: e.target.value || undefined })}
              className="h-9 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
            />
          </div>
          <Grup judul="Kelas & ruang" buka>
            <MultiPilih label="Angkatan" opsi={opsi((b) => b.angkatan)} nilai={filter.angkatan} onChange={(v) => upd({ angkatan: v })} />
            <MultiPilih label="Tingkat" opsi={["X", "XI", "XII"]} nilai={filter.tingkat} onChange={(v) => upd({ tingkat: v })} />
            <MultiPilih label="Rombel / ruang kelas" opsi={opsi((b) => b.rombel)} nilai={filter.rombel} onChange={(v) => upd({ rombel: v })} />
            <MultiPilih label="Jurusan" opsi={["IPA", "IPS"]} nilai={filter.jurusan} onChange={(v) => upd({ jurusan: v })} />
            {isBK && <MultiPilih label="Wali kelas" opsi={opsi((b) => b.waliKelas)} nilai={filter.waliKelas} onChange={(v) => upd({ waliKelas: v })} />}
            {opsi((b) => b.ruangTO).length > 0 && (
              <MultiPilih label="Ruang Try Out" opsi={opsi((b) => b.ruangTO)} nilai={filter.ruangTO} onChange={(v) => upd({ ruangTO: v })} />
            )}
          </Grup>

          <Grup judul="Status seleksi & target PTN" buka>
            <MultiPilih
              label="Kelompok"
              opsi={SUB}
              nilai={filter.subKelompok}
              onChange={(v) => upd({ subKelompok: v })}
              labelOpsi={(o) => `${LABEL_SUBKELOMPOK[o]} (${subCounts[o] ?? 0})`}
            />
            <MultiPilih label="Tahap" opsi={TAHAP_SELEKSI} nilai={filter.tahap} onChange={(v) => upd({ tahap: v })} />
            <MultiPilih label="Jalur direncanakan" opsi={JALUR} nilai={filter.jalur} onChange={(v) => upd({ jalur: v })} />
            <MultiPilih label="Lintas jurusan" opsi={["Linear", "IPA ke Soshum", "IPS ke Saintek", "Belum pilih"] as const} nilai={filter.lintasJurusan} onChange={(v) => upd({ lintasJurusan: v })} />
            <MultiPilih label="Regulasi Jabar" opsi={["Patuh Jabar", "Perlu Perbaiki", "Belum pilih"] as const} nilai={filter.regulasiWilayah} onChange={(v) => upd({ regulasiWilayah: v })} />
          </Grup>

          <Grup judul="Minat (RIASEC)">
            <MultiPilih label="Huruf pertama kode" opsi={TIPE} nilai={filter.huruf} onChange={(v) => upd({ huruf: v })} />
            <MultiPilih label="Kongruensi pilihan prodi" opsi={["Tinggi", "Sedang", "Rendah", "Belum ada"] as const} nilai={filter.kongruensi} onChange={(v) => upd({ kongruensi: v })} />
            <MultiPilih label="Diferensiasi" opsi={["Datar", "Terarah"] as const} nilai={filter.diferensiasi} onChange={(v) => upd({ diferensiasi: v })} />
            <MultiPilih label="Kelengkapan tes" opsi={["Lengkap", "Sebagian", "Belum", "Perlu tes ulang"] as const} nilai={filter.kelengkapanTes} onChange={(v) => upd({ kelengkapanTes: v })} />
            <MultiPilih label="Minat berubah sejak kelas X" opsi={["Ya", "Tidak"] as const} nilai={filter.minatBerubah} onChange={(v) => upd({ minatBerubah: v })} />
          </Grup>

          <Grup judul="Akademik, TKA & Try Out">
            <Rentang label="Rata-rata rapor" min={filter.raporMin} max={filter.raporMax} onChange={(a, b) => upd({ raporMin: a, raporMax: b })} />
            <Rentang label="Peringkat paralel" min={filter.peringkatMin} max={filter.peringkatMax} onChange={(a, b) => upd({ peringkatMin: a, peringkatMax: b })} />
            <MultiPilih label="Tren nilai rapor" opsi={["Naik", "Stabil", "Turun"] as const} nilai={filter.tren} onChange={(v) => upd({ tren: v })} />
            <MultiPilih label="Kelengkapan 5 semester" opsi={["Lengkap 5 Sem", "Belum Lengkap"] as const} nilai={filter.kelengkapanBerkas} onChange={(v) => upd({ kelengkapanBerkas: v })} />
            <MultiPilih label="Prestasi" opsi={["Ada", "Belum"] as const} nilai={filter.prestasi} onChange={(v) => upd({ prestasi: v })} />
            <MultiPilih label="Nilai TKA" opsi={["Sudah", "Belum"] as const} nilai={filter.tka} onChange={(v) => upd({ tka: v })} />
            <Rentang label="Rata-rata Try Out" min={filter.toMin} max={filter.toMax} onChange={(a, b) => upd({ toMin: a, toMax: b })} />
            <MultiPilih label="Subtes terlemah" opsi={SUBTES} nilai={filter.subtesTerlemah} onChange={(v) => upd({ subtesTerlemah: v })} />
            <MultiPilih label="Peluang SNBP Pilihan 1" opsi={["Tinggi", "Sedang", "Rendah"] as const} nilai={filter.peluang} onChange={(v) => upd({ peluang: v })} />
          </Grup>

          <Grup judul="Pendampingan & persetujuan">
            {isBK && <MultiPilih label="Status SP" opsi={["Tidak Ada", "SP 1", "SP 2", "SP 3"] as const} nilai={filter.sp} onChange={(v) => upd({ sp: v })} />}
            <MultiPilih label="Konseling" opsi={["Belum", "Terjadwal", "Selesai", "Perlu tindak lanjut"] as const} nilai={filter.konseling} onChange={(v) => upd({ konseling: v })} />
            <MultiPilih label="Tingkat risiko" opsi={["Rendah", "Sedang", "Tinggi"] as const} nilai={filter.risiko} onChange={(v) => upd({ risiko: v })} />
            <MultiPilih label="Pembiayaan" opsi={["KIP/PIP", "Minat KIP-K", "Tidak ada data"] as const} nilai={filter.pembiayaan} onChange={(v) => upd({ pembiayaan: v })} />
            {isBK && <MultiPilih label="Persetujuan Riset Ortu" opsi={["Disetujui", "Belum"] as const} nilai={filter.persetujuan} onChange={(v) => upd({ persetujuan: v })} />}
            <MultiPilih label="Jenis kelamin" opsi={["L", "P"] as const} nilai={filter.jk} onChange={(v) => upd({ jk: v })} />
            <MultiPilih label="Gaya Belajar (Psikotes)" opsi={["Visual", "Auditori", "Kinestetik", "Campuran"] as const} nilai={filter.gayaBelajar} onChange={(v) => upd({ gayaBelajar: v })} />
            <MultiPilih label="Keselarasan Orang Tua" opsi={["aligned", "moderate_gap", "high_gap"] as const} nilai={filter.parentGap} onChange={(v) => upd({ parentGap: v })} />
            {isBK && (
              <MultiPilih
                label="Care Flags / Silent Struggle (BK)"
                opsi={["high_stress", "silent_struggle", "parent_gap", "first_gen"] as const}
                nilai={filter.careFlags}
                onChange={(v) => upd({ careFlags: v })}
              />
            )}
          </Grup>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          <PageHeader
            title="Ruang Pemantauan Terpadu"
            description="Tersinkron real-time dengan Rapor, TKA, Try Out, Prestasi, SP, Target PTN 1 & 2, RIASEC, Konseling, dan Seleksi."
            badge="Pemantauan v3"
            className="mb-2 pb-3"
            actions={
              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                {isBK && (
                  <Link
                    to="/riasec/riset"
                    className="inline-flex h-8 items-center rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                  >
                    Buka Riset RIASEC
                  </Link>
                )}
                <div className="flex gap-1 rounded-lg border border-border bg-muted/40 p-0.5 text-xs" role="tablist">
                  {(["tabel", "kanban"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="tab"
                      aria-selected={tampilan === t}
                      onClick={() => setTampilan(t)}
                      className={`rounded-md px-3 py-1.5 capitalize font-medium transition-colors ${
                        tampilan === t ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            }
          />

          <div className="flex flex-wrap gap-2 text-sm">
            {RUANG_BAWAAN.map((r) => (
              <button key={r.id} onClick={() => setFilter(r.filter)} className="rounded-full border px-3 py-1 hover:bg-muted">
                {r.nama}
              </button>
            ))}
            {ruang.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1 rounded-full border border-primary/40 px-3 py-1">
                <button onClick={() => setFilter(r.filter)} className="hover:underline">
                  {r.nama}
                </button>
                {r.id && r.pemilik === user.uid && (
                  <button
                    onClick={() => hapusRuang(r.id!)}
                    aria-label={`Hapus ruang ${r.nama}`}
                    className="ml-1 text-xs text-muted-foreground hover:text-destructive"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
            <SimpanRuang filter={filter} uid={user.uid} bolehBagi={isBK} />
          </div>

          <section className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4" aria-label="Ringkasan hasil filter">
            <Stat
              label="Siswa aktif terfilter"
              nilai={String(sum.total)}
              sub={`${sum.lengkapBerkas} lengkap 5 sem · ${sum.sudahPrestasi} berprestasi`}
            />
            <Stat
              label="Rata Rapor / TKA"
              nilai={sum.rataRapor ? sum.rataRapor.toFixed(1).replace(".", ",") : "—"}
              sub={`TKA: ${sum.rataTKA ? sum.rataTKA.toFixed(1).replace(".", ",") : "belum diisi"} · TO: ${sum.rataTO ? Math.round(sum.rataTO) : "—"}`}
            />
            <Stat
              label="Target PTN & Kongruensi"
              nilai={`${sum.sudahTarget}/${sum.total}`}
              sub={`Kongruensi rendah: ${sum.kongruensi["Rendah"] ?? 0}`}
            />
            <Stat
              label="Risiko Tinggi & Izin Riset"
              nilai={String(sum.risiko["Tinggi"] ?? 0)}
              sub={isBK ? `Izin riset ortu: ${sum.sudahSetujuRiset}/${sum.total}` : `Risiko sedang: ${sum.risiko["Sedang"] ?? 0}`}
            />
            <p className="col-span-full text-xs text-muted-foreground">
              Kode RIASEC: {Object.entries(sum.huruf).sort().map(([k, v]) => `${k} ${v}`).join(" · ")} — Kelompok:{" "}
              {Object.entries(sum.subKelompok).sort().map(([k, v]) => `${k} ${v}`).join(" · ")}
            </p>
          </section>

          {isBK ? (
            <PanelEligible
              siswa={siswa}
              seleksi={seleksi}
              subCounts={subCounts}
              manualCount={manualCount}
              oleh={user.uid}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
              <span>
                <b>Status Eligible Kelas Binaan:</b>{" "}
                <span className="font-semibold text-emerald-700">{subCounts.A} Eligible SNBP</span>{" "}
                ·{" "}
                <span className="text-muted-foreground">
                  {subCounts.B1 + subCounts.B2 + subCounts.B3} Tidak Eligible (Kuota {subCounts.B1}, SP{" "}
                  {subCounts.B2}, Admin {subCounts.B3})
                </span>
              </span>
              <span className="rounded bg-muted px-2 py-0.5 font-medium">
                Akun Siswa:{" "}
                {profil.tampilkanEligible ? "Ditampilkan (Diumumkan)" : "Disembunyikan Sementara"}
              </span>
            </div>
          )}

          <AksiMassal
            terpilih={terpilih}
            semua={hasil}
            isBK={isBK}
            oleh={user.uid}
            onSelesai={() => setPilih(new Set())}
          />

          {loading ? (
            <p className="text-sm text-muted-foreground">Memuat data siswa…</p>
          ) : hasil.length === 0 ? (
            <p className="rounded-lg border p-6 text-center text-sm">
              Tidak ada siswa yang cocok. Kurangi filter atau pilih ruang lain.
            </p>
          ) : tampilan === "tabel" ? (
            <TabelSiswa
              rows={hasil}
              pilih={pilih}
              setPilih={setPilih}
              isBK={isBK}
              onInspeksi={setInspeksiId}
            />
          ) : (
            <Kanban rows={hasil} isBK={isBK} oleh={user.uid} onInspeksi={setInspeksiId} />
          )}
        </div>
      </div>

      {siswaInspeksi && (
        <ModalDetailSiswa
          baris={siswaInspeksi}
          sumber={sumberInspeksi}
          seleksiDoc={seleksi.get(siswaInspeksi.siswaId)}
          persetujuanDoc={persetujuan.get(siswaInspeksi.siswaId)}
          psikotesDoc={isBK ? psikotes.get(siswaInspeksi.siswaId) : undefined}
          konselingList={konseling.filter((k) => k.siswaId === siswaInspeksi.siswaId)}
          isBK={isBK}
          oleh={user.uid}
          onClose={() => setInspeksiId(null)}
        />
      )}
    </AppShell>
  );
}

function Grup({ judul, buka, children }: { judul: string; buka?: boolean; children: React.ReactNode }) {
  return (
    <details open={buka} className="rounded-xl border border-border/80 bg-card/95 p-3 shadow-2xs">
      <summary className="cursor-pointer text-sm font-semibold text-foreground">{judul}</summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

function Rentang({ label, min, max, onChange }: { label: string; min?: number; max?: number; onChange: (a?: number, b?: number) => void }) {
  const n = (v: string) => (v === "" ? undefined : Number(v));
  return (
    <fieldset>
      <legend className="text-xs font-medium text-muted-foreground">{label}</legend>
      <div className="mt-1 flex items-center gap-1">
        <input type="number" aria-label={`${label} minimum`} placeholder="min" value={min ?? ""} onChange={(e) => onChange(n(e.target.value), max)} className="w-full rounded-md border border-input bg-card px-2 py-1 text-sm tabular-nums" />
        <span className="text-muted-foreground">–</span>
        <input type="number" aria-label={`${label} maksimum`} placeholder="maks" value={max ?? ""} onChange={(e) => onChange(min, n(e.target.value))} className="w-full rounded-md border border-input bg-card px-2 py-1 text-sm tabular-nums" />
      </div>
    </fieldset>
  );
}

function Stat({ label, nilai, sub }: { label: string; nilai: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card/95 p-3.5 shadow-2xs">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums text-foreground">{nilai}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

const WARNA_RISIKO = {
  Rendah: "bg-emerald-500/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
  Sedang: "bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  Tinggi: "bg-rose-500/15 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200",
} as const;

function TabelSiswa({
  rows,
  pilih,
  setPilih,
  isBK,
  onInspeksi,
}: {
  rows: BarisPemantauan[];
  pilih: Set<string>;
  setPilih: (s: Set<string>) => void;
  isBK: boolean;
  onInspeksi: (id: string) => void;
}) {
  const semua = rows.length > 0 && rows.every((r) => pilih.has(r.siswaId));
  const toggle = (id: string) => {
    const s = new Set(pilih);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setPilih(s);
  };

  return (
    <div tabIndex={0} role="region" aria-label="Tabel ruang pemantauan siswa" className="max-h-[70vh] overflow-auto rounded-2xl border border-border bg-card shadow-2xs">
      <table className="w-full min-w-[980px] text-sm">
          <thead className="sticky top-0 z-20 bg-muted text-left text-xs shadow-[0_1px_0_0_var(--border)]">
            <tr>
              <th className="w-[40px] min-w-[40px] max-w-[40px] p-2 md:sticky md:left-0 md:z-30 bg-muted">
                <input
                  type="checkbox"
                  aria-label="Pilih semua"
                  checked={semua}
                  onChange={() => setPilih(semua ? new Set() : new Set(rows.map((r) => r.siswaId)))}
                />
              </th>
              <th className="min-w-[185px] p-2 md:sticky md:left-[40px] md:z-30 bg-muted md:border-r">
                Siswa &amp; Berkas
              </th>
              <th className="min-w-[95px] p-2">Rombel</th>
              <th className="min-w-[120px] p-2">Seleksi &amp; Jalur</th>
              <th className="min-w-[190px] p-2">Target PTN &amp; Kongruensi</th>
              <th className="min-w-[75px] p-2">RIASEC</th>
              <th className="min-w-[125px] p-2">Rapor, Prestasi &amp; TKA</th>
              <th className="min-w-[70px] p-2">Try Out</th>
              <th className="min-w-[125px] p-2">Konseling &amp; Risiko</th>
              {isBK && <th className="min-w-[95px] p-2">SP &amp; Izin</th>}
              <th className="min-w-[78px] p-2 md:sticky md:right-0 md:z-30 bg-muted md:border-l">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const wa = tautanWA(r.waOrtu, TEMPLAT_WA.undanganKonseling(r.nama, "(isi tanggal)"));
              return (
                <tr key={r.siswaId} className="group border-t align-top hover:bg-muted/30">
                  <td className="w-[40px] min-w-[40px] max-w-[40px] p-2 md:sticky md:left-0 md:z-10 bg-background group-hover:bg-muted">
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${r.nama}`}
                      checked={pilih.has(r.siswaId)}
                      onChange={() => toggle(r.siswaId)}
                    />
                  </td>
                  <td className="min-w-[185px] p-2 md:sticky md:left-[40px] md:z-10 bg-background group-hover:bg-muted md:border-r">
                    <Link
                      to="/siswa/$siswaId"
                      params={{ siswaId: r.siswaId }}
                      className="font-medium hover:underline"
                    >
                      {r.nama}
                    </Link>
                    <div className="text-[11px] text-muted-foreground">
                      {r.nisn} · {r.semesterTerisi ?? 0}/5 sem
                      {r.pemetaanSnbp && <span className="ml-1 rounded bg-emerald-100 px-1 text-emerald-900">SNBP</span>}
                    </div>
                  </td>
                  <td className="p-2">
                    <span>{r.rombel}</span>
                    <span className="block text-[11px] text-muted-foreground">{r.jurusan}</span>
                  </td>
                  <td className="p-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        title={LABEL_SUBKELOMPOK[r.subKelompok]}
                        className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          r.subKelompok === "A"
                            ? "bg-emerald-500/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                            : r.subKelompok === "B2"
                              ? "bg-rose-500/15 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200"
                              : r.subKelompok === "B3"
                                ? "bg-orange-500/15 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200"
                                : r.subKelompok === "B1"
                                  ? "bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
                                  : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {r.subKelompok === "A"
                          ? "A · Eligible SNBP"
                          : r.subKelompok === "B1"
                            ? "B1 · Di luar kuota"
                            : r.subKelompok === "B2"
                              ? "B2 · Kedisiplinan"
                              : r.subKelompok === "B3"
                                ? "B3 · Administrasi"
                                : "C · Belum ditentukan"}
                      </span>
                      <span className="rounded bg-muted px-1 text-[10px] text-muted-foreground">
                        {r.sumberStatus === "manual"
                          ? "Manual BK"
                          : r.sumberStatus === "tersimpan"
                            ? "Tersimpan"
                            : "Rapor/SP"}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs">{r.tahap}</div>
                    {r.jalurRencana.length > 0 && (
                      <div className="text-[11px] text-muted-foreground">{r.jalurRencana.join(", ")}</div>
                    )}
                  </td>
                  <td className="max-w-[200px] p-2">
                    {r.pilihan1Label ? (
                      <>
                        <div className="truncate font-medium" title={r.pilihan1Label}>
                          1: {r.pilihan1Label}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {r.pilihan1Peluang != null ? `${r.pilihan1Peluang}%` : "—"} · Kong: {r.kongruensi ?? "—"}
                          {r.regulasiWilayahValid === false && (
                            <span className="ml-1 font-medium text-destructive">· Cek Jabar!</span>
                          )}
                        </div>
                        {r.pilihan2Label && (
                          <div className="truncate text-[11px] text-muted-foreground" title={r.pilihan2Label}>
                            2: {r.pilihan2Label}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">Belum pilih PTN</span>
                    )}
                  </td>
                  <td className="p-2">
                    <span className="font-semibold">{r.kodeRiasec ?? "—"}</span>
                    {r.profilDatar && <span className="block text-[10px] text-amber-700">Datar</span>}
                    {r.hurufPertamaBerubah && <span className="block text-[10px] text-blue-700">Berubah</span>}
                  </td>
                  <td className="p-2 tabular-nums">
                    <div>
                      <span className="font-medium">{r.rataRapor?.toFixed(1) ?? "—"}</span>
                      {r.peringkatParalel != null && (
                        <span className="ml-1 text-[11px] text-muted-foreground">#{r.peringkatParalel}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.trendRapor != null ? `Tren ${r.trendRapor >= 0 ? "+" : ""}${r.trendRapor}` : "—"} · Pres: {r.jumlahPrestasi ?? 0}
                    </div>
                    {r.rataTKA != null && (
                      <div className="text-[11px] text-muted-foreground">TKA: {r.rataTKA.toFixed(1)}</div>
                    )}
                  </td>
                  <td className="p-2 tabular-nums">
                    {r.rataTO ?? "—"}
                    {r.subtesTerlemah && (
                      <span className="block text-[11px] text-muted-foreground">lemah: {r.subtesTerlemah}</span>
                    )}
                  </td>
                  <td className="p-2">
                    <div className="text-xs">
                      {r.statusKonseling}
                      {(r.jumlahKonseling ?? 0) > 0 && ` (${r.jumlahKonseling})`}
                    </div>
                    <span
                      title={r.risiko.alasan.join("\n")}
                      className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-xs ${WARNA_RISIKO[r.risiko.tingkat]}`}
                    >
                      {r.risiko.tingkat} ({r.risiko.skor})
                    </span>
                    {!isBK && r.dalamPendampinganBK && (
                      <span className="mt-0.5 block rounded bg-sky-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-sky-800 dark:text-sky-200">
                        Dalam Pendampingan BK
                      </span>
                    )}
                    {isBK && r.careFlags && r.careFlags.length > 0 && (
                      <span className="mt-0.5 block rounded bg-rose-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-rose-800 dark:text-rose-200">
                        Care: {r.careFlags.join(", ")}
                      </span>
                    )}
                  </td>
                  {isBK && (
                    <td className="p-2 text-xs">
                      <div>{r.statusSP}</div>
                      <div className={r.persetujuanRiset ? "text-emerald-700" : "text-muted-foreground"}>
                        Riset: {r.persetujuanRiset ? "Ya" : "Belum"}
                      </div>
                    </td>
                  )}
                  <td className="space-y-1 p-2 text-xs md:sticky md:right-0 md:z-10 bg-background group-hover:bg-muted md:border-l">
                    <button
                      onClick={() => onInspeksi(r.siswaId)}
                      className="block w-full rounded border px-2 py-0.5 font-medium hover:bg-muted"
                    >
                      Kelola
                    </button>
                    {wa && (
                      <a href={wa} target="_blank" rel="noreferrer" className="block text-center underline">
                        WA Ortu
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
}

function Kanban({
  rows,
  isBK,
  oleh,
  onInspeksi,
}: {
  rows: BarisPemantauan[];
  isBK: boolean;
  oleh: string;
  onInspeksi: (id: string) => void;
}) {
  const [seret, setSeret] = useState<BarisPemantauan | null>(null);
  const [pesan, setPesan] = useState("");
  const kolom = TAHAP_SELEKSI.filter(
    (t) => rows.some((r) => r.tahap === t) || (seret && bolehPindah(seret.tahap, t)),
  );
  async function jatuh(ke: TahapSeleksi) {
    if (!seret || !isBK) return;
    if (!bolehPindah(seret.tahap, ke)) {
      setPesan(`${seret.nama} tidak dapat dipindah dari “${seret.tahap}” ke “${ke}”.`);
      return;
    }
    await ubahTahap(seret.siswaId, ke, oleh);
    setPesan(`${seret.nama} dipindah ke “${ke}”.`);
    setSeret(null);
  }
  return (
    <div className="space-y-2">
      {pesan && (
        <p className="text-sm" role="status">
          {pesan}
        </p>
      )}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {kolom.map((t) => (
          <div
            key={t}
            onDragOver={(e) => isBK && e.preventDefault()}
            onDrop={() => jatuh(t)}
            className={`w-60 shrink-0 rounded-lg border p-2 ${
              seret && bolehPindah(seret.tahap, t) ? "border-primary bg-primary/5" : "bg-muted/30"
            }`}
          >
            <p className="mb-2 text-xs font-medium">
              {t}{" "}
              <span className="text-muted-foreground">
                ({rows.filter((r) => r.tahap === t).length})
              </span>
            </p>
            <div className="space-y-1.5">
              {rows
                .filter((r) => r.tahap === t)
                .map((r) => (
                  <div
                    key={r.siswaId}
                    draggable={isBK}
                    onDragStart={() => setSeret(r)}
                    onDragEnd={() => setSeret(null)}
                    onClick={() => onInspeksi(r.siswaId)}
                    className="cursor-pointer rounded-md border bg-background p-2 text-xs hover:border-primary/50"
                  >
                    <p className="font-medium">{r.nama}</p>
                    <p className="text-muted-foreground">
                      {r.rombel} · {r.kodeRiasec ?? "belum tes"} · risiko {r.risiko.tingkat.toLowerCase()}
                    </p>
                    {r.pilihan1Label && (
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{r.pilihan1Label}</p>
                    )}
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AksiMassal({
  terpilih,
  semua,
  isBK,
  oleh,
  onSelesai,
}: {
  terpilih: BarisPemantauan[];
  semua: BarisPemantauan[];
  isBK: boolean;
  oleh: string;
  onSelesai: () => void;
}) {
  const [mode, setMode] = useState<"" | "konseling" | "catatan" | "tahap" | "jalur" | "persetujuan" | "eligible">("");
  const [tanggal, setTanggal] = useState("");
  const [topik, setTopik] = useState("");
  const [catatan, setCatatan] = useState("");
  const [rahasia, setRahasia] = useState(false);
  const [tahap, setTahap] = useState<TahapSeleksi>("Persiapan SNBT");
  const [eligibleAksi, setEligibleAksi] = useState<SubKelompok | "RESET_AUTO">("A");
  const [jalur, setJalur] = useState<string[]>([]);
  const [setujuRisetMassal, setSetujuRisetMassal] = useState(true);
  const [info, setInfo] = useState("");
  const target = terpilih.length ? terpilih : [];

  function ekspor(rows: BarisPemantauan[]) {
    const data = rows.map((r) => ({
      Nama: r.nama,
      NIS: r.nis ?? "",
      NISN: r.nisn,
      Rombel: r.rombel,
      Jurusan: r.jurusan,
      NamaOrtu: r.namaOrtu ?? "",
      Kelompok: LABEL_SUBKELOMPOK[r.subKelompok],
      SumberStatus: r.sumberStatus ?? "",
      Tahap: r.tahap,
      JalurRencana: r.jalurRencana.join(", "),
      PemetaanSNBP: r.pemetaanSnbp ? "Ya" : "Tidak",
      Pilihan1: r.pilihan1Label ?? "",
      PeluangP1_Persen: r.pilihan1Peluang ?? "",
      Pilihan2: r.pilihan2Label ?? "",
      LintasJurusan: r.lintasJurusan ?? "",
      RegulasiJabar: r.regulasiWilayahValid == null ? "" : r.regulasiWilayahValid ? "Patuh" : "Perlu Perbaiki",
      RIASEC: r.kodeRiasec ?? "",
      KongruensiP1: r.kongruensi ?? "",
      KongruensiP2: r.kongruensiPilihan2 ?? "",
      Rapor: r.rataRapor ?? "",
      TrenRapor: r.trendRapor ?? "",
      Konsistensi: r.konsistensiRapor ?? "",
      RankParalel: r.peringkatParalel ?? "",
      JumlahPrestasi: r.jumlahPrestasi ?? 0,
      RataTKA: r.rataTKA ?? "",
      RataTO: r.rataTO ?? "",
      SubtesTerlemah: r.subtesTerlemah ?? "",
      Konseling: r.statusKonseling,
      Risiko: `${r.risiko.tingkat} (${r.risiko.skor})`,
      AlasanRisiko: r.risiko.alasan.join("; "),
      GayaBelajar: r.gayaBelajar ?? "",
      KategoriIQ: r.iqCategory ?? "",
      KeselarasanOrtu: r.expectationGap ?? "",
      ...(isBK ? { SP: r.statusSP, PersetujuanRiset: r.persetujuanRiset ? "Ya" : "Belum", CareFlags: (r.careFlags ?? []).join(", ") } : {}),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), "pemantauan");
    XLSX.writeFile(wb, `pemantauan-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  async function jalankan() {
    setInfo("");
    if (mode === "konseling" || mode === "catatan") {
      const tgl = mode === "konseling" ? new Date(tanggal) : new Date();
      if (mode === "konseling" && Number.isNaN(tgl.getTime())) {
        setInfo("Isi tanggal konseling terlebih dahulu.");
        return;
      }
      await Promise.all(
        target.map((r) =>
          tambahKonseling({
            siswaId: r.siswaId,
            tanggal: Timestamp.fromDate(tgl),
            jenis: target.length > 1 ? "kelompok" : "individu",
            topik: topik || (mode === "catatan" ? "Catatan pemantauan" : "Konseling"),
            catatan,
            kerahasiaan: isBK && rahasia ? "rahasia" : "umum",
            status: mode === "konseling" ? "Terjadwal" : "Selesai",
            oleh,
          }),
        ),
      );
    } else if (mode === "tahap") {
      const gagal = target.filter((r) => !bolehPindah(r.tahap, tahap));
      await Promise.all(
        target.filter((r) => bolehPindah(r.tahap, tahap)).map((r) => ubahTahap(r.siswaId, tahap, oleh)),
      );
      if (gagal.length) {
        setInfo(`${gagal.length} siswa dilewati karena tahapnya tidak dapat langsung dipindah ke “${tahap}”.`);
      }
    } else if (mode === "jalur") {
      await Promise.all(target.map((r) => ubahJalur(r.siswaId, jalur as never)));
    } else if (mode === "persetujuan") {
      await simpanPersetujuanMassal(
        target.map((r) => r.siswaId),
        { ortuSetuju: setujuRisetMassal, cakupan: ["konseling", "riset"] },
      );
    } else if (mode === "eligible") {
      const ids = target.map((r) => r.siswaId);
      if (eligibleAksi === "RESET_AUTO") {
        await resetKoreksiEligibleManual(ids, oleh);
      } else {
        await koreksiEligibleMassal(ids, eligibleAksi, oleh);
      }
      syncPemetaanSnbpDenganEligible();
    }
    setInfo((i) => i || `Tersimpan untuk ${target.length} siswa.`);
    setMode("");
    onSelesai();
  }

  return (
    <section className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
      <span className="text-muted-foreground">
        {terpilih.length ? `${terpilih.length} siswa dipilih` : "Pilih siswa di tabel untuk aksi massal"}
      </span>
      <button disabled={!terpilih.length} onClick={() => setMode("konseling")} className="rounded-md border px-2 py-1 disabled:opacity-40">
        Jadwalkan konseling
      </button>
      <button disabled={!terpilih.length} onClick={() => setMode("catatan")} className="rounded-md border px-2 py-1 disabled:opacity-40">
        Tambah catatan
      </button>
      {isBK && (
        <button disabled={!terpilih.length} onClick={() => setMode("eligible")} className="rounded-md border px-2 py-1 disabled:opacity-40">
          Atur Eligible / Tidak
        </button>
      )}
      {isBK && (
        <button disabled={!terpilih.length} onClick={() => setMode("tahap")} className="rounded-md border px-2 py-1 disabled:opacity-40">
          Ubah tahap
        </button>
      )}
      {isBK && (
        <button disabled={!terpilih.length} onClick={() => setMode("jalur")} className="rounded-md border px-2 py-1 disabled:opacity-40">
          Atur jalur rencana
        </button>
      )}
      {isBK && (
        <button disabled={!terpilih.length} onClick={() => setMode("persetujuan")} className="rounded-md border px-2 py-1 disabled:opacity-40">
          Atur persetujuan ortu
        </button>
      )}
      <button onClick={() => ekspor(terpilih.length ? terpilih : semua)} className="rounded-md border px-2 py-1">
        Ekspor {terpilih.length ? "terpilih" : "hasil filter"} (.xlsx)
      </button>
      {mode && (
        <div className="flex w-full flex-wrap items-end gap-2 border-t pt-3">
          {mode === "konseling" && (
            <input type="datetime-local" aria-label="Tanggal konseling" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
          )}
          {(mode === "konseling" || mode === "catatan") && (
            <>
              <input placeholder="Topik" value={topik} onChange={(e) => setTopik(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
              <input placeholder="Catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} className="min-w-60 flex-1 rounded-md border bg-background px-2 py-1" />
              {isBK && (
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={rahasia} onChange={(e) => setRahasia(e.target.checked)} />
                  Rahasia (hanya BK)
                </label>
              )}
            </>
          )}
          {mode === "tahap" && (
            <select value={tahap} onChange={(e) => setTahap(e.target.value as TahapSeleksi)} className="rounded-md border bg-background px-2 py-1">
              {TAHAP_SELEKSI.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          {mode === "jalur" && <MultiPilih label="Jalur" opsi={JALUR} nilai={jalur as never} onChange={(v) => setJalur(v)} />}
          {mode === "persetujuan" && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={setujuRisetMassal} onChange={(e) => setSetujuRisetMassal(e.target.checked)} />
              Orang tua menyetujui cakupan Konseling &amp; Riset Anonim
            </label>
          )}
          {mode === "eligible" && (
            <select
              value={eligibleAksi}
              onChange={(e) => setEligibleAksi(e.target.value as SubKelompok | "RESET_AUTO")}
              className="rounded-md border bg-background px-2 py-1"
            >
              <option value="A">A — Eligible SNBP</option>
              <option value="B1">B1 — Tidak Eligible – di luar kuota</option>
              <option value="B2">B2 — Tidak Eligible – kedisiplinan</option>
              <option value="B3">B3 — Tidak Eligible – administrasi</option>
              <option value="RESET_AUTO">Reset — Ikuti Rapor &amp; SP Otomatis</option>
            </select>
          )}
          <button onClick={jalankan} className="rounded-md bg-primary px-3 py-1 text-primary-foreground">
            Simpan
          </button>
          <button onClick={() => setMode("")} className="px-2 py-1 underline">
            Batal
          </button>
        </div>
      )}
      {info && (
        <p className="w-full text-sm" role="status">
          {info}
        </p>
      )}
    </section>
  );
}

function SimpanRuang({ filter, uid, bolehBagi }: { filter: FilterPemantauan; uid: string; bolehBagi: boolean }) {
  const [buka, setBuka] = useState(false);
  const [nama, setNama] = useState("");
  const [bagi, setBagi] = useState("");
  if (!buka)
    return (
      <button disabled={!jumlahFilterAktif(filter)} onClick={() => setBuka(true)} className="rounded-full border border-dashed px-3 py-1 disabled:opacity-40">
        Simpan filter ini
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-1">
      <input autoFocus placeholder="Nama ruang" value={nama} onChange={(e) => setNama(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
      {bolehBagi && (
        <input placeholder="Bagikan ke UID walas (pisahkan koma)" value={bagi} onChange={(e) => setBagi(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
      )}
      <button
        disabled={!nama}
        onClick={async () => {
          await simpanRuang({
            nama,
            filter,
            pemilik: uid,
            dibagikanKe: bagi
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          });
          setBuka(false);
          setNama("");
        }}
        className="rounded-md bg-primary px-2 py-1 text-primary-foreground disabled:opacity-40"
      >
        Simpan
      </button>
    </span>
  );
}

function PanelEligible({
  siswa,
  seleksi,
  subCounts,
  manualCount,
  oleh,
}: {
  siswa: ReturnType<typeof useDataV2>["siswa"];
  seleksi: ReturnType<typeof useDataV2>["seleksi"];
  subCounts: Record<SubKelompok, number>;
  manualCount: number;
  oleh: string;
}) {
  const profil = useProfilSekolah();
  const [buka, setBuka] = useState(false);
  const [persen, setPersen] = useState(() => profil.kuotaSnbpPersen || 40);
  useEffect(() => {
    setPersen(profil.kuotaSnbpPersen || 40);
  }, [profil.kuotaSnbpPersen]);
  const [mode, setMode] = useState<"sekolah" | "perJurusan">("sekolah");
  const [sinkronPemetaan, setSinkronPemetaan] = useState(true);
  const [timpaManual, setTimpaManual] = useState(false);
  const [info, setInfo] = useState("");
  const kelasXII = siswa.filter((s) => s.tingkat === "XII");
  const [sVer, setSVer] = useState(() => getSiswaVersion());
  useEffect(() => subscribeSiswa(() => setSVer(getSiswaVersion())), []);
  const siswaObjMap = useMemo(() => {
    void sVer;
    return new Map(SISWA.map((x) => [x.id, x]));
  }, [sVer]);

  const targetSemSekolah = useMemo(
    () =>
      hitungTargetSemesterAktif(
        kelasXII.map((s) => {
          const obj = siswaObjMap.get(s.siswaId);
          return obj
            ? SEMESTERS.filter((sem) => Object.keys(obj.nilai[sem] ?? {}).length > 0).length
            : 0;
        }),
      ),
    [kelasXII, siswaObjMap],
  );

  const usulan = useMemo(
    () =>
      hitungEligible(
        kelasXII.map((s) => {
          const obj = siswaObjMap.get(s.siswaId);
          const biodataOk = Boolean(obj && obj.nisn.trim() && obj.nama.trim() && obj.kelas.trim());
          const jmlSem = obj
            ? SEMESTERS.filter((sem) => Object.keys(obj.nilai[sem] ?? {}).length > 0).length
            : 0;
          const semOk = jmlSem >= targetSemSekolah;
          return {
            siswaId: s.siswaId,
            jurusan: s.jurusan,
            rataRapor: s.rataRapor,
            poinPrestasi: s.poinPrestasi,
            statusSP: s.statusSP,
            jumlahPelanggaran: s.jumlahPelanggaran,
            aktif: obj?.aktif ?? true,
            dataLengkap: s.rataRapor != null && biodataOk && semOk,
          };
        }),
        { persen, mode, ditetapkan: true, sp1TetapEligible: true, pembulatan: "round" },
      ),
    [kelasXII, siswaObjMap, persen, mode, targetSemSekolah],
  );

  const hitung = (k: SubKelompok) => usulan.filter((u) => u.subKelompok === k).length;
  const totalTidakEligible = subCounts.B1 + subCounts.B2 + subCounts.B3;
  const showEligibleSiswa = Boolean(profil.tampilkanEligible);

  if (!buka)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            <b>Sinkron Eligible SNBP ({profil.kuotaSnbpPersen || 40}%):</b>{" "}
            <span className="font-semibold text-emerald-700">{subCounts.A} Eligible (A)</span> ·{" "}
            <span className="font-medium text-amber-800">{totalTidakEligible} Tidak Eligible</span>{" "}
            <span className="text-muted-foreground">
              (Kuota {subCounts.B1} · SP {subCounts.B2} · Berkas {subCounts.B3})
            </span>
            {manualCount > 0 && (
              <span className="ml-1 rounded bg-background px-1.5 py-0.5 text-[11px] border">
                Manual BK: {manualCount}
              </span>
            )}
          </span>
          {info && (
            <span role="status" className="font-medium text-emerald-700">
              {info}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => saveProfilSekolah({ tampilkanEligible: !showEligibleSiswa })}
            className={`rounded-md border px-2.5 py-1 font-medium ${
              showEligibleSiswa
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800"
                : "border-amber-500/40 bg-amber-500/10 text-amber-800"
            }`}
          >
            {showEligibleSiswa ? "Siswa: Ditampilkan" : "Siswa: Disembunyikan"}
          </button>
          {manualCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                const manualIds = [...seleksi.values()]
                  .filter((d) => d.dikoreksiManual)
                  .map((d) => d.siswaId);
                await resetKoreksiEligibleManual(
                  manualIds,
                  oleh,
                  new Map(usulan.map((u) => [u.siswaId, u.subKelompok])),
                );
                syncPemetaanSnbpDenganEligible();
                setInfo(`${manualIds.length} koreksi manual dikembalikan ke hitungan otomatis Rapor & SP.`);
              }}
              className="rounded-md border px-2.5 py-1 hover:bg-muted"
            >
              Reset Manual ({manualCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => setBuka(true)}
            className="rounded-md border bg-background px-3 py-1 font-medium hover:bg-muted"
          >
            Atur Kuota &amp; Sinkronkan Eligible
          </button>
        </div>
      </div>
    );

  return (
    <section className="space-y-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label>
          Kuota (%){" "}
          <input
            type="number"
            value={persen}
            onChange={(e) => setPersen(Number(e.target.value))}
            className="ml-1 w-16 rounded-md border bg-background px-2 py-1"
          />
        </label>
        <label>
          Mode{" "}
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as "sekolah")}
            className="ml-1 rounded-md border bg-background px-2 py-1"
          >
            <option value="sekolah">Satu sekolah</option>
            <option value="perJurusan">Per jurusan (proporsional)</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={sinkronPemetaan}
            onChange={(e) => setSinkronPemetaan(e.target.checked)}
          />
          Sinkronkan juga ke daftar peserta Pemetaan SNBP
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={timpaManual}
            onChange={(e) => setTimpaManual(e.target.checked)}
          />
          Reset &amp; hitung ulang koreksi manual lama
        </label>
      </div>
      <p>
        Proyeksi otomatis ({targetSemSekolah} sem standar): Eligible A {hitung("A")} · Luar Kuota B1{" "}
        {hitung("B1")} · Disiplin B2 {hitung("B2")} · Administrasi B3 {hitung("B3")}.
      </p>
      <div className="flex gap-2">
        <button
          onClick={async () => {
            if (persen > 0 && persen !== (profil.kuotaSnbpPersen || 40)) {
              saveProfilSekolah({ kuotaSnbpPersen: persen });
            }
            await simpanEligibleMassal(usulan, oleh, seleksi, timpaManual);
            if (sinkronPemetaan) {
              const eligibleIds = usulan
                .filter((u) => {
                  const manual = !timpaManual ? seleksi.get(u.siswaId) : undefined;
                  return manual?.dikoreksiManual
                    ? manual.statusEligible === "Eligible"
                    : u.status === "Eligible";
                })
                .map((u) => u.siswaId);
              syncPemetaanSnbpDenganEligible(eligibleIds);
            }
            setInfo("Status Eligible, Data Siswa & Pemetaan SNBP tersinkron.");
            setBuka(false);
          }}
          className="rounded-md bg-primary px-3 py-1 text-primary-foreground"
        >
          Simpan &amp; sinkronkan
        </button>
        <button onClick={() => setBuka(false)} className="underline">
          Batal
        </button>
      </div>
    </section>
  );
}

function ModalDetailSiswa({
  baris,
  sumber,
  seleksiDoc,
  persetujuanDoc,
  psikotesDoc,
  konselingList,
  isBK,
  oleh,
  onClose,
}: {
  baris: BarisPemantauan;
  sumber?: ReturnType<typeof useDataV2>["siswa"][number];
  seleksiDoc?: ReturnType<typeof useDataV2>["seleksi"] extends Map<string, infer V> ? V : never;
  persetujuanDoc?: ReturnType<typeof useDataV2>["persetujuan"] extends Map<string, infer V> ? V : never;
  psikotesDoc?: PsikotesDoc;
  konselingList: KonselingDoc[];
  isBK: boolean;
  oleh: string;
  onClose: () => void;
}) {
  const savedTarget = getPilihanTargetSiswa(baris.siswaId);
  const [mVer, setMVer] = useState(() => getSiswaVersion());
  useEffect(() => subscribeSiswa(() => setMVer(getSiswaVersion())), []);

  const [p1PtnId, setP1PtnId] = useState(savedTarget?.p1PtnId ?? PTN_LIST[0]?.id ?? "");
  const [p1ProdiId, setP1ProdiId] = useState(savedTarget?.p1ProdiId ?? "");
  const [p2PtnId, setP2PtnId] = useState(savedTarget?.p2PtnId ?? PTN_LIST[1]?.id ?? "");
  const [p2ProdiId, setP2ProdiId] = useState(savedTarget?.p2ProdiId ?? "");

  useEffect(() => {
    return subscribeTargetPilihan(() => {
      const t = getPilihanTargetSiswa(baris.siswaId);
      if (t?.p1PtnId) setP1PtnId(t.p1PtnId);
      if (t?.p1ProdiId) setP1ProdiId(t.p1ProdiId);
      if (t?.p2PtnId) setP2PtnId(t.p2PtnId);
      if (t?.p2ProdiId) setP2ProdiId(t.p2ProdiId);
    });
  }, [baris.siswaId]);

  const [subK, setSubK] = useState<SubKelompok>(baris.subKelompok);
  const [tahap, setTahap] = useState<TahapSeleksi>(baris.tahap);
  const [hasilAkhir, setHasilAkhir] = useState(baris.hasilAkhir ?? "");
  const [prodiDiterima, setProdiDiterima] = useState(baris.prodiDiterima ?? "");
  const [jalur, setJalur] = useState<string[]>(baris.jalurRencana);
  const [setujuOrtu, setSetujuOrtu] = useState(Boolean(persetujuanDoc?.ortuSetuju));

  const [topik, setTopik] = useState("");
  const [catatanKons, setCatatanKons] = useState("");
  const [rahasia, setRahasia] = useState(false);
  const [infoModal, setInfoModal] = useState("");

  const p1Prodis = useMemo(() => {
    void mVer;
    return PRODI_LIST.filter((p) => p.ptnId === p1PtnId);
  }, [p1PtnId, mVer]);
  const p2Prodis = useMemo(() => {
    void mVer;
    return PRODI_LIST.filter((p) => p.ptnId === p2PtnId);
  }, [p2PtnId, mVer]);

  const statusEligibleFromSub = (sub: SubKelompok): StatusEligible =>
    sub === "A" ? "Eligible" : sub === "C" ? "Belum Ditentukan" : "Tidak Eligible";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={`Detail ${baris.nama}`}>
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border bg-background p-5 shadow-xl space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
          <div>
            <h2 className="text-xl font-semibold">{baris.nama}</h2>
            <p className="text-xs text-muted-foreground">
              {baris.rombel} ({baris.jurusan}) · Wali Kelas: {baris.waliKelas} · NIS {baris.nis ?? "—"} / NISN {baris.nisn}
            </p>
            <p className="text-xs text-muted-foreground">
              Orang tua: {baris.namaOrtu || "Belum diisi"} · Alamat: {baris.alamat || "—"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/siswa/$siswaId" params={{ siswaId: baris.siswaId }} className="rounded-md border px-2.5 py-1 text-xs hover:bg-muted">
              Halaman Profil Lengkap
            </Link>
            <button onClick={onClose} className="rounded-md border px-2.5 py-1 text-xs hover:bg-muted">
              Tutup
            </button>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-lg border p-3 text-sm">
            <h3 className="font-semibold">Akademik, Nilai S1–S5, Prestasi &amp; TKA</h3>
            <p>
              Rata Rapor: <b>{baris.rataRapor?.toFixed(2) ?? "—"}</b> · Rank Paralel: <b>#{baris.peringkatParalel ?? "—"}</b> (Sekolah #{baris.peringkatSekolah ?? "—"})
            </p>
            <p className="text-xs text-muted-foreground">
              Tren: {baris.trendLabel ?? "—"} ({baris.trendRapor != null ? `${baris.trendRapor >= 0 ? "+" : ""}${baris.trendRapor}` : "—"}) · Konsistensi: {baris.konsistensiRapor ?? "—"}%
            </p>
            {baris.perSemester && (
              <p className="text-xs">
                Per semester:{" "}
                {SEMESTERS.map((sem) => `S${sem}: ${baris.perSemester?.[sem]?.toFixed(1) ?? "—"}`).join(" · ")}
              </p>
            )}
            <p className="text-xs">
              Mapel terkuat: <b>{baris.mapelTerkuat?.mapel ?? "—"}</b> ({baris.mapelTerkuat?.nilai ?? "—"}) · Terlemah: <b>{baris.mapelTerlemah?.mapel ?? "—"}</b> ({baris.mapelTerlemah?.nilai ?? "—"})
            </p>
            <p className="text-xs">
              TKA rata-rata: <b>{baris.rataTKA?.toFixed(1) ?? "Belum diisi"}</b> · Try Out: <b>{baris.rataTO ?? "—"}</b> ({baris.subtesTerlemah ? `lemah ${baris.subtesTerlemah}` : "belum TO"})
            </p>
            <p className="text-xs">
              Prestasi ({baris.jumlahPrestasi ?? 0}): {baris.prestasi?.length ? baris.prestasi.join("; ") : "Belum ada catatan prestasi"}
            </p>
            {isBK && (
              <p className="text-xs text-amber-800 dark:text-amber-200">
                Kedisiplinan: {baris.statusSP} {sumber?.jumlahPelanggaran ? `(${sumber.jumlahPelanggaran} poin)` : ""} {sumber?.catatanPelanggaran ? `— ${sumber.catatanPelanggaran}` : ""}
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-lg border p-3 text-sm">
            <h3 className="font-semibold">Target PTN Pilihan 1 &amp; 2 (Sinkron ke Prediksi)</h3>
            <div className="grid gap-2 text-xs">
              <div>
                <span className="font-medium">Pilihan 1 ({baris.pilihan1Peluang != null ? `${baris.pilihan1Peluang}%` : "belum diset"}):</span>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <select value={p1PtnId} onChange={(e) => { setP1PtnId(e.target.value); const first = PRODI_LIST.find((p) => p.ptnId === e.target.value); setP1ProdiId(first?.id ?? ""); }} className="rounded border bg-background px-2 py-1">
                    {PTN_LIST.map((p) => <option key={p.id} value={p.id}>{p.singkatan} — {p.provinsi}</option>)}
                  </select>
                  <select value={p1ProdiId} onChange={(e) => setP1ProdiId(e.target.value)} className="rounded border bg-background px-2 py-1">
                    <option value="">Pilih prodi 1</option>
                    {p1Prodis.map((p) => <option key={p.id} value={p.id}>{p.nama} ({p.rumpun})</option>)}
                  </select>
                </div>
              </div>
              <div>
                <span className="font-medium">Pilihan 2 ({baris.pilihan2Peluang != null ? `${baris.pilihan2Peluang}%` : "belum diset"}):</span>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <select value={p2PtnId} onChange={(e) => { setP2PtnId(e.target.value); const first = PRODI_LIST.find((p) => p.ptnId === e.target.value); setP2ProdiId(first?.id ?? ""); }} className="rounded border bg-background px-2 py-1">
                    {PTN_LIST.map((p) => <option key={p.id} value={p.id}>{p.singkatan} — {p.provinsi}</option>)}
                  </select>
                  <select value={p2ProdiId} onChange={(e) => setP2ProdiId(e.target.value)} className="rounded border bg-background px-2 py-1">
                    <option value="">Pilih prodi 2</option>
                    {p2Prodis.map((p) => <option key={p.id} value={p.id}>{p.nama} ({p.rumpun})</option>)}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-muted-foreground">
                  RIASEC: <b>{baris.kodeRiasec ?? "—"}</b> · Kongruensi P1: <b>{baris.kongruensi ?? "—"}</b> · Jalur v3: <b>{baris.jalurUtamaV3 ?? "—"}</b>
                </span>
                <div className="flex gap-1.5">
                  <Link to="/persiapan-snbt" className="rounded border px-2 py-1 hover:bg-muted">SNBT</Link>
                  <Link to="/jalur-alternatif" className="rounded border px-2 py-1 hover:bg-muted">Alternatif</Link>
                  <button
                    onClick={() => {
                      if (!p1ProdiId) return;
                      const ptn1 = ptnById(p1PtnId);
                      savePilihanTargetSiswa(baris.siswaId, {
                        p1PtnId,
                        p1ProdiId,
                        p2PtnId,
                        p2ProdiId,
                      });
                      setInfoModal(`Target PTN ${ptn1?.singkatan ?? ""} disimpan & disinkronkan.`);
                    }}
                    className="rounded bg-primary px-2.5 py-1 text-primary-foreground"
                  >
                    Simpan Target PTN
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {isBK && (
          <div className="space-y-3 rounded-lg border p-3 text-sm">
            <h3 className="font-semibold">Status Seleksi, Koreksi Eligible &amp; Hasil Akhir (Khusus BK)</h3>
            <div className="grid gap-3 md:grid-cols-3 text-xs">
              <label className="space-y-1">
                <span className="block text-muted-foreground">Kelompok Eligible (koreksi manual)</span>
                <select value={subK} onChange={(e) => setSubK(e.target.value as SubKelompok)} className="w-full rounded border bg-background px-2 py-1">
                  {SUB.map((s) => <option key={s} value={s}>{s} — {LABEL_SUBKELOMPOK[s]}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-muted-foreground">Tahap Seleksi</span>
                <select value={tahap} onChange={(e) => setTahap(e.target.value as TahapSeleksi)} className="w-full rounded border bg-background px-2 py-1">
                  {TAHAP_SELEKSI.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <div className="space-y-1">
                <span className="block text-muted-foreground">Persetujuan Orang Tua</span>
                <label className="flex items-center gap-1.5 pt-1">
                  <input type="checkbox" checked={setujuOrtu} onChange={(e) => setSetujuOrtu(e.target.checked)} />
                  Setuju Konseling &amp; Riset Anonim
                </label>
              </div>
              <label className="space-y-1">
                <span className="block text-muted-foreground">Hasil Akhir (contoh: Diterima SNBP)</span>
                <input value={hasilAkhir} onChange={(e) => setHasilAkhir(e.target.value)} placeholder="Kosong jika belum final" className="w-full rounded border bg-background px-2 py-1" />
              </label>
              <label className="space-y-1">
                <span className="block text-muted-foreground">Prodi &amp; PTN Diterima</span>
                <input value={prodiDiterima} onChange={(e) => setProdiDiterima(e.target.value)} placeholder="cth: Teknik Informatika - UNPAD" className="w-full rounded border bg-background px-2 py-1" />
              </label>
              <div className="space-y-1">
                <MultiPilih label="Jalur direncanakan" opsi={JALUR} nilai={jalur as never} onChange={setJalur} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                onClick={async () => {
                  if (subK !== baris.subKelompok || seleksiDoc?.dikoreksiManual) {
                    await koreksiEligibleManual(baris.siswaId, statusEligibleFromSub(subK), subK, oleh);
                  }
                  await ubahJalur(baris.siswaId, jalur as never);
                  await setHasilAkhirSeleksi(
                    baris.siswaId,
                    tahap,
                    hasilAkhir.trim() || null,
                    prodiDiterima.trim() || null,
                    oleh,
                  );
                  await simpanPersetujuan(baris.siswaId, {
                    ortuSetuju: setujuOrtu,
                    cakupan: ["konseling", "riset"],
                  });
                  syncPemetaanSnbpDenganEligible();
                  setInfoModal("Status seleksi, Eligible & Pemetaan SNBP berhasil disinkronkan.");
                }}
                className="rounded bg-primary px-3 py-1.5 text-primary-foreground"
              >
                Simpan Status Seleksi &amp; Izin
              </button>
              {seleksiDoc?.dikoreksiManual && (
                <button
                  type="button"
                  onClick={async () => {
                    await resetKoreksiEligibleManual([baris.siswaId], oleh);
                    syncPemetaanSnbpDenganEligible();
                    setInfoModal("Koreksi manual dihapus — kembali mengikuti hitungan Rapor & SP otomatis.");
                  }}
                  className="rounded border px-2.5 py-1.5 hover:bg-muted"
                >
                  Ikuti Otomatis (Rapor &amp; SP)
                </button>
              )}
              {psikotesDoc && (
                <span className="text-muted-foreground">
                  Psikotes ({psikotesDoc.lembaga}): IQ/Kapasitas = <b>{String(psikotesDoc.kapasitasIntelektual ?? "—")}</b>
                </span>
              )}
              {baris.gayaBelajar && (
                <span className="text-muted-foreground">
                  Gaya Belajar: <b>{baris.gayaBelajar}</b> ({baris.iqCategory ?? "IQ —"})
                </span>
              )}
              <Link
                to="/parent-align"
                search={{ siswa: baris.siswaId }}
                className="rounded border px-2 py-1 text-primary hover:bg-muted"
              >
                Hub Orang Tua ({baris.expectationGap ?? "belum isi"}) ↗
              </Link>
            </div>
          </div>
        )}

        <div className="space-y-2 rounded-lg border p-3 text-sm">
          <h3 className="font-semibold">Riwayat &amp; Tindak Lanjut Konseling ({konselingList.length})</h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input placeholder="Topik konseling baru" value={topik} onChange={(e) => setTopik(e.target.value)} className="rounded border bg-background px-2 py-1" />
            <input placeholder="Catatan ringkas" value={catatanKons} onChange={(e) => setCatatanKons(e.target.value)} className="min-w-52 flex-1 rounded border bg-background px-2 py-1" />
            {isBK && (
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={rahasia} onChange={(e) => setRahasia(e.target.checked)} />
                Rahasia
              </label>
            )}
            <button
              onClick={async () => {
                if (!topik.trim() && !catatanKons.trim()) return;
                await tambahKonseling({
                  siswaId: baris.siswaId,
                  tanggal: Timestamp.now(),
                  jenis: "individu",
                  topik: topik.trim() || "Konseling individu",
                  catatan: catatanKons.trim(),
                  kerahasiaan: isBK && rahasia ? "rahasia" : "umum",
                  status: "Selesai",
                  oleh,
                });
                setTopik("");
                setCatatanKons("");
                setInfoModal("Catatan konseling baru ditambahkan.");
              }}
              className="rounded border px-2.5 py-1 hover:bg-muted"
            >
              + Tambah Konseling
            </button>
          </div>
          {konselingList.length === 0 ? (
            <p className="text-xs text-muted-foreground">Belum ada catatan konseling.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {konselingList.slice(0, 8).map((k) => (
                <li key={k.id ?? String(toMillisSafe(k.tanggal))} className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/40 px-2.5 py-1.5">
                  <div>
                    <span className="font-medium">{k.topik}</span> ({new Date(toMillisSafe(k.tanggal)).toLocaleDateString("id-ID")})
                    {k.kerahasiaan === "rahasia" && <span className="ml-1 rounded bg-amber-100 px-1 text-amber-900">Rahasia</span>}
                    {k.catatan && <p className="text-muted-foreground">{k.catatan}</p>}
                  </div>
                  <select
                    value={k.status}
                    onChange={(e) => k.id && ubahStatusKonseling(k.id, e.target.value as StatusKonseling)}
                    className="rounded border bg-background px-1.5 py-0.5 text-xs"
                  >
                    {(["Terjadwal", "Selesai", "Perlu tindak lanjut"] as const).map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}
        </div>

        {infoModal && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {infoModal}
          </p>
        )}
      </div>
    </div>
  );
}
