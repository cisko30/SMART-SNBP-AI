import { createFileRoute } from "@tanstack/react-router";
import { Download, FileSpreadsheet, GraduationCap } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { SEMESTERS, getSiswaVersion, subscribeSiswa, type Jurusan, type Semester } from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getTKAVersion, loadTKA, subscribeTKA, tkaMapelOf } from "@/lib/tka";
import { PemetaanPanel } from "@/components/PemetaanPanel";
import { getPemetaanVersion, loadPemetaan, subscribePemetaan } from "@/lib/pemetaan";
import {
  barisNilai,
  kolomTersedia,
  barisTKA,
  cekKelengkapan,
  kolomTemplate,
  labelSemester,
  unduhCSVNilai,
  unduhCSVTKA,
  unduhSemuaSemester,
} from "@/lib/pendaftaran";

export const Route = createFileRoute("/snbp")({
  head: () => ({
    meta: [
      { title: "Pendaftaran SNBP — SMART SNBP AI" },
      {
        name: "description",
        content:
          "Siapkan dan unduh berkas nilai rapor semester 1-5 serta nilai TKA jurusan IPA dan IPS sesuai format template pendaftaran jalur SNBP.",
      },
      { property: "og:title", content: "Pendaftaran SNBP — SMART SNBP AI" },
      {
        property: "og:description",
        content: "Ekspor berkas nilai rapor dan TKA siap unggah untuk jalur SNBP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SNBPPage,
});

function SNBPPage() {
  const [, setV] = useState(0);
  const [jurusan, setJurusan] = useState<Jurusan>("IPA");
  const [sem, setSem] = useState<Semester>(1);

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

  const kolom = kolomTemplate(jurusan);
  const rows = barisNilai(jurusan, sem);
  const tkaMapel = tkaMapelOf(jurusan);
  const tkaRows = barisTKA(jurusan);
  const lengkap = cekKelengkapan(jurusan);

  return (
    <AppShell>
      <PageHeader
        title="Pendaftaran Jalur SNBP"
        description="Ekspor berkas pendaftaran dan nilai eligible jalur SNBP."
        badge="PDSS SNBP"
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Siswa peserta" value={lengkap.totalSiswa} icon={<GraduationCap className="size-4" />} />
        <StatCard label="Kolom template" value={kolom.length} hint="mapel diceklis" tone="info" />
        <StatCard
          label="Nilai rapor kosong"
          value={lengkap.raporKosong}
          hint="diisi 0 pada berkas"
          tone={lengkap.raporKosong ? "warning" : "success"}
        />
        <StatCard
          label="Nilai TKA kosong"
          value={lengkap.mapelTKA ? lengkap.tkaKosong : "—"}
          hint={lengkap.mapelTKA ? `${lengkap.mapelTKA} mapel pilihan` : "mapel TKA belum diatur"}
          tone={lengkap.tkaKosong ? "warning" : "success"}
        />
      </div>

      <PemetaanPanel
        className="mt-5"
        jalur="SNBP"
        jurusan={jurusan}
        mapelOptions={kolomTersedia(jurusan).map((k) => ({ kunci: k, label: k }))}
        onChange={() => setV((n) => n + 1)}
      />

      <Panel
        className="mt-5"
        title="Berkas Nilai Rapor — SNBP"
        description="Pilih jurusan dan semester, lalu unduh file CSV siap unggah."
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
          <span className="mx-1 h-5 w-px bg-border" />
          {SEMESTERS.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={sem === s ? "default" : "outline"}
              onClick={() => setSem(s)}
            >
              {labelSemester(s)}
            </Button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => unduhCSVNilai("SNBP", jurusan, sem)}>
            <Download className="size-4" /> Unduh {jurusan} · {labelSemester(sem)}
          </Button>
          <Button variant="outline" onClick={() => unduhSemuaSemester("SNBP", jurusan)}>
            <FileSpreadsheet className="size-4" /> Unduh semua semester ({jurusan})
          </Button>
        </div>

        <div className="mt-4 max-h-[55vh] overflow-auto rounded-xl border border-border">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="sticky top-0 bg-muted/85 backdrop-blur">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2.5">NISN Siswa</th>
                <th className="px-3 py-2.5">Nama</th>
                {kolom.map((k) => (
                  <th key={k} className="whitespace-nowrap px-3 py-2.5">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.nisn} className="border-t border-border/70">
                  <td className="px-3 py-2 font-mono text-xs">{r.nisn}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{r.nama}</td>
                  {r.nilai.map((v, i) => (
                    <td key={i} className="px-3 py-2 tabular-nums">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        className="mt-5"
        title="Berkas Nilai TKA — SNBP"
        description="Diambil dari mapel pilihan TKA yang kamu atur di halaman Nilai TKA."
      >
        {tkaMapel.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada mapel pilihan TKA untuk jurusan {jurusan}. Tambahkan dulu di halaman{" "}
            <span className="font-medium text-foreground">Nilai TKA</span>.
          </p>
        ) : (
          <>
            <Button onClick={() => unduhCSVTKA("SNBP", jurusan)}>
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
