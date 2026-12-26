// /riasec — pengelolaan sesi tes, progres, profil individu, impor psikotes, pemetaan kode prodi (PRD 8.8).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Check } from "lucide-react";
import { Timestamp } from "firebase/firestore";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useDataV2 } from "@/lib/use-data-v2";
import { useDaftarProdi } from "@/lib/adapter-v1";
import {
  buatSesi,
  tutupSesi,
  dengarSesi,
  imporBatch,
  setKodeProdiBatch,
  type RiasecSesi,
  type RiasecHasilDoc,
  type PsikotesDoc,
} from "@/lib/riasec-firestore";
import { ringkasProfil, TIPE, type Skor, type Tipe } from "@/lib/riasec";
import { VERSI_INSTRUMEN_AKTIF } from "@/lib/riasec-items";
import { tebakKodeProdi } from "@/lib/prodi-riasec";
import { RadarRiasec } from "@/components/riasec/RadarRiasec";

export const Route = createFileRoute("/riasec/")({ component: HalamanRiasec });

function HalamanRiasec() {
  const { user, baris, hasil } = useDataV2();
  const [sesi, setSesi] = useState<RiasecSesi[]>([]);
  const [dipilih, setDipilih] = useState<string | null>(null);
  useEffect(() => dengarSesi(setSesi), []);
  if (!user || user.peran === "siswa") {
    return (
      <AppShell>
        <p className="p-6">Halaman ini untuk Guru BK dan Wali Kelas.</p>
      </AppShell>
    );
  }
  const isBK = user.peran === "admin_bk";
  const terlihat = isBK ? baris : baris.filter((b) => user.rombelBinaan?.includes(b.rombel));

  const perRombel = new Map<string, { total: number; sudah: number }>();
  for (const b of terlihat) {
    const p = perRombel.get(b.rombel) ?? { total: 0, sudah: 0 };
    p.total++; if (b.kodeRiasec) p.sudah++; perRombel.set(b.rombel, p);
  }
  const hasilDipilih = hasil.filter((h) => h.siswaId === dipilih);

  return (
    <AppShell>
    <div className="space-y-6">
      <PageHeader
        title="Profil Minat RIASEC"
        description="Tes minat kelas X, XI, dan XII serta hasil psikotes siswa."
        badge="Asesmen RIASEC"
        actions={
          isBK ? (
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <Button asChild variant="outline" size="sm">
                <Link to="/riasec/tes">Pratinjau tes siswa</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/riasec/riset">Buka laporan riset</Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      {isBK && <PanelSesi sesi={sesi} rombelSemua={[...new Set(baris.map((b) => b.rombel))].sort()} oleh={user.uid} />}

      <Panel compact title="Progres pengerjaan" description="Persentase siswa yang sudah memiliki profil minat RIASEC per rombel.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[...perRombel].sort().map(([r, p]) => {
            const pct = Math.round((p.sudah / Math.max(1, p.total)) * 100);
            return (
              <div key={r} className="rounded-xl border border-border/80 bg-muted/20 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{r}</p>
                  <span className="text-xs font-semibold text-primary tabular-nums">{pct}%</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {p.sudah} dari {p.total} siswa sudah punya profil
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <section className="grid gap-4 lg:grid-cols-[1fr_380px] lg:items-start">
        <div tabIndex={0} role="region" aria-label="Tabel profil minat RIASEC siswa" className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
          <table className="w-full text-sm">
            <thead className="bg-muted/80 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr>
              <th className="px-3.5 py-2.5">Nama</th><th className="px-3.5 py-2.5">Rombel</th><th className="px-3.5 py-2.5">Kode</th><th className="px-3.5 py-2.5">Kelengkapan</th><th className="px-3.5 py-2.5">Minat berubah</th>
            </tr></thead>
            <tbody>
              {terlihat.map((b) => (
                <tr key={b.siswaId} onClick={() => setDipilih(b.siswaId)} className={`cursor-pointer border-t border-border/70 hover:bg-muted/40 transition-colors ${dipilih === b.siswaId ? "bg-primary/5 font-medium" : ""}`}>
                  <td className="px-3.5 py-2.5">{b.nama}</td><td className="px-3.5 py-2.5 text-muted-foreground">{b.rombel}</td>
                  <td className="px-3.5 py-2.5 font-semibold">{b.kodeRiasec ?? "—"}{b.profilDatar && <span className="ml-1.5 text-xs font-normal text-amber-700 dark:text-amber-300">datar</span>}</td>
                  <td className="px-3.5 py-2.5">{b.kelengkapanTes}</td><td className="px-3.5 py-2.5">{b.hurufPertamaBerubah == null ? "—" : b.hurufPertamaBerubah ? "Ya" : "Tidak"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Panel compact title="Detail Profil Siswa">
          {dipilih && hasilDipilih.length ? <ProfilIndividu hasil={hasilDipilih} nama={terlihat.find((b) => b.siswaId === dipilih)?.nama ?? ""} />
            : <p className="text-sm text-muted-foreground leading-relaxed">Pilih salah satu siswa di tabel samping untuk melihat grafik radar dan riwayat profil minat RIASEC.</p>}
        </Panel>
      </section>

      {isBK && <PanelImpor siswa={baris.map((b) => ({ siswaId: b.siswaId, nisn: b.nisn }))} />}
      {isBK && <PanelKodeProdi />}
    </div>
    </AppShell>
  );
}

export function ProfilIndividu({ hasil, nama }: { hasil: RiasecHasilDoc[]; nama: string }) {
  const valid = hasil.filter((h) => !h.flagTesUlang);
  return (
    <div className="space-y-3">
      <h3 className="font-semibold">{nama}</h3>
      <RadarRiasec seri={valid.slice(-3).map((h) => ({ nama: `Kelas ${h.tingkat}`, skor: h.skor }))} tinggi={260} />
      <ul className="space-y-1 text-sm">
        {hasil.map((h) => (
          <li key={h.id}>Kelas {h.tingkat}: <b>{h.kode}</b> · diferensiasi {h.diferensiasi} · {h.sumber}
            {h.flagTesUlang && <span className="ml-1 text-destructive">perlu tes ulang</span>}</li>
        ))}
      </ul>
    </div>
  );
}

function PanelSesi({ sesi, rombelSemua, oleh }: { sesi: RiasecSesi[]; rombelSemua: string[]; oleh: string }) {
  const [tingkat, setTingkat] = useState<"X" | "XI" | "XII">("XII");
  const [rombel, setRombel] = useState<string[]>([]);
  const [hari, setHari] = useState(7);
  const [busy, setBusy] = useState(false);

  const rombelTersedia = useMemo(
    () => rombelSemua.filter((r) => r.startsWith(`${tingkat} `)),
    [rombelSemua, tingkat],
  );

  function toggleRombel(namaRombel: string) {
    setRombel((prev) =>
      prev.includes(namaRombel) ? prev.filter((item) => item !== namaRombel) : [...prev, namaRombel],
    );
  }

  async function buka() {
    setBusy(true);
    try {
      const now = new Date();
      await buatSesi({
        tingkat,
        rombel,
        versiInstrumen: VERSI_INSTRUMEN_AKTIF,
        dibuka: Timestamp.fromDate(now),
        ditutup: Timestamp.fromDate(new Date(now.getTime() + hari * 86_400_000)),
        dibuatOleh: oleh,
        aktif: true,
      });
    } finally {
      setBusy(false);
    }
  }

  const aktif = sesi.filter((s) => s.aktif);
  return (
    <Panel compact title="Sesi tes" description="Buka atau kelola jadwal aktif pengisian instrumen minat RIASEC berdasarkan tingkat dan rombel.">
      <div className="grid gap-4 lg:grid-cols-[120px_1fr_auto] lg:items-end">
        <label className="grid gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tingkat</span>
          <select
            value={tingkat}
            onChange={(e) => {
              setTingkat(e.target.value as "X" | "XI" | "XII");
              setRombel([]);
            }}
            className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-medium text-foreground shadow-2xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
          >
            <option value="X">Kelas X</option>
            <option value="XI">Kelas XI</option>
            <option value="XII">Kelas XII</option>
          </select>
        </label>

        <fieldset className="min-w-0">
          <legend className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Rombel sasaran {rombel.length > 0 ? `(${rombel.length} dipilih)` : "(kosong = semua rombel)"}
          </legend>
          <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-muted/20 p-1.5">
            <button
              type="button"
              onClick={() => setRombel([])}
              aria-pressed={rombel.length === 0}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                rombel.length === 0
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "border border-border bg-card text-foreground hover:bg-muted"
              }`}
            >
              {rombel.length === 0 && <Check className="size-3.5" aria-hidden="true" />}
              Semua Rombel
            </button>
            {rombelTersedia.length > 0 ? (
              rombelTersedia.map((r) => {
                const checked = rombel.includes(r);
                return (
                  <label
                    key={r}
                    className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors focus-within:ring-2 focus-within:ring-ring ${
                      checked
                        ? "border border-primary/40 bg-primary/15 text-primary font-semibold"
                        : "border border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRombel(r)}
                      className="sr-only"
                    />
                    {checked && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                    <span>{r}</span>
                  </label>
                );
              })
            ) : (
              <span className="px-2 text-xs text-muted-foreground">
                Semua rombel kelas {tingkat} aktif tercakup otomatis
              </span>
            )}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Lama dibuka (hari)
            </span>
            <input
              type="number"
              min={1}
              max={30}
              value={hari}
              onChange={(e) => setHari(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
              className="h-10 w-24 rounded-lg border border-input bg-card px-3 text-sm tabular-nums text-foreground shadow-2xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
            />
          </label>
          <Button type="button" onClick={buka} disabled={busy} className="h-10 px-4">
            {busy ? "Membuka..." : "Buka sesi"}
          </Button>
        </div>
      </div>

      {aktif.length > 0 && (
        <ul className="mt-4 space-y-2">
          {aktif.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 text-sm"
            >
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  <strong>Kelas {s.tingkat}</strong> {s.rombel.length ? `(${s.rombel.join(", ")})` : "(semua rombel)"} · tutup{" "}
                  <span className="tabular-nums">{s.ditutup.toDate().toLocaleDateString("id-ID")}</span>
                </span>
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => s.id && tutupSesi(s.id)}>
                Tutup sesi
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

type Peta = { nisn: string; skala: number; tingkat: "X" | "XI" | "XII"; lembaga: string } & Partial<Record<Tipe, string>>;

function PanelImpor({ siswa }: { siswa: { siswaId: string; nisn: string }[] }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [kolom, setKolom] = useState<string[]>([]);
  const [peta, setPeta] = useState<Peta>({ nisn: "", skala: 100, tingkat: "X", lembaga: "" });
  const [status, setStatus] = useState("");
  const idNisn = useMemo(() => new Map(siswa.map((s) => [s.nisn, s.siswaId])), [siswa]);

  async function baca(f: File) {
    const wb = XLSX.read(await f.arrayBuffer());
    const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    setRows(data); setKolom(Object.keys(data[0] ?? {})); setStatus("");
  }
  const lengkap = peta.nisn && TIPE.every((t) => peta[t]);
  const gagal = rows.filter((r) => !idNisn.has(String(r[peta.nisn]).trim()));

  async function simpan() {
    const items = rows.filter((r) => idNisn.has(String(r[peta.nisn]).trim())).map((r) => {
      const siswaId = idNisn.get(String(r[peta.nisn]).trim())!;
      const skor = Object.fromEntries(TIPE.map((t) => [t, Math.round((Number(r[peta[t]!]) / peta.skala) * 100)])) as Skor;
      const p = ringkasProfil(skor);
      const tambahan = Object.fromEntries(kolom.filter((k) => k !== peta.nisn && !TIPE.some((t) => peta[t] === k)).map((k) => [k, r[k] as string | number]));
      return {
        psikotes: [siswaId, { lembaga: peta.lembaga || "Tidak disebut", tanggal: Timestamp.now(), minat: skor, bakat: tambahan, kapasitasIntelektual: null }] as [string, PsikotesDoc],
        hasil: { siswaId, sesiId: null, tingkat: peta.tingkat, tanggal: Timestamp.now(), jawaban: {}, skorMentah: skor, skor, kode: p.kode,
          diferensiasi: p.diferensiasi, konsistensi: p.konsistensi, durasiDetik: 0, flagTesUlang: false, sumber: "impor" as const, versiInstrumen: `impor:${peta.lembaga}` },
      };
    });
    setStatus("Menyimpan…");
    await imporBatch(items);
    setStatus(`${items.length} baris tersimpan, ${gagal.length} baris ditolak karena NISN tidak dikenal.`);
  }

  return (
    <Panel compact title="Impor hasil psikotes / RIASEC lembaga" description="Unggah Excel/CSV dari lembaga psikologi. Kolom selain NISN dan skor RIASEC disimpan sebagai data psikotes umum (hanya terlihat Guru BK).">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="riasec-import-file" className="shrink-0 text-xs font-medium text-foreground">
          File Psikotes:
        </label>
        <input
          id="riasec-import-file"
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => e.target.files?.[0] && baca(e.target.files[0])}
          className="block h-10 w-full sm:w-auto sm:min-w-[230px] sm:max-w-xs cursor-pointer rounded-lg border border-input bg-background p-1 text-xs sm:text-sm text-muted-foreground transition-colors hover:border-border file:mr-3 file:h-full file:cursor-pointer file:rounded-md file:border-0 file:bg-muted file:px-3 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted/80"
        />
      </div>
      {kolom.length > 0 && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {(["nisn", ...TIPE] as const).map((k) => (
              <label key={k} className="space-y-1"><span className="block text-xs text-muted-foreground">Kolom {k === "nisn" ? "NISN" : k}</span>
                <select value={peta[k] ?? ""} onChange={(e) => setPeta({ ...peta, [k]: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm">
                  <option value="">—</option>{kolom.map((c) => <option key={c}>{c}</option>)}</select></label>
            ))}
            <label className="space-y-1"><span className="block text-xs text-muted-foreground">Skor maksimum di berkas</span>
              <input type="number" value={peta.skala} onChange={(e) => setPeta({ ...peta, skala: Number(e.target.value) || 100 })} className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm tabular-nums" /></label>
            <label className="space-y-1"><span className="block text-xs text-muted-foreground">Diambil saat kelas</span>
              <select value={peta.tingkat} onChange={(e) => setPeta({ ...peta, tingkat: e.target.value as "X" })} className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm">
                <option>X</option><option>XI</option><option>XII</option></select></label>
            <label className="space-y-1"><span className="block text-xs text-muted-foreground">Nama lembaga</span>
              <input value={peta.lembaga} onChange={(e) => setPeta({ ...peta, lembaga: e.target.value })} className="h-9 w-full rounded-lg border border-input bg-card px-2 text-sm" /></label>
          </div>
          <p className="text-sm">{rows.length} baris terbaca · {rows.length - gagal.length} cocok dengan NISN siswa · {gagal.length} akan ditolak</p>
          <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full text-xs"><thead><tr className="bg-muted/70">{kolom.map((c) => <th key={c} className="border-b px-2.5 py-2 text-left font-semibold">{c}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i} className="border-t border-border/60">{kolom.map((c) => <td key={c} className="px-2.5 py-1.5 tabular-nums">{String(r[c])}</td>)}</tr>)}</tbody></table></div>
          <Button type="button" size="sm" disabled={!lengkap} onClick={simpan}>Simpan hasil impor</Button>
          {status && <p className="text-sm">{status}</p>}
        </div>
      )}
    </Panel>
  );
}

function PanelKodeProdi() {
  const prodi = useDaftarProdi();
  const [status, setStatus] = useState("");
  const kosong = prodi.filter((p) => !p.kodeRiasec);
  async function isi() {
    const entries: { prodiId: string; kodeRiasec: string; sumber: "otomatis" }[] = [];
    for (const p of kosong) {
      const k = tebakKodeProdi(p.nama);
      if (k) entries.push({ prodiId: p.id, kodeRiasec: k, sumber: "otomatis" });
    }
    if (entries.length) {
      setStatus(`Menyimpan ${entries.length} kode prodi...`);
      await setKodeProdiBatch(entries);
    }
    setStatus(`${entries.length} prodi terisi otomatis; ${kosong.length - entries.length} prodi perlu diisi manual di Database PTN.`);
  }
  return (
    <Panel
      compact
      title="Kode RIASEC program studi"
      description={`${prodi.length - kosong.length} dari ${prodi.length} prodi sudah memiliki kode. Pengisian otomatis tidak menimpa kode yang sudah dikoreksi manual.`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={!kosong.length} onClick={isi}>
          Isi otomatis prodi yang belum berkode
        </Button>
        {status && <p className="text-sm text-muted-foreground">{status}</p>}
      </div>
    </Panel>
  );
}
