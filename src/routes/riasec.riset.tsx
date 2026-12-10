// /riasec/riset — Pusat Riset Terpadu RIASEC, Akademik & SNBP (Khusus Guru BK).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { AppShell } from "@/components/AppShell";
import { RadarRiasec } from "@/components/riasec/RadarRiasec";
import { exportCSV } from "@/lib/export";
import { keURL } from "@/lib/pemantauan-filter";
import { NAMA_TIPE, TIPE } from "@/lib/riasec";
import {
  bangunLaporanRiset,
  buatPaketEksporRiset,
  type DeskriptifVariabel,
  type ModeKelompokRiset,
  type RingkasVariabelKorelasi,
} from "@/lib/riset-engine";
import { sensor, tafsir, type HasilUji } from "@/lib/riset-stats";
import { useDataV2 } from "@/lib/use-data-v2";

export const Route = createFileRoute("/riasec/riset")({ component: HalamanRiset });

const KAT_KONG = ["Tinggi", "Sedang", "Rendah"] as const;

function HalamanRiset() {
  const { user, baris, hasil, siswa, persetujuan, psikotes, ...v3Data } = useDataV2();
  const angkatanSemua = useMemo(
    () => [...new Set(baris.map((b) => b.angkatan))].sort(),
    [baris],
  );
  const [angkatan, setAngkatan] = useState<string[]>([]);
  const [jurusan, setJurusan] = useState<("IPA" | "IPS")[]>([]);
  const [hanyaSetuju, setHanyaSetuju] = useState(true);
  const [sertakanProyeksiEligible, setSertakanProyeksiEligible] = useState(true);
  const [modeKelompok, setModeKelompok] = useState<ModeKelompokRiset>("eligible");
  const [tabKorelasi, setTabKorelasi] = useState<
    "Semua" | RingkasVariabelKorelasi["kategori"]
  >("Semua");

  const report = useMemo(
    () =>
      bangunLaporanRiset({
        baris,
        siswa,
        hasil,
        persetujuan,
        psikotes,
        psikotesRecords: v3Data.psikotesRecords,
        parentAlignments: v3Data.parentAlignments,
        wellbeingBk: v3Data.wellbeingBk,
        snbtPlans: v3Data.snbtPlans,
        altPathways: v3Data.altPathways,
        prodiFinance: v3Data.prodiFinance,
        filter: {
          angkatan,
          jurusan,
          hanyaSetuju,
          modeKelompok,
          sertakanProyeksiEligible,
        },
      }),
    [baris, siswa, hasil, persetujuan, psikotes, v3Data, angkatan, jurusan, hanyaSetuju, modeKelompok, sertakanProyeksiEligible],
  );

  if (user?.peran !== "admin_bk") {
    return (
      <AppShell>
        <p className="p-6">Laporan riset hanya dapat dibuka Guru BK.</p>
      </AppShell>
    );
  }

  function eksporExcel() {
    const paket = buatPaketEksporRiset(report);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.dataAnonim), "Data_Anonim_Siswa");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.komparasiSheet), "Komparasi_Kelompok");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.korelasiSheet), "Korelasi_Spearman");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.psikometrikDanRegresiSheet), "Reliabilitas_Regresi");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.alumniSheet), "Sebaran_Alumni");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paket.kamusVariabel), "Kamus_Variabel");
    const suffix = (angkatan.length ? angkatan : angkatanSemua).join("_") || "smknu";
    XLSX.writeFile(wb, `riset-snbp-riasec-${suffix}.xlsx`);
  }

  function eksporCsvSpss() {
    const paket = buatPaketEksporRiset(report);
    const suffix = (angkatan.length ? angkatan : angkatanSemua).join("_") || "smknu";
    exportCSV(`riset-snbp-riasec-anonim-${suffix}`, paket.dataAnonim);
  }

  const varKorTampil = useMemo(
    () =>
      tabKorelasi === "Semua"
        ? report.variabelKorelasi
        : report.variabelKorelasi.filter((v) => v.kategori === tabKorelasi),
    [report.variabelKorelasi, tabKorelasi],
  );
  const selMap = useMemo(
    () => new Map(report.selKorelasi.map((c) => [`${c.varPsikometrik}__${c.varTarget}`, c])),
    [report.selKorelasi],
  );

  const g1Count = report.records.filter((r) => r.kelompokKunci === "G1").length;
  const g2Count = report.records.filter((r) => r.kelompokKunci === "G2").length;

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-8 print:p-0">
        <header className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold">
                Pusat Riset Terpadu: RIASEC, Rapor, Try Out, TKA, &amp; Peluang SNBP
              </h1>
              <p className="text-sm text-muted-foreground">
                Analisis statistik anonim (kode S001 dst., tanpa nama/NISN; sel &lt;5 disensor) yang menarik seluruh data aktif SMART SNBP AI &amp; historis alumni.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button onClick={eksporExcel} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
                Ekspor Excel 6-Sheet (.xlsx)
              </button>
              <button onClick={eksporCsvSpss} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
                Ekspor CSV SPSS/R (.csv)
              </button>
              <button onClick={() => window.print()} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
                Cetak Laporan
              </button>
            </div>
          </div>

          {/* Kontrol Filter Riset */}
          <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-muted/20 p-3 text-sm print:hidden">
            <label className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Bandingkan:</span>
              <select
                value={modeKelompok}
                onChange={(e) => setModeKelompok(e.target.value as ModeKelompokRiset)}
                className="rounded-md border bg-background px-2 py-1"
              >
                <option value="eligible">Eligible vs Tidak Eligible</option>
                <option value="jurusan">Jurusan IPA vs IPS</option>
                <option value="gender">Laki-laki vs Perempuan</option>
              </select>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Angkatan:</span>
              {angkatanSemua.map((a) => (
                <label key={a} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={angkatan.includes(a)}
                    onChange={(e) =>
                      setAngkatan(e.target.checked ? [...angkatan, a] : angkatan.filter((x) => x !== a))
                    }
                  />
                  {a}
                </label>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Jurusan:</span>
              {(["IPA", "IPS"] as const).map((j) => (
                <label key={j} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={jurusan.includes(j)}
                    onChange={(e) =>
                      setJurusan(e.target.checked ? [...jurusan, j] : jurusan.filter((x) => x !== j))
                    }
                  />
                  {j}
                </label>
              ))}
            </div>

            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={sertakanProyeksiEligible}
                onChange={(e) => setSertakanProyeksiEligible(e.target.checked)}
              />
              Sertakan proyeksi kuota v1 (bila status v2 belum dikunci)
            </label>

            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={hanyaSetuju}
                onChange={(e) => setHanyaSetuju(e.target.checked)}
              />
              Hanya siswa dengan persetujuan riset orang tua ({report.audit.adaPersetujuanRiset}/{report.audit.populasiXII})
            </label>
          </div>

          <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            Sampel riset aktif: <b>{report.records.length}</b> siswa (<b>{report.labelG1}</b> = {sensor(g1Count)},{" "}
            <b>{report.labelG2}</b> = {sensor(g2Count)} · memiliki profil RIASEC = {sensor(report.sampelRiasec.length)} siswa).{" "}
            {hanyaSetuju && report.audit.adaPersetujuanRiset === 0 && (
              <>
                Belum ada siswa yang dicentang persetujuan riset orang tua. Anda dapat mengatur persetujuan di{" "}
                <Link to="/pemantauan" className="underline font-medium">Ruang Pemantauan</Link> atau{" "}
                <Link to="/siswa" className="underline font-medium">Data Siswa</Link>, atau nonaktifkan filter persetujuan untuk eksplorasi internal.
              </>
            )}
          </p>
        </header>

        {/* Audit Kelengkapan Multi-Sumber */}
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Audit Kesiapan Data Multi-Sumber (Populasi Kelas XII: {report.audit.populasiXII} siswa)</h2>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <AuditCard label="Rapor Terisi" n={report.audit.raporTerisi} total={report.audit.populasiXII} />
            <AuditCard label="Lengkap 5 Semester" n={report.audit.raporLengkap5Sem} total={report.audit.populasiXII} />
            <AuditCard label="Tes RIASEC" n={report.audit.adaRiasec} total={report.audit.populasiXII} />
            <AuditCard label="Longitudinal (≥2 Tk)" n={report.audit.adaLongitudinalRiasec} total={report.audit.populasiXII} />
            <AuditCard label="Target PTN 1/2" n={report.audit.adaTargetPTN} total={report.audit.populasiXII} />
            <AuditCard label="Try Out UTBK" n={report.audit.adaTryOut} total={report.audit.populasiXII} />
            <AuditCard label="Nilai TKA Pilihan" n={report.audit.adaTKA} total={report.audit.populasiXII} />
            <AuditCard label="Catatan Prestasi" n={report.audit.adaPrestasi} total={report.audit.populasiXII} />
            <AuditCard label="Psikotes & V/A/K" n={report.audit.adaPsikotes} total={report.audit.populasiXII} />
            <AuditCard label="Well-Being Care" n={report.audit.adaWellbeing} total={report.audit.populasiXII} />
            <AuditCard label="Parent Hub Ortu" n={report.audit.adaParentAlign} total={report.audit.populasiXII} />
            <AuditCard label="SNBT / Alternatif" n={report.audit.adaSnbtAtauAlternatif} total={report.audit.populasiXII} />
            <AuditCard label="Riwayat Konseling" n={report.audit.adaKonseling} total={report.audit.populasiXII} />
            <AuditCard label="Siswa dengan SP" n={report.audit.adaSP} total={report.audit.populasiXII} />
            <AuditCard label="Persetujuan Riset" n={report.audit.adaPersetujuanRiset} total={report.audit.populasiXII} />
          </div>
        </section>

        {/* RQ1 */}
        <Bagian judul={`RQ1 · Profil Minat RIASEC & Akademik: ${report.labelG1} vs ${report.labelG2}`}>
          <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
            <div className="rounded-lg border p-3">
              <p className="mb-2 text-xs text-muted-foreground">Rata-rata 6 Dimensi Holland (0–100)</p>
              <RadarRiasec
                seri={[
                  { nama: report.labelG1, skor: report.rataSkorG1 },
                  { nama: report.labelG2, skor: report.rataSkorG2 },
                ]}
              />
            </div>
            <div className="space-y-3">
              <TabelKomparasi rows={report.komparasiRiasec} label1={report.labelG1} label2={report.labelG2} modeEligible={modeKelompok === "eligible"} />
            </div>
          </div>

          <h3 className="text-sm font-semibold pt-2">Komparasi Indikator Akademik, TKA, Try Out, Peluang SNBP &amp; Risiko</h3>
          <TabelKomparasi rows={report.komparasiAkademik} label1={report.labelG1} label2={report.labelG2} modeEligible={modeKelompok === "eligible"} />

          <h3 className="text-sm font-semibold pt-2">Distribusi Huruf Dominan Pertama RIASEC</h3>
          <Tabel
            kepala={["Huruf pertama", report.labelG1, report.labelG2]}
            baris={TIPE.map((t, i) => [
              `${t} · ${NAMA_TIPE[t].nama}`,
              sensor(report.tabelHuruf[i][0]),
              sensor(report.tabelHuruf[i][1]),
            ])}
          />
          <Tafsir h={report.chiHuruf} />
        </Bagian>

        {/* RQ2 */}
        <Bagian judul="RQ2 · Kesesuaian Minat (Kongruensi Holland), Pilihan PTN 1 vs 2, Lintas Jurusan & Regulasi Jabar">
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <MiniStat label="Siswa Punya Target P1 & P2" nilai={String(report.perbandinganP1vsP2.nKeduanya)} />
            <MiniStat
              label="Rata Skor Kongruensi P1 / P2"
              nilai={`${fmt(report.perbandinganP1vsP2.meanKongP1, 2)} / ${fmt(report.perbandinganP1vsP2.meanKongP2, 2)}`}
            />
            <MiniStat
              label="Kepatuhan Regulasi Jabar"
              nilai={`${report.perbandinganP1vsP2.patuhJabar} patuh · ${report.perbandinganP1vsP2.tidakPatuhJabar} bermasalah`}
            />
            <MiniStat
              label="Audit Hierarki P1 vs P2"
              nilai={`${report.perbandinganP1vsP2.hierarkiIdeal} ideal · ${report.perbandinganP1vsP2.hierarkiBlunder} berisiko`}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-1 text-sm font-semibold">Kongruensi Pilihan 1 Antar Kelompok</h3>
              <Tabel
                kepala={["Kongruensi", report.labelG1, report.labelG2]}
                baris={KAT_KONG.map((k, i) => [
                  k,
                  sensor(report.tabelKongruensiP1[i][0]),
                  sensor(report.tabelKongruensiP1[i][1]),
                ])}
              />
              <Tafsir h={report.chiKongruensiP1} />
            </div>

            <div>
              <h3 className="mb-1 text-sm font-semibold">Arah Lintas Jurusan (Rumpun Target Pilihan 1)</h3>
              <Tabel
                kepala={["Kategori", report.labelG1, report.labelG2, "Total"]}
                baris={report.tabelLintasJurusan.map((x) => [
                  x.kategori,
                  sensor(x.g1),
                  sensor(x.g2),
                  sensor(x.total),
                ])}
              />
              <Tafsir h={report.chiLintas} />
            </div>
          </div>

          {report.klusterVsRiasec.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-semibold">Klaster Prodi Pilihan 1 vs Profil RIASEC Dominan Siswa</h3>
              <Tabel
                kepala={["Klaster Bidang Studi", "Jumlah Peminat", "Huruf RIASEC Terbanyak", "Rata Skor Kongruensi (0–3)"]}
                baris={report.klusterVsRiasec.map((k) => [
                  k.kluster,
                  sensor(k.total),
                  k.topHuruf,
                  fmt(k.rataKongruensi, 2),
                ])}
              />
            </div>
          )}
        </Bagian>

        {/* RQ3 */}
        <Bagian judul="RQ3 · Stabilitas Minat Longitudinal (Kelas X → XI → XII)">
          <Tabel
            kepala={["Transisi Tingkat", "Sampel Pasangan", "Median Spearman ρ", "Huruf Pertama Berubah"]}
            baris={[
              [
                "Kelas X → XI",
                sensor(report.stabilitas.xKeXi.n),
                fmt(report.stabilitas.xKeXi.medianRho, 2),
                pct(report.stabilitas.xKeXi.berubah, report.stabilitas.xKeXi.n),
              ],
              [
                "Kelas XI → XII",
                sensor(report.stabilitas.xiKeXii.n),
                fmt(report.stabilitas.xiKeXii.medianRho, 2),
                pct(report.stabilitas.xiKeXii.berubah, report.stabilitas.xiKeXii.n),
              ],
              [
                "Kelas X → XII",
                sensor(report.stabilitas.xKeXii.n),
                fmt(report.stabilitas.xKeXii.medianRho, 2),
                pct(report.stabilitas.xKeXii.berubah, report.stabilitas.xKeXii.n),
              ],
            ]}
          />
          <Tabel
            kepala={["Perbandingan Stabilitas X → XI", "Sampel", "Median ρ", "Mann-Whitney"]}
            baris={[
              [report.labelG1, sensor(report.stabilitas.xKeXi.nG1), fmt(report.stabilitas.xKeXi.medG1, 2), ringkasUji(report.stabilitas.xKeXi.mwG1vsG2)],
              [report.labelG2, sensor(report.stabilitas.xKeXi.nG2), fmt(report.stabilitas.xKeXi.medG2, 2), "—"],
            ]}
          />
        </Bagian>

        {/* RQ4 */}
        <Bagian judul="RQ4 · Matriks Korelasi Lengkap (Spearman ρ & Koreksi FDR Benjamini-Hochberg)">
          <div className="flex flex-wrap gap-1 text-xs print:hidden">
            {(["Semua", "SNBP & Seleksi", "Mapel Rapor", "UTBK, TKA & Psikotes", "Care, Ortu & Finansial"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTabKorelasi(t)}
                className={`rounded-md border px-2.5 py-1 ${tabKorelasi === t ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                {t}
              </button>
            ))}
          </div>

          {report.korelasiSignifikanTop.length > 0 && (
            <div className="rounded-lg border bg-emerald-50/50 p-3 text-xs dark:bg-emerald-950/30">
              <p className="mb-1.5 font-semibold">Temuan Korelasi Terkuat Signifikan (p &lt; 0,05):</p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {report.korelasiSignifikanTop.map((k, idx) => {
                  const namaTarget =
                    report.variabelKorelasi.find((v) => v.kunci === k.varTarget)?.label ?? k.varTarget;
                  const namaPsi =
                    report.barisPsikometrikKorelasi.find((v) => v.kunci === k.varPsikometrik)?.label ?? k.varPsikometrik;
                  return (
                    <li key={idx}>
                      • <b>{namaPsi}</b> ↔ <b>{namaTarget}</b>: ρ = <b>{fmt(k.rho, 2)}</b> (n={k.n}, p={fmt(k.p, 3)}, q_FDR={fmt(k.qFdr, 3)})
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {varKorTampil.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Data pada kategori ini belum mencapai syarat minimal variasi (n ≥ 5 siswa dengan ≥ 3 nilai unik).
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border p-2">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="p-1.5 text-left">Dimensi Minat / Kesesuaian</th>
                    {varKorTampil.map((v) => (
                      <th key={v.kunci} className="p-1.5 text-center font-medium">
                        {v.label}
                        <span className="block text-[10px] font-normal text-muted-foreground">
                          n={v.nTersedia}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.barisPsikometrikKorelasi.map((rowVar) => (
                    <tr key={rowVar.kunci} className="border-t">
                      <th className="p-1.5 text-left font-medium">{rowVar.label}</th>
                      {varKorTampil.map((colVar) => {
                        const cell = selMap.get(`${rowVar.kunci}__${colVar.kunci}`);
                        if (!cell || !Number.isFinite(cell.rho)) {
                          return (
                            <td key={colVar.kunci} className="p-1 text-center text-muted-foreground">
                              —
                            </td>
                          );
                        }
                        const a = Math.min(0.85, Math.abs(cell.rho));
                        const sigFDR = Number.isFinite(cell.qFdr) && cell.qFdr < 0.05;
                        const sigRaw = Number.isFinite(cell.p) && cell.p < 0.05;
                        return (
                          <td
                            key={colVar.kunci}
                            title={`n=${cell.n}, ρ=${fmt(cell.rho, 3)}, p=${fmt(cell.p, 4)}, q_FDR=${fmt(cell.qFdr, 4)}`}
                            className="p-1 text-center"
                            style={{
                              background:
                                cell.rho > 0
                                  ? `rgba(37,99,235,${a})`
                                  : `rgba(220,38,38,${a})`,
                              color: a > 0.48 ? "white" : undefined,
                            }}
                          >
                            {fmt(cell.rho, 2)}
                            {sigFDR ? "**" : sigRaw ? "*" : ""}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Biru = searah, Merah = berlawanan. * = p &lt; 0,05 (mentah); ** = signifikan setelah koreksi Benjamini-Hochberg FDR (q &lt; 0,05).
              </p>
            </div>
          )}
        </Bagian>

        {/* RQ5 */}
        <Bagian judul="RQ5 · Diferensiasi Profil Datar, Kedisiplinan (SP), &amp; Skor Risiko Early Warning">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Tabel
                kepala={["Tipe Diferensiasi", report.labelG1, report.labelG2]}
                baris={[
                  [
                    "Profil Datar (<20)",
                    sensor(report.diferensiasiRisiko.tabelDatarVsKelompok[0][0]),
                    sensor(report.diferensiasiRisiko.tabelDatarVsKelompok[0][1]),
                  ],
                  [
                    "Terarah (≥20)",
                    sensor(report.diferensiasiRisiko.tabelDatarVsKelompok[1][0]),
                    sensor(report.diferensiasiRisiko.tabelDatarVsKelompok[1][1]),
                  ],
                ]}
              />
              <Tafsir h={report.diferensiasiRisiko.chiDatar} />
            </div>
            <div>
              <Tabel
                kepala={["Uji Dampak Profil Datar vs Terarah", "Hasil Mann-Whitney U"]}
                baris={[
                  [
                    `Skor Risiko (Med Datar ${fmt(report.diferensiasiRisiko.medianRisikoDatar)} vs Terarah ${fmt(report.diferensiasiRisiko.medianRisikoTerarah)})`,
                    ringkasUji(report.diferensiasiRisiko.ujiRisikoDatarVsTerarah),
                  ],
                  ["Rata-rata Rapor", ringkasUji(report.diferensiasiRisiko.ujiRaporDatarVsTerarah)],
                  ["Skor Kongruensi Pilihan 1", ringkasUji(report.diferensiasiRisiko.ujiKongruensiDatarVsTerarah)],
                  ["Rapor: Siswa Ber-SP vs Bebas SP", ringkasUji(report.diferensiasiRisiko.ujiRaporSP)],
                ]}
              />
            </div>
          </div>
        </Bagian>

        {/* RQ6 */}
        <Bagian judul={`RQ6 · Komparasi Target Angkatan vs Rekam Jejak Alumni 2023–2026 (${report.alumniDanHasil.totalAlumni} Rekam)`}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-1 text-sm font-semibold">Tren Sebaran Jalur Alumni SMA NU Kaplongan</h3>
              <Tabel
                kepala={["Tahun", "Total", "SNBP", "SNBT", "PTKIN", "PTS", "Lainnya"]}
                baris={report.alumniDanHasil.perTahun.map((t) => [
                  t.tahun,
                  t.total,
                  t.snbp,
                  t.snbt,
                  t.ptkin,
                  t.pts,
                  t.lainnya,
                ])}
              />
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold">
                PTN Top Alumni vs Pilihan Siswa Sekarang ({report.alumniDanHasil.persenTargetPunyaJejakAlumni}% punya jejak alumni)
              </h3>
              <Tabel
                kepala={["Perguruan Tinggi", "Total Alumni", "Jalur SNBP", "Dipilih Siswa Saat Ini"]}
                baris={report.alumniDanHasil.topPtnAlumni.map((p) => [
                  p.ptn,
                  p.total,
                  p.snbp,
                  sensor(p.dipetakanSiswaSekarang),
                ])}
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <h3 className="text-sm font-semibold">Hasil Akhir Seleksi Resmi (SNBP / SNBT)</h3>
            {report.alumniDanHasil.nFinal < 10 ? (
              <p className="text-sm text-muted-foreground">
                Hasil akhir baru tercatat untuk {sensor(report.alumniDanHasil.nFinal)} siswa. Matriks uji keberhasilan berdasarkan Kongruensi akan aktif otomatis setelah pengumuman SNBP/SNBT diisi di Ruang Pemantauan.
              </p>
            ) : (
              <>
                <Tabel
                  kepala={["Kongruensi Pilihan 1", "Diterima", "Belum Diterima"]}
                  baris={KAT_KONG.map((k, i) => [
                    k,
                    sensor(report.alumniDanHasil.tabelHasilKongruensi[i][0]),
                    sensor(report.alumniDanHasil.tabelHasilKongruensi[i][1]),
                  ])}
                />
                <Tafsir h={report.alumniDanHasil.chiHasilKongruensi} />
              </>
            )}
          </div>
        </Bagian>

        {/* RQ7 */}
        <Bagian judul={`RQ7 · Kuadran Intervensi BK (Ambang Median Rapor = ${fmt(report.ambangAkademikKuadran, 2)})`}>
          <div className="grid gap-3 md:grid-cols-2">
            {report.kuadranIntervensi.map((q) => (
              <div key={q.id} className="rounded-lg border p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{q.judul}</p>
                  <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium">
                    {sensor(q.jumlah)} siswa ({q.jumlah >= 5 ? `${q.persen}%` : "<5"})
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{q.deskripsi}</p>
                <p className="text-xs">
                  <b>Tindak lanjut:</b> {q.rekomendasiBK}
                </p>
                <Link
                  to="/pemantauan"
                  search={Object.fromEntries(keURL(q.filterPemantauan))}
                  className="inline-block pt-1 text-xs underline print:hidden"
                >
                  Buka kelompok di Ruang Pemantauan →
                </Link>
              </div>
            ))}
          </div>
        </Bagian>

        {/* RQ8 — Psikotes: IQ, Bakat & Gaya Belajar */}
        <Bagian judul="RQ8 · Analisis Kognitif (IQ), Bakat & Gaya Belajar V/A/K (Psikotes)">
          <div className="grid gap-4 md:grid-cols-2">
            <Tabel
              kepala={["Gaya Belajar", "Sampel", "Median Rapor", "Median TO", "Median Risiko", "RIASEC Dominan"]}
              baris={report.psikotesRiset.gayaBelajarRingkas.map((g) => [
                g.gaya,
                sensor(g.n),
                fmt(g.medianRapor),
                fmt(g.medianTO, 0),
                fmt(g.medianRisiko),
                g.hurufTerbanyak,
              ])}
            />
            <div className="space-y-2 rounded-lg border p-3 text-xs">
              <p><b>Uji Kruskal-Wallis Gaya Belajar vs Rapor:</b> {ringkasUji(report.psikotesRiset.kwGayaVsRapor)}</p>
              <p><b>Uji Kruskal-Wallis Gaya Belajar vs Risiko:</b> {ringkasUji(report.psikotesRiset.kwGayaVsRisiko)}</p>
              <p>
                <b>Korelasi Spearman Skor IQ vs Rata Rapor:</b>{" "}
                {report.psikotesRiset.iqVsRapor.n >= 4 && Number.isFinite(report.psikotesRiset.iqVsRapor.rho)
                  ? `ρ = ${fmt(report.psikotesRiset.iqVsRapor.rho, 2)} (p = ${fmt(report.psikotesRiset.iqVsRapor.p, 3)}, n = ${report.psikotesRiset.iqVsRapor.n})`
                  : "Menunggu ≥ 4 siswa dengan skor IQ numerik di menu Data Psikotes."}
              </p>
            </div>
          </div>
        </Bagian>

        {/* RQ9 — Student Care Well-Being & Parent Alignment */}
        <Bagian judul="RQ9 · Kesehatan Mental (Mood, Self-Efficacy) & Keselarasan Harapan Orang Tua">
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <MiniStat label="Siswa Isi Well-Being" nilai={sensor(report.careDanOrtuRiset.nWellbeing)} />
            <MiniStat label="Rata-rata Mood (1–4)" nilai={fmt(report.careDanOrtuRiset.meanMood, 2)} />
            <MiniStat label="Rata Self-Efficacy (1–5)" nilai={fmt(report.careDanOrtuRiset.meanEfficacy, 2)} />
            <MiniStat
              label="Parent Gap (Selaras / Mod / Tinggi)"
              nilai={`${sensor(report.careDanOrtuRiset.distribusiGap.aligned)} / ${sensor(report.careDanOrtuRiset.distribusiGap.moderate_gap)} / ${sensor(report.careDanOrtuRiset.distribusiGap.high_gap)}`}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2 text-xs">
            <div className="rounded-lg border p-3 space-y-1.5">
              <p><b>Uji Mann-Whitney Risiko (Keluarga Gap vs Selaras):</b> {ringkasUji(report.careDanOrtuRiset.ujiRisikoGapVsAligned)}</p>
              <p><b>Uji Mann-Whitney Mood (Keluarga Gap vs Selaras):</b> {ringkasUji(report.careDanOrtuRiset.ujiMoodGapVsAligned)}</p>
            </div>
            <Tabel
              kepala={["Stresor Utama Check-In", "Jumlah Siswa"]}
              baris={
                report.careDanOrtuRiset.stresorFrekuensi.length > 0
                  ? report.careDanOrtuRiset.stresorFrekuensi.map((s) => [s.stresor, sensor(s.n)])
                  : [["Belum ada check-in", "0"]]
              }
            />
          </div>
        </Bagian>

        {/* RQ10 — Finansial, KIP-K, First-Gen & Jalur Pasca-SNBP */}
        <Bagian judul="RQ10 · Keterjangkauan UKT, KIP-K, First-Gen & Sebaran Jalur Alternatif">
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <MiniStat label="First-Gen College" nilai={sensor(report.finansialRiset.nFirstGen)} />
            <MiniStat label="Terindikasi KIP-K / PIP" nilai={sensor(report.finansialRiset.nKipk)} />
            <MiniStat
              label="Daya Bayar Ortu / UKT P1 (Jt)"
              nilai={`${fmt(report.finansialRiset.meanMaxUktOrtuJuta)} / ${fmt(report.finansialRiset.meanUktP1Juta)}`}
            />
            <MiniStat label="Mismatch UKT > Daya Bayar" nilai={sensor(report.finansialRiset.nMismatchBiaya)} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-1 text-sm font-semibold">Distribusi Jalur Rencana Pasca-SNBP / Alternatif</h3>
              <Tabel
                kepala={["Jalur Utama Terpilih", "Jumlah Siswa"]}
                baris={
                  report.finansialRiset.jalurPascaSnbpDist.length > 0
                    ? report.finansialRiset.jalurPascaSnbpDist.map((j) => [j.jalur, sensor(j.n)])
                    : [["Belum diisi di modul SNBT / Alternatif", "0"]]
                }
              />
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold">Uji Proporsi KIP-K ({report.labelG1} vs {report.labelG2})</h3>
              <Tafsir h={report.finansialRiset.chiKipkKelompok} />
            </div>
          </div>
        </Bagian>

        {/* Validitas Psikometrik & Model Regresi Prediktor */}
        <Bagian judul="Validitas Psikometrik (Cronbach's Alpha 60-Butir RIASEC) & Regresi Linear OLS">
          <div className="grid gap-4 md:grid-cols-2">
            <Tabel
              kepala={["Dimensi RIASEC", "Cronbach's α", "Responden Tes Aplikasi"]}
              baris={report.reliabilitasInstrumen.map((rel) => [
                `${rel.tipe} · ${rel.nama}`,
                Number.isFinite(rel.alpha) ? fmt(rel.alpha, 3) : "— (butuh ≥3 tes aplikasi)",
                sensor(rel.nResponden),
              ])}
            />
            <Tabel
              kepala={["Model Regresi Linear", "Persamaan", "R²", "p-value (n)"]}
              baris={report.regresiUtama.map((reg) => [
                reg.label,
                Number.isFinite(reg.slope) ? `ŷ = ${fmt(reg.slope, 2)}x + ${fmt(reg.intercept, 2)}` : "—",
                fmt(reg.r2, 3),
                Number.isFinite(reg.p) ? `${fmt(reg.p, 3)} (n=${reg.n})` : `Sampel < 4`,
              ])}
            />
          </div>
        </Bagian>
      </div>
    </AppShell>
  );
}

const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace(".", ",") : "—");
const pct = (n: number, N: number) => (N === 0 ? "—" : N < 5 ? "<5 siswa" : `${Math.round((n / N) * 100)}%`);
const ringkasUji = (h: HasilUji) =>
  Number.isFinite(h.p) ? `p = ${fmt(h.p, 3)}, ${h.namaEfek} = ${fmt(h.efek, 2)}` : "—";

function AuditCard({ label, n, total }: { label: string; n: number; total: number }) {
  const p = total ? Math.round((n / total) * 100) : 0;
  return (
    <div className="rounded-lg border p-2.5">
      <p className="text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-base font-semibold">
        {n}/{total} <span className="text-xs font-normal text-muted-foreground">({p}%)</span>
      </p>
      <div className="mt-1 h-1 rounded bg-muted">
        <div className="h-full rounded bg-primary" style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

function MiniStat({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-base font-semibold">{nilai}</p>
    </div>
  );
}

function Bagian({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 break-inside-avoid">
      <h2 className="border-b pb-1 text-lg font-semibold">{judul}</h2>
      {children}
    </section>
  );
}

function Tabel({ kepala, baris }: { kepala: string[]; baris: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs">
          <tr>
            {kepala.map((k) => (
              <th key={k} className="p-2">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {baris.map((r, i) => (
            <tr key={i} className="border-t">
              {r.map((c, j) => (
                <td key={j} className="p-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelKomparasi({
  rows,
  label1,
  label2,
  modeEligible,
}: {
  rows: DeskriptifVariabel[];
  label1: string;
  label2: string;
  modeEligible: boolean;
}) {
  return (
    <Tabel
      kepala={[
        "Variabel",
        `Mean±SD (${label1})`,
        `Median [IQR] (${label1})`,
        `Mean±SD (${label2})`,
        `Median [IQR] (${label2})`,
        "Mann-Whitney U",
        ...(modeEligible ? ["Kruskal-Wallis A/B1/B2/B3"] : []),
      ]}
      baris={rows.map((r) => [
        r.variabel,
        r.n1 ? `${fmt(r.mean1)} ± ${fmt(r.sd1)} (n=${r.n1})` : "—",
        r.n1 ? `${fmt(r.median1)} [${fmt(r.iqr1)}]` : "—",
        r.n2 ? `${fmt(r.mean2)} ± ${fmt(r.sd2)} (n=${r.n2})` : "—",
        r.n2 ? `${fmt(r.median2)} [${fmt(r.iqr2)}]` : "—",
        ringkasUji(r.mw),
        ...(modeEligible ? [r.kw ? ringkasUji(r.kw) : "—"] : []),
      ])}
    />
  );
}

function Tafsir({ h }: { h: HasilUji & { metode?: string } }) {
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">
        {h.metode === "fisher" ? "Fisher exact" : h.metode ? "Chi-square" : "Mann-Whitney"}:{" "}
      </span>
      {tafsir(h)}
      {h.catatan && h.p === h.p ? ` ${h.catatan}.` : ""}
    </p>
  );
}
