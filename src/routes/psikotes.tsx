// /psikotes — Manajemen Data Psikotes, Gaya Belajar (V/A/K), Bakat & IQ (v3.0).
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, StatCard } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDataV2 } from "@/lib/use-data-v2";
import {
  dengarPsikotesSiswa,
  dengarSemuaPsikotesRecords,
  imporPsikotesRecordBatch,
  simpanPsikotesRecord,
} from "@/lib/v3-store";
import type { PsikotesRecord } from "@/types/v3";

export const Route = createFileRoute("/psikotes")({ component: HalamanPsikotes });

const GAYA_BELAJAR = ["Visual", "Auditori", "Kinestetik", "Campuran"] as const;
const BAKAT_OPSI = ["Numerik", "Verbal", "Spasial", "Abstrak", "Klerikal", "Mekanik"];

const TIPS_GAYA: Record<PsikotesRecord["learningStyle"], string> = {
  Visual: "Gunakan mind-map warna, diagram konsep, flashcards visual, dan catatan grafik saat belajar subtes UTBK.",
  Auditori: "Rekam ringkasan materi, ikuti diskusi kelompok kecil, atau jelaskan konsep dengan suara keras.",
  Kinestetik: "Latihan soal berbasis simulasi timer nyata (Pomodoro 25 menit), praktik lab/projek, dan gerak aktif saat menghafal.",
  Campuran: "Kombinasikan video visual + latihan soal berwaktu dan diskusi agar daya serap maksimal.",
};

function HalamanPsikotes() {
  const { user, siswa } = useDataV2();
  const [records, setRecords] = useState<Map<string, PsikotesRecord>>(new Map());
  const [ownRecord, setOwnRecord] = useState<PsikotesRecord | undefined>();
  const [q, setQ] = useState("");
  const [editId, setEditId] = useState<string>("");

  // Form input satuan BK
  const [iqCategory, setIqCategory] = useState("Di Atas Rata-rata");
  const [iqScore, setIqScore] = useState("");
  const [learningStyle, setLearningStyle] = useState<PsikotesRecord["learningStyle"]>("Visual");
  const [dominantAptitudes, setDominantAptitudes] = useState<string[]>(["Numerik", "Abstrak"]);
  const [institutionRecommendation, setInstitutionRecommendation] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Impor Excel
  const [impRows, setImpRows] = useState<Record<string, unknown>[]>([]);
  const [impCols, setImpCols] = useState<string[]>([]);
  const [mapNisn, setMapNisn] = useState("");
  const [mapIqCat, setMapIqCat] = useState("");
  const [mapIqNum, setMapIqNum] = useState("");
  const [mapStyle, setMapStyle] = useState("");
  const [mapBakat, setMapBakat] = useState("");
  const [mapRekom, setMapRekom] = useState("");
  const [impMsg, setImpMsg] = useState("");

  useEffect(() => {
    if (!user) return;
    if (user.peran === "siswa" && user.siswaId) {
      return dengarPsikotesSiswa(user.siswaId, setOwnRecord);
    }
    return dengarSemuaPsikotesRecords(setRecords);
  }, [user?.peran, user?.siswaId]);

  const siswaList = useMemo(() => {
    if (!user) return [];
    if (user.peran === "wali_kelas") {
      return siswa.filter((s) => user.rombelBinaan?.includes(s.rombel));
    }
    return siswa;
  }, [siswa, user]);

  useEffect(() => {
    if (!editId && siswaList[0]) setEditId(siswaList[0].siswaId);
  }, [editId, siswaList]);

  const pilihSiswaEdit = (id: string) => {
    setEditId(id);
    const existing = records.get(id);
    if (existing) {
      setIqCategory(existing.iqCategory);
      setIqScore(existing.iqScore != null ? String(existing.iqScore) : "");
      setLearningStyle(existing.learningStyle);
      setDominantAptitudes(existing.dominantAptitudes);
      setInstitutionRecommendation(existing.institutionRecommendation);
      setPdfUrl(existing.pdfAttachmentUrl ?? "");
    } else {
      setIqCategory("Rata-rata");
      setIqScore("");
      setLearningStyle("Visual");
      setDominantAptitudes(["Numerik"]);
      setInstitutionRecommendation("");
      setPdfUrl("");
    }
  };

  if (!user) {
    return (
      <AppShell>
        <p className="p-6">Memuat sesi…</p>
      </AppShell>
    );
  }

  // Tampilan Pribadi Siswa
  if (user.peran === "siswa") {
    return (
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title="Hasil Psikotes & Gaya Belajar Saya"
            description="Ringkasan kapasitas kognitif, bakat dominan, gaya belajar V/A/K, dan rekomendasi lembaga psikologi."
            badge="Privat Siswa"
          />
          {!ownRecord ? (
            <Panel title="Belum Ada Data Psikotes">
              <p className="text-sm text-muted-foreground">
                Hasil psikotes Anda belum diunggah oleh Guru BK. Setelah lembaga psikologi menyerahkan hasil, ringkasan akan muncul di halaman ini.
              </p>
            </Panel>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <Panel title="Profil Kognitif & Gaya Belajar">
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between border-b pb-1.5">
                    <dt className="text-muted-foreground">Kategori Kapasitas Intelektual (IQ)</dt>
                    <dd className="font-semibold">
                      {ownRecord.iqCategory} {ownRecord.iqScore ? `(${ownRecord.iqScore})` : ""}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b pb-1.5">
                    <dt className="text-muted-foreground">Gaya Belajar Dominan</dt>
                    <dd className="font-semibold text-emerald-700">{ownRecord.learningStyle}</dd>
                  </div>
                  <div className="flex justify-between border-b pb-1.5">
                    <dt className="text-muted-foreground">Bakat Dominan</dt>
                    <dd className="font-medium">{ownRecord.dominantAptitudes.join(", ") || "—"}</dd>
                  </div>
                </dl>
                <div className="mt-3 rounded-lg bg-muted/40 p-3 text-xs">
                  <b>Strategi Belajar Disarankan ({ownRecord.learningStyle}):</b>{" "}
                  {TIPS_GAYA[ownRecord.learningStyle]}
                </div>
              </Panel>
              <Panel title="Rekomendasi Lembaga & Lampiran">
                <p className="text-sm">{ownRecord.institutionRecommendation || "Belum ada catatan tambahan."}</p>
                {ownRecord.pdfAttachmentUrl && (
                  <a
                    href={ownRecord.pdfAttachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    Buka Laporan PDF Psikotes ↗
                  </a>
                )}
              </Panel>
            </div>
          )}
        </div>
      </AppShell>
    );
  }

  const isBK = user.peran === "admin_bk";
  const filtered = siswaList.filter((s) =>
    `${s.nama} ${s.nisn} ${s.rombel}`.toLowerCase().includes(q.toLowerCase()),
  );
  const terisi = siswaList.filter((s) => records.has(s.siswaId));
  const styleDist = GAYA_BELAJAR.map((g) => ({
    gaya: g,
    n: terisi.filter((s) => records.get(s.siswaId)?.learningStyle === g).length,
  }));

  async function handleSimpanSatuan(e: React.FormEvent) {
    e.preventDefault();
    if (!isBK || !editId) return;
    await simpanPsikotesRecord({
      siswaId: editId,
      iqCategory,
      iqScore: iqScore ? Number(iqScore) : null,
      dominantAptitudes,
      learningStyle,
      institutionRecommendation,
      pdfAttachmentUrl: pdfUrl.trim() || undefined,
      updatedBy: user!.uid,
      updatedAt: new Date().toISOString(),
    });
    setStatusMsg("Data psikotes tersimpan dan disinkronkan ke Riset & Pemantauan.");
  }

  async function bacaExcel(f: File) {
    const wb = XLSX.read(await f.arrayBuffer());
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    setImpRows(rows);
    setImpCols(Object.keys(rows[0] ?? {}));
    setImpMsg("");
  }

  async function jalankanImpor() {
    if (!isBK || !mapNisn) return;
    const byNisn = new Map(siswa.map((s) => [s.nisn.trim(), s.siswaId]));
    const validItems: PsikotesRecord[] = [];
    for (const r of impRows) {
      const sid = byNisn.get(String(r[mapNisn] ?? "").trim());
      if (!sid) continue;
      const rawStyle = String(r[mapStyle] ?? "Visual");
      const styleNorm: PsikotesRecord["learningStyle"] =
        GAYA_BELAJAR.find((g) => rawStyle.toLowerCase().includes(g.toLowerCase())) ?? "Campuran";
      const iqNum = mapIqNum ? Number(r[mapIqNum]) : NaN;
      const bakatRaw = mapBakat ? String(r[mapBakat] ?? "") : "";
      validItems.push({
        siswaId: sid,
        iqCategory: (mapIqCat ? String(r[mapIqCat] ?? "") : "") || "Rata-rata",
        iqScore: Number.isFinite(iqNum) && iqNum > 0 ? iqNum : null,
        dominantAptitudes: bakatRaw.split(/[,;|]/).map((x) => x.trim()).filter(Boolean),
        learningStyle: styleNorm,
        institutionRecommendation: mapRekom ? String(r[mapRekom] ?? "") : "",
        updatedBy: user!.uid,
        updatedAt: new Date().toISOString(),
      });
    }
    await imporPsikotesRecordBatch(validItems);
    setImpMsg(`${validItems.length} record psikotes berhasil diimpor dari ${impRows.length} baris.`);
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Data Psikotes, IQ, Bakat & Gaya Belajar"
          description={
            isBK
              ? "Input satuan atau impor massal Excel hasil psikotes untuk memperkaya pemantauan dan riset multidimensi."
              : "Tampilan baca-saja psikotes siswa pada kelas binaan Anda."
          }
          badge={isBK ? "Kelola Penuh (BK)" : "Baca-Saja (Wali Kelas)"}
        />

        <div className="grid gap-3 sm:grid-cols-4">
          <StatCard label="Cakupan Psikotes" value={`${terisi.length}/${siswaList.length}`} hint="Siswa memiliki data" />
          <StatCard label="Gaya Belajar Terbanyak" value={[...styleDist].sort((a, b) => b.n - a.n)[0]?.gaya ?? "—"} hint="Berdasarkan input tercatat" />
          <StatCard label="Visual / Auditori" value={`${styleDist[0].n} / ${styleDist[1].n}`} hint="Siswa" />
          <StatCard label="Kinestetik / Campuran" value={`${styleDist[2].n} / ${styleDist[3].n}`} hint="Siswa" />
        </div>

        {isBK && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Input / Edit Psikotes Satuan">
              <form onSubmit={handleSimpanSatuan} className="space-y-3 text-sm">
                <label className="block space-y-1">
                  <span className="text-xs text-muted-foreground">Pilih Siswa</span>
                  <select
                    value={editId}
                    onChange={(e) => pilihSiswaEdit(e.target.value)}
                    className="w-full rounded-md border bg-background px-2.5 py-1.5"
                  >
                    {siswaList.map((s) => (
                      <option key={s.siswaId} value={s.siswaId}>
                        {s.nama} ({s.rombel})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">Kategori IQ</span>
                    <select value={iqCategory} onChange={(e) => setIqCategory(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5">
                      <option>Sangat Tinggi (Superior)</option>
                      <option>Di Atas Rata-rata</option>
                      <option>Rata-rata</option>
                      <option>Di Bawah Rata-rata</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">Skor IQ Numerik (opsional)</span>
                    <Input type="number" placeholder="cth: 112" value={iqScore} onChange={(e) => setIqScore(e.target.value)} />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-muted-foreground">Gaya Belajar Dominan (V/A/K)</span>
                  <select
                    value={learningStyle}
                    onChange={(e) => setLearningStyle(e.target.value as PsikotesRecord["learningStyle"])}
                    className="w-full rounded-md border bg-background px-2 py-1.5"
                  >
                    {GAYA_BELAJAR.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>

                <div>
                  <span className="block text-xs text-muted-foreground mb-1">Bakat Dominan</span>
                  <div className="flex flex-wrap gap-1.5">
                    {BAKAT_OPSI.map((b) => {
                      const active = dominantAptitudes.includes(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() =>
                            setDominantAptitudes(
                              active ? dominantAptitudes.filter((x) => x !== b) : [...dominantAptitudes, b],
                            )
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-xs ${
                            active ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-muted-foreground">Rekomendasi Lembaga Psikologi</span>
                  <Input
                    value={institutionRecommendation}
                    onChange={(e) => setInstitutionRecommendation(e.target.value)}
                    placeholder="cth: Cocok rumpun Teknik / Sains Analitis"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-muted-foreground">Tautan PDF Laporan Psikotes (opsional)</span>
                  <Input
                    value={pdfUrl}
                    onChange={(e) => setPdfUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                  />
                </label>

                <Button type="submit" size="sm">Simpan Data Psikotes</Button>
                {statusMsg && <p className="text-xs text-emerald-700">{statusMsg}</p>}
              </form>
            </Panel>

            <Panel compact title="Impor Massal Excel/CSV Psikotes" description="Unggah berkas Excel lembaga psikologi (.xlsx, .xls, .csv) berisi kolom NISN, Kategori IQ / Skor IQ, Bakat, dan Gaya Belajar (V/A/K).">
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <label htmlFor="psikotes-import-file" className="shrink-0 text-xs font-medium text-foreground">
                    File Psikotes:
                  </label>
                  <input
                    id="psikotes-import-file"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => e.target.files?.[0] && bacaExcel(e.target.files[0])}
                    className="block h-10 w-full sm:w-auto sm:min-w-[230px] sm:max-w-xs cursor-pointer rounded-lg border border-input bg-background p-1 text-xs sm:text-sm text-muted-foreground transition-colors hover:border-border file:mr-3 file:h-full file:cursor-pointer file:rounded-md file:border-0 file:bg-muted file:px-3 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted/80"
                  />
                </div>
                {impCols.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      ["Kolom NISN*", mapNisn, setMapNisn],
                      ["Kolom Kategori IQ", mapIqCat, setMapIqCat],
                      ["Kolom Skor IQ", mapIqNum, setMapIqNum],
                      ["Kolom Gaya Belajar", mapStyle, setMapStyle],
                      ["Kolom Bakat Dominan", mapBakat, setMapBakat],
                      ["Kolom Rekomendasi", mapRekom, setMapRekom],
                    ].map(([lbl, val, setter]) => (
                      <label key={lbl as string} className="space-y-1">
                        <span className="text-muted-foreground">{lbl as string}</span>
                        <select
                          value={val as string}
                          onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                          className="w-full rounded border bg-background px-2 py-1"
                        >
                          <option value="">—</option>
                          {impCols.map((c) => <option key={c}>{c}</option>)}
                        </select>
                      </label>
                    ))}
                    <div className="col-span-full pt-1">
                      <Button type="button" size="sm" disabled={!mapNisn} onClick={jalankanImpor}>
                        Impor {impRows.length} Baris Psikotes
                      </Button>
                    </div>
                  </div>
                )}
                {impMsg && <p className="text-xs text-emerald-700">{impMsg}</p>}
              </div>
            </Panel>
          </div>
        )}

        <Panel title="Daftar Psikotes Siswa">
          <div className="mb-3">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama, NISN, atau kelas..."
              className="max-w-sm"
            />
          </div>
          <div className="max-h-[60vh] overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs">
                <tr>
                  <th className="p-2">Nama</th>
                  <th className="p-2">Rombel</th>
                  <th className="p-2">Kategori &amp; Skor IQ</th>
                  <th className="p-2">Gaya Belajar</th>
                  <th className="p-2">Bakat Dominan</th>
                  <th className="p-2">Rekomendasi Lembaga</th>
                  {isBK && <th className="p-2">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const rec = records.get(s.siswaId);
                  return (
                    <tr key={s.siswaId} className="border-t">
                      <td className="p-2 font-medium">{s.nama}</td>
                      <td className="p-2">{s.rombel}</td>
                      <td className="p-2">
                        {rec ? `${rec.iqCategory}${rec.iqScore ? ` (${rec.iqScore})` : ""}` : "—"}
                      </td>
                      <td className="p-2">{rec?.learningStyle ?? "—"}</td>
                      <td className="p-2 text-xs">{rec?.dominantAptitudes.join(", ") || "—"}</td>
                      <td className="p-2 text-xs">
                        {rec?.institutionRecommendation || "—"}
                        {rec?.pdfAttachmentUrl && (
                          <a href={rec.pdfAttachmentUrl} target="_blank" rel="noreferrer" className="ml-2 underline text-primary">
                            PDF
                          </a>
                        )}
                      </td>
                      {isBK && (
                        <td className="p-2 text-xs">
                          <button onClick={() => pilihSiswaEdit(s.siswaId)} className="rounded border px-2 py-0.5 hover:bg-muted">
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
