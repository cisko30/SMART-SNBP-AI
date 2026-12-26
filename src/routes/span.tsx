import { createFileRoute } from "@tanstack/react-router";
import { Fragment } from "react";
import { Download, FileSpreadsheet, Landmark } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { SEMESTERS, getSiswaVersion, subscribeSiswa, type Jurusan } from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getTKAVersion, loadTKA, subscribeTKA, tkaMapelOf } from "@/lib/tka";
import { barisTKA, unduhCSVTKA } from "@/lib/pendaftaran";
import { PemetaanPanel } from "@/components/PemetaanPanel";
import { getPemetaanVersion, loadPemetaan, subscribePemetaan } from "@/lib/pemetaan";
import {
  MAPEL_SPAN,
  mapelSPANAktif,
  SEM_LABEL_SPAN,
  barisSPAN,
  cekKelengkapanSPAN,
  KODE_JURUSAN_SPAN,
  NAMA_JURUSAN_SPAN,
  unduhPDSSSPAN,
} from "@/lib/span";

export const Route = createFileRoute("/span")({
  head: () => ({
    meta: [
      { title: "Pendaftaran SPAN-PTKIN — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Buat berkas PDSS SPAN-PTKIN 2026 (Olah Nilai) otomatis dari nilai rapor semester 1-5 dengan 7 mata pelajaran wajib, lengkap dengan sheet KKTP.",
      },
      { property: "og:title", content: "Pendaftaran SPAN-PTKIN — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Unduh file Olah Nilai PDSS SPAN 2026 siap unggah ke portal SPAN-PTKIN.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SPANPage,
});

function SPANPage() {
  const [, setV] = useState(0);
  const [jurusan, setJurusan] = useState<Jurusan>("IPA");

  useEffect(() => {
    loadTKA();
    loadPemetaan();
    const bump = () =>
      setV(getNilaiVersion() + getTKAVersion() + getPemetaanVersion() + getSiswaVersion());
    const a = subscribeNilai(bump);
    const b = subscribeTKA(bump);
    const c = subscribePemetaan(bump);
    const d = subscribeSiswa(bump);
    return () => {
      a();
      b();
      c();
      d();
    };
  }, []);

  const rows = barisSPAN();
  const mapelAktif = mapelSPANAktif();
  const lengkap = cekKelengkapanSPAN();
  const tkaMapel = tkaMapelOf(jurusan);
  const tkaRows = barisTKA(jurusan);

  return (
    <AppShell>
      <PageHeader
        title="Pendaftaran SPAN-PTKIN"
        description="Ekspor berkas PDSS dan nilai rapor jalur SPAN-PTKIN."
        badge="SPAN-PTKIN"
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Siswa peserta" value={lengkap.totalSiswa} icon={<Landmark className="size-4" />} />
        <StatCard label="Mapel PDSS" value={lengkap.mapel} hint="diceklis dari 7 mapel" tone="info" />
        <StatCard label="Kolom nilai / siswa" value={lengkap.selPerSiswa} hint="mapel diceklis × 5 semester" />
        <StatCard
          label="Nilai rapor kosong"
          value={lengkap.kosong}
          hint="diisi 0 pada berkas"
          tone={lengkap.kosong ? "warning" : "success"}
        />
      </div>

      <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs space-y-1.5 leading-relaxed">
        <p className="font-bold text-foreground">
          Ketentuan Terbaru SPAN-PTKIN, UM-PTKIN, &amp; KIP-Kuliah Kemenag
        </p>
        <p className="text-muted-foreground">
          <b>1. Pemilihan Kampus &amp; Prodi SPAN-PTKIN:</b> Pendaftar memilih <b>maksimal 3 PTKIN</b> dengan{" "}
          <b>minimal 1 program studi</b> di setiap PTKIN sesuai prioritas (gratis biaya pendaftaran, tanpa ujian tulis).
          <br />
          <b>2. Lintas Jalur SNBP &amp; KIP-K Kemenag:</b> Pendaftaran awal SPAN-PTKIN terpisah dari SNBP, namun jika lolos
          keduanya <b>wajib memilih satu</b> sebelum daftar ulang agar status PDDikti &amp; indeks sekolah tetap aman.
          Bantuan KIP-Kuliah UIN/IAIN/STAIN didaftarkan terpisah lewat{" "}
          <a
            href="https://kip-kuliah.kemenag.go.id"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-primary hover:underline"
          >
            kip-kuliah.kemenag.go.id ↗
          </a>
          .
        </p>
      </div>

      <PemetaanPanel
        className="mt-5"
        jalur="SPAN"
        jurusan="IPA"
        mapelOptions={MAPEL_SPAN.map((m) => ({ kunci: m.kode, label: m.nama, hint: `(${m.kode})` }))}
        onChange={() => setV((n) => n + 1)}
      />

      <Panel
        className="mt-5"
        title="Olah Nilai PDSS SPAN 2026"
        description={`Kode jurusan ${KODE_JURUSAN_SPAN} · ${NAMA_JURUSAN_SPAN}. File Excel berisi sheet "PDSS SPAN 2026" dan "KKTP SPAN" sesuai template resmi.`}
      >
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => unduhPDSSSPAN()}>
            <FileSpreadsheet className="size-4" /> Unduh Olah_Nilai_PDSS_SPAN_2026.xlsx
          </Button>
        </div>

        <div tabIndex={0} role="region" aria-label="Tabel nilai PDSS SPAN-PTKIN" className="mt-4 max-h-[55vh] overflow-auto rounded-xl border border-border">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2" rowSpan={2}>No.</th>
                <th className="px-3 py-2" rowSpan={2}>NISN</th>
                <th className="px-3 py-2" rowSpan={2}>Nama Siswa</th>
                {SEMESTERS.map((s) => (
                  <th
                    key={s}
                    className="whitespace-nowrap border-l border-border px-3 py-2 text-center"
                    colSpan={mapelAktif.length + 1}
                  >
                    {SEM_LABEL_SPAN[s]}
                  </th>
                ))}
              </tr>
              <tr className="text-left text-[11px] text-muted-foreground">
                {SEMESTERS.map((s) => (
                  <Fragment key={s}>
                    {mapelAktif.map((m) => (
                      <th key={`${s}-${m.kode}`} className="px-2 py-1.5 font-mono" title={m.nama}>
                        {m.kode}
                      </th>
                    ))}
                    <th className="px-2 py-1.5 font-mono">TN{s}</th>
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.nisn} className="border-t border-border/70">
                  <td className="px-3 py-2 tabular-nums">{r.no}</td>
                  <td className="px-3 py-2 font-mono text-xs">{r.nisn}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{r.nama}</td>
                  {r.sem.map((s, si) => (
                    <Fragment key={si}>
                      {s.nilai.map((v, i) => (
                        <td key={`${si}-${i}`} className="px-2 py-2 tabular-nums">
                          {v === 0 ? <Pill tone="warning">0</Pill> : v}
                        </td>
                      ))}
                      <td className="px-2 py-2 font-semibold tabular-nums">{s.total}</td>
                    </Fragment>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Catatan template: hanya kolom nilai yang boleh diubah, kolom lain tidak boleh diubah.
        </p>
      </Panel>

      <Panel
        className="mt-5"
        title="Berkas Nilai TKA — SPAN"
        description="Pelengkap dari mapel pilihan TKA yang kamu atur di halaman Nilai TKA."
      >
        <div className="flex flex-wrap items-center gap-2">
          {(["IPA", "IPS"] as Jurusan[]).map((j) => (
            <Button
              key={j}
              size="sm"
              variant={jurusan === j ? "default" : "outline"}
              onClick={() => setJurusan(j)}
            >
              {j}
            </Button>
          ))}
        </div>
        {tkaMapel.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Belum ada mapel pilihan TKA untuk jurusan {jurusan}. Tambahkan dulu di halaman{" "}
            <span className="font-medium text-foreground">Nilai TKA</span>.
          </p>
        ) : (
          <>
            <Button className="mt-4" onClick={() => unduhCSVTKA("SPAN", jurusan)}>
              <Download className="size-4" /> Unduh Nilai TKA {jurusan}
            </Button>
            <div className="mt-4 max-h-[45vh] overflow-auto rounded-xl border border-border">
              <table className="w-full min-w-[600px] text-sm">
                <thead className="sticky top-0 bg-muted/85 backdrop-blur">
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2.5">NISN Siswa</th>
                    <th className="px-3 py-2.5">Nama</th>
                    {tkaMapel.map((m) => (
                      <th key={m} className="whitespace-nowrap px-3 py-2.5">
                        {m}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tkaRows.map((r) => (
                    <tr key={r.nisn} className="border-t border-border/70">
                      <td className="px-3 py-2 font-mono text-xs">{r.nisn}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-medium">{r.nama}</td>
                      {r.nilai.map((v, i) => (
                        <td key={i} className="px-3 py-2 tabular-nums">
                          {v === "0" ? <Pill tone="warning">0</Pill> : v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </AppShell>
  );
}
