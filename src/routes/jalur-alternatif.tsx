// /jalur-alternatif — 5 Jalur Terstruktur Pasca-SNBP & 1-Click Auto CV Builder (A4 PDF) (v3.0).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { PRODI_LIST, PTN_LIST, SISWA, getSiswaVersion, ptnById, subscribeSiswa, useProfilSekolah } from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getRekap } from "@/lib/analysis";
import { printReport } from "@/lib/export";
import { NAMA_TIPE, type Tipe } from "@/lib/riasec";
import { dengarHasilSiswa, type RiasecHasilDoc } from "@/lib/riasec-firestore";
import {
  OFFICIAL_PTN_PROFILES,
  formatIpiRingkas,
  formatRupiah,
  formatRupiahJuta,
  formatUktRingkas,
  getKipkAndLivingProfile,
  getPddiktiUrlForPtn,
  normalizeWebsiteUrl,
  resolveFinanceOfProdi,
} from "@/lib/ptn-finance";
import {
  dengarPsikotesSiswa,
  dengarSemuaAlternativePathways,
  dengarSemuaParentAlignment,
  dengarSemuaProdiFinance,
  dengarSemuaSnbtPlans,
  simpanAlternativePathway,
} from "@/lib/v3-store";
import type { AlternativePathway, AlternativePrimaryPath, ParentAlignment, PsikotesRecord, PtnProdiFinance, SnbtStrategyPlan } from "@/types/v3";

export const Route = createFileRoute("/jalur-alternatif")({ component: HalamanJalurAlternatif });

const BEASISWA_LIST = [
  "KIP-Kuliah Pemerintah (PTN / PTS)",
  "Beasiswa LP Ma'arif NU",
  "Jabar Future Leaders Scholarship (JFLS)",
  "Beasiswa Pemda Indramayu / Baznas",
  "Beasiswa Unggulan Kemendikbudristek",
  "Beasiswa Tahfidz & Prestasi Kampus",
];

const PTS_MITRA = [
  { nama: "Telkom University (Bandung)", kluster: "Informatika, Teknik, Bisnis Digital", kipk: true },
  { nama: "Universitas Muhammadiyah Yogyakarta (UMY)", kluster: "Kedokteran, Farmasi, HI, Teknik", kipk: true },
  { nama: "Universitas Swadaya Gunung Jati (UGJ Cirebon)", kluster: "Kedokteran, Hukum, Manajemen", kipk: true },
  { nama: "ITPB Akamigas Balongan (Indramayu)", kluster: "Perminyakan, K3, Teknik Lingkungan", kipk: true },
  { nama: "Universitas Wiralodra (UNWIR Indramayu)", kluster: "Hukum, Manajemen, Kesehatan, Keguruan", kipk: true },
  { nama: "STIKES Indramayu", kluster: "Keperawatan, Kesehatan Masyarakat", kipk: true },
];

function HalamanJalurAlternatif() {
  const { session } = useAuth();
  const profil = useProfilSekolah();
  const [syncVer, setSyncVer] = useState(() => getSiswaVersion() + getNilaiVersion());
  useEffect(() => {
    const bump = () => setSyncVer(getSiswaVersion() + getNilaiVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    return () => {
      u1();
      u2();
    };
  }, []);

  const rekapAll = useMemo(() => {
    void syncVer;
    return getRekap();
  }, [syncVer]);
  const isSiswa = session?.role === "siswa";

  const [siswaId, setSiswaId] = useState(() =>
    isSiswa && session?.siswaId ? session.siswaId : (SISWA[0]?.id ?? ""),
  );
  useEffect(() => {
    if (isSiswa && session?.siswaId) setSiswaId(session.siswaId);
  }, [isSiswa, session?.siswaId]);

  const rekap = rekapAll.find((r) => r.siswa.id === siswaId) ?? rekapAll[0];
  const [altMap, setAltMap] = useState<Map<string, AlternativePathway>>(new Map());
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [parentMap, setParentMap] = useState<Map<string, ParentAlignment>>(new Map());
  const [snbtMap, setSnbtMap] = useState<Map<string, SnbtStrategyPlan>>(new Map());
  const [riasecDocs, setRiasecDocs] = useState<RiasecHasilDoc[]>([]);
  const [psiRec, setPsiRec] = useState<PsikotesRecord | undefined>();
  const [tab, setTab] = useState<"ptkin" | "mandiri" | "vokasi" | "pts" | "cv">("ptkin");
  const [showCvPrint, setShowCvPrint] = useState(false);

  const [primaryPath, setPrimaryPath] = useState<AlternativePrimaryPath>("PTKIN");
  const [scholarships, setScholarships] = useState<string[]>([]);
  const [physicalOk, setPhysicalOk] = useState(false);
  const [readiness, setReadiness] = useState<AlternativePathway["readinessStatus"]>("belum_mulai");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => dengarSemuaAlternativePathways(setAltMap), []);
  useEffect(() => dengarSemuaProdiFinance(setFinanceMap), []);
  useEffect(() => dengarSemuaParentAlignment(setParentMap), []);
  useEffect(() => dengarSemuaSnbtPlans(setSnbtMap), []);
  useEffect(() => (rekap ? dengarHasilSiswa(rekap.siswa.id, setRiasecDocs) : undefined), [rekap?.siswa.id]);
  useEffect(() => (rekap ? dengarPsikotesSiswa(rekap.siswa.id, setPsiRec) : undefined), [rekap?.siswa.id]);

  useEffect(() => {
    const a = altMap.get(siswaId);
    setPrimaryPath(a?.primaryPath ?? "PTKIN");
    setScholarships(a?.targetScholarships ?? []);
    setPhysicalOk(Boolean(a?.physicalChecklistOk));
    setReadiness(a?.readinessStatus ?? "belum_mulai");
    setNotes(a?.careerNotes ?? "");
  }, [siswaId, altMap]);

  const latestRiasec = riasecDocs.filter((h) => !h.flagTesUlang).at(-1);

  const ptkinProdis = useMemo(
    () => {
      void syncVer;
      return PRODI_LIST.filter((p) => ptnById(p.ptnId)?.jenis === "PTKIN")
        .slice(0, 12)
        .map((p) => ({ p, ptn: ptnById(p.ptnId)! }));
    },
    [syncVer],
  );

  const mandiriRamah = useMemo(
    () => {
      void syncVer;
      return PRODI_LIST.filter((p) => {
        const ptn = ptnById(p.ptnId);
        const fin = resolveFinanceOfProdi(financeMap, p, ptn);
        return (fin.ipiMandiriMin ?? 0) <= 15_000_000 && fin.acceptsKipk;
      })
        .slice(0, 12)
        .map((p) => ({ p, ptn: ptnById(p.ptnId)!, fin: resolveFinanceOfProdi(financeMap, p, ptnById(p.ptnId)) }));
    },
    [syncVer, financeMap],
  );

  const vokasiKedinasan = useMemo(
    () => {
      void syncVer;
      return PTN_LIST.filter((p) => p.jenis === "Politeknik" || p.jenis === "Kedinasan").slice(0, 14);
    },
    [syncVer],
  );
  const parentAlign = parentMap.get(siswaId);
  const snbtPlan = snbtMap.get(siswaId);

  async function simpanJalur() {
    await simpanAlternativePathway({
      siswaId,
      primaryPath,
      targetScholarships: scholarships,
      physicalChecklistOk: physicalOk,
      readinessStatus: readiness,
      careerNotes: notes,
      updatedAt: new Date().toISOString(),
    });
    setMsg("Rencana jalur alternatif & beasiswa tersimpan.");
  }

  const s = rekap.siswa;

  return (
    <AppShell>
      {/* Print-only atau Preview CV A4 Modern */}
      <div className={showCvPrint ? "mb-8 block" : "hidden print:block"}>
        <div className="mx-auto max-w-[210mm] rounded-xl border bg-white p-8 text-neutral-900 shadow-sm print:border-none print:shadow-none">
          <div className="flex items-start justify-between border-b-2 border-emerald-700 pb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950">{s.nama}</h2>
              <p className="text-xs text-neutral-600 mt-0.5">
                Lulusan {profil.nama} · Jurusan {s.jurusan} ({s.kelas})
              </p>
              <p className="text-xs text-neutral-600">
                {s.alamat} · HP: {s.hp || "—"} · NISN: {s.nisn}
              </p>
            </div>
            <div className="text-right text-xs">
              {latestRiasec && (
                <div className="rounded-lg bg-emerald-50 px-3 py-1.5 border border-emerald-200">
                  <span className="font-semibold text-emerald-900">Profil Minat Holland: {latestRiasec.kode}</span>
                  <div className="text-[11px] text-emerald-800">
                    {latestRiasec.kode
                      .split("")
                      .map((k) => NAMA_TIPE[k as Tipe]?.nama)
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2 text-xs">
            <div className="space-y-3">
              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1">
                Ringkasan Akademik &amp; Potensi
              </h3>
              <p>Rata-rata Nilai Rapor (S1–S4): <b>{rekap.skor.toFixed(1)}</b> ({rekap.trendLabel})</p>
              <p>Mapel Unggulan: <b>{rekap.terkuat.mapel}</b> ({rekap.terkuat.nilai})</p>
              {psiRec && (
                <p>
                  Gaya Belajar: <b>{psiRec.learningStyle}</b> · Bakat: <b>{psiRec.dominantAptitudes.join(", ")}</b>
                </p>
              )}

              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1 pt-2">
                Pengalaman Organisasi &amp; Kepemimpinan
              </h3>
              {s.organisasi.length ? (
                <ul className="list-disc pl-4 space-y-1">
                  {s.organisasi.map((o, i) => <li key={i}>{o}</li>)}
                </ul>
              ) : (
                <p className="text-neutral-500 italic">Aktif kegiatan belajar &amp; ekstrakurikuler sekolah.</p>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1">
                Prestasi &amp; Penghargaan
              </h3>
              {s.prestasi.length ? (
                <ul className="list-disc pl-4 space-y-1">
                  {s.prestasi.map((p, i) => <li key={i}>{p}</li>)}
                </ul>
              ) : (
                <p className="text-neutral-500 italic">Portofolio akademik siap dilengkapi dengan sertifikat pelatihan/BLK.</p>
              )}

              <h3 className="font-bold uppercase tracking-wider text-emerald-800 border-b pb-1 pt-2">
                Fokus Rencana Karir &amp; Studi
              </h3>
              <p>Jalur Fokus: <b>{primaryPath}</b> · Kesiapan: <b>{readiness}</b></p>
              {notes && <p className="text-neutral-700">{notes}</p>}
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={() => setShowCvPrint(false)}>
              Tutup Preview
            </Button>
            <Button size="sm" onClick={printReport}>
              Cetak / Simpan CV A4 PDF
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-6 print:hidden">
        <PageHeader
          title="Jalur Alternatif Terstruktur & Auto CV Builder"
          description="Routing PTKIN, Mandiri Ramah Biaya, Vokasi/Kedinasan, PTS + Beasiswa, Kerja/Wirausaha, dan generator CV PDF 1-Klik."
          badge="5 Jalur + CV A4"
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowCvPrint((v) => !v)}>
                {showCvPrint ? "Tutup Preview CV" : "1-Klik Buat CV A4 (PDF)"}
              </Button>
              <Button size="sm" onClick={simpanJalur}>
                Simpan Rencana Jalur
              </Button>
            </div>
          }
        />

        {!isSiswa && (
          <Panel title="Pilih Siswa">
            <select
              value={siswaId}
              onChange={(e) => setSiswaId(e.target.value)}
              className="w-full max-w-md rounded-md border bg-background px-3 py-2 text-sm"
            >
              {rekapAll.map((r) => (
                <option key={r.siswa.id} value={r.siswa.id}>
                  {r.siswa.nama} ({r.siswa.kelas})
                </option>
              ))}
            </select>
          </Panel>
        )}

        <Panel
          title="Penetapan Jalur Utama & Progres Siswa"
          description={
            parentAlign || snbtPlan
              ? `Hub Ortu: ${parentAlign ? `${parentAlign.parentExpectedPath} · Maks UKT ${formatRupiahJuta(parentAlign.maxAffordableUkt)}${parentAlign.hasKipkEligibility ? " (KIP-K)" : ""}` : "Belum diisi"} · Strategi SNBT: ${snbtPlan ? `${snbtPlan.choices.length} pilihan` : "Belum disusun"}`
              : undefined
          }
        >
          <div className="grid gap-3 md:grid-cols-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-muted-foreground">Jalur Alternatif Fokus</span>
              <select
                value={primaryPath}
                onChange={(e) => setPrimaryPath(e.target.value as AlternativePrimaryPath)}
                className="w-full rounded-md border bg-background px-2.5 py-2"
              >
                <option value="PTKIN">SPAN-PTKIN &amp; UM-PTKIN</option>
                <option value="MANDIRI">Seleksi Mandiri PTN Ramah Biaya</option>
                <option value="VOKASI_KEDINASAN">Politeknik, Vokasi &amp; Kedinasan</option>
                <option value="PTS">PTS Unggulan &amp; Beasiswa</option>
                <option value="KERJA_WIRAUSAHA">Kerja, BLK, Sertifikasi &amp; Wirausaha</option>
                <option value="GAP_YEAR">Gap Year Terstruktur</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-muted-foreground">Status Kesiapan</span>
              <select
                value={readiness}
                onChange={(e) => setReadiness(e.target.value as AlternativePathway["readinessStatus"])}
                className="w-full rounded-md border bg-background px-2.5 py-2"
              >
                <option value="belum_mulai">Belum Mulai</option>
                <option value="proses">Sedang Riset &amp; Berkas</option>
                <option value="terdaftar">Sudah Mendaftar</option>
                <option value="diterima">Diterima</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-muted-foreground">Catatan Rencana Karir</span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="cth: Fokus UIN Cirebon & JFLS"
                className="w-full rounded-md border bg-background px-2.5 py-2"
              />
            </label>
          </div>
          {msg && <p role="status" className="mt-2 text-xs font-medium text-emerald-700">{msg}</p>}
        </Panel>

        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ["ptkin", "1. PTKIN (SPAN & UM)"],
            ["mandiri", "2. Mandiri PTN Ramah Biaya"],
            ["vokasi", "3. Politeknik & Kedinasan (R/C/I)"],
            ["pts", "4. PTS & Radar Beasiswa"],
            ["cv", "5. Kerja, BLK, Wirausaha & CV PDF"],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-lg border px-3 py-2 font-semibold ${
                tab === k ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {tab === "ptkin" && (
          <Panel
            title="Jalur PTKIN (SPAN-PTKIN & UM-PTKIN)"
            description="Jembatan langsung menuju kampus Islam negeri berbasis PDSS & ujian SSE tanpa memengaruhi kuota SNBP."
            actions={
              !isSiswa ? (
                <Link to="/span" className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                  Buka Berkas PDSS SPAN (/span) →
                </Link>
              ) : undefined
            }
          >
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {ptkinProdis.map(({ p, ptn }) => {
                const fin = resolveFinanceOfProdi(financeMap, p, ptn);
                return (
                  <div key={p.id} className="rounded-lg border p-3 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="font-bold">{ptn.singkatan} · {ptn.provinsi}</p>
                      <Pill tone="success">KIP-K Kl.{fin.kipkLivingCluster ?? 2}</Pill>
                    </div>
                    <p className="font-medium text-sm">{p.nama}</p>
                    <p className="text-muted-foreground">
                      UKT: <b>{formatUktRingkas(fin)}</b> · {formatIpiRingkas(fin)}
                    </p>
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground pt-0.5">
                      <span>{fin.skRektorRef ?? "KMA RI No. 368/2024"}</span>
                      <a href={fin.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                        Portal ↗
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        )}

        {tab === "mandiri" && (
          <Panel
            title="Seleksi Mandiri PTN Ramah Biaya (IPI Terjangkau / KIP-K)"
            description="Menampilkan jalur mandiri dengan IPI awal terjangkau (≤ Rp 15 jt) atau kampus sistem UKT murni tanpa uang pangkal, didukung rujukan SK Rektor & KIP-K."
          >
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {mandiriRamah.map(({ p, ptn, fin }) => (
                <div key={p.id} className="rounded-lg border p-3 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold">{ptn.singkatan}</span>
                    <Pill tone="success">KIP-K {formatRupiah(fin.kipkLivingAllowanceMonthly ?? 950_000)}/bln</Pill>
                  </div>
                  <p className="font-medium text-sm">{p.nama}</p>
                  <p className="text-muted-foreground">
                    UKT <b>{formatUktRingkas(fin)}</b> · IPI: {formatIpiRingkas(fin)}
                  </p>
                  <div className="flex items-center justify-between text-[10.5px] text-muted-foreground pt-0.5">
                    <span className="truncate max-w-[190px]">{fin.skRektorRef ?? fin.dataSource}</span>
                    <a href={fin.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline shrink-0">
                      Portal ↗
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        )}

        {tab === "vokasi" && (
          <Panel
            title="Politeknik, Vokasi & Sekolah Kedinasan (R · C · I)"
            description="Cocok untuk profil Realistik, Konvensional, dan Investigatif dengan praktik kerja & ikatan dinas CPNS."
          >
            <label className="mb-3 flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" checked={physicalOk} onChange={(e) => setPhysicalOk(e.target.checked)} />
              Saya sudah memeriksa syarat fisik Kedinasan (tinggi badan, bebas buta warna, kesamaptaan &amp; latihan SKD TWK/TIU/TKP)
            </label>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {vokasiKedinasan.map((ptn) => {
                const prof = OFFICIAL_PTN_PROFILES[ptn.id];
                const living = getKipkAndLivingProfile(ptn);
                const firstBand = prof ? Object.values(prof.bands)[0] : undefined;
                return (
                  <div key={ptn.id} className="rounded-lg border p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <Pill tone={ptn.jenis === "Kedinasan" ? "warning" : "info"}>{ptn.jenis}</Pill>
                      {ptn.jenis === "Kedinasan" ? (
                        <Pill tone="success">Gratis Kuliah APBN</Pill>
                      ) : (
                        <Pill tone="muted">KIP-K Kl.{living.cluster}</Pill>
                      )}
                    </div>
                    <p className="font-bold text-sm">{ptn.nama}</p>
                    <p className="text-muted-foreground">{ptn.provinsi} · Akreditasi {ptn.akreditasi}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {ptn.jenis === "Kedinasan"
                        ? (prof?.bktNote ?? "Kuliah dibiayai penuh APBN & ikatan dinas CPNS.")
                        : firstBand
                          ? `UKT ${formatRupiahJuta(firstBand[0])} – ${formatRupiahJuta(firstBand[1])} · IPI Mandiri ${firstBand[2] === 0 ? "Rp 0" : formatRupiahJuta(firstBand[2])}`
                          : `Acuan SSBOPT Vokasi · Est. hidup ${formatRupiah(living.estimatedMonthlyLivingCost)}/bln`}
                    </p>
                    <div className="flex items-center gap-3 text-[10.5px]">
                      <a href={prof?.officialFeeUrl ?? normalizeWebsiteUrl(ptn.website)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                        Portal Resmi ↗
                      </a>
                      <a href={getPddiktiUrlForPtn(ptn)} target="_blank" rel="noopener noreferrer" className="text-sky-700 dark:text-sky-300 hover:underline">
                        Cek PDDikti ↗
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        )}

        {tab === "pts" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="PTS Mitra & Rekomendasi Jejak Alumni">
              <div className="space-y-2 text-xs">
                {PTS_MITRA.map((pts) => (
                  <div key={pts.nama} className="rounded-lg border p-2.5 flex justify-between items-center">
                    <div>
                      <p className="font-bold">{pts.nama}</p>
                      <p className="text-muted-foreground">{pts.kluster}</p>
                    </div>
                    {pts.kipk && <Pill tone="success">KIP-K PTS</Pill>}
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title="Radar Target Beasiswa">
              <div className="space-y-2 text-xs">
                {BEASISWA_LIST.map((b) => (
                  <label key={b} className="flex items-center gap-2 rounded border p-2 cursor-pointer hover:bg-muted/30">
                    <input
                      type="checkbox"
                      checked={scholarships.includes(b)}
                      onChange={(e) =>
                        setScholarships(
                          e.target.checked ? [...scholarships, b] : scholarships.filter((x) => x !== b),
                        )
                      }
                    />
                    <span>{b}</span>
                  </label>
                ))}
              </div>
            </Panel>
          </div>
        )}

        {tab === "cv" && (
          <Panel
            title="Jalur Kerja, BLK, Sertifikasi, Wirausaha & CV Siap Lamar"
            description="Gunakan tombol di bawah untuk mencetak atau menyimpan CV Portofolio modern (A4 PDF) yang ditarik otomatis dari biodata, prestasi, dan kekuatan RIASEC."
          >
            <div className="space-y-3 text-sm">
              <ul className="list-disc pl-5 text-xs space-y-1 text-muted-foreground">
                <li><b>Balai Latihan Kerja (BLK) &amp; Sertifikasi BNSP:</b> Teknologi Informasi, Otomotif, Desain Grafis, Administrasi Perkantoran, Kesehatan.</li>
                <li><b>Gap Year Terstruktur:</b> Magang/sertifikasi skill 6–12 bulan sambil sprint target IRT UTBK tahun depan.</li>
                <li><b>Wirausaha Pemula:</b> Memanfaatkan kekuatan profil <i>Enterprising (E)</i> / <i>Realistic (R)</i> melalui inkubasi UMKM lokal.</li>
              </ul>
              <Button size="sm" onClick={() => setShowCvPrint(true)}>
                Pratinjau &amp; Cetak CV Portofolio (A4 PDF)
              </Button>
            </div>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
