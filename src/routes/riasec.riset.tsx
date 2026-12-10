// /riasec/riset — Riset RIASEC: Eligible vs Tidak Eligible (PRD 8.5). Khusus Guru BK.
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { AppShell } from "@/components/AppShell";
import { useDataV2 } from "@/lib/use-data-v2";
import { TIPE, NAMA_TIPE, type Skor, type Tipe } from "@/lib/riasec";
import { mannWhitney, kruskalWallis, chiSquare, spearman, spearmanUji, median, rata, tafsir, sensor, type HasilUji } from "@/lib/riset-stats";
import { RadarRiasec } from "@/components/riasec/RadarRiasec";
import type { RiasecHasilDoc } from "@/lib/riasec-firestore";

export const Route = createFileRoute("/riasec/riset")({ component: HalamanRiset });

const LOLOS = ["Lolos SNBP", "Lolos SNBT"];
const VAR_AKADEMIK = ["Matematika", "Bahasa Indonesia", "Bahasa Inggris", "Fisika", "Biologi", "Ekonomi", "Sosiologi", "Seni Budaya"];
const SUBTES = ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"] as const;

function HalamanRiset() {
  const { user, baris, hasil, siswa, persetujuan } = useDataV2();
  const angkatanSemua = [...new Set(baris.map((b) => b.angkatan))].sort();
  const [angkatan, setAngkatan] = useState<string[]>([]);
  const [hanyaSetuju, setHanyaSetuju] = useState(true);

  const data = useMemo(() => {
    const sel = angkatan.length ? angkatan : angkatanSemua;
    const hasilPer = new Map<string, RiasecHasilDoc[]>();
    for (const h of hasil) if (!h.flagTesUlang) hasilPer.set(h.siswaId, [...(hasilPer.get(h.siswaId) ?? []), h]);
    const sumber = new Map(siswa.map((s) => [s.siswaId, s]));
    return baris
      .filter((b) => b.tingkat === "XII" && sel.includes(b.angkatan) && b.subKelompok !== "C" && b.kodeRiasec)
      .filter((b) => !hanyaSetuju || (persetujuan.get(b.siswaId)?.ortuSetuju && persetujuan.get(b.siswaId)?.cakupan.includes("riset")))
      .map((b) => {
        const hs = (hasilPer.get(b.siswaId) ?? []).sort((x, y) => x.tanggal.toMillis() - y.tanggal.toMillis());
        const s = sumber.get(b.siswaId);
        const to = s?.skorTO.at(-1);
        return { b, skor: hs.at(-1)!.skor as Skor, hs, kelompok: b.subKelompok === "A" ? "A" : "B",
          akademik: { ...(s?.nilaiMapel ?? {}), ...(to ? Object.fromEntries(SUBTES.map((k) => [k, to[k]])) : {}) } as Record<string, number> };
      })
      .filter((d) => d.skor);
  }, [baris, hasil, siswa, persetujuan, angkatan, hanyaSetuju, angkatanSemua.join()]);

  if (user?.peran !== "admin_bk") {
    return (
      <AppShell>
        <p className="p-6">Laporan riset hanya dapat dibuka Guru BK.</p>
      </AppShell>
    );
  }

  const A = data.filter((d) => d.kelompok === "A"), B = data.filter((d) => d.kelompok === "B");
  const rataSkor = (g: typeof data) => Object.fromEntries(TIPE.map((t) => [t, rata(g.map((d) => d.skor[t])) || 0])) as Skor;
  const sub = (k: string) => data.filter((d) => d.b.subKelompok === k);

  // RQ1
  const uji1 = TIPE.map((t) => ({ t, mw: mannWhitney(A.map((d) => d.skor[t]), B.map((d) => d.skor[t])),
    kw: kruskalWallis(["A", "B1", "B2", "B3"].map((k) => sub(k).map((d) => d.skor[t]))) }));
  const tabelHuruf = TIPE.map((t) => [A.filter((d) => d.b.kodeRiasec![0] === t).length, B.filter((d) => d.b.kodeRiasec![0] === t).length]);
  const chiHuruf = chiSquare(tabelHuruf);
  // RQ2
  const KAT = ["Tinggi", "Sedang", "Rendah"] as const;
  const tabelKong = KAT.map((k) => [A.filter((d) => d.b.kongruensi === k).length, B.filter((d) => d.b.kongruensi === k).length]);
  const chiKong = chiSquare(tabelKong);
  // RQ3
  const stab = data.map((d) => {
    const x = d.hs.find((h) => h.tingkat === "X"), xi = d.hs.find((h) => h.tingkat === "XI");
    return x && xi ? { k: d.kelompok, rho: spearman(TIPE.map((t) => x.skor[t]), TIPE.map((t) => xi.skor[t])), berubah: x.kode[0] !== xi.kode[0] } : null;
  }).filter((v): v is { k: string; rho: number; berubah: boolean } => !!v && Number.isFinite(v.rho));
  const stabA = stab.filter((s) => s.k === "A"), stabB = stab.filter((s) => s.k === "B");
  const mwStab = mannWhitney(stabA.map((s) => s.rho), stabB.map((s) => s.rho));
  // RQ5
  const tabelDatar = [[A.filter((d) => d.b.profilDatar).length, B.filter((d) => d.b.profilDatar).length],
    [A.filter((d) => !d.b.profilDatar).length, B.filter((d) => !d.b.profilDatar).length]];
  const chiDatar = chiSquare(tabelDatar);
  // RQ4
  const varTersedia = [...VAR_AKADEMIK, ...SUBTES].filter((v) => data.filter((d) => Number.isFinite(d.akademik[v])).length >= 10);
  // RQ6
  const final = data.filter((d) => d.b.tahap === "Status Akhir" || LOLOS.includes(d.b.tahap) || d.b.tahap.startsWith("Tidak Lolos"));
  const tabelHasil = KAT.map((k) => [final.filter((d) => d.b.kongruensi === k && LOLOS.includes(d.b.tahap)).length,
    final.filter((d) => d.b.kongruensi === k && !LOLOS.includes(d.b.tahap)).length]);

  function ekspor() {
    const rows = data.map((d, i) => ({
      kodeAnonim: `S${String(i + 1).padStart(3, "0")}`, kelompok: d.b.subKelompok, jurusan: d.b.jurusan, jk: d.b.jenisKelamin,
      ...Object.fromEntries(TIPE.map((t) => [`skor_${t}`, d.skor[t]])), kode: d.b.kodeRiasec, profilDatar: d.b.profilDatar,
      kongruensi: d.b.kongruensi, rataRapor: d.b.rataRapor, rataTO: d.b.rataTO, tahap: d.b.tahap,
      kodeX: d.hs.find((h) => h.tingkat === "X")?.kode ?? "", kodeXI: d.hs.find((h) => h.tingkat === "XI")?.kode ?? "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "data_anonim");
    XLSX.writeFile(wb, `riset-riasec-${(angkatan.length ? angkatan : angkatanSemua).join("_")}.xlsx`);
  }

  return (
    <AppShell>
    <div className="mx-auto max-w-6xl space-y-8 print:p-0">
      <header className="space-y-3">
        <h1 className="text-2xl font-semibold">Riset Minat RIASEC: Eligible vs Tidak Eligible</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm print:hidden">
          <span className="text-muted-foreground">Angkatan:</span>
          {angkatanSemua.map((a) => (
            <label key={a} className="flex items-center gap-1"><input type="checkbox" checked={angkatan.includes(a)}
              onChange={(e) => setAngkatan(e.target.checked ? [...angkatan, a] : angkatan.filter((x) => x !== a))} />{a}</label>
          ))}
          <label className="flex items-center gap-1"><input type="checkbox" checked={hanyaSetuju} onChange={(e) => setHanyaSetuju(e.target.checked)} />Hanya siswa dengan persetujuan riset</label>
          <button onClick={ekspor} className="rounded-md border px-3 py-1.5 hover:bg-muted">Ekspor data anonim (.xlsx)</button>
          <button onClick={() => window.print()} className="rounded-md border px-3 py-1.5 hover:bg-muted">Cetak laporan</button>
        </div>
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Jumlah sampel kecil ({data.length} siswa; A = {sensor(A.length)}, B = {sensor(B.length)}), sehingga hasil bersifat eksploratif. Status Eligible ditentukan nilai dan kedisiplinan, jadi perbedaan minat menunjukkan hubungan, bukan sebab-akibat. Sel berisi kurang dari 5 siswa ditampilkan sebagai “&lt;5”.
        </p>
      </header>

      <Bagian judul="RQ1 · Sebaran minat Kelompok A dan B">
        <RadarRiasec seri={[{ nama: `A – Eligible`, skor: rataSkor(A) }, { nama: `B – Tidak Eligible`, skor: rataSkor(B) }]} />
        <Tabel kepala={["Tipe", "Median A", "Median B", "Mann-Whitney A vs B", "Kruskal-Wallis A/B1/B2/B3"]}
          baris={uji1.map(({ t, mw, kw }) => [`${t} · ${NAMA_TIPE[t].nama}`, fmt(median(A.map((d) => d.skor[t]))), fmt(median(B.map((d) => d.skor[t]))), ringkasUji(mw), ringkasUji(kw)])} />
        <Tabel kepala={["Huruf pertama", "A", "B"]} baris={TIPE.map((t, i) => [`${t} · ${NAMA_TIPE[t].nama}`, sensor(tabelHuruf[i][0]), sensor(tabelHuruf[i][1])])} />
        <Tafsir h={chiHuruf} />
      </Bagian>

      <Bagian judul="RQ2 · Kesesuaian minat dengan prodi Pilihan 1">
        <Tabel kepala={["Kongruensi", "A", "B"]} baris={KAT.map((k, i) => [k, sensor(tabelKong[i][0]), sensor(tabelKong[i][1])])} />
        <Tafsir h={chiKong} />
      </Bagian>

      <Bagian judul="RQ3 · Stabilitas minat kelas X ke XI">
        <Tabel kepala={["Kelompok", "Siswa dengan data X & XI", "Median ρ", "Huruf pertama berubah"]} baris={[
          ["A", sensor(stabA.length), fmt(median(stabA.map((s) => s.rho)), 2), pct(stabA.filter((s) => s.berubah).length, stabA.length)],
          ["B", sensor(stabB.length), fmt(median(stabB.map((s) => s.rho)), 2), pct(stabB.filter((s) => s.berubah).length, stabB.length)],
        ]} />
        <Tafsir h={mwStab} />
      </Bagian>

      <Bagian judul="RQ4 · Hubungan minat dengan nilai dan Try Out (Spearman ρ)">
        {varTersedia.length === 0 ? <p className="text-sm text-muted-foreground">Data nilai per mapel atau Try Out belum cukup (minimal 10 siswa per variabel).</p> : (
          <div className="overflow-x-auto"><table className="text-xs">
            <thead><tr><th className="p-1" />{varTersedia.map((v) => <th key={v} className="p-1 font-medium">{v}</th>)}</tr></thead>
            <tbody>{TIPE.map((t) => (
              <tr key={t}><th className="p-1 text-left">{t}</th>{varTersedia.map((v) => {
                const pas = data.filter((d) => Number.isFinite(d.akademik[v]));
                const { rho, p } = spearmanUji(pas.map((d) => d.skor[t]), pas.map((d) => d.akademik[v]));
                const a = Math.min(1, Math.abs(rho || 0));
                return <td key={v} title={`p = ${fmt(p, 3)}`} className="p-1 text-center"
                  style={{ background: rho > 0 ? `rgba(37,99,235,${a})` : `rgba(220,38,38,${a})`, color: a > 0.5 ? "white" : undefined }}>
                  {fmt(rho, 2)}{p < 0.05 ? "*" : ""}</td>;
              })}</tr>
            ))}</tbody></table>
            <p className="mt-1 text-xs text-muted-foreground">Biru = hubungan searah, merah = berlawanan. Tanda * = p &lt; 0,05.</p></div>
        )}
      </Bagian>

      <Bagian judul="RQ5 · Proporsi profil minat datar">
        <Tabel kepala={["", "A", "B"]} baris={[["Profil datar", pct(tabelDatar[0][0], A.length), pct(tabelDatar[0][1], B.length)],
          ["Terarah", pct(tabelDatar[1][0], A.length), pct(tabelDatar[1][1], B.length)]]} />
        <Tafsir h={chiDatar} />
      </Bagian>

      <Bagian judul="RQ6 · Kongruensi dan hasil akhir seleksi">
        {final.length < 10 ? <p className="text-sm text-muted-foreground">Hasil akhir baru tercatat untuk {sensor(final.length)} siswa. Bagian ini terisi setelah pengumuman SNBP/SNBT.</p> : (
          <><Tabel kepala={["Kongruensi", "Diterima", "Belum diterima"]} baris={KAT.map((k, i) => [k, sensor(tabelHasil[i][0]), sensor(tabelHasil[i][1])])} />
            <Tafsir h={chiSquare(tabelHasil)} /></>
        )}
      </Bagian>
    </div>
    </AppShell>
  );
}

const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace(".", ",") : "—");
const pct = (n: number, N: number) => (N === 0 ? "—" : N < 5 ? "<5 siswa" : `${Math.round((n / N) * 100)}%`);
const ringkasUji = (h: HasilUji) => (Number.isFinite(h.p) ? `p = ${fmt(h.p, 3)}, ${h.namaEfek} = ${fmt(h.efek, 2)}` : "—");

function Bagian({ judul, children }: { judul: string; children: React.ReactNode }) {
  return <section className="space-y-3 break-inside-avoid"><h2 className="text-lg font-semibold">{judul}</h2>{children}</section>;
}
function Tabel({ kepala, baris }: { kepala: string[]; baris: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead className="bg-muted/50 text-left text-xs"><tr>{kepala.map((k) => <th key={k} className="p-2">{k}</th>)}</tr></thead>
      <tbody>{baris.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className="p-2">{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
function Tafsir({ h }: { h: HasilUji & { metode?: string } }) {
  return <p className="text-sm"><span className="text-muted-foreground">{h.metode === "fisher" ? "Fisher exact" : h.metode ? "Chi-square" : "Mann-Whitney"}: </span>{tafsir(h)}{h.catatan && h.p === h.p ? ` ${h.catatan}.` : ""}</p>;
}
