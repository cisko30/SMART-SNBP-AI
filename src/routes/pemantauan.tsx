// /pemantauan — Ruang Pemantauan & Filter Siswa (PRD 9).
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Timestamp } from "firebase/firestore";
import { AppShell } from "@/components/AppShell";
import { SEMESTERS, SISWA } from "@/lib/data";
import { useDataV2 } from "@/lib/use-data-v2";
import {
  terapkanFilter, keURL, dariURL, jumlahFilterAktif, ringkasan, RUANG_BAWAAN, tautanWA, TEMPLAT_WA,
  type FilterPemantauan, type BarisPemantauan,
} from "@/lib/pemantauan-filter";
import { TAHAP_SELEKSI, JALUR, LABEL_SUBKELOMPOK, bolehPindah, hitungEligible, type TahapSeleksi, type SubKelompok } from "@/lib/seleksi";
import { TIPE } from "@/lib/riasec";
import {
  ubahTahap, ubahJalur, tambahKonseling, simpanRuang, dengarRuang, simpanEligibleMassal, type RuangTersimpanDoc,
} from "@/lib/riasec-firestore";
import { MultiPilih } from "@/components/riasec/MultiPilih";

export const Route = createFileRoute("/pemantauan")({
  validateSearch: (s: Record<string, unknown>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, String(v)])) as Record<string, string>,
  component: HalamanPemantauan,
});

const SUB: SubKelompok[] = ["A", "B1", "B2", "B3", "C"];
const SUBTES = ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"] as const;

function HalamanPemantauan() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/pemantauan" });
  const { user, baris, seleksi, siswa, loading } = useDataV2();
  const filter = useMemo(() => dariURL(search), [search]);
  const setFilter = (f: FilterPemantauan) => navigate({ search: Object.fromEntries(keURL(f)), replace: true });
  const [tampilan, setTampilan] = useState<"tabel" | "kanban">("tabel");
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  const [ruang, setRuang] = useState<RuangTersimpanDoc[]>([]);
  useEffect(() => { if (!user) return; const u = dengarRuang(user.uid, setRuang); return () => u.forEach((x) => x()); }, [user?.uid]);

  if (!user || user.peran === "siswa") {
    return (
      <AppShell>
        <p className="p-6">Halaman ini untuk Guru BK dan Wali Kelas.</p>
      </AppShell>
    );
  }
  const isBK = user.peran === "admin_bk";
  const hasil = terapkanFilter(baris, filter, { peran: user.peran, rombelBinaan: user.rombelBinaan });
  const basis = isBK ? baris : baris.filter((b) => user.rombelBinaan?.includes(b.rombel));
  const opsi = (f: (b: BarisPemantauan) => string | null | undefined) => [...new Set(basis.map(f).filter(Boolean) as string[])].sort();
  const sum = ringkasan(hasil);
  const terpilih = hasil.filter((b) => pilih.has(b.siswaId));
  const upd = (p: Partial<FilterPemantauan>) => setFilter({ ...filter, ...p });

  return (
    <AppShell>
    <div className="flex flex-col gap-4 lg:flex-row">
      <aside className="w-full shrink-0 space-y-4 lg:w-72" aria-label="Filter siswa">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Filter {jumlahFilterAktif(filter) > 0 && <span className="text-sm text-muted-foreground">({jumlahFilterAktif(filter)} aktif)</span>}</h2>
          <button onClick={() => setFilter({})} className="text-xs underline">Hapus semua</button>
        </div>
        <input type="search" placeholder="Cari nama atau NISN" value={filter.q ?? ""} onChange={(e) => upd({ q: e.target.value || undefined })}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
        <Grup judul="Kelas & ruang" buka>
          <MultiPilih label="Angkatan" opsi={opsi((b) => b.angkatan)} nilai={filter.angkatan} onChange={(v) => upd({ angkatan: v })} />
          <MultiPilih label="Tingkat" opsi={["X", "XI", "XII"]} nilai={filter.tingkat} onChange={(v) => upd({ tingkat: v })} />
          <MultiPilih label="Rombel / ruang kelas" opsi={opsi((b) => b.rombel)} nilai={filter.rombel} onChange={(v) => upd({ rombel: v })} />
          <MultiPilih label="Jurusan" opsi={["IPA", "IPS"]} nilai={filter.jurusan} onChange={(v) => upd({ jurusan: v })} />
          {isBK && <MultiPilih label="Wali kelas" opsi={opsi((b) => b.waliKelas)} nilai={filter.waliKelas} onChange={(v) => upd({ waliKelas: v })} />}
          {opsi((b) => b.ruangTO).length > 0 && <MultiPilih label="Ruang Try Out" opsi={opsi((b) => b.ruangTO)} nilai={filter.ruangTO} onChange={(v) => upd({ ruangTO: v })} />}
        </Grup>
        <Grup judul="Status seleksi" buka>
          <MultiPilih label="Kelompok" opsi={SUB} nilai={filter.subKelompok} onChange={(v) => upd({ subKelompok: v })} labelOpsi={(o) => LABEL_SUBKELOMPOK[o]} />
          <MultiPilih label="Tahap" opsi={TAHAP_SELEKSI} nilai={filter.tahap} onChange={(v) => upd({ tahap: v })} />
          <MultiPilih label="Jalur direncanakan" opsi={JALUR} nilai={filter.jalur} onChange={(v) => upd({ jalur: v })} />
        </Grup>
        <Grup judul="Minat (RIASEC)">
          <MultiPilih label="Huruf pertama kode" opsi={TIPE} nilai={filter.huruf} onChange={(v) => upd({ huruf: v })} />
          <MultiPilih label="Kongruensi pilihan prodi" opsi={["Tinggi", "Sedang", "Rendah", "Belum ada"] as const} nilai={filter.kongruensi} onChange={(v) => upd({ kongruensi: v })} />
          <MultiPilih label="Diferensiasi" opsi={["Datar", "Terarah"] as const} nilai={filter.diferensiasi} onChange={(v) => upd({ diferensiasi: v })} />
          <MultiPilih label="Kelengkapan tes" opsi={["Lengkap", "Sebagian", "Belum", "Perlu tes ulang"] as const} nilai={filter.kelengkapanTes} onChange={(v) => upd({ kelengkapanTes: v })} />
          <MultiPilih label="Minat berubah sejak kelas X" opsi={["Ya", "Tidak"] as const} nilai={filter.minatBerubah} onChange={(v) => upd({ minatBerubah: v })} />
        </Grup>
        <Grup judul="Akademik">
          <Rentang label="Rata-rata rapor" min={filter.raporMin} max={filter.raporMax} onChange={(a, b) => upd({ raporMin: a, raporMax: b })} />
          <Rentang label="Peringkat paralel" min={filter.peringkatMin} max={filter.peringkatMax} onChange={(a, b) => upd({ peringkatMin: a, peringkatMax: b })} />
          <Rentang label="Rata-rata Try Out" min={filter.toMin} max={filter.toMax} onChange={(a, b) => upd({ toMin: a, toMax: b })} />
          <MultiPilih label="Subtes terlemah" opsi={SUBTES} nilai={filter.subtesTerlemah} onChange={(v) => upd({ subtesTerlemah: v })} />
          <MultiPilih label="Peluang SNBP Pilihan 1" opsi={["Tinggi", "Sedang", "Rendah"] as const} nilai={filter.peluang} onChange={(v) => upd({ peluang: v })} />
        </Grup>
        <Grup judul="Pendampingan">
          {isBK && <MultiPilih label="Status SP" opsi={["Tidak Ada", "SP 1", "SP 2", "SP 3"] as const} nilai={filter.sp} onChange={(v) => upd({ sp: v })} />}
          <MultiPilih label="Konseling" opsi={["Belum", "Terjadwal", "Selesai", "Perlu tindak lanjut"] as const} nilai={filter.konseling} onChange={(v) => upd({ konseling: v })} />
          <MultiPilih label="Tingkat risiko" opsi={["Rendah", "Sedang", "Tinggi"] as const} nilai={filter.risiko} onChange={(v) => upd({ risiko: v })} />
          <MultiPilih label="Pembiayaan" opsi={["KIP/PIP", "Minat KIP-K", "Tidak ada data"] as const} nilai={filter.pembiayaan} onChange={(v) => upd({ pembiayaan: v })} />
          <MultiPilih label="Jenis kelamin" opsi={["L", "P"] as const} nilai={filter.jk} onChange={(v) => upd({ jk: v })} />
        </Grup>
      </aside>

      <div className="min-w-0 flex-1 space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">Ruang Pemantauan</h1>
          <div className="flex gap-1 rounded-md border p-0.5 text-sm" role="tablist">
            {(["tabel", "kanban"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tampilan === t} onClick={() => setTampilan(t)}
                className={`rounded px-3 py-1 capitalize ${tampilan === t ? "bg-muted font-medium" : ""}`}>{t}</button>))}
          </div>
        </header>

        <div className="flex flex-wrap gap-2 text-sm">
          {RUANG_BAWAAN.map((r) => <button key={r.id} onClick={() => setFilter(r.filter)} className="rounded-full border px-3 py-1 hover:bg-muted">{r.nama}</button>)}
          {ruang.map((r) => <button key={r.id} onClick={() => setFilter(r.filter)} className="rounded-full border border-primary/40 px-3 py-1 hover:bg-muted">{r.nama}</button>)}
          <SimpanRuang filter={filter} uid={user.uid} bolehBagi={isBK} />
        </div>

        <section className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4" aria-label="Ringkasan hasil filter">
          <Stat label="Siswa" nilai={String(sum.total)} />
          <Stat label="Rata-rata rapor" nilai={sum.rataRapor ? sum.rataRapor.toFixed(1).replace(".", ",") : "—"} />
          <Stat label="Risiko tinggi" nilai={String(sum.risiko["Tinggi"] ?? 0)} />
          <Stat label="Kongruensi rendah" nilai={String(sum.kongruensi["Rendah"] ?? 0)} />
          <p className="col-span-full text-xs text-muted-foreground">
            Kode RIASEC: {Object.entries(sum.huruf).sort().map(([k, v]) => `${k} ${v}`).join(" · ")} — Kelompok: {Object.entries(sum.subKelompok).map(([k, v]) => `${k} ${v}`).join(" · ")}
          </p>
        </section>

        {isBK && <PanelEligible siswa={siswa} seleksi={seleksi} oleh={user.uid} />}

        <AksiMassal terpilih={terpilih} semua={hasil} isBK={isBK} oleh={user.uid} onSelesai={() => setPilih(new Set())} />

        {loading ? <p className="text-sm text-muted-foreground">Memuat data siswa…</p>
          : hasil.length === 0 ? <p className="rounded-lg border p-6 text-center text-sm">Tidak ada siswa yang cocok. Kurangi filter atau pilih ruang lain.</p>
          : tampilan === "tabel" ? <TabelSiswa rows={hasil} pilih={pilih} setPilih={setPilih} isBK={isBK} />
          : <Kanban rows={hasil} isBK={isBK} oleh={user.uid} />}
      </div>
    </div>
    </AppShell>
  );
}

function Grup({ judul, buka, children }: { judul: string; buka?: boolean; children: React.ReactNode }) {
  return <details open={buka} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{judul}</summary><div className="mt-3 space-y-3">{children}</div></details>;
}
function Rentang({ label, min, max, onChange }: { label: string; min?: number; max?: number; onChange: (a?: number, b?: number) => void }) {
  const n = (v: string) => (v === "" ? undefined : Number(v));
  return (
    <fieldset><legend className="text-xs font-medium text-muted-foreground">{label}</legend>
      <div className="mt-1 flex items-center gap-1">
        <input type="number" aria-label={`${label} minimum`} placeholder="min" value={min ?? ""} onChange={(e) => onChange(n(e.target.value), max)} className="w-full rounded-md border bg-background px-2 py-1 text-sm" />
        <span className="text-muted-foreground">–</span>
        <input type="number" aria-label={`${label} maksimum`} placeholder="maks" value={max ?? ""} onChange={(e) => onChange(min, n(e.target.value))} className="w-full rounded-md border bg-background px-2 py-1 text-sm" />
      </div></fieldset>
  );
}
function Stat({ label, nilai }: { label: string; nilai: string }) {
  return <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold">{nilai}</p></div>;
}
const WARNA_RISIKO = { Rendah: "bg-emerald-100 text-emerald-900", Sedang: "bg-amber-100 text-amber-900", Tinggi: "bg-red-100 text-red-900" } as const;

function TabelSiswa({ rows, pilih, setPilih, isBK }: { rows: BarisPemantauan[]; pilih: Set<string>; setPilih: (s: Set<string>) => void; isBK: boolean }) {
  const semua = rows.every((r) => pilih.has(r.siswaId));
  const toggle = (id: string) => { const s = new Set(pilih); s.has(id) ? s.delete(id) : s.add(id); setPilih(s); };
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs"><tr>
          <th className="p-2"><input type="checkbox" aria-label="Pilih semua" checked={semua} onChange={() => setPilih(semua ? new Set() : new Set(rows.map((r) => r.siswaId)))} /></th>
          <th className="p-2">Nama</th><th className="p-2">Rombel</th><th className="p-2">Kelompok</th><th className="p-2">Tahap</th>
          <th className="p-2">RIASEC</th><th className="p-2">Kongruensi</th><th className="p-2">Rapor</th><th className="p-2">TO</th>
          <th className="p-2">Konseling</th><th className="p-2">Risiko</th>{isBK && <th className="p-2">SP</th>}<th className="p-2">WA</th>
        </tr></thead>
        <tbody>{rows.map((r) => {
          const wa = tautanWA(r.waOrtu, TEMPLAT_WA.undanganKonseling(r.nama, "(isi tanggal)"));
          return (
            <tr key={r.siswaId} className="border-t align-top">
              <td className="p-2"><input type="checkbox" aria-label={`Pilih ${r.nama}`} checked={pilih.has(r.siswaId)} onChange={() => toggle(r.siswaId)} /></td>
              <td className="p-2 font-medium">{r.nama}</td><td className="p-2">{r.rombel}</td>
              <td className="p-2" title={LABEL_SUBKELOMPOK[r.subKelompok]}>{r.subKelompok}</td><td className="p-2">{r.tahap}</td>
              <td className="p-2 font-semibold">{r.kodeRiasec ?? "—"}</td><td className="p-2">{r.kongruensi ?? "—"}</td>
              <td className="p-2">{r.rataRapor?.toFixed(1) ?? "—"}</td><td className="p-2">{r.rataTO ?? "—"}{r.subtesTerlemah && <span className="block text-xs text-muted-foreground">lemah: {r.subtesTerlemah}</span>}</td>
              <td className="p-2">{r.statusKonseling}</td>
              <td className="p-2"><span title={r.risiko.alasan.join("\n")} className={`rounded px-1.5 py-0.5 text-xs ${WARNA_RISIKO[r.risiko.tingkat]}`}>{r.risiko.tingkat} ({r.risiko.skor})</span></td>
              {isBK && <td className="p-2">{r.statusSP}</td>}
              <td className="p-2">{wa ? <a href={wa} target="_blank" rel="noreferrer" className="text-xs underline">Ortu</a> : "—"}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

function Kanban({ rows, isBK, oleh }: { rows: BarisPemantauan[]; isBK: boolean; oleh: string }) {
  const [seret, setSeret] = useState<BarisPemantauan | null>(null);
  const [pesan, setPesan] = useState("");
  const kolom = TAHAP_SELEKSI.filter((t) => rows.some((r) => r.tahap === t) || (seret && bolehPindah(seret.tahap, t)));
  async function jatuh(ke: TahapSeleksi) {
    if (!seret || !isBK) return;
    if (!bolehPindah(seret.tahap, ke)) { setPesan(`${seret.nama} tidak dapat dipindah dari “${seret.tahap}” ke “${ke}”.`); return; }
    await ubahTahap(seret.siswaId, ke, oleh); setPesan(`${seret.nama} dipindah ke “${ke}”.`); setSeret(null);
  }
  return (
    <div className="space-y-2">
      {pesan && <p className="text-sm" role="status">{pesan}</p>}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {kolom.map((t) => (
          <div key={t} onDragOver={(e) => isBK && e.preventDefault()} onDrop={() => jatuh(t)}
            className={`w-56 shrink-0 rounded-lg border p-2 ${seret && bolehPindah(seret.tahap, t) ? "border-primary bg-primary/5" : "bg-muted/30"}`}>
            <p className="mb-2 text-xs font-medium">{t} <span className="text-muted-foreground">({rows.filter((r) => r.tahap === t).length})</span></p>
            <div className="space-y-1.5">{rows.filter((r) => r.tahap === t).map((r) => (
              <div key={r.siswaId} draggable={isBK} onDragStart={() => setSeret(r)} onDragEnd={() => setSeret(null)}
                className="rounded-md border bg-background p-2 text-xs">
                <p className="font-medium">{r.nama}</p>
                <p className="text-muted-foreground">{r.rombel} · {r.kodeRiasec ?? "belum tes"} · risiko {r.risiko.tingkat.toLowerCase()}</p>
              </div>))}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AksiMassal({ terpilih, semua, isBK, oleh, onSelesai }: { terpilih: BarisPemantauan[]; semua: BarisPemantauan[]; isBK: boolean; oleh: string; onSelesai: () => void }) {
  const [mode, setMode] = useState<"" | "konseling" | "catatan" | "tahap" | "jalur">("");
  const [tanggal, setTanggal] = useState(""); const [topik, setTopik] = useState(""); const [catatan, setCatatan] = useState("");
  const [rahasia, setRahasia] = useState(false); const [tahap, setTahap] = useState<TahapSeleksi>("Persiapan SNBT");
  const [jalur, setJalur] = useState<string[]>([]); const [info, setInfo] = useState("");
  const target = terpilih.length ? terpilih : [];

  function ekspor(rows: BarisPemantauan[]) {
    const data = rows.map((r) => ({
      Nama: r.nama, NISN: r.nisn, Rombel: r.rombel, Jurusan: r.jurusan, Kelompok: LABEL_SUBKELOMPOK[r.subKelompok], Tahap: r.tahap,
      Jalur: r.jalurRencana.join(", "), RIASEC: r.kodeRiasec ?? "", Kongruensi: r.kongruensi ?? "", Rapor: r.rataRapor ?? "", TO: r.rataTO ?? "",
      Konseling: r.statusKonseling, Risiko: `${r.risiko.tingkat} (${r.risiko.skor})`, AlasanRisiko: r.risiko.alasan.join("; "),
      ...(isBK ? { SP: r.statusSP } : {}),
    }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), "pemantauan");
    XLSX.writeFile(wb, `pemantauan-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
  async function jalankan() {
    setInfo("");
    if (mode === "konseling" || mode === "catatan") {
      const tgl = mode === "konseling" ? new Date(tanggal) : new Date();
      if (mode === "konseling" && Number.isNaN(tgl.getTime())) { setInfo("Isi tanggal konseling terlebih dahulu."); return; }
      await Promise.all(target.map((r) => tambahKonseling({
        siswaId: r.siswaId, tanggal: Timestamp.fromDate(tgl), jenis: target.length > 1 ? "kelompok" : "individu",
        topik: topik || (mode === "catatan" ? "Catatan pemantauan" : "Konseling"), catatan,
        kerahasiaan: isBK && rahasia ? "rahasia" : "umum", status: mode === "konseling" ? "Terjadwal" : "Selesai", oleh,
      })));
    } else if (mode === "tahap") {
      const gagal = target.filter((r) => !bolehPindah(r.tahap, tahap));
      await Promise.all(target.filter((r) => bolehPindah(r.tahap, tahap)).map((r) => ubahTahap(r.siswaId, tahap, oleh)));
      if (gagal.length) { setInfo(`${gagal.length} siswa dilewati karena tahapnya tidak dapat langsung dipindah ke “${tahap}”.`); }
    } else if (mode === "jalur") {
      await Promise.all(target.map((r) => ubahJalur(r.siswaId, jalur as never)));
    }
    setInfo((i) => i || `Tersimpan untuk ${target.length} siswa.`); setMode(""); onSelesai();
  }

  return (
    <section className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
      <span className="text-muted-foreground">{terpilih.length ? `${terpilih.length} siswa dipilih` : "Pilih siswa di tabel untuk aksi massal"}</span>
      <button disabled={!terpilih.length} onClick={() => setMode("konseling")} className="rounded-md border px-2 py-1 disabled:opacity-40">Jadwalkan konseling</button>
      <button disabled={!terpilih.length} onClick={() => setMode("catatan")} className="rounded-md border px-2 py-1 disabled:opacity-40">Tambah catatan</button>
      {isBK && <button disabled={!terpilih.length} onClick={() => setMode("tahap")} className="rounded-md border px-2 py-1 disabled:opacity-40">Ubah tahap</button>}
      {isBK && <button disabled={!terpilih.length} onClick={() => setMode("jalur")} className="rounded-md border px-2 py-1 disabled:opacity-40">Atur jalur rencana</button>}
      <button onClick={() => ekspor(terpilih.length ? terpilih : semua)} className="rounded-md border px-2 py-1">Ekspor {terpilih.length ? "terpilih" : "hasil filter"} (.xlsx)</button>
      {mode && (
        <div className="flex w-full flex-wrap items-end gap-2 border-t pt-3">
          {mode === "konseling" && <input type="datetime-local" aria-label="Tanggal konseling" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="rounded-md border bg-background px-2 py-1" />}
          {(mode === "konseling" || mode === "catatan") && <>
            <input placeholder="Topik" value={topik} onChange={(e) => setTopik(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
            <input placeholder="Catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} className="min-w-60 flex-1 rounded-md border bg-background px-2 py-1" />
            {isBK && <label className="flex items-center gap-1"><input type="checkbox" checked={rahasia} onChange={(e) => setRahasia(e.target.checked)} />Rahasia (hanya BK)</label>}
          </>}
          {mode === "tahap" && <select value={tahap} onChange={(e) => setTahap(e.target.value as TahapSeleksi)} className="rounded-md border bg-background px-2 py-1">
            {TAHAP_SELEKSI.map((t) => <option key={t}>{t}</option>)}</select>}
          {mode === "jalur" && <MultiPilih label="Jalur" opsi={JALUR} nilai={jalur as never} onChange={(v) => setJalur(v)} />}
          <button onClick={jalankan} className="rounded-md bg-primary px-3 py-1 text-primary-foreground">Simpan</button>
          <button onClick={() => setMode("")} className="px-2 py-1 underline">Batal</button>
        </div>
      )}
      {info && <p className="w-full text-sm" role="status">{info}</p>}
    </section>
  );
}

function SimpanRuang({ filter, uid, bolehBagi }: { filter: FilterPemantauan; uid: string; bolehBagi: boolean }) {
  const [buka, setBuka] = useState(false); const [nama, setNama] = useState(""); const [bagi, setBagi] = useState("");
  if (!buka) return <button disabled={!jumlahFilterAktif(filter)} onClick={() => setBuka(true)} className="rounded-full border border-dashed px-3 py-1 disabled:opacity-40">Simpan filter ini</button>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <input autoFocus placeholder="Nama ruang" value={nama} onChange={(e) => setNama(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
      {bolehBagi && <input placeholder="Bagikan ke UID walas (pisahkan koma)" value={bagi} onChange={(e) => setBagi(e.target.value)} className="rounded-md border bg-background px-2 py-1" />}
      <button disabled={!nama} onClick={async () => { await simpanRuang({ nama, filter, pemilik: uid, dibagikanKe: bagi.split(",").map((s) => s.trim()).filter(Boolean) }); setBuka(false); setNama(""); }}
        className="rounded-md bg-primary px-2 py-1 text-primary-foreground disabled:opacity-40">Simpan</button>
    </span>
  );
}

function PanelEligible({ siswa, seleksi, oleh }: { siswa: ReturnType<typeof useDataV2>["siswa"]; seleksi: ReturnType<typeof useDataV2>["seleksi"]; oleh: string }) {
  const [buka, setBuka] = useState(false); const [persen, setPersen] = useState(40); const [mode, setMode] = useState<"sekolah" | "perJurusan">("sekolah");
  const [info, setInfo] = useState("");
  const kelasXII = siswa.filter((s) => s.tingkat === "XII");
  const siswaObjMap = useMemo(() => new Map(SISWA.map((x) => [x.id, x])), []);
  const usulan = useMemo(
    () =>
      hitungEligible(
        kelasXII.map((s) => {
          const obj = siswaObjMap.get(s.siswaId);
          const biodataOk = Boolean(
            obj && obj.nisn.trim() && obj.nama.trim() && obj.kelas.trim(),
          );
          const semOk = Boolean(
            obj && SEMESTERS.every((sem) => Object.keys(obj.nilai[sem] ?? {}).length > 0),
          );
          return {
            siswaId: s.siswaId,
            jurusan: s.jurusan,
            rataRapor: s.rataRapor,
            statusSP: s.statusSP,
            aktif: obj?.aktif ?? true,
            dataLengkap: s.rataRapor != null && biodataOk && semOk,
          };
        }),
        { persen, mode, ditetapkan: true },
      ),
    [kelasXII, siswaObjMap, persen, mode],
  );
  const hitung = (k: SubKelompok) => usulan.filter((u) => u.subKelompok === k).length;
  if (!buka) return <button onClick={() => setBuka(true)} className="self-start rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Hitung status Eligible</button>;
  return (
    <section className="space-y-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label>Kuota (%) <input type="number" value={persen} onChange={(e) => setPersen(Number(e.target.value))} className="ml-1 w-16 rounded-md border bg-background px-2 py-1" /></label>
        <label>Mode <select value={mode} onChange={(e) => setMode(e.target.value as "sekolah")} className="ml-1 rounded-md border bg-background px-2 py-1">
          <option value="sekolah">Satu sekolah</option><option value="perJurusan">Per jurusan (proporsional)</option></select></label>
      </div>
      <p>Usulan: A {hitung("A")} · B1 {hitung("B1")} · B2 {hitung("B2")} · B3 {hitung("B3")}. Siswa yang sudah dikoreksi manual tidak akan ditimpa.</p>
      <div className="flex gap-2">
        <button onClick={async () => { await simpanEligibleMassal(usulan, oleh, seleksi); setInfo("Status Eligible tersimpan."); setBuka(false); }}
          className="rounded-md bg-primary px-3 py-1 text-primary-foreground">Simpan status</button>
        <button onClick={() => setBuka(false)} className="underline">Batal</button>
      </div>
      {info && <p role="status">{info}</p>}
    </section>
  );
}
