import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  Download,
  Edit3,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { EligibleBadge, KategoriBadge, PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { TkaStudentCard } from "@/components/TkaStudentCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getRekap, getRekapVersion, prediksi, rataMapel, subscribeRekap } from "@/lib/analysis";
import { useAuth } from "@/lib/auth";
import {
  PRODI_LIST,
  SEMESTERS,
  useProfilSekolah,
  SEMESTER_TERAKHIR,
  formatNilaiRapor,
  getNamaWali,
  getSiswaVersion,
  hapusSiswa,
  mapelOf,
  perluDiperbaiki,
  ptnById,
  subscribeSiswa,
  updateCatatanSiswa,
  updateSiswa,
  type Jurusan,
  type StatusSP,
} from "@/lib/data";
import { getNilaiVersion, subscribeNilai } from "@/lib/import-nilai";
import { getPilihanTargetSiswa, subscribeTargetPilihan } from "@/lib/adapter-v1";
import { defaultFinanceOfProdi, formatRupiah, formatRupiahJuta } from "@/lib/ptn-finance";
import { exportCSV, printReport } from "@/lib/export";
import { ProfilIndividu } from "@/routes/riasec.index";
import { NAMA_TIPE, ringkasProfil, type Skor, type Tipe } from "@/lib/riasec";
import { LABEL_SISWA, LABEL_SUBKELOMPOK } from "@/lib/seleksi";
import {
  dengarHasilSiswa,
  dengarKonseling,
  dengarSeleksi,
  type KonselingDoc,
  type RiasecHasilDoc,
  type SeleksiStatusDoc,
} from "@/lib/riasec-firestore";
import {
  dengarPsikotesSiswa,
  dengarSemuaAlternativePathways,
  dengarSemuaParentAlignment,
  dengarSemuaProdiFinance,
  dengarSemuaSnbtPlans,
  dengarWellbeingSiswa,
} from "@/lib/v3-store";
import type {
  AlternativePathway,
  ParentAlignment,
  PsikotesRecord,
  PtnProdiFinance,
  SnbtStrategyPlan,
  WellbeingCheckin,
} from "@/types/v3";

export const Route = createFileRoute("/siswa/$siswaId")({
  head: ({ params }) => {
    const nama = getRekap().find((r) => r.siswa.id === params.siswaId)?.siswa.nama ?? "Siswa";
    return {
      meta: [
        { title: `${nama} — Profil & Analisis AI | SMART SNBP AI` },
        {
          name: "description",
          content: `Profil lengkap ${nama}: nilai murni semester 1-4 seluruh mata pelajaran, ranking, status eligible, prestasi, dan rekomendasi PTN dari AI.`,
        },
        { property: "og:title", content: `${nama} — Profil & Analisis AI` },
        {
          property: "og:description",
          content: "Detail nilai murni, tren semester, radar analisis, dan rekomendasi jurusan AI.",
        },
        { property: "og:type", content: "profile" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: DetailSiswa,
});

function DetailSiswa() {
  const { siswaId } = Route.useParams();
  const navigate = useNavigate();
  const { session } = useAuth();
  const profil = useProfilSekolah();
  const showEligible = Boolean(profil.tampilkanEligible);
  const isSiswa = session?.role === "siswa";

  // Jika siswa mencoba melihat profil siswa lain, tolak akses!
  if (isSiswa && session.siswaId && session.siswaId !== siswaId) {
    return (
      <AppShell>
        <div className="flex min-h-[60vh] items-center justify-center p-4">
          <div className="max-w-md text-center surface-card p-6 shadow-sm border border-border">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="size-7" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-foreground">
              Akses Dibatasi
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Demi perlindungan privasi data akademik, Anda hanya diizinkan untuk melihat profil dan analisis nilai Anda sendiri (<strong>{session.nama}</strong>).
            </p>
            <div className="mt-5 flex justify-center">
              <Button asChild size="sm">
                <Link to="/siswa/$siswaId" params={{ siswaId: session.siswaId }}>
                  Buka Profil Saya Sendiri →
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const persen = profil.kuotaSnbpPersen || 40;
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [syncVer, setSyncVer] = useState(() => getSiswaVersion() + getNilaiVersion());

  useEffect(() => {
    const bump = () =>
      setSyncVer((v) => v + 1 + getSiswaVersion() + getNilaiVersion() + getRekapVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    const u3 = subscribeTargetPilihan(bump);
    const u4 = subscribeRekap(bump);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  const rekap = getRekap(persen).find((r) => r.siswa.id === siswaId);
  if (!rekap) throw notFound();
  const s = rekap.siswa;
  const mapels = mapelOf(s.jurusan);

  const rekomendasi = useMemo(() => {
    if (syncVer < 0) return [];
    const rumpun = s.jurusan === "IPA" ? "Saintek" : "Soshum";
    return PRODI_LIST.filter((p) => p.rumpun === rumpun)
      .map((p) => ({ prodi: p, hasil: prediksi(rekap, p) }))
      .sort((a, b) => b.hasil.peluang - a.hasil.peluang)
      .slice(0, 5);
  }, [rekap, s.jurusan, syncVer]);

  const radarData = rekomendasi[0]?.hasil.faktor ?? [];

  const [catatanBK, setCatatanBK] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(`catatan_bk_${s.id}`);
      if (saved) return saved;
    }
    return s.catatanBK;
  });
  const [catatanWali, setCatatanWali] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(`catatan_wali_${s.id}`);
      if (saved) return saved;
    }
    return s.catatanWali;
  });
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (!isEditingNotes) {
      setCatatanBK(s.catatanBK);
      setCatatanWali(s.catatanWali);
    }
  }, [s.catatanBK, s.catatanWali, isEditingNotes]);

  // State untuk modal edit data siswa (Jurusan, Kelas, Kedisiplinan/SP, dan Prestasi)
  const [showEditModal, setShowEditModal] = useState(false);
  const [editJurusan, setEditJurusan] = useState<Jurusan>(s.jurusan);
  const [editKelas, setEditKelas] = useState(s.kelas);
  const [editNama, setEditNama] = useState(s.nama);
  const [editNamaOrtu, setEditNamaOrtu] = useState(s.namaOrtu ?? "");
  const [editNis, setEditNis] = useState(s.nis);
  const [editNisn, setEditNisn] = useState(s.nisn);
  const [editStatusSP, setEditStatusSP] = useState<StatusSP>(s.statusSP ?? "Tidak Ada");
  const [editJumlahPelanggaran, setEditJumlahPelanggaran] = useState(s.jumlahPelanggaran ?? 0);
  const [editCatatanPelanggaran, setEditCatatanPelanggaran] = useState(s.catatanPelanggaran ?? "");
  const [editPrestasi, setEditPrestasi] = useState<string[]>(s.prestasi ? [...s.prestasi] : []);
  const [inputPrestasiBaru, setInputPrestasiBaru] = useState("");
  const [customKelasInput, setCustomKelasInput] = useState("");
  const [editSukses, setEditSukses] = useState(false);

  const isGuruBK = session?.role === "admin_bk";

  const [detailTab, setDetailTab] = useState<"akademik" | "minat" | "pemantauan">("akademik");
  const [riasecHasil, setRiasecHasil] = useState<RiasecHasilDoc[]>([]);
  const [psikotesRec, setPsikotesRec] = useState<PsikotesRecord | undefined>();
  const [seleksiMap, setSeleksiMap] = useState<Map<string, SeleksiStatusDoc>>(new Map());
  const [konselingList, setKonselingList] = useState<KonselingDoc[]>([]);
  const [snbtMap, setSnbtMap] = useState<Map<string, SnbtStrategyPlan>>(new Map());
  const [altMap, setAltMap] = useState<Map<string, AlternativePathway>>(new Map());
  const [parentMap, setParentMap] = useState<Map<string, ParentAlignment>>(new Map());
  const [financeMap, setFinanceMap] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [wellbeingOwn, setWellbeingOwn] = useState<WellbeingCheckin[]>([]);

  useEffect(() => dengarHasilSiswa(s.id, setRiasecHasil), [s.id]);
  useEffect(() => dengarPsikotesSiswa(s.id, setPsikotesRec), [s.id]);
  useEffect(() => dengarSeleksi(setSeleksiMap), []);
  useEffect(() => dengarSemuaSnbtPlans(setSnbtMap), []);
  useEffect(() => dengarSemuaAlternativePathways(setAltMap), []);
  useEffect(() => dengarSemuaParentAlignment(setParentMap), []);
  useEffect(() => dengarSemuaProdiFinance(setFinanceMap), []);
  useEffect(
    () => (isGuruBK || isSiswa ? dengarWellbeingSiswa(s.id, setWellbeingOwn) : undefined),
    [s.id, isGuruBK, isSiswa],
  );
  useEffect(
    () => dengarKonseling(setKonselingList, !isGuruBK),
    [isGuruBK],
  );

  const snbtPlan = snbtMap.get(s.id);
  const altPath = altMap.get(s.id);
  const parentAlign = parentMap.get(s.id);
  const targetTersimpan = useMemo(() => {
    void syncVer;
    return getPilihanTargetSiswa(s.id);
  }, [s.id, syncVer]);
  const p1ProdiTersimpan = targetTersimpan?.p1ProdiId
    ? PRODI_LIST.find((p) => p.id === targetTersimpan.p1ProdiId)
    : undefined;
  const p1PtnTersimpan = p1ProdiTersimpan ? ptnById(p1ProdiTersimpan.ptnId) : undefined;
  const p1Fin = p1ProdiTersimpan
    ? (financeMap.get(p1ProdiTersimpan.id) ?? defaultFinanceOfProdi(p1ProdiTersimpan, p1PtnTersimpan))
    : undefined;

  const seleksiSiswa = seleksiMap.get(s.id);
  const konselingSiswa = useMemo(
    () => konselingList.filter((k) => k.siswaId === s.id),
    [konselingList, s.id],
  );
  const profilMinat = useMemo(() => {
    const valid = riasecHasil.filter((h) => !h.flagTesUlang);
    const last = valid.at(-1);
    return last ? ringkasProfil(last.skor as Skor, last.skorMentah as Skor) : null;
  }, [riasecHasil]);

  const handleSimpanEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const kelasFinal = editKelas === "LAINNYA" ? customKelasInput.trim() || s.kelas : editKelas;
    updateSiswa(s.id, {
      nama: editNama.trim() || s.nama,
      namaOrtu: editNamaOrtu.trim(),
      nis: editNis.trim() || s.nis,
      nisn: editNisn.trim() || s.nisn,
      jurusan: editJurusan,
      kelas: kelasFinal,
      ...(isGuruBK
        ? {
            statusSP: editStatusSP,
            jumlahPelanggaran: Number(editJumlahPelanggaran) || 0,
            catatanPelanggaran: editCatatanPelanggaran.trim(),
          }
        : {}),
      prestasi: editPrestasi,
    });
    setEditSukses(true);
    setTimeout(() => {
      setEditSukses(false);
      setShowEditModal(false);
    }, 800);
  };

  const saveNotes = () => {
    updateCatatanSiswa(s.id, { catatanBK, catatanWali });
    setIsEditingNotes(false);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <AppShell>
      <PageHeader
        title={s.nama}
        description={`${s.kelas} · Wali Kelas ${s.waliKelas} · NIS ${s.nis}`}
        badge={
          showEligible
            ? `Ranking #${rekap.rankSekolah} · ${rekap.eligible}`
            : "Status Eligible: Disembunyikan"
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={printReport}
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
            >
              Cetak Profil
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
              onClick={() =>
                exportCSV(
                  `nilai-${s.nama.replace(/\s+/g, "-").toLowerCase()}`,
                  mapels.map((m) => ({
                    Mapel: m,
                    ...Object.fromEntries(SEMESTERS.map((sem) => [`Semester ${sem}`, s.nilai[sem]?.[m] ?? "-"])),
                    "Rata-rata": Math.round(rataMapel(s, m) * 10) / 10,
                  })),
                )
              }
            >
              <Download className="size-3.5 text-emerald-600 mr-1" /> Ekspor Nilai
            </Button>
            <Button
              asChild
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs font-medium"
            >
              <Link to="/prediksi" search={{ siswa: s.id }}>
                <Brain className="size-3.5 mr-1" /> Prediksi PTN
              </Link>
            </Button>
            {!isSiswa && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditJurusan(s.jurusan);
                    setEditKelas(s.kelas);
                    setEditNama(s.nama);
                    setEditNis(s.nis);
                    setEditNisn(s.nisn);
                    setEditStatusSP(s.statusSP ?? "Tidak Ada");
                    setEditJumlahPelanggaran(s.jumlahPelanggaran ?? 0);
                    setEditCatatanPelanggaran(s.catatanPelanggaran ?? "");
                    setEditPrestasi(s.prestasi ? [...s.prestasi] : []);
                    setInputPrestasiBaru("");
                    setCustomKelasInput("");
                    setShowEditModal(true);
                  }}
                  className="border-border/80 hover:bg-muted/70 shadow-2xs font-medium"
                >
                  <Pencil className="size-3.5 mr-1 text-emerald-600" /> Edit Siswa & Prestasi
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDeleteModal(true)}
                  className="border-destructive/30 text-destructive hover:bg-destructive/10 shadow-2xs font-medium"
                  title="Hapus data siswa dari database"
                >
                  <Trash2 className="size-3.5 mr-1" /> Hapus Siswa
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="grid gap-5 xl:grid-cols-4">
        <Panel className="xl:col-span-1">
          <div className="flex flex-col items-center text-center">
            <div className="gradient-brand font-display flex size-24 items-center justify-center rounded-3xl text-3xl font-bold text-primary-foreground shadow-lift">
              {s.nama
                .split(" ")
                .slice(0, 2)
                .map((n) => n[0])
                .join("")}
            </div>
            <h2 className="mt-3 text-lg font-semibold">{s.nama}</h2>
            <p className="text-xs text-muted-foreground">
              {s.jenisKelamin === "L" ? "Laki-laki" : "Perempuan"} · {s.tempatLahir},{" "}
              {s.tanggalLahir}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Pill tone="primary">{s.jurusan}</Pill>
              {showEligible ? (
                <EligibleBadge status={rekap.eligible} />
              ) : (
                <Pill tone="muted">Eligible Disembunyikan</Pill>
              )}
            </div>

            <div className="mt-3 w-full">
              {rekap.statusSP === "SP 2" || rekap.statusSP === "SP 3" ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-left text-xs text-rose-800 dark:text-rose-200">
                  <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span>Sanksi Berat ({rekap.statusSP})</span>
                  </div>
                  {rekap.catatanPelanggaran && (
                    <p className="mt-1 text-[10px] text-muted-foreground italic">
                      "{rekap.catatanPelanggaran}"
                    </p>
                  )}
                  <p className="mt-1 text-[10px] text-rose-600 dark:text-rose-400 font-semibold">
                    ⚠️ Didiskualifikasi dari kuota eligible SNBP sekolah.
                  </p>
                </div>
              ) : rekap.statusSP === "SP 1" ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-left text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                    <CheckCircle2 className="size-3.5 text-amber-600 shrink-0" />
                    <span>Catatan Disiplin: SP 1</span>
                  </div>
                  <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                    Siswa <strong>masih bisa masuk Eligible</strong> (dalam pembinaan).
                  </p>
                  {rekap.catatanPelanggaran && (
                    <p className="mt-0.5 text-[10px] text-muted-foreground italic">
                      "{rekap.catatanPelanggaran}"
                    </p>
                  )}
                </div>
              ) : !rekap.bebasPelanggaran ? (
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">
                  <span>Catatan: {rekap.jumlahPelanggaran} poin pelanggaran (Bisa Eligible)</span>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
                  <span>Bebas SP & Pelanggaran</span>
                </div>
              )}
            </div>
          </div>
          <dl className="mt-5 space-y-2.5 text-sm">
            <Row icon={<MapPin className="size-4" />} label="Alamat" value={s.alamat} />
            <Row icon={<Phone className="size-4" />} label="HP Siswa" value={s.hp} />
            <Row icon={<Users className="size-4" />} label="Nama Orang Tua" value={s.namaOrtu || "-"} />
            <Row icon={<Phone className="size-4" />} label="WA Orang Tua" value={s.waOrtu} />
            <Row
              icon={<Award className="size-4" />}
              label="Prestasi"
              value={s.prestasi.length ? s.prestasi.join(", ") : "Belum ada data prestasi"}
            />
            <Row
              icon={<BookOpen className="size-4" />}
              label="Organisasi"
              value={s.organisasi.length ? s.organisasi.join(", ") : "-"}
            />
          </dl>
        </Panel>

        <div className="space-y-5 xl:col-span-3">
          {/* Tab Detail Profil Siswa */}
          <div className="flex flex-wrap gap-2 border-b border-border/70 pb-3">
            {(
              [
                { id: "akademik", label: "Akademik & Nilai" },
                { id: "minat", label: `Profil Minat${profilMinat ? ` (${profilMinat.kode})` : ""}` },
                { id: "pemantauan", label: "Pemantauan & Konseling" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDetailTab(t.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  detailTab === t.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {detailTab === "akademik" && (
            <>
          {rekap.eligible === "Diskualifikasi (Ada SP)" && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-900 dark:text-rose-200 shadow-sm animate-in fade-in">
              <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
                <AlertTriangle className="size-4 shrink-0" />
                <span>Peringatan Syarat Kelayakan SNBP: Didiskualifikasi karena {rekap.statusSP !== "Tidak Ada" ? rekap.statusSP : "Sanksi Berat"}</span>
              </div>
              <p className="mt-1.5 leading-relaxed text-muted-foreground">
                Sesuai ketentuan sekolah, siswa yang memiliki catatan <strong>SP 2 atau SP 3</strong> berstatus <strong>DIDISKUALIFIKASI</strong> dari kuota eligible SNBP dan slot kuota dialihkan ke siswa peringkat berikutnya. Siswa diarahkan mengikuti jalur UTBK-SNBT atau Seleksi Mandiri PTN.
              </p>
            </div>
          )}

          {rekap.statusSP === "SP 1" && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-950 dark:text-amber-200 shadow-sm animate-in fade-in">
              <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                <CheckCircle2 className="size-4 shrink-0 text-amber-600" />
                <span>Informasi Kedisiplinan: Siswa Tercatat Menerima SP 1 (Dalam Pembinaan)</span>
              </div>
              <p className="mt-1.5 leading-relaxed text-muted-foreground">
                Berdasarkan ketentuan sekolah, siswa yang menerima <strong>SP 1 masih diperbolehkan masuk dalam kuota Eligible SNBP</strong> selama nilai akademiknya memenuhi kuota 40% sekolah. Siswa dihimbau untuk mempertahankan disiplin agar tidak menerima SP lanjutan.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Skor Nilai Murni"
              value={rekap.skor.toFixed(2)}
              hint={
                Object.keys(s.nilai[5] ?? {}).length > 0
                  ? "Bobot semester 1-5"
                  : "Bobot semester 1-4"
              }
            />
            <StatCard
              label="Ranking Sekolah"
              value={showEligible ? `#${rekap.rankSekolah}` : "—"}
              hint={
                showEligible
                  ? `#${rekap.rankJurusan} ${s.jurusan} · #${rekap.rankKelas} kelas`
                  : "Menunggu pengumuman resmi"
              }
              tone="info"
            />
            <StatCard
              label="Tren Nilai"
              value={`${rekap.trend > 0 ? "+" : ""}${rekap.trend}`}
              hint={`${rekap.trendLabel} · konsistensi ${rekap.konsistensi}%`}
              tone={rekap.trendLabel === "Turun" ? "warning" : "success"}
              icon={rekap.trendLabel === "Turun" ? <TrendingDown className="size-4" /> : <TrendingUp className="size-4" />}
            />
            <StatCard
              label="Peluang Terbaik"
              value={`${rekomendasi[0]?.hasil.peluang ?? 0}%`}
              hint={`${rekomendasi[0]?.prodi.nama} — ${ptnById(rekomendasi[0]?.prodi.ptnId ?? "")?.singkatan}`}
              tone="success"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Panel title="Grafik Nilai Per Semester" className="lg:col-span-2">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={rekap.perSemester
                      .filter((p) => p.nilai > 0)
                      .map((p) => ({ semester: `Sem ${p.semester}`, Nilai: p.nilai }))}
                  >
                    <CartesianGrid strokeDasharray="4 4" stroke="var(--color-border)" />
                    <XAxis dataKey="semester" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis domain={[65, 100]} tickLine={false} axisLine={false} fontSize={12} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="Nilai" stroke="var(--color-chart-1)" strokeWidth={3} dot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Radar Analisis AI" description={rekomendasi[0]?.prodi.nama}>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="var(--color-border)" />
                    <PolarAngleAxis dataKey="label" fontSize={10} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar
                      dataKey="nilai"
                      stroke="var(--color-chart-1)"
                      fill="var(--color-chart-1)"
                      fillOpacity={0.35}
                    />
                    <Legend />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <Panel
            title="Nilai Murni Seluruh Mata Pelajaran"
            description="Nilai asli tiap mapel per semester — bukan nilai rata-rata rapor"
          >
            <div className="overflow-auto rounded-xl border border-border">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-muted/70">
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2.5">Mata Pelajaran</th>
                    {SEMESTERS.map((sem) => (
                      <th key={sem} className="px-3 py-2.5">
                        Sem {sem}
                      </th>
                    ))}
                    <th className="px-3 py-2.5">Rata-rata</th>
                    <th className="px-3 py-2.5">Tren</th>
                  </tr>
                </thead>
                <tbody>
                  {mapels.map((m) => {
                    const filledSem = SEMESTERS.filter((sem) => typeof s.nilai[sem]?.[m] === "number");
                    const lastVal = filledSem.length ? s.nilai[filledSem[filledSem.length - 1]]?.[m] : 0;
                    const firstVal = filledSem.length ? s.nilai[filledSem[0]]?.[m] : 0;
                    const delta =
                      filledSem.length >= 2
                        ? Math.round(((lastVal ?? 0) - (firstVal ?? 0)) * 10) / 10
                        : 0;
                    return (
                      <tr key={m} className="border-t border-border/70 hover:bg-muted/40">
                        <td className="px-3 py-2 font-medium">{m}</td>
                        {SEMESTERS.map((sem) => {
                          const v = s.nilai[sem]?.[m];
                          const merah = perluDiperbaiki(v);
                          return (
                            <td
                              key={sem}
                              className={
                                "px-3 py-2 " +
                                (merah ? "bg-destructive/10 font-semibold text-destructive" : "")
                              }
                            >
                              {typeof v === "number" ? formatNilaiRapor(v) : "—"}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 font-semibold">
                          {formatNilaiRapor(Math.round(rataMapel(s, m) * 100) / 100)}
                        </td>
                        <td className="px-3 py-2">
                          <Pill tone={delta > 0 ? "success" : delta < 0 ? "danger" : "muted"}>
                            {delta > 0 ? "+" : ""}
                            {delta}
                          </Pill>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          <TkaStudentCard siswaId={s.id} jurusan={s.jurusan} showLinkTka={isSiswa} />

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Rekomendasi Jurusan & PTN dari AI">
              <ul className="space-y-2.5">
                {rekomendasi.map(({ prodi, hasil }) => (
                  <li
                    key={prodi.id}
                    className="rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{prodi.nama}</p>
                        <p className="text-xs text-muted-foreground">
                          {ptnById(prodi.ptnId)?.nama} · keketatan {hasil.rasioKeketatan}:1
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-lg font-bold text-primary">{hasil.peluang}%</p>
                        <KategoriBadge kategori={hasil.kategori} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel
              title="Catatan Bimbingan"
              actions={
                !isSiswa ? (
                  <div className="flex items-center gap-2">
                    {savedSuccess ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Tersimpan!
                      </span>
                    ) : null}
                    {isEditingNotes ? (
                      <Button size="sm" onClick={saveNotes}>
                        <Save className="size-3.5" /> Simpan
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setIsEditingNotes(true)}>
                        <Edit3 className="size-3.5" /> Edit Catatan
                      </Button>
                    )}
                  </div>
                ) : undefined
              }
            >
              <div className="space-y-4 text-sm">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Catatan Guru BK
                  </p>
                  {isEditingNotes ? (
                    <textarea
                      value={catatanBK}
                      onChange={(e) => setCatatanBK(e.target.value)}
                      rows={3}
                      className="mt-1.5 w-full rounded-xl border border-input bg-background p-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      placeholder="Masukkan catatan bimbingan konseling untuk siswa ini..."
                    />
                  ) : (
                    <p className="mt-1 leading-relaxed text-foreground/90">{catatanBK || "Belum ada catatan."}</p>
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Catatan Wali Kelas
                  </p>
                  {isEditingNotes ? (
                    <textarea
                      value={catatanWali}
                      onChange={(e) => setCatatanWali(e.target.value)}
                      rows={3}
                      className="mt-1.5 w-full rounded-xl border border-input bg-background p-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      placeholder="Masukkan catatan wali kelas..."
                    />
                  ) : (
                    <p className="mt-1 leading-relaxed text-foreground/90">{catatanWali || "Belum ada catatan."}</p>
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Analisis Mapel
                  </p>
                  <p className="mt-1">
                    Mapel terkuat <strong>{rekap.terkuat.mapel}</strong> ({rekap.terkuat.nilai}), terlemah{" "}
                    <strong>{rekap.terlemah.mapel}</strong> ({rekap.terlemah.nilai}). Fokuskan
                    peningkatan pada mapel terlemah karena berpengaruh pada prodi yang menjadikannya
                    mapel pendukung.
                  </p>
                </div>
              </div>
            </Panel>
          </div>
            </>
          )}

          {detailTab === "minat" && (
            <Panel
              title="Profil Minat Karir (RIASEC)"
              description="Riwayat hasil tes minat RIASEC dan skor per dimensi R-I-A-S-E-C"
            >
              {riasecHasil.length > 0 ? (
                <div className="space-y-4">
                  <ProfilIndividu hasil={riasecHasil} nama={s.nama} />
                  {profilMinat && (
                    <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs">
                      <p className="font-semibold text-foreground">
                        Kode Holland Terkini: {profilMinat.kode} (
                        {profilMinat.kode
                          .split("")
                          .map((c) => NAMA_TIPE[c as Tipe].nama)
                          .join(" – ")}
                        )
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        Diferensiasi: {profilMinat.diferensiasi} (
                        {profilMinat.profilDatar ? "Profil datar — perlu eksplorasi lanjutan" : "Terarah"}) ·
                        Konsistensi: {profilMinat.konsistensi}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Siswa belum memiliki hasil tes minat RIASEC.
                </p>
              )}

              <div className="mt-5 border-t pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  Profil Psikotes &amp; Gaya Belajar (V/A/K)
                </h4>
                {psikotesRec ? (
                  <div className="grid gap-2 sm:grid-cols-3 text-xs">
                    <div className="rounded-lg border p-2.5">
                      <span className="text-muted-foreground">Kategori IQ</span>
                      <p className="font-bold mt-0.5">
                        {psikotesRec.iqCategory} {psikotesRec.iqScore ? `(${psikotesRec.iqScore})` : ""}
                      </p>
                    </div>
                    <div className="rounded-lg border p-2.5">
                      <span className="text-muted-foreground">Gaya Belajar</span>
                      <p className="font-bold mt-0.5">{psikotesRec.learningStyle}</p>
                    </div>
                    <div className="rounded-lg border p-2.5">
                      <span className="text-muted-foreground">Bakat Dominan</span>
                      <p className="font-bold mt-0.5">{psikotesRec.dominantAptitudes.join(", ") || "—"}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Belum ada data psikotes tercatat.</p>
                )}
              </div>
            </Panel>
          )}

          {detailTab === "pemantauan" && (
            <div className="space-y-5">
              <Panel
                title="Status Pemantauan & Seleksi"
                description="Tahap seleksi, jalur yang direncanakan, dan riwayat pembaruan"
              >
                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl border border-border/70 p-3">
                    <p className="text-muted-foreground">Status Kelompok</p>
                    <p className="mt-1 font-bold text-foreground">
                      {isSiswa
                        ? showEligible
                          ? LABEL_SISWA[seleksiSiswa?.subKelompok ?? "C"]
                          : LABEL_SISWA.C
                        : LABEL_SUBKELOMPOK[seleksiSiswa?.subKelompok ?? "C"]}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 p-3">
                    <p className="text-muted-foreground">Tahap Seleksi</p>
                    <p className="mt-1 font-bold text-foreground">
                      {isSiswa && !showEligible && seleksiSiswa?.tahapSeleksi === "Tidak Eligible"
                        ? "Menunggu Pengumuman"
                        : (seleksiSiswa?.tahapSeleksi ?? "Belum Ditentukan")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 p-3">
                    <p className="text-muted-foreground">Jalur Rencana</p>
                    <p className="mt-1 font-bold text-foreground">
                      {seleksiSiswa?.jalurRencana?.length
                        ? seleksiSiswa.jalurRencana.join(", ")
                        : "Belum dipilih"}
                    </p>
                  </div>
                </div>

                {seleksiSiswa?.riwayat && seleksiSiswa.riwayat.length > 0 && (
                  <div className="mt-4">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Riwayat Tahap Seleksi
                    </h4>
                    <ul className="space-y-1.5 text-xs">
                      {seleksiSiswa.riwayat.slice().reverse().map((rw, idx) => (
                        <li key={idx} className="rounded-lg border border-border/60 px-3 py-2">
                          <span className="font-semibold">{rw.dari} → {rw.ke}</span>{" "}
                          <span className="text-muted-foreground">
                            oleh {rw.oleh}
                            {rw.catatan ? ` · ${rw.catatan}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Panel>

              <Panel
                title="Ekosistem Karier, Target PTN, Strategi SNBT & Keselarasan Keluarga"
                description="Tersinkron otomatis dengan AI Prediksi, Persiapan SNBT, Jalur Alternatif, Pembiayaan PTN, dan Hub Orang Tua"
              >
                <div className="grid gap-3 md:grid-cols-2 text-xs">
                  <div className="rounded-xl border border-border/70 p-3 space-y-1">
                    <p className="font-semibold text-foreground">Target PTN &amp; Estimasi Pembiayaan</p>
                    {p1ProdiTersimpan && p1PtnTersimpan ? (
                      <>
                        <p className="font-medium text-primary">
                          Pilihan 1: {p1PtnTersimpan.singkatan} · {p1ProdiTersimpan.nama}
                        </p>
                        {p1Fin && (
                          <p className="text-muted-foreground">
                            UKT: {formatRupiahJuta(p1Fin.uktMin)} – {formatRupiahJuta(p1Fin.uktMax)}/sem ·{" "}
                            {p1Fin.acceptsKipk ? "Menerima KIP-K" : "Non-KIPK"}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-muted-foreground">Belum memilih target Pilihan 1 di AI Prediksi.</p>
                    )}
                    <Link to="/prediksi" search={{ siswa: s.id }} className="inline-block underline text-primary font-medium pt-1">
                      Atur di AI Prediksi ↗
                    </Link>
                  </div>

                  <div className="rounded-xl border border-border/70 p-3 space-y-1">
                    <p className="font-semibold text-foreground">Strategi SNBT &amp; Jalur Alternatif</p>
                    <p className="text-muted-foreground">
                      SNBT:{" "}
                      <b className="text-foreground">
                        {snbtPlan ? `${snbtPlan.choices.length} prodi (${snbtPlan.sprintMode})` : "Belum disusun"}
                      </b>
                    </p>
                    <p className="text-muted-foreground">
                      Jalur Cadangan:{" "}
                      <b className="text-foreground">
                        {altPath ? `${altPath.primaryPath} (${altPath.readinessStatus})` : "Belum ditetapkan"}
                      </b>
                    </p>
                    <div className="flex gap-3 pt-1">
                      <Link to="/persiapan-snbt" className="underline text-primary font-medium">
                        Persiapan SNBT ↗
                      </Link>
                      <Link to="/jalur-alternatif" className="underline text-primary font-medium">
                        Jalur Alternatif ↗
                      </Link>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/70 p-3 space-y-1">
                    <p className="font-semibold text-foreground">Keselarasan Orang Tua (Hub Ortu)</p>
                    {parentAlign ? (
                      <>
                        <p className="text-muted-foreground">
                          Harapan: <b className="text-foreground">{parentAlign.parentExpectedPath}</b> · Gap:{" "}
                          <b className="text-foreground">{parentAlign.expectationGapLevel}</b>
                        </p>
                        <p className="text-muted-foreground">
                          Kemampuan UKT: {formatRupiah(parentAlign.maxAffordableUkt)}/sem
                          {parentAlign.hasKipkEligibility ? " · KIP-K" : ""}
                          {parentAlign.isFirstGenCollege ? " · First-Gen" : ""}
                        </p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">Orang tua belum mengisi formulir keselarasan.</p>
                    )}
                    <Link to="/parent-align" search={{ siswa: s.id }} className="inline-block underline text-primary font-medium pt-1">
                      Buka / Kirim Tautan Hub Ortu ↗
                    </Link>
                  </div>

                  {(isGuruBK || (isSiswa && session?.siswaId === s.id)) && (
                    <div className="rounded-xl border border-border/70 p-3 space-y-1">
                      <p className="font-semibold text-foreground">Well-Being Check-In (Privat BK)</p>
                      {wellbeingOwn[0] ? (
                        <>
                          <p className="text-muted-foreground">
                            Mood terakhir: <b className="text-foreground">{wellbeingOwn[0].moodLevel}/4</b> · Efikasi:{" "}
                            <b className="text-foreground">{wellbeingOwn[0].selfEfficacyScore}/5</b>
                          </p>
                          <p className="text-muted-foreground">
                            Stresor: {wellbeingOwn[0].primaryStressor ?? "-"} ({wellbeingOwn.length} check-in)
                          </p>
                        </>
                      ) : (
                        <p className="text-muted-foreground">Belum ada check-in kesejahteraan.</p>
                      )}
                      <Link to="/student-care" className="inline-block underline text-primary font-medium pt-1">
                        Buka Student Care ↗
                      </Link>
                    </div>
                  )}
                </div>
              </Panel>

              <Panel
                title="Catatan Konseling"
                description={
                  isGuruBK
                    ? "Menampilkan seluruh catatan umum & rahasia BK"
                    : "Menampilkan catatan konseling umum"
                }
              >
                {konselingSiswa.length > 0 ? (
                  <ul className="space-y-2 text-xs">
                    {konselingSiswa.map((k) => (
                      <li key={k.id} className="rounded-xl border border-border/70 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-foreground">{k.topik}</span>
                          <div className="flex items-center gap-1.5">
                            {k.kerahasiaan === "rahasia" && (
                              <Pill tone="danger">Rahasia BK</Pill>
                            )}
                            <Pill tone={k.status === "Selesai" ? "success" : "warning"}>{k.status}</Pill>
                          </div>
                        </div>
                        <p className="mt-1.5 text-muted-foreground leading-relaxed">{k.catatan}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground/80">
                          Oleh {k.oleh} · Jenis: {k.jenis}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Belum ada catatan konseling tercatat.</p>
                )}
              </Panel>
            </div>
          )}
        </div>
      </div>

      {/* Modal Konfirmasi Hapus Siswa */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
              <Trash2 className="size-6" />
            </div>

            <h3 className="mt-4 text-center font-display text-base font-bold text-foreground">
              Hapus Data Siswa {s.nama}?
            </h3>
            <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
              Apakah Anda yakin ingin menghapus data <strong>{s.nama}</strong> ({s.kelas} · NIS {s.nis})?
              Data siswa akan dihapus dari perhitungan ranking sekolah, eligibilitas SNBP, dan seluruh dokumen.
            </p>

            <div className="mt-5 flex gap-2 justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteModal(false)}
              >
                Batal
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  hapusSiswa(s.id);
                  navigate({ to: "/siswa" });
                }}
              >
                <Trash2 className="size-3.5 mr-1" />
                Ya, Hapus Data
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* ============================================================== */}
      {/* MODAL EDIT JURUSAN & KELAS SISWA                               */}
      {/* ============================================================== */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div className="relative w-full max-w-lg max-h-[92vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95">
            {/* Header Modal - Sticky di Atas */}
            <div className="flex items-center justify-between border-b border-border/70 p-4 sm:p-5 shrink-0 bg-card">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
                  <Pencil className="size-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Edit Data Siswa & Prestasi
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Perubahan akan otomatis memperbarui ranking, poin prestasi, eligible, dan analisis AI
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted transition-colors"
                title="Tutup Modal"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Isi Form Modal - Scrollable Area */}
            <form id="form-edit-siswa-detail" onSubmit={handleSimpanEdit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Nama Lengkap Siswa
                </label>
                <Input
                  type="text"
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  placeholder="Nama lengkap siswa"
                  required
                  className="text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Nama Orang Tua / Wali
                </label>
                <Input
                  type="text"
                  value={editNamaOrtu}
                  onChange={(e) => setEditNamaOrtu(e.target.value)}
                  placeholder="Nama ayah / ibu / wali siswa"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    NIS
                  </label>
                  <Input
                    type="text"
                    value={editNis}
                    onChange={(e) => setEditNis(e.target.value)}
                    placeholder="Nomor Induk Siswa"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    NISN
                  </label>
                  <Input
                    type="text"
                    value={editNisn}
                    onChange={(e) => setEditNisn(e.target.value)}
                    placeholder="NISN Nasional"
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              {/* Pilihan Jurusan (IPA / IPS) */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Pilih Jurusan Siswa
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditJurusan("IPA");
                      if (!editKelas.toUpperCase().includes("IPA")) {
                        setEditKelas("XII IPA 1");
                      }
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${editJurusan === "IPA"
                      ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 shadow-2xs"
                      : "border-border bg-card text-muted-foreground hover:bg-muted"
                      }`}
                  >
                    <span>🔬 IPA (Saintek)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditJurusan("IPS");
                      if (!editKelas.toUpperCase().includes("IPS")) {
                        setEditKelas("XII IPS 2");
                      }
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all ${editJurusan === "IPS"
                      ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 shadow-2xs"
                      : "border-border bg-card text-muted-foreground hover:bg-muted"
                      }`}
                  >
                    <span>📚 IPS (Soshum)</span>
                  </button>
                </div>
              </div>

              {/* Pilihan Kelas */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Kelas / Rombel
                </label>
                <select
                  value={editKelas}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditKelas(val);
                    if (val.toUpperCase().includes("IPA")) {
                      setEditJurusan("IPA");
                    } else if (val.toUpperCase().includes("IPS")) {
                      setEditJurusan("IPS");
                    }
                  }}
                  className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  <optgroup label="Kelas IPA">
                    <option value="XII IPA 1">XII IPA 1</option>
                    <option value="XII IPA 3">XII IPA 3</option>
                  </optgroup>
                  <optgroup label="Kelas IPS">
                    <option value="XII IPS 2">XII IPS 2</option>
                    <option value="XII IPS 4">XII IPS 4</option>
                  </optgroup>
                  <optgroup label="Format Lain / Custom">
                    <option value="LAINNYA">+ Ketik Kelas Lain...</option>
                  </optgroup>
                </select>

                {editKelas === "LAINNYA" && (
                  <Input
                    type="text"
                    value={customKelasInput}
                    onChange={(e) => setCustomKelasInput(e.target.value)}
                    placeholder="Contoh: XII IPA 4 atau XII IPS 5"
                    className="mt-2 text-xs"
                    required
                  />
                )}

                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Wali Kelas Terhubung: <strong className="text-foreground">{getNamaWali(editKelas === "LAINNYA" ? customKelasInput || editKelas : editKelas)}</strong>
                </p>
              </div>

              {/* Status Kedisiplinan & Pelanggaran (Khusus Guru BK) */}
              <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-foreground">
                    Kedisiplinan & Sanksi (Syarat Mutlak Eligible SNBP)
                  </label>
                  <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-full">
                    {isGuruBK ? "Khusus Guru BK" : "Terkunci (Hanya Guru BK)"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Status Surat Peringatan (SP)
                    </label>
                    <select
                      value={editStatusSP}
                      disabled={!isGuruBK}
                      onChange={(e) => setEditStatusSP(e.target.value as StatusSP)}
                      className={`h-9 w-full rounded-lg border px-2.5 text-xs font-semibold focus:outline-none focus:ring-2 disabled:opacity-60 disabled:cursor-not-allowed ${editStatusSP !== "Tidak Ada"
                        ? "border-rose-500 bg-rose-500/10 text-rose-800 dark:text-rose-300 focus:ring-rose-500/40"
                        : "border-input bg-card text-foreground focus:ring-emerald-500/40"
                        }`}
                    >
                      <option value="Tidak Ada">Tidak Ada (Bebas SP)</option>
                      <option value="SP 1">SP 1 (Surat Peringatan 1)</option>
                      <option value="SP 2">SP 2 (Surat Peringatan 2)</option>
                      <option value="SP 3">SP 3 (Surat Peringatan 3)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Poin / Jumlah Pelanggaran
                    </label>
                    <Input
                      type="number"
                      min={0}
                      disabled={!isGuruBK}
                      value={editJumlahPelanggaran}
                      onChange={(e) => setEditJumlahPelanggaran(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="h-9 font-mono text-xs disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                    Catatan Pelanggaran Tata Tertib (Opsional)
                  </label>
                  <Input
                    type="text"
                    disabled={!isGuruBK}
                    value={editCatatanPelanggaran}
                    onChange={(e) => setEditCatatanPelanggaran(e.target.value)}
                    placeholder="Contoh: Terlambat berulang, pelanggaran tata tertib, dll."
                    className="h-9 text-xs disabled:opacity-60"
                  />
                </div>

                {editStatusSP === "SP 2" || editStatusSP === "SP 3" || editJumlahPelanggaran >= 50 ? (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-900 dark:text-rose-200">
                    <AlertTriangle className="size-4 shrink-0 text-rose-600 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Sanksi Berat ({editStatusSP}):</strong> Siswa yang memiliki <strong>SP 2 atau SP 3</strong> otomatis <strong>DIDISKUALIFIKASI</strong> dari kuota eligible SNBP sekolah. Slot eligible akan dialihkan ke siswa peringkat berikutnya.
                    </p>
                  </div>
                ) : editStatusSP === "SP 1" ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                    <CheckCircle2 className="size-4 shrink-0 text-amber-600 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Peringatan Pertama (SP 1):</strong> Siswa <strong>MASIH BISA MASUK KUOTA ELIGIBLE SNBP</strong> selama nilai akademiknya memenuhi kuota 40% (dalam pemantauan & pembinaan guru BK/wali kelas).
                    </p>
                  </div>
                ) : editJumlahPelanggaran > 0 || editCatatanPelanggaran.trim() ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="size-3.5 shrink-0 text-amber-600 mt-0.5" />
                    <span>Catatan pembinaan ringan ({editJumlahPelanggaran} poin). Siswa <strong>tetap berhak eligible</strong> selama tidak menerima SP 2/3.</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                    <span>Siswa <strong>bebas SP & pelanggaran</strong>. Memenuhi syarat perilaku untuk kuota eligible SNBP.</span>
                  </div>
                )}
              </div>

              {/* Prestasi & Piagam Kejuaraan (Poin Tambah SNBP) */}
              <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Award className="size-4 text-amber-500" />
                    <label className="block text-xs font-bold text-foreground">
                      Prestasi & Sertifikat Kejuaraan
                    </label>
                  </div>
                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    +{Math.min(6, editPrestasi.length * 2.5).toFixed(1)} Poin SNBP
                  </span>
                </div>

                {/* Daftar Prestasi Terdaftar */}
                {editPrestasi.length > 0 ? (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {editPrestasi.map((p, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-2.5 py-1.5 text-xs text-foreground"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                            {idx + 1}
                          </span>
                          <span className="font-medium truncate">{p}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditPrestasi(editPrestasi.filter((_, i) => i !== idx));
                          }}
                          className="shrink-0 rounded p-1 text-muted-foreground hover:bg-rose-500/20 hover:text-rose-600 transition-colors"
                          title="Hapus prestasi ini"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground italic">
                    Belum ada prestasi kejuaraan yang dicatat untuk siswa ini.
                  </p>
                )}

                {/* Form Input Prestasi Baru */}
                <div className="flex gap-2">
                  <Input
                    type="text"
                    value={inputPrestasiBaru}
                    onChange={(e) => setInputPrestasiBaru(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (inputPrestasiBaru.trim()) {
                          setEditPrestasi([...editPrestasi, inputPrestasiBaru.trim()]);
                          setInputPrestasiBaru("");
                        }
                      }
                    }}
                    placeholder="Contoh: Juara 1 KSN Matematika Kab. Indramayu 2025"
                    className="h-8 text-xs bg-card"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (inputPrestasiBaru.trim()) {
                        setEditPrestasi([...editPrestasi, inputPrestasiBaru.trim()]);
                        setInputPrestasiBaru("");
                      }
                    }}
                    disabled={!inputPrestasiBaru.trim()}
                    className="h-8 text-xs font-semibold shrink-0 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/20 border-emerald-600/30"
                  >
                    <Plus className="size-3 mr-1" />
                    Tambah
                  </Button>
                </div>

                {/* Rekomendasi Cepat Prestasi */}
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-muted-foreground">Pilihan Cepat (Klik untuk menambahkan):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Juara 1 KSN Matematika Kab. Indramayu",
                      "Juara 2 FLS2N Seni Kriya Provinsi Jabar",
                      "Juara 1 O2SN Atletik Tingkat Kabupaten",
                      "Juara 1 MTQ & Tahfidz Quran Kab. Indramayu",
                      "Juara 1 LKTI Riset Sains Pelajar",
                    ].map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => {
                          if (!editPrestasi.includes(sug)) {
                            setEditPrestasi([...editPrestasi, sug]);
                          }
                        }}
                        className="rounded-md border border-border/70 bg-card px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                      >
                        + {sug}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {editSukses && (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 p-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>Data siswa berhasil diperbarui & tersinkronisasi!</span>
                </div>
              )}
            </form>

            {/* Footer Modal - Sticky di Bawah, Selalu Terlihat */}
            <div className="flex items-center justify-end gap-2.5 border-t border-border/70 bg-muted/40 p-3.5 px-5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowEditModal(false)}
                className="font-medium shadow-2xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                form="form-edit-siswa-detail"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-2xs px-4"
              >
                <Save className="size-3.5 mr-1.5" />
                Simpan Perubahan
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
        <dd className="text-sm">{value}</dd>
      </div>
    </div>
  );
}

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid var(--color-border)",
  background: "var(--color-card)",
  fontSize: 12,
};
