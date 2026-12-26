import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  CalendarDays,
  Eye,
  EyeOff,
  GraduationCap,
  LineChart as LineChartIcon,
  Sparkle,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { EligibleBadge, PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import {
  PRODI_LIST,
  SEMESTERS,
  getSiswaVersion,
  ptnById,
  saveProfilSekolah,
  subscribeSiswa,
  useProfilSekolah,
} from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getActiveJadwal, evaluateStatusJadwal, loadCustomJadwal, subscribeJadwal } from "@/lib/jadwal";
import { getRekap, getRekapVersion, prediksi, subscribeRekap } from "@/lib/analysis";
import { KartuRingkasV2 } from "@/components/riasec/KartuRingkasV2";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard BK — SMART SNBP AI SMA NU Kaplongan" },
      {
        name: "description",
        content:
          "Dashboard AI monitoring SNBP, SNBT, eligible, ranking, dan peluang PTN siswa kelas XII SMA NU Kaplongan secara real-time.",
      },
      { property: "og:title", content: "Dashboard BK — SMART SNBP AI" },
      {
        property: "og:description",
        content:
          "Monitoring eligible, ranking, tren nilai murni semester 1-5, dan prediksi peluang PTN dalam satu dashboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const profil = useProfilSekolah();
  const { session } = useAuth();
  const isGuruBK = session?.role === "admin_bk";
  const showEligible = Boolean(profil.tampilkanEligible);
  const [persen, setPersen] = useState(profil.kuotaSnbpPersen || 40);
  const [dataVer, setDataVer] = useState(() => getSiswaVersion() + getNilaiVersion());
  const [jadwalVer, setJadwalVer] = useState(0);

  useEffect(() => {
    setPersen(profil.kuotaSnbpPersen || 40);
  }, [profil.kuotaSnbpPersen]);

  useEffect(() => {
    loadCustomJadwal();
    const bump = () => setDataVer(getSiswaVersion() + getNilaiVersion() + getRekapVersion());
    const unsubSiswa = subscribeSiswa(bump);
    const unsubNilai = subscribeNilai(bump);
    const unsubRekap = subscribeRekap(bump);
    const unsubJadwal = subscribeJadwal(() => setJadwalVer((v) => v + 1));
    return () => {
      unsubSiswa();
      unsubNilai();
      unsubRekap();
      unsubJadwal();
    };
  }, []);

  const rekap = useMemo(() => (dataVer >= 0 ? getRekap(persen) : []), [persen, dataVer]);
  const jadwalAktifDashboard = useMemo(() => {
    void jadwalVer;
    return getActiveJadwal().items.slice(0, 4);
  }, [jadwalVer]);

  const ipa = rekap.filter((r) => r.siswa.jurusan === "IPA");
  const ips = rekap.filter((r) => r.siswa.jurusan === "IPS");
  const eligible = rekap.filter((r) => r.eligible === "Eligible");
  const cadangan = rekap.filter((r) => r.eligible === "Cadangan");
  const risiko = rekap.filter((r) => r.risiko).slice(0, 8);

  const grafikSemester = SEMESTERS.map((s) => ({
    semester: `Sem ${s}`,
    Sekolah: round(avg(rekap.map((r) => r.perSemester?.find((p) => p.semester === s)?.nilai ?? r.perSemester?.[s - 1]?.nilai ?? 0))),
    IPA: round(avg(ipa.map((r) => r.perSemester?.find((p) => p.semester === s)?.nilai ?? r.perSemester?.[s - 1]?.nilai ?? 0))),
    IPS: round(avg(ips.map((r) => r.perSemester?.find((p) => p.semester === s)?.nilai ?? r.perSemester?.[s - 1]?.nilai ?? 0))),
  }));

  // Peluang & sebaran: prodi rekomendasi terbaik tiap siswa eligible (pool prodi prioritas regional & mitra alumni terkurasi)
  const kandidatPool = useMemo(() => {
    void dataVer;
    const ptnPrioritas = new Set([
      "polindra", "unpad", "itb", "ipb", "upi", "uinsgd", "uinsiber", "polban", "unsil",
      "unsoed", "undip", "uns", "ugm", "ui", "ub", "unair",
    ]);
    const pick = (rumpun: "Saintek" | "Soshum") => {
      const candidates = PRODI_LIST.filter(
        (p) => p.rumpun === rumpun && ptnPrioritas.has(p.ptnId.toLowerCase()),
      );
      const source = candidates.length >= 20 ? candidates : PRODI_LIST.filter((p) => p.rumpun === rumpun);
      // Ambil maksimal 28 prodi representatif beragam PTN agar slider & muatan awal sangat responsif
      const perPtn = new Map<string, number>();
      const picked: typeof source = [];
      for (const p of source) {
        const cnt = perPtn.get(p.ptnId) ?? 0;
        if (cnt >= 2) continue;
        perPtn.set(p.ptnId, cnt + 1);
        picked.push(p);
        if (picked.length >= 28) break;
      }
      return picked;
    };
    return {
      Saintek: pick("Saintek"),
      Soshum: pick("Soshum"),
    };
  }, [dataVer]);

  const rekomendasi = useMemo(() => {
    return eligible.slice(0, 30).map((r) => {
      const rumpun = r.siswa.jurusan === "IPA" ? "Saintek" : "Soshum";
      const kandidat = kandidatPool[rumpun];
      let best = { prodi: kandidat[0] ?? PRODI_LIST[0], peluang: 0 };
      for (const p of kandidat) {
        const h = prediksi(r, p);
        if (h.peluang > best.peluang) best = { prodi: p, peluang: h.peluang };
      }
      return { rekap: r, ...best };
    });
  }, [eligible, kandidatPool]);

  const prodiFavorit = topCount(rekomendasi.map((r) => r.prodi.nama)).slice(0, 6);
  const ptnFavorit = topCount(
    rekomendasi.map((r) => ptnById(r.prodi.ptnId)?.singkatan ?? "-"),
  ).slice(0, 6);
  const sebaranProvinsi = topCount(
    rekomendasi.map((r) => ptnById(r.prodi.ptnId)?.provinsi ?? "-"),
  ).slice(0, 5);
  const rataPeluang = round(avg(rekomendasi.map((r) => r.peluang)));

  const chartColors = [
    "var(--color-chart-1)",
    "var(--color-chart-2)",
    "var(--color-chart-3)",
    "var(--color-chart-4)",
    "var(--color-chart-5)",
  ];

  return (
    <AppShell>
      <PageHeader
        title="Dashboard Bimbingan Konseling"
        description="Monitoring peluang SNBP, SNBT, dan karier siswa kelas XII."
        badge="SNBP & SNBT"
        actions={
          <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-card/95 px-4 py-2 shadow-2xs">
            <span className="text-xs font-semibold text-muted-foreground">Kuota eligible:</span>
            <input
              type="range"
              min={10}
              max={75}
              step={5}
              value={persen}
              onChange={(e) => setPersen(Number(e.target.value))}
              className="w-28 accent-emerald-600"
            />
            <span className="font-display text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {persen}%
            </span>
          </div>
        }
      />

      {/* Banner Identitas Lembaga & Logo Resmi */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/80 bg-gradient-to-r from-emerald-500/10 via-card to-primary/5 p-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-700/20 bg-white p-1 shadow-sm ring-2 ring-emerald-800/10">
            <img
              src={profil.logoUrl || "/logo-smanu.jpg"}
              alt={`Logo ${profil.nama}`}
              className="size-full object-contain"
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-foreground sm:text-lg">{profil.nama}</h2>
              <Pill tone="success">Akreditasi {profil.akreditasi}</Pill>
              <Pill tone="info">NPSN: {profil.npsn}</Pill>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {profil.yayasan} · {profil.alamat}, Kec. {profil.kecamatan}, {profil.kabupaten}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="text-left sm:text-right">
            <p className="font-semibold text-foreground">Guru Pembimbing BK</p>
            <p className="text-muted-foreground">{profil.guruBK}</p>
          </div>
          <div className="hidden h-8 w-px bg-border sm:block" />
          <div className="text-left sm:text-right">
            <p className="font-semibold text-foreground">Kepala Sekolah</p>
            <p className="text-muted-foreground">{profil.kepalaSekolah}</p>
          </div>
        </div>
      </div>

      {/* Banner Kontrol Pengumuman Eligible (Khusus Guru BK) */}
      {isGuruBK && (
        <div
          className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-2xs ${
            showEligible
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200"
              : "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {showEligible ? (
              <Eye className="size-4 shrink-0 text-emerald-600" />
            ) : (
              <EyeOff className="size-4 shrink-0 text-amber-600" />
            )}
            <span>
              {showEligible
                ? "Status & Peringkat Siswa Eligible saat ini DITAMPILKAN (Sudah Diumumkan)."
                : "Status & Peringkat Siswa Eligible saat ini DISEMBUNYIKAN sementara (Belum Diumumkan)."}
            </span>
          </div>
          <button
            type="button"
            onClick={() => saveProfilSekolah({ tampilkanEligible: !showEligible })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold shadow-xs transition-colors ${
              showEligible
                ? "bg-amber-600 text-white hover:bg-amber-700"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            {showEligible ? (
              <>
                <EyeOff className="size-3.5" /> Sembunyikan Eligible
              </>
            ) : (
              <>
                <Eye className="size-3.5" /> Umumkan / Tampilkan Eligible
              </>
            )}
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Siswa Kelas XII"
          value={rekap.length}
          hint={`${ipa.length} IPA · ${ips.length} IPS`}
          icon={<Users className="size-4.5" />}
        />
        <StatCard
          label="Siswa Eligible"
          value={showEligible ? eligible.length : "Disembunyikan"}
          hint={showEligible ? `${cadangan.length} cadangan · kuota ${persen}%` : "Menunggu pengumuman resmi"}
          icon={<Award className="size-4.5" />}
          tone={showEligible ? "success" : "warning"}
        />
        <StatCard
          label="Rata-rata Peluang SNBP"
          value={`${rataPeluang}%`}
          hint="Prodi rekomendasi terbaik tiap siswa eligible"
          icon={<Sparkle className="size-4.5" />}
          tone="info"
        />
        <StatCard
          label="Siswa Berisiko"
          value={rekap.filter((r) => r.risiko).length}
          hint="Tren turun atau skor di bawah 75"
          icon={<AlertTriangle className="size-4.5" />}
          tone="warning"
        />
      </div>

      <div className="mt-5">
        <KartuRingkasV2 />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-3">
        <Panel
          title="Perkembangan Nilai Murni Semester 1-5"
          description="Rata-rata seluruh mata pelajaran per angkatan dan per jurusan"
          className="xl:col-span-2"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={grafikSemester}>
                <CartesianGrid strokeDasharray="4 4" stroke="var(--color-border)" />
                <XAxis dataKey="semester" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis domain={[70, 95]} tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="Sekolah" stroke="var(--color-chart-1)" strokeWidth={3} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="IPA" stroke="var(--color-chart-2)" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="IPS" stroke="var(--color-chart-4)" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Sebaran Provinsi PTN Rekomendasi" description="Berdasarkan prodi peluang tertinggi">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sebaranProvinsi}
                  dataKey="jumlah"
                  nameKey="nama"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={3}
                >
                  {sebaranProvinsi.map((_, i) => (
                    <Cell key={i} fill={chartColors[i % chartColors.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-2 space-y-1 text-xs">
            {sebaranProvinsi.map((p, i) => (
              <li key={p.nama} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ background: chartColors[i % chartColors.length] }}
                  />
                  {p.nama}
                </span>
                <span className="font-semibold">{p.jumlah}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel title="Jurusan Favorit" description="Prodi rekomendasi AI terbanyak">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={prodiFavorit} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid strokeDasharray="4 4" stroke="var(--color-border)" horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis type="category" dataKey="nama" width={140} tickLine={false} axisLine={false} fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="jumlah" fill="var(--color-chart-1)" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="PTN Favorit" description="Distribusi kampus tujuan hasil analisis AI">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ptnFavorit}>
                <CartesianGrid strokeDasharray="4 4" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="nama" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="jumlah" fill="var(--color-chart-3)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Panel
          title={showEligible ? `Top ${Math.min(40, eligible.length)} Siswa Eligible` : "Daftar Siswa Eligible (Disembunyikan)"}
          description={showEligible ? "Ranking sekolah berdasarkan nilai murni rapor" : "Akan ditampilkan kembali setelah pengumuman resmi oleh Guru BK"}
          className="xl:col-span-2"
        >
          {showEligible ? (
            <div tabIndex={0} role="region" aria-label="Daftar top siswa eligible" className="max-h-96 overflow-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted/95">
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Nama</th>
                    <th className="px-3 py-2">Kelas</th>
                    <th className="px-3 py-2">Skor</th>
                    <th className="px-3 py-2">Tren</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {eligible.slice(0, 40).map((r) => (
                    <tr key={r.siswa.id} className="border-t border-border/70 hover:bg-muted/50">
                      <td className="px-3 py-2 font-semibold text-muted-foreground">{r.rankSekolah}</td>
                      <td className="px-3 py-2">
                        <Link
                          to="/siswa/$siswaId"
                          params={{ siswaId: r.siswa.id }}
                          className="font-medium text-primary hover:underline"
                        >
                          {r.siswa.nama}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{r.siswa.kelas}</td>
                      <td className="px-3 py-2 font-semibold">{r.skor.toFixed(2)}</td>
                      <td className="px-3 py-2">
                        <Pill tone={r.trendLabel === "Naik" ? "success" : r.trendLabel === "Turun" ? "danger" : "muted"}>
                          {r.trendLabel} {r.trend > 0 ? "+" : ""}
                          {r.trend}
                        </Pill>
                      </td>
                      <td className="px-3 py-2">
                        <EligibleBadge status={r.eligible} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 py-12 px-4 text-center">
              <EyeOff className="size-8 text-amber-600 mb-2" />
              <p className="text-sm font-bold text-foreground">Daftar & Peringkat Siswa Eligible Disembunyikan Sementara</p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Status kelayakan eligible saat ini belum diumumkan. Guru BK dapat menampilkannya kembali kapan saja melalui tombol pengumuman di atas.
              </p>
            </div>
          )}
        </Panel>

        <div className="space-y-5">
          {showEligible ? (
            <>
              <Panel title="Top 10 IPA" description="Ranking jurusan IPA">
                <RankList items={ipa.slice(0, 10)} />
              </Panel>
              <Panel title="Top 10 IPS" description="Ranking jurusan IPS">
                <RankList items={ips.slice(0, 10)} />
              </Panel>
            </>
          ) : (
            <Panel title="Peringkat Jurusan" description="Menunggu pengumuman">
              <p className="py-6 text-center text-xs text-muted-foreground">
                Peringkat Top 10 IPA & IPS disembunyikan sampai status eligible diumumkan.
              </p>
            </Panel>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel
          title="Early Warning — Siswa Berisiko"
          description="Perlu pendampingan BK segera"
        >
          <ul className="space-y-2">
            {risiko.map((r) => (
              <li
                key={r.siswa.id}
                className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <Link
                    to="/siswa/$siswaId"
                    params={{ siswaId: r.siswa.id }}
                    className="font-medium hover:text-primary"
                  >
                    {r.siswa.nama}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {r.siswa.kelas} · terlemah {r.terlemah.mapel} ({r.terlemah.nilai})
                  </p>
                </div>
                <Pill tone="danger">
                  {r.trend > 0 ? "+" : ""}
                  {r.trend} poin
                </Pill>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Rekomendasi AI untuk Guru BK" description="Ringkasan otomatis angkatan ini">
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3">
              <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                {eligible.length} siswa masuk kuota eligible {persen}%. Prioritaskan verifikasi berkas
                prestasi bagi {eligible.filter((r) => r.siswa.prestasi.length).length} siswa berprestasi
                untuk memperkuat portofolio SNBP.
              </span>
            </li>
            <li className="flex gap-3">
              <LineChartIcon className="mt-0.5 size-4 shrink-0 text-info" />
              <span>
                {rekap.filter((r) => r.trendLabel === "Turun").length} siswa mengalami tren nilai
                menurun hingga semester berjalan. Jadwalkan konseling akademik sebelum finalisasi
                PDSS Semester 5 (e-Rapor / Cara Hybrid).
              </span>
            </li>
            <li className="flex gap-3">
              <Sparkle className="mt-0.5 size-4 shrink-0 text-success" />
              <span>
                Prodi dengan peluang tertinggi paling banyak: {prodiFavorit[0]?.nama}. Arahkan siswa
                dengan keketatan tinggi ke pilihan kedua yang lebih longgar atau jalur SNBT/Mandiri.
              </span>
            </li>
            <li className="flex gap-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              <span>
                {cadangan.length} siswa berstatus cadangan — kelengkapan &amp; penguatan nilai murni
                Semester 5 dapat mengubah status eligible mereka. Gunakan menu simulasi nilai pada AI
                Prediksi.
              </span>
            </li>
          </ul>
        </Panel>
      </div>

      {/* Ringkasan Jadwal Penting PTN & PTS */}
      <Panel
        className="mt-5"
        title="Jadwal Penting Pendaftaran PTN & PTS"
        description="Linimasa seleksi nasional (SNBP, SNBT, PTKIN, KIP-K, Mandiri) serta gelombang PMB PTS"
        actions={
          <Link
            to="/jadwal"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Lihat Semua Jadwal →
          </Link>
        }
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {jadwalAktifDashboard.map((j) => {
            const st = evaluateStatusJadwal(j);
            return (
              <Link
                key={j.id}
                to="/jadwal"
                className="rounded-xl border border-border/80 bg-muted/30 p-3 text-xs transition-all hover:border-primary/50 hover:bg-muted/60"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    {j.kategori}
                  </span>
                  <span className="text-[10px] font-medium text-muted-foreground">{st.status}</span>
                </div>
                <p className="font-semibold text-foreground line-clamp-1">{j.judul}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <CalendarDays className="size-3" /> {j.periodeLabel}
                </p>
              </Link>
            );
          })}
        </div>
      </Panel>
    </AppShell>
  );
}

function RankList({ items }: { items: ReturnType<typeof getRekap> }) {
  return (
    <ol className="space-y-1.5 text-sm">
      {items.map((r, i) => (
        <li key={r.siswa.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/60">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
            {i + 1}
          </span>
          <Link
            to="/siswa/$siswaId"
            params={{ siswaId: r.siswa.id }}
            className="min-w-0 flex-1 truncate hover:text-primary"
          >
            {r.siswa.nama}
          </Link>
          <span className="font-semibold">{r.skor.toFixed(1)}</span>
        </li>
      ))}
    </ol>
  );
}

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid var(--color-border)",
  background: "var(--color-card)",
  fontSize: 12,
  boxShadow: "var(--shadow-soft)",
};

function avg(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}
function round(v: number) {
  return Math.round(v * 100) / 100;
}
function topCount(values: string[]) {
  const map = new Map<string, number>();
  values.forEach((v) => map.set(v, (map.get(v) ?? 0) + 1));
  return [...map.entries()]
    .map(([nama, jumlah]) => ({ nama, jumlah }))
    .sort((a, b) => b.jumlah - a.jumlah);
}
