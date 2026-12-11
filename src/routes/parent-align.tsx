// /parent-align — Parent Alignment Hub tanpa login (untuk dibagikan ke WhatsApp orang tua) + 1-Page Parent PDF (v3.0).
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PRODI_LIST, SISWA, getProfilSekolah, getSiswaVersion, ptnById, subscribeSiswa } from "@/lib/data";
import { getPilihanTargetSiswa, subscribeTargetPilihan } from "@/lib/adapter-v1";
import { printReport } from "@/lib/export";
import {
  formatIpiRingkas,
  formatRupiah,
  formatUktRingkas,
  getPddiktiUrlForPtn,
  normalizeWebsiteUrl,
  resolveFinanceOfProdi,
} from "@/lib/ptn-finance";
import {
  dengarSemuaAlternativePathways,
  dengarSemuaParentAlignment,
  dengarSemuaProdiFinance,
  hitungExpectationGap,
  simpanParentAlignment,
} from "@/lib/v3-store";
import type { AlternativePathway, ParentAlignment, PtnProdiFinance } from "@/types/v3";

export const Route = createFileRoute("/parent-align")({
  validateSearch: (s: Record<string, unknown>) => ({
    siswa: typeof s.siswa === "string" ? s.siswa : undefined,
  }),
  component: HalamanParentAlign,
});

function HalamanParentAlign() {
  const { siswa: siswaIdParam } = Route.useSearch();
  const [syncVer, setSyncVer] = useState(() => getSiswaVersion());
  useEffect(() => {
    const bump = () => setSyncVer((v) => v + 1);
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeTargetPilihan(bump);
    return () => {
      u1();
      u2();
    };
  }, []);

  void syncVer;
  const profil = getProfilSekolah();
  const siswaTarget = SISWA.find((s) => s.id === siswaIdParam) ?? SISWA[0];
  const siswaId = siswaTarget?.id ?? "";
  // Untuk keamanan tanpa login, hanya tampilkan nama depan + kelas
  const namaSamaran = siswaTarget
    ? `${siswaTarget.nama.split(" ").slice(0, 2).join(" ")} (${siswaTarget.kelas})`
    : "Peserta Didik";

  const [existingMap, setExistingMap] = useState<Map<string, ParentAlignment>>(new Map());
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [altMap, setAltMap] = useState<Map<string, AlternativePathway>>(new Map());
  useEffect(() => dengarSemuaParentAlignment(setExistingMap), []);
  useEffect(() => dengarSemuaProdiFinance(setFinanceMap), []);
  useEffect(() => dengarSemuaAlternativePathways(setAltMap), []);

  const [parentName, setParentName] = useState("");
  const [expectedPath, setExpectedPath] = useState("SNBP / SNBT PTN");
  const [allowedRadius, setAllowedRadius] = useState<ParentAlignment["allowedRadius"]>("jawa_barat");
  const [maxUkt, setMaxUkt] = useState(5_000_000);
  const [biggestConcern, setBiggestConcern] = useState("");
  const [isFirstGen, setIsFirstGen] = useState(false);
  const [hasKipk, setHasKipk] = useState(false);
  const [savedDoc, setSavedDoc] = useState<ParentAlignment | null>(null);

  useEffect(() => {
    const ex = existingMap.get(siswaId);
    if (ex) {
      setParentName(ex.parentName ?? "");
      setExpectedPath(ex.parentExpectedPath);
      setAllowedRadius(ex.allowedRadius);
      setMaxUkt(ex.maxAffordableUkt);
      setBiggestConcern(ex.biggestConcern ?? "");
      setIsFirstGen(ex.isFirstGenCollege);
      setHasKipk(ex.hasKipkEligibility);
      setSavedDoc(ex);
    }
  }, [existingMap, siswaId]);

  const savedTarget = getPilihanTargetSiswa(siswaId);
  const p1Prodi = savedTarget?.p1ProdiId ? PRODI_LIST.find((p) => p.id === savedTarget.p1ProdiId) : undefined;
  const p1Ptn = p1Prodi ? ptnById(p1Prodi.ptnId) : undefined;
  const finP1 = p1Prodi ? resolveFinanceOfProdi(financeMap, p1Prodi, p1Ptn) : undefined;
  const altRec = altMap.get(siswaId);

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    const gap = hitungExpectationGap({
      parentExpectedPath: expectedPath,
      studentPrimaryPath: altRec?.primaryPath ?? (p1Prodi ? "SNBP" : undefined),
      allowedRadius,
      targetProvinsiP1: p1Ptn?.provinsi,
      maxAffordableUkt: maxUkt,
      targetUktMax: finP1?.uktMax,
      hasKipkEligibility: hasKipk,
    });
    const doc: ParentAlignment = {
      siswaId,
      parentName: parentName.trim() || undefined,
      parentExpectedPath: expectedPath,
      allowedRadius,
      maxAffordableUkt: maxUkt,
      biggestConcern: biggestConcern.trim() || undefined,
      isFirstGenCollege: isFirstGen,
      hasKipkEligibility: hasKipk,
      expectationGapLevel: gap,
      submittedAt: new Date().toISOString(),
    };
    await simpanParentAlignment(doc);
    setSavedDoc(doc);
  }

  return (
    <div className="min-h-screen bg-muted/20 p-4 sm:p-8">
      <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border bg-background p-6 shadow-sm print:border-none print:shadow-none">
        <header className="border-b pb-4">
          <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
            {profil.nama} · Bimbingan Konseling
          </p>
          <h1 className="mt-1 text-xl font-bold">Formulir Keselarasan Harapan Orang Tua &amp; Siswa</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Untuk Orang Tua/Wali dari: <b>{namaSamaran}</b> (Form tanpa login · 2 menit pengisian)
          </p>
        </header>

        <form onSubmit={submitForm} className="space-y-4 text-sm print:hidden">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Nama Orang Tua / Wali (opsional)</span>
            <input
              value={parentName}
              onChange={(e) => setParentName(e.target.value)}
              placeholder="Bapak / Ibu..."
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">1. Harapan Jalur Studi Lanjut Setelah Lulus</span>
            <select
              value={expectedPath}
              onChange={(e) => setExpectedPath(e.target.value)}
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
            >
              <option value="SNBP / SNBT PTN">Kuliah di PTN (SNBP / UTBK-SNBT)</option>
              <option value="PTKIN (UIN / IAIN)">Kuliah di PTKIN / Kampus Islam Negeri</option>
              <option value="Politeknik / Vokasi / Kedinasan">Politeknik / Vokasi / Sekolah Kedinasan</option>
              <option value="PTS / Kampus Swasta Terdekat">PTS Terdekat / Terjangkau</option>
              <option value="Kerja / BLK / Wirausaha">Langsung Kerja / Pelatihan BLK / Wirausaha</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">2. Jangkauan Lokasi Kampus yang Diizinkan</span>
            <select
              value={allowedRadius}
              onChange={(e) => setAllowedRadius(e.target.value as ParentAlignment["allowedRadius"])}
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
            >
              <option value="dalam_kota">Area Indramayu / Cirebon Sekitarnya</option>
              <option value="jawa_barat">Di Dalam Provinsi Jawa Barat</option>
              <option value="pulau_jawa">Luar Jabar (Masih Pulau Jawa)</option>
              <option value="nasional">Seluruh Indonesia</option>
            </select>
          </label>

          {p1Prodi && p1Ptn && finP1 && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-emerald-900 dark:text-emerald-200">
                  Acuan Biaya Resmi Target Ananda: {p1Ptn.singkatan} · {p1Prodi.nama}
                </b>
                <div className="flex gap-2 text-[11px]">
                  <a href={finP1.officialFeeUrl ?? normalizeWebsiteUrl(p1Ptn.website)} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    Portal Kampus ↗
                  </a>
                  <a href={finP1.pddiktiSearchUrl ?? getPddiktiUrlForPtn(p1Ptn)} target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">
                    PDDikti ↗
                  </a>
                </div>
              </div>
              <p className="text-muted-foreground">
                UKT SNBP/SNBT: <b className="text-foreground">{formatUktRingkas(finP1)}</b>/sem · IPI (khusus Mandiri): <b className="text-foreground">{formatIpiRingkas(finP1)}</b> · Est. Biaya Hidup: <b className="text-foreground">{formatRupiah(finP1.estimatedMonthlyLivingCost)}/bln</b>
                {finP1.acceptsKipk && finP1.kipkLivingAllowanceMonthly
                  ? ` · Bantuan Hidup KIP-K Klaster ${finP1.kipkLivingCluster ?? 2}: ${formatRupiah(finP1.kipkLivingAllowanceMonthly)}/bln`
                  : ""}
              </p>
              <p className="text-[10.5px] text-muted-foreground">
                Rujukan: {finP1.skRektorRef ?? finP1.dataSource} (UKT disesuaikan kemampuan ekonomi/slip gaji saat daftar ulang).
              </p>
              <p className="text-[10.5px] text-emerald-800 dark:text-emerald-300">
                <b>Jaminan Pembiayaan Resmi yang Dapat Dipantau:</b>{" "}
                {p1Ptn.jenis === "Kedinasan"
                  ? "Sekolah Kedinasan gratis UKT (APBN & ikatan dinas CPNS)."
                  : p1Ptn.jenis === "PTKIN"
                    ? "KIP-K Kemenag (Rp6,6 jt/sem), BIB Kemenag–LPDP (Pesantren/NSPP), JFLS Pemprov Jabar (KTP Jabar, rapor ≥ 80), NU Scholarship."
                    : "KIP-K Kemdiktisaintek (UKT + hidup s/d Rp1,4 jt/bln), JFLS Pemprov Jabar (KTP Jabar, rapor ≥ 80), Beasiswa Unggulan, atau Beasiswa BCA Sentul."}
              </p>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              3. Kemampuan Maksimal Biaya UKT per Semester (Rp)
            </span>
            <input
              type="number"
              step={500000}
              value={maxUkt}
              onChange={(e) => setMaxUkt(Number(e.target.value) || 0)}
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
            />
            <span className="text-[11px] text-muted-foreground">Terbaca: {formatRupiah(maxUkt)} / semester</span>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">4. Kekhawatiran / Pertimbangan Utama Keluarga</span>
            <input
              value={biggestConcern}
              onChange={(e) => setBiggestConcern(e.target.value)}
              placeholder="cth: Biaya kos, peluang kerja cepat, jarak dari rumah"
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
            />
          </label>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={hasKipk} onChange={(e) => setHasKipk(e.target.checked)} />
              Berencana mendaftar beasiswa KIP-Kuliah / Beasiswa Ekonomi
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={isFirstGen} onChange={(e) => setIsFirstGen(e.target.checked)} />
              Ananda adalah generasi pertama di keluarga yang melanjutkan ke perguruan tinggi (First-Gen)
            </label>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Simpan &amp; Hitung Keselarasan dengan Rencana Ananda
          </button>
        </form>

        {savedDoc && (
          <section className="space-y-3 rounded-xl border bg-muted/20 p-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Ringkasan Keselarasan 1-Halaman (Orang Tua &amp; BK)</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  savedDoc.expectationGapLevel === "aligned"
                    ? "bg-emerald-100 text-emerald-900"
                    : savedDoc.expectationGapLevel === "moderate_gap"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-rose-100 text-rose-900"
                }`}
              >
                {savedDoc.expectationGapLevel === "aligned"
                  ? "Selaras (Aligned)"
                  : savedDoc.expectationGapLevel === "moderate_gap"
                    ? "Perlu Diskusi Ringan"
                    : "Perlu Mediasi Keluarga BK"}
              </span>
            </div>
            <p>
              <b>Harapan Orang Tua:</b> {savedDoc.parentExpectedPath} · <b>Jangkauan Wilayah:</b> {savedDoc.allowedRadius} · <b>Kemampuan UKT:</b> {formatRupiah(savedDoc.maxAffordableUkt)}/sem
              {savedDoc.hasKipkEligibility && " · Prioritas Beasiswa KIP-K"}.
            </p>
            {savedDoc.biggestConcern && <p><b>Catatan Keluarga:</b> {savedDoc.biggestConcern}</p>}
            <p className="text-muted-foreground">
              Guru BK {profil.guruBK} ({profil.nama}) akan mendampingi ananda {namaSamaran} agar pilihan PTN/karir memadukan potensi bakat, kemampuan akademik, serta dukungan terbaik keluarga.
            </p>
            <div className="pt-2 print:hidden">
              <button
                type="button"
                onClick={printReport}
                className="rounded-md border bg-background px-3 py-1.5 font-semibold hover:bg-muted"
              >
                Cetak / Simpan 1-Halaman Ringkasan PDF
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
