import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  TriangleAlert,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EligibleBadge, PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/routes/siswa/index";
import { getRekap } from "@/lib/analysis";
import { SISWA, getSiswaVersion, subscribeSiswa, useProfilSekolah } from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { exportCSV, exportExcel } from "@/lib/export";
import { useAuth, type UserSession } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  TKA_MAPEL_WAJIB,
  evaluasiKelengkapanTKASnbp,
  getSubtesSiswaTKA,
  getTKA,
  getTKAVersion,
  getTkaPredikat,
  hapusMapelTKA,
  importTKAFile,
  jumlahSiswaTKA,
  loadTKA,
  mapelBelumTerisi,
  rataTKA,
  resetTKA,
  setTKA,
  subscribeTKA,
  tambahMapelTKA,
  tambahMapelWajibTKA,
  tkaMapelOf,
  unduhTemplateTKA,
  validasiNilaiTKA,
  type HasilImportTKA,
} from "@/lib/tka";

export const Route = createFileRoute("/tka")({
  head: () => ({
    meta: [
      { title: "Input Nilai TKA — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Masukkan dan impor nilai Tes Kemampuan Akademik (TKA) siswa kelas XII: mata uji wajib dan pilihan, rata-rata, serta ekspor data.",
      },
      { property: "og:title", content: "Input Nilai TKA — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Input manual per siswa atau unggah Excel/CSV nilai TKA sekaligus.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HalamanTKA,
});

const KELAS = [...new Set(SISWA.map((s) => s.kelas))];

function HalamanTKA() {
  const { session } = useAuth();
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);
  const isSiswa = session?.role === "siswa";

  const [jurusan, setJurusan] = useState("IPA");
  const [kelas, setKelas] = useState("Semua");
  const [q, setQ] = useState("");
  const [ver, setVer] = useState(getTKAVersion());
  const [siswaVer, setSiswaVer] = useState(() => getSiswaVersion() + getNilaiVersion());

  useEffect(() => {
    loadTKA();
    const unsubTka = subscribeTKA(() => setVer(getTKAVersion()));
    const bumpSiswa = () => setSiswaVer(getSiswaVersion() + getNilaiVersion());
    const unsubSiswa = subscribeSiswa(bumpSiswa);
    const unsubNilai = subscribeNilai(bumpSiswa);
    return () => {
      unsubTka();
      unsubSiswa();
      unsubNilai();
    };
  }, []);

  const mapels = useMemo(() => {
    void ver;
    return tkaMapelOf(jurusan as "IPA" | "IPS");
  }, [jurusan, ver]);
  const rekap = useMemo(() => (siswaVer >= 0 ? getRekap() : []), [siswaVer]);

  const rows = useMemo(
    () =>
      rekap.filter((r) => {
        if (r.siswa.jurusan !== jurusan) return false;
        if (kelas !== "Semua" && r.siswa.kelas !== kelas) return false;
        if (q && !r.siswa.nama.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      }),
    [rekap, jurusan, kelas, q],
  );

  const stats = useMemo(() => {
    void ver;
    const nilai = rows
      .map((r) => rataTKA(r.siswa.id, r.siswa.jurusan))
      .filter((v): v is number => v !== null);
    const rata = nilai.length ? nilai.reduce((a, b) => a + b, 0) / nilai.length : 0;
    const belumLengkap = rows.filter(
      (r) => mapelBelumTerisi(r.siswa.id, r.siswa.jurusan).length > 0,
    ).length;
    return {
      terisi: nilai.length,
      rata,
      tertinggi: nilai.length ? Math.max(...nilai) : 0,
      belumLengkap,
    };
  }, [rows, ver]);

  // Jika yang login adalah Siswa, tampilkan lembar nilai TKA mandiri (privat)
  if (isSiswa && session) {
    return (
      <AppShell>
        <NilaiTKASiswaMandiri session={session} />
      </AppShell>
    );
  }

  const tableRows = rows.map((r) => {
    const row = getTKA(r.siswa.id);
    const rata = rataTKA(r.siswa.id, r.siswa.jurusan);
    return {
      Nama: r.siswa.nama,
      Kelas: r.siswa.kelas,
      ...Object.fromEntries(mapels.map((m) => [m, row[m] ?? ""])),
      "Rata-rata TKA": rata !== null ? rata.toFixed(1) : "",
      Status: r.eligible,
    };
  });

  return (
    <AppShell>
      <PageHeader
        title="Nilai TKA (Tes Kemampuan Akademik)"
        description="Rekapitulasi dan input nilai Tes Kemampuan Akademik per mata uji."
        badge="Nilai TKA"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportCSV(`nilai-tka-${jurusan}`, tableRows)}
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
            >
              <Download className="size-3.5 text-emerald-600 mr-1" /> Ekspor CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportExcel(`nilai-tka-${jurusan}`, tableRows)}
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
            >
              <Download className="size-3.5 text-emerald-600 mr-1" /> Ekspor Excel
            </Button>
          </div>
        }
      />

      {isSiswa && session && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-foreground flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-xs">
              📝
            </span>
            <div>
              <p className="font-semibold text-emerald-950 dark:text-emerald-200">
                Nilai TKA Siswa: {session.nama} ({session.kelas})
              </p>
              <p className="text-muted-foreground text-[11px]">
                Berikut nilai Tes Kemampuan Akademik untuk mengukur kesiapan subtes dan pemetaan jurusan.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Siswa dengan nilai TKA" value={`${jumlahSiswaTKA()}`} />
        <StatCard label={`Rata-rata TKA ${jurusan}`} value={stats.rata ? stats.rata.toFixed(1) : "-"} />
        <StatCard label="Nilai tertinggi" value={stats.tertinggi ? stats.tertinggi.toFixed(1) : "-"} />
      </div>

      {/* Panduan Resmi TKA sebagai Validator SNBP (Permendikdasmen No. 9/2025 & Kepmendikdasmen No. 102/M/2025) */}
      <div className="mb-5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 text-xs space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <p className="font-bold text-foreground flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-sky-600 shrink-0" />
              Aturan Resmi TKA sebagai Validator Rapor SNBP (Permendikdasmen No. 9/2025 &amp; Kepmendikdasmen No. 102/M/2025)
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Pendaftar jalur SNBP <b>wajib memiliki nilai TKA lengkap</b> mencakup <b>3 Mapel Wajib</b> (
              {TKA_MAPEL_WAJIB.join(", ")}) ditambah <b>minimal 2 Mapel Pilihan</b> yang linier dengan mata pelajaran
              pendukung program studi target (Kepmendikdasmen No. 102/M/2025). Hasil TKA diintegrasikan ke PDSS/SNPMB
              sebagai pembanding objektivitas nilai rapor lintas sekolah.
            </p>
          </div>
          {!isSiswa && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Pill tone="success">Portal Siswa: TKA Aktif Ditampilkan</Pill>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => tambahMapelWajibTKA(jurusan as "IPA" | "IPS")}
                disabled={TKA_MAPEL_WAJIB.every((w) =>
                  mapels.some((m) => m.toLowerCase() === w.toLowerCase()),
                )}
                className="shrink-0"
              >
                <Plus className="size-3.5 mr-1" />
                {TKA_MAPEL_WAJIB.every((w) =>
                  mapels.some((m) => m.toLowerCase() === w.toLowerCase()),
                )
                  ? `3 Mapel Wajib ${jurusan} Aktif`
                  : `Tambahkan 3 Mapel Wajib ${jurusan}`}
              </Button>
            </div>
          )}
        </div>
      </div>

      {!isSiswa && (
        <>
          <MapelTKAPanel jurusan={jurusan as "IPA" | "IPS"} mapels={mapels} />
          <ImportTKAPanel jurusan={jurusan as "IPA" | "IPS"} />
        </>
      )}

      <Panel className="mb-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative xl:col-span-2">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama siswa"
              className="pl-9"
            />
          </div>
          <Select label="Jurusan" value={jurusan} onChange={setJurusan} options={["IPA", "IPS"]} />
          <Select label="Kelas" value={kelas} onChange={setKelas} options={["Semua", ...KELAS]} />
        </div>
      </Panel>

      <Panel
        title={`Input Nilai TKA — ${jurusan}`}
        description={`${rows.length} siswa · ${stats.terisi} sudah terisi · skala resmi DKHTKA 0-1000`}
      >
        {mapels.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
            Belum ada mapel pilihan TKA untuk {jurusan}. Tambahkan mapel terlebih dahulu di panel
            “Mapel Pilihan TKA” di atas.
          </p>
        ) : (
          <>
            {stats.belumLengkap > 0 && (
              <p className="mb-3 flex items-center gap-2 rounded-xl bg-warning/10 px-3 py-2 text-sm text-warning">
                <TriangleAlert className="size-4" />
                {stats.belumLengkap} siswa belum lengkap: masih ada mapel pilihan {jurusan} yang kosong.
              </p>
            )}
            <div className="overflow-auto rounded-xl border border-border">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-muted/70">
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="sticky left-0 bg-muted/90 px-3 py-2.5">Nama</th>
                    <th className="px-3 py-2.5">Kelas</th>
                    {mapels.map((m) => (
                      <th key={m} className="px-2 py-2.5 whitespace-nowrap">
                        {m}
                      </th>
                    ))}
                    <th className="px-3 py-2.5">Rata-rata</th>
                    <th className="px-3 py-2.5">Kelengkapan</th>
                    <th className="px-3 py-2.5">Status Eligible</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const nilai = getTKA(r.siswa.id);
                    const rata = rataTKA(r.siswa.id, r.siswa.jurusan);
                    const kurang = mapelBelumTerisi(r.siswa.id, r.siswa.jurusan);
                    const evalTka = evaluasiKelengkapanTKASnbp(r.siswa.id, r.siswa.jurusan);
                    const isMe = isSiswa && session?.siswaId === r.siswa.id;
                    return (
                      <tr
                        key={r.siswa.id}
                        className={
                          "border-t border-border/70 hover:bg-muted/40 transition-colors " +
                          (isMe ? "bg-emerald-500/10 font-medium" : "")
                        }
                      >
                        <td className="sticky left-0 bg-card px-3 py-2">
                          {isSiswa ? (
                            <div className="flex items-center gap-1.5">
                              <span className={isMe ? "font-bold text-emerald-700 dark:text-emerald-300" : "font-medium text-foreground"}>
                                {r.siswa.nama}
                              </span>
                              {isMe && (
                                <span className="rounded bg-emerald-600 px-1.5 py-0.2 text-[10px] text-white font-bold">
                                  Anda
                                </span>
                              )}
                            </div>
                          ) : (
                            <Link
                              to="/siswa/$siswaId"
                              params={{ siswaId: r.siswa.id }}
                              className="font-medium text-primary hover:underline"
                            >
                              {r.siswa.nama}
                            </Link>
                          )}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{r.siswa.kelas}</td>
                        {mapels.map((m) => (
                          <td key={m} className="px-1.5 py-1.5">
                            <NilaiCell siswaId={r.siswa.id} mapel={m} nilai={nilai[m]} readOnly={isSiswa} />
                          </td>
                        ))}
                        <td className="px-3 py-2 text-center font-semibold">
                          {rata !== null ? rata.toFixed(1) : "-"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-xs" title={evalTka.catatan}>
                          {evalTka.siapValidatorSnbp ? (
                            <span className="inline-flex items-center gap-1 text-success">
                              <CheckCircle2 className="size-3.5" /> Siap Validator SNBP
                            </span>
                          ) : kurang.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="size-3.5" /> Pilihan Lengkap
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-warning"
                              title={`Belum diisi: ${kurang.join(", ")} · ${evalTka.catatan}`}
                            >
                              <TriangleAlert className="size-3.5" /> Kurang {kurang.length} mapel
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {showEligible ? (
                            <EligibleBadge status={r.eligible} />
                          ) : (
                            <Pill tone="muted">Eligible Disembunyikan</Pill>
                          )}
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </AppShell>
  );
}

function MapelTKAPanel({ jurusan, mapels }: { jurusan: "IPA" | "IPS"; mapels: string[] }) {
  const [nama, setNama] = useState("");

  function tambah() {
    if (tambahMapelTKA(jurusan, nama)) setNama("");
  }

  return (
    <Panel
      title={`Mapel Pilihan TKA — ${jurusan}`}
      description="Tulis sendiri mata pelajaran pilihan yang diujikan. Hanya mapel ini yang dipakai untuk nilai dan rata-rata TKA."
      className="mb-5"
    >
      <div className="flex flex-wrap gap-2">
        <Input
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              tambah();
            }
          }}
          placeholder="Contoh: Fisika"
          className="w-full sm:w-64"
        />
        <Button onClick={tambah} disabled={!nama.trim()}>
          <Plus className="size-4" /> Tambah Mapel
        </Button>
      </div>

      {mapels.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {mapels.map((m) => (
            <span
              key={m}
              className="flex items-center gap-1.5 rounded-full border border-border bg-muted/50 py-1 pl-3 pr-1.5 text-sm font-medium"
            >
              {m}
              <button
                type="button"
                aria-label={`Hapus ${m}`}
                onClick={() => hapusMapelTKA(jurusan, m)}
                className="rounded-full p-1 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Belum ada mapel pilihan untuk {jurusan}.
        </p>
      )}
    </Panel>
  );
}

function ImportTKAPanel({ jurusan }: { jurusan: "IPA" | "IPS" }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const helpId = useId();
  const [loading, setLoading] = useState(false);
  const [hasil, setHasil] = useState<HasilImportTKA | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setLoading(true);
    setError(null);
    setHasil(null);
    setFileName(file.name);
    try {
      setHasil(await importTKAFile(file));
    } catch {
      setError("File tidak bisa dibaca. Gunakan format .xlsx, .xls, atau .csv.");
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Panel
      title="Upload Nilai TKA"
      description="Unggah file Excel/CSV berisi kolom NISN/NIS/Nama beserta mata uji TKA."
      className="mb-5 !p-4"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => unduhTemplateTKA(jurusan)}
          >
            <Download className="size-3.5" /> Template {jurusan}
          </Button>
          {jumlahSiswaTKA() > 0 && (
            <Button type="button" size="sm" variant="outline" onClick={() => resetTKA()}>
              <RotateCcw className="size-3.5" /> Kosongkan Nilai
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={inputId} className="shrink-0 text-xs font-medium text-foreground">
          Pilih File TKA:
        </label>
        <input
          ref={inputRef}
          id={inputId}
          name="tkaFile"
          type="file"
          accept=".xlsx,.xls,.csv"
          aria-describedby={helpId}
          aria-invalid={Boolean(error)}
          disabled={loading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
          className="block min-h-10 w-full max-w-md cursor-pointer rounded-lg border border-border bg-background px-2 py-1 text-sm text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
        />
        <span id={helpId} className="text-xs text-muted-foreground">
          {loading ? (
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Memproses berkas...
            </span>
          ) : (
            ".xlsx, .xls, .csv"
          )}
        </span>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-2.5 flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <TriangleAlert className="size-4 shrink-0" /> {error}
        </p>
      )}

      {hasil && (
        <div role="status" aria-live="polite" className="mt-2.5 space-y-1.5 text-xs">
          <p className="flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-success">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>
              {fileName ? <b>{fileName}: </b> : null}
              {hasil.nilaiTerupdate} nilai TKA diperbarui untuk {hasil.siswaTerupdate} siswa.
            </span>
          </p>
          {hasil.peringatan.map((p) => (
            <p key={p} className="text-xs text-muted-foreground">
              • {p}
            </p>
          ))}
          {hasil.barisTidakDikenal.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Tidak cocok dengan data siswa: {hasil.barisTidakDikenal.join(", ")}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}

function NilaiCell({
  siswaId,
  mapel,
  nilai,
  readOnly,
}: {
  siswaId: string;
  mapel: string;
  nilai: number | undefined;
  readOnly?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const teks = draft ?? (nilai !== undefined ? String(nilai) : "");
  const cek = validasiNilaiTKA(teks);

  if (readOnly) {
    const kuat = nilai !== undefined && (nilai > 100 ? nilai >= 600 : nilai >= 80);
    return (
      <div className="flex h-9 w-[82px] items-center justify-center rounded-lg border border-border/60 bg-muted/30 text-xs font-semibold tabular-nums">
        {nilai !== undefined ? (
          <span className={kuat ? "text-emerald-600 font-bold" : "text-foreground"}>
            {nilai}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        inputMode="decimal"
        value={teks}
        placeholder="-"
        aria-invalid={!cek.valid}
        title={cek.pesan ?? `${mapel} · skala DKHTKA 0-1000`}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          const hasil = validasiNilaiTKA(v);
          if (hasil.valid) setTKA(siswaId, mapel, hasil.nilai);
        }}
        onBlur={() => setDraft(null)}
        className={`h-9 w-[82px] rounded-lg border bg-background px-2 text-center text-sm font-medium tabular-nums outline-none focus:ring-2 ${cek.valid
          ? "border-border focus:border-primary focus:ring-primary/20"
          : "border-destructive text-destructive focus:ring-destructive/20"
          }`}
      />
      {!cek.valid && (
        <span className="mt-0.5 block text-[10px] leading-tight text-destructive">{cek.pesan}</span>
      )}
    </div>
  );
}

function NilaiTKASiswaMandiri({ session }: { session: UserSession }) {
  const [ver, setVer] = useState(getTKAVersion());
  useEffect(() => {
    loadTKA();
    return subscribeTKA(() => setVer(getTKAVersion()));
  }, []);

  const myRekap = useMemo(() => {
    return (
      getRekap().find((r) => r.siswa.id === session.siswaId || r.siswa.nis === session.nis) ||
      getRekap()[0]
    );
  }, [session]);

  const s = myRekap.siswa;
  const jurusan = (s.jurusan || "IPA") as "IPA" | "IPS";
  const rowNilai = useMemo(() => (ver >= 0 ? getTKA(s.id) : {}), [s.id, ver]);
  const rata = useMemo(() => (ver >= 0 ? rataTKA(s.id, jurusan) : null), [s.id, jurusan, ver]);

  const mapelsTampil = useMemo(
    () => (ver >= 0 ? getSubtesSiswaTKA(s.id, jurusan) : []),
    [s.id, jurusan, ver],
  );

  const terisiCount = mapelsTampil.filter((m) => typeof rowNilai[m] === "number").length;
  const highest = mapelsTampil.reduce((max, m) => {
    const v = rowNilai[m];
    return typeof v === "number" && v > max ? v : max;
  }, 0);

  const handleExportCSV = () => {
    const data = mapelsTampil.map((m) => ({
      "Mata Uji TKA": m,
      Jurusan: jurusan,
      Nilai: typeof rowNilai[m] === "number" ? rowNilai[m] : "-",
      Status:
        typeof rowNilai[m] !== "number"
          ? "Belum Diisi"
          : getTkaPredikat(rowNilai[m] ?? 0),
    }));
    exportCSV(`nilai-tka-${s.nis}-${s.nama.replace(/\s+/g, "_")}`, data);
  };

  return (
    <>
      <PageHeader
        title="Nilai Tes Kemampuan Akademik (TKA)"
        description={`Lembar hasil penilaian TKA mandiri Anda (${s.nama} · ${s.kelas}).`}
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
              <span>Unduh Nilai TKA (CSV)</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="border-border/80 hover:bg-muted font-medium print:hidden"
            >
              <Printer className="size-3.5 text-emerald-600 mr-1" />
              <span>Cetak Hasil</span>
            </Button>
          </div>
        }
      />

      {/* Banner Privasi Data */}
      <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-950 dark:text-emerald-200">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-xs">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <p className="font-semibold text-foreground">
              Akses Mandiri Khusus Siswa
            </p>
            <p className="text-muted-foreground text-[11px]">
              Hasil TKA bersifat pribadi untuk kebutuhan pemetaan potensi studi lanjut Anda ({s.nama} · {s.kelas}).
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 font-semibold text-[11px] text-emerald-800 dark:text-emerald-300">
          <span className="size-2 rounded-full bg-emerald-600 animate-pulse" />
          Data Privat
        </div>
      </div>

      {/* 4 Kartu Ringkasan TKA */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Rata-rata Skor TKA"
          value={rata !== null ? rata.toFixed(1) : "—"}
          hint={rata !== null ? "Skala resmi DKHTKA 0-1000" : "Belum seluruh mapel terisi"}
        />
        <StatCard
          label="Kelengkapan Subtes"
          value={`${terisiCount} / ${mapelsTampil.length}`}
          hint="3 Mapel Wajib + 2 Mapel Pilihan"
        />
        <StatCard
          label="Skor Subtes Tertinggi"
          value={highest > 0 ? highest.toFixed(2) : "—"}
          hint="Kekuatan akademik dominan"
        />
        <StatCard
          label="Kategori DKHTKA"
          value={rata === null ? "Menunggu Nilai" : getTkaPredikat(rata)}
          hint="Klasifikasi Kemendikdasmen"
        />
      </div>

      {/* Tabel Rincian Nilai TKA Pribadi */}
      <Panel
        title={`Rincian Subtes TKA Jurusan ${jurusan}`}
        description="Daftar mata uji kemampuan akademik dan capaian skor resmi Anda"
      >
        <div className="overflow-x-auto rounded-xl border border-border/80 shadow-2xs">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-muted/70">
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                <th className="px-3.5 py-3">No</th>
                <th className="px-3.5 py-3">Mata Uji TKA</th>
                <th className="px-3.5 py-3">Kategori</th>
                <th className="px-3.5 py-3 text-center">Skor DKHTKA (0-1000)</th>
                <th className="px-3.5 py-3 text-center">Kategori Evaluasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {mapelsTampil.map((m, idx) => {
                const val = rowNilai[m];
                const hasVal = typeof val === "number";
                const isWajib = TKA_MAPEL_WAJIB.some(
                  (w) => w.toLowerCase() === m.toLowerCase(),
                );
                const predikat = hasVal ? getTkaPredikat(val) : "—";

                return (
                  <tr key={m} className={idx % 2 === 0 ? "bg-card" : "bg-muted/[0.15]"}>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground font-mono">{idx + 1}</td>
                    <td className="px-3.5 py-2.5 font-medium text-foreground">{m}</td>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground">
                      {isWajib ? "Wajib Nasional" : `Pilihan ${jurusan}`}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-xs tabular-nums">
                      {hasVal ? (
                        <span
                          className={cn(
                            "font-bold text-sm",
                            predikat.startsWith("Baik")
                              ? "text-emerald-700 dark:text-emerald-400"
                              : predikat === "Kurang"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-foreground",
                          )}
                        >
                          {val.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/60 italic text-xs">Belum diinput</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-xs">
                      {!hasVal ? (
                        <span className="text-muted-foreground text-[11px]">—</span>
                      ) : predikat.startsWith("Baik") ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
                          {predikat}
                        </span>
                      ) : predikat === "Memadai" ? (
                        <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-blue-800 dark:text-blue-300">
                          {predikat}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-300">
                          {predikat}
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
    </>
  );
}
