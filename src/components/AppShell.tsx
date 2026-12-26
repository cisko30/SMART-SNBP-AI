import { Link, useRouterState } from "@tanstack/react-router";
import {
  AlertCircle,
  BarChart3,
  Brain,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileCheck2,
  FileSearch,
  FileSpreadsheet,
  GraduationCap,
  HeartHandshake,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  MessagesSquare,
  Microscope,
  Pencil,
  Route as RouteIcon,
  Shield,
  Sparkles,
  Table2,
  Target,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { getNilaiVersion, loadNilaiRapor, subscribeNilai } from "@/lib/import-nilai";
import {
  NAMA_SEKOLAH,
  SISWA,
  subscribeSiswa,
  updateSiswa,
  useProfilSekolah,
  type Siswa,
} from "@/lib/data";
import { changeStudentPasswordWithSync, useAuth } from "@/lib/auth";
import {
  ensureFirebaseActive,
  getSyncStatus,
  initFirebaseSync,
  subscribeSyncStatus,
  type SyncInfo,
} from "@/lib/firebase-sync";
import { AksesTerbatas, LoginScreen } from "./LoginScreen";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { cn } from "@/lib/utils";

// Struktur Menu Terorganisir Secara Modern Berdasarkan Kategori
interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

interface NavCategory {
  header: string;
  items: NavItem[];
}

const NAV_CATEGORIES: NavCategory[] = [
  {
    header: "MENU UTAMA",
    items: [
      { to: "/", label: "Dashboard BK", icon: LayoutDashboard },
      { to: "/siswa", label: "Data Siswa", icon: Users },
    ],
  },
  {
    header: "RISET KARIR & PEMANTAUAN",
    items: [
      { to: "/riasec", label: "Profil & Sesi RIASEC", icon: Compass },
      { to: "/riasec/riset", label: "Riset RIASEC & SNBP", icon: Microscope, badge: "v3" },
      { to: "/psikotes", label: "Data Psikotes", icon: FileSearch, badge: "v3" },
      { to: "/pemantauan", label: "Ruang Pemantauan", icon: Shield, badge: "v3" },
      { to: "/student-care", label: "Student Care & Radar", icon: HeartHandshake, badge: "BK" },
    ],
  },
  {
    header: "AKADEMIK & NILAI",
    items: [
      { to: "/nilai", label: "Nilai Murni", icon: Table2 },
      { to: "/tka", label: "Nilai TKA", icon: ClipboardList },
      { to: "/tryout", label: "Analisis Try Out", icon: BarChart3 },
    ],
  },
  {
    header: "AI & SELEKSI PTN",
    items: [
      { to: "/prediksi", label: "AI Prediksi PTN", icon: Brain, badge: "AI" },
      { to: "/persiapan-snbt", label: "Persiapan SNBT", icon: Target, badge: "v3" },
      { to: "/jalur-alternatif", label: "Jalur Alternatif & CV", icon: RouteIcon, badge: "v3" },
      { to: "/riasec/tes", label: "Tes Minat RIASEC", icon: Sparkles },
      { to: "/ptn", label: "Database PTN & UKT", icon: GraduationCap },
      { to: "/jadwal", label: "Jadwal PTN & PTS", icon: CalendarDays },
      { to: "/asisten", label: "AI Guru BK", icon: MessagesSquare, badge: "BK" },
    ],
  },
  {
    header: "DOKUMEN & LAPORAN",
    items: [
      { to: "/snbp", label: "Pendaftaran SNBP", icon: FileCheck2 },
      { to: "/span", label: "Pendaftaran SPAN", icon: Landmark },
      { to: "/laporan", label: "Laporan & Export", icon: FileSpreadsheet },
    ],
  },
];

const ALL_NAV_FLAT = NAV_CATEGORIES.flatMap((c) => c.items);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [, setNilaiVersion] = useState(getNilaiVersion());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const profil = useProfilSekolah();
  const { session, logout, isAllowed } = useAuth();

  // State Modal Ubah Kata Sandi & Edit Biodata Pribadi Siswa
  const [siswaVersion, setSiswaVersion] = useState(0);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  const [biodataModalOpen, setBiodataModalOpen] = useState(false);
  const [bioNama, setBioNama] = useState("");
  const [bioNis, setBioNis] = useState("");
  const [bioNisn, setBioNisn] = useState("");
  const [bioJk, setBioJk] = useState<Siswa["jenisKelamin"]>("L");
  const [bioTempat, setBioTempat] = useState("");
  const [bioTanggal, setBioTanggal] = useState("");
  const [bioAlamat, setBioAlamat] = useState("");
  const [bioHp, setBioHp] = useState("");
  const [bioNamaOrtu, setBioNamaOrtu] = useState("");
  const [bioWaOrtu, setBioWaOrtu] = useState("");
  const [bioOrg, setBioOrg] = useState("");
  const [bioSuccess, setBioSuccess] = useState<string | null>(null);

  useEffect(() => {
    return subscribeSiswa(() => setSiswaVersion((v) => v + 1));
  }, []);

  const currentSiswa = useMemo(() => {
    void siswaVersion;
    if (session?.role !== "siswa") return undefined;
    return SISWA.find((s) => s.id === session.siswaId || s.nis === session.nis);
  }, [session, siswaVersion]);

  const openBiodataModal = () => {
    if (!currentSiswa) return;
    setBioNama(currentSiswa.nama || "");
    setBioNis(currentSiswa.nis || "");
    setBioNisn(currentSiswa.nisn || "");
    setBioJk(currentSiswa.jenisKelamin || "L");
    setBioTempat(currentSiswa.tempatLahir || "");
    setBioTanggal(currentSiswa.tanggalLahir || "");
    setBioAlamat(currentSiswa.alamat || "");
    setBioHp(currentSiswa.hp || "");
    setBioNamaOrtu(currentSiswa.namaOrtu || "");
    setBioWaOrtu(currentSiswa.waOrtu || "");
    setBioOrg((currentSiswa.organisasi || []).join(", "));
    setBioSuccess(null);
    setBiodataModalOpen(true);
  };

  const handleSaveBiodata = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSiswa) return;
    updateSiswa(currentSiswa.id, {
      nama: bioNama.trim() || currentSiswa.nama,
      nis: bioNis.trim() || currentSiswa.nis,
      nisn: bioNisn.trim() || currentSiswa.nisn,
      jenisKelamin: bioJk,
      tempatLahir: bioTempat.trim(),
      tanggalLahir: bioTanggal.trim(),
      alamat: bioAlamat.trim(),
      hp: bioHp.trim(),
      namaOrtu: bioNamaOrtu.trim(),
      waOrtu: bioWaOrtu.trim(),
      organisasi: bioOrg
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    });
    setBioSuccess("Biodata pribadi berhasil diperbarui & disinkronkan!");
    setTimeout(() => {
      setBiodataModalOpen(false);
      setBioSuccess(null);
    }, 1100);
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword !== confirmPassword) {
      setPwError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    if (!session?.nis) {
      setPwError("Identitas sesi akun siswa tidak ditemukan.");
      return;
    }

    const res = await changeStudentPasswordWithSync(session.nis, oldPassword, newPassword);
    if (!res.ok) {
      setPwError(res.error || "Gagal memperbarui kata sandi.");
      return;
    }

    setPwSuccess(
      res.syncedCloud
        ? "Kata sandi berhasil diperbarui dan tersimpan permanen di server! Gunakan kata sandi baru saat login berikutnya."
        : "Kata sandi berhasil diperbarui di perangkat ini! Gunakan kata sandi baru saat login berikutnya.",
    );
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setTimeout(() => {
      setPasswordModalOpen(false);
      setPwSuccess(null);
    }, 1400);
  };

  useEffect(() => {
    const unsub = subscribeNilai(() => setNilaiVersion(getNilaiVersion()));
    loadNilaiRapor();
    return unsub;
  }, []);

  // Tutup drawer saat rute berubah atau tombol Escape ditekan
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  // Inisialisasi Sinkronisasi Real-Time Firebase Cloud Firestore
  useEffect(() => {
    void initFirebaseSync();
  }, []);

  // Nama & NIP Pengguna Tersinkronisasi Real-Time dengan Profil Sekolah & Biodata Siswa
  const liveNama = useMemo(() => {
    if (!session) return "";
    if (session.role === "siswa" && currentSiswa) {
      return currentSiswa.nama || session.nama;
    }
    if (session.role === "admin_bk") {
      return profil.guruBK || session.nama;
    }
    if (session.role === "wali_kelas" && session.kelas) {
      const walas = (profil.daftarWaliKelas || []).find(
        (w) => w.kelas.toLowerCase() === session.kelas?.toLowerCase(),
      );
      return walas?.nama || session.nama;
    }
    return session.nama;
  }, [session, profil, currentSiswa]);

  const liveNip = useMemo(() => {
    if (!session) return undefined;
    if (session.role === "admin_bk") {
      return profil.nipGuruBK || session.nip;
    }
    if (session.role === "wali_kelas" && session.kelas) {
      const walas = (profil.daftarWaliKelas || []).find(
        (w) => w.kelas.toLowerCase() === session.kelas?.toLowerCase(),
      );
      return walas?.nip || session.nip;
    }
    return session.nip;
  }, [session, profil]);

  // Filter Kategori & Menu Navigasi Berdasarkan Peran Pengguna
  const visibleCategories = useMemo((): NavCategory[] => {
    if (!session) return [];
    if (session.role === "admin_bk") {
      return NAV_CATEGORIES.map((c) => ({
        ...c,
        items: c.items.filter((item) => item.to !== "/riasec/tes"),
      })).filter((c) => c.items.length > 0);
    }
    if (session.role === "wali_kelas") {
      return NAV_CATEGORIES.map((c) => ({
        ...c,
        items: c.items.filter(
          (item) =>
            item.to !== "/riasec/tes" &&
            item.to !== "/riasec/riset" &&
            item.to !== "/student-care",
        ),
      })).filter((c) => c.items.length > 0);
    }
    // Khusus Siswa: menu pembelajaran, persiapan seleksi, minat/psikotes, dan Student Care
    const allowed = [
      "/nilai",
      "/tka",
      "/tryout",
      "/prediksi",
      "/persiapan-snbt",
      "/jalur-alternatif",
      "/riasec/tes",
      "/psikotes",
      "/ptn",
      "/jadwal",
      "/student-care",
      "/asisten",
    ];
    const siswaItems = ALL_NAV_FLAT.filter((item) => allowed.includes(item.to));
    return [
      {
        header: `PORTAL SISWA (${session.kelas || "KELAS XII"})`,
        items: siswaItems,
      },
    ];
  }, [session]);

  // Jika belum login, kunci seluruh portal (termasuk /) ke layar login
  if (!session) {
    return <LoginScreen />;
  }

  // Jika siswa membuka halaman di luar hak aksesnya
  const currentNav = ALL_NAV_FLAT.find((n) => n.to === pathname);
  const targetLabel = currentNav?.label ?? pathname;
  const pageContent =
    !session || isAllowed(pathname) ? (
      children
    ) : (
      <AksesTerbatas
        role={session.role}
        nama={liveNama}
        kelas={session.kelas}
        targetMenu={targetLabel}
      />
    );

  const defaultRoute = session?.role === "siswa" ? "/nilai" : "/";

  // Sidebar content yang dipakai ulang di desktop & mobile drawer
  const SidebarContent = ({ onClose, navLabel }: { onClose?: () => void; navLabel: string }) => (
    <>
      {/* Brand + tombol close (hanya di mobile drawer) */}
      <div className="flex items-center justify-between">
        <Brand defaultRoute={defaultRoute} />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground transition-colors"
            aria-label="Tutup menu navigasi"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      {/* Daftar Menu Navigasi dengan Kategori & Custom Scrollbar Halus */}
      <nav aria-label={navLabel} className="mt-4 flex flex-1 flex-col gap-4 overflow-y-auto custom-scrollbar pr-1">
        {session?.role === "siswa" && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <GraduationCap className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold leading-tight truncate">Portal Siswa</p>
              <p className="text-[11px] text-muted-foreground truncate">{session?.kelas}</p>
            </div>
          </div>
        )}

        {visibleCategories.map((cat) => (
          <div key={cat.header} className="space-y-1">
            <p className="px-3 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
              {cat.header}
            </p>
            <div className="space-y-0.5">
              {cat.items.map((item) => {
                const active =
                  item.to === "/" || item.to === "/riasec"
                    ? pathname === item.to || pathname === item.to + "/"
                    : pathname === item.to || pathname.startsWith(item.to + "/");
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    preload="intent"
                    onClick={onClose}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors duration-150",
                      active
                        ? "bg-gradient-to-r from-emerald-600 to-emerald-700 text-white font-semibold shadow-xs shadow-emerald-700/20"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground",
                    )}
                  >
                    <item.icon
                      className={cn(
                        "size-4 shrink-0 transition-colors duration-150",
                        active ? "text-white" : "text-muted-foreground group-hover:text-foreground",
                      )}
                    />
                    <span className="truncate">{item.label}</span>

                    {item.badge && !active && (
                      <span className="ml-auto rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {item.badge}
                      </span>
                    )}

                    {active && (
                      <span className="ml-auto size-1.5 shrink-0 rounded-full bg-white shadow-xs" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Profil Akun Pengguna Aktif & Logout / Tombol Masuk Mode Publik */}
      <div className="mt-auto border-t border-sidebar-border/70 pt-3">
        {session ? (
          <div className="rounded-xl border border-border/80 bg-background/80 p-2.5 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  "relative flex size-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs font-semibold",
                  session.role === "admin_bk" && "bg-gradient-to-br from-emerald-600 to-emerald-800",
                  session.role === "wali_kelas" && "bg-gradient-to-br from-sky-600 to-sky-800",
                  session.role === "siswa" && "bg-gradient-to-br from-teal-600 to-teal-800",
                )}
              >
                {session.role === "admin_bk" && <Shield className="size-4.5" />}
                {session.role === "wali_kelas" && <UserCheck className="size-4.5" />}
                {session.role === "siswa" && <GraduationCap className="size-4.5" />}
                <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-emerald-500" />
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-xs font-bold text-foreground leading-tight"
                  title={liveNama}
                >
                  {liveNama}
                </p>
                <p className="truncate text-[11px] text-muted-foreground mt-0.5">
                  {session.role === "admin_bk" && "Guru BK / Koordinator"}
                  {session.role === "wali_kelas" && `Wali Kelas · ${session.kelas || ""}`}
                  {session.role === "siswa" && `Siswa · ${session.kelas || ""}`}
                </p>
                {(liveNip || session.nis) && (
                  <p className="truncate text-[11px] font-mono text-muted-foreground/85">
                    {session.role === "siswa" ? `NIS: ${session.nis}` : `NIP: ${liveNip}`}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-2.5 border-t border-border/60 pt-2 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold tracking-tight",
                    session.role === "admin_bk" && "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                    session.role === "wali_kelas" && "bg-sky-500/15 text-sky-800 dark:text-sky-300",
                    session.role === "siswa" && "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                  )}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {session.role === "admin_bk"
                    ? "Admin BK"
                    : session.role === "wali_kelas"
                      ? "Wali Kelas"
                      : "Siswa"}
                </span>

                <button
                  type="button"
                  onClick={() => logout()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                  title="Keluar dari sesi portal"
                >
                  <LogOut className="size-3.5" />
                  <span>Keluar</span>
                </button>
              </div>

              {session.role === "siswa" && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={openBiodataModal}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/25 bg-primary/5 px-2 py-1.5 text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors"
                    title="Edit biodata pribadi Anda"
                  >
                    <Pencil className="size-3" />
                    <span>Biodata</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPwError(null);
                      setPwSuccess(null);
                      setPasswordModalOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 transition-colors"
                    title="Ubah kata sandi akun Anda"
                  >
                    <KeyRound className="size-3" />
                    <span>Ubah Sandi</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border/80 bg-background/80 p-2.5 shadow-2xs space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                <LayoutDashboard className="size-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-foreground leading-tight">
                  Tampilan Publik
                </p>
                <p className="truncate text-[11px] text-muted-foreground mt-0.5">
                  Masuk untuk kelola data &amp; prediksi
                </p>
              </div>
            </div>
            <Link
              to="/login"
              onClick={onClose}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition-opacity"
            >
              <LogIn className="size-3.5" />
              <span>Masuk Portal</span>
            </Link>
          </div>
        )}

        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          TP {profil.tahunPelajaran} · Semester {profil.semester}
        </p>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh md:flex print:block print:min-h-0 bg-background text-foreground antialiased selection:bg-emerald-500/20">
      <a href="#main-content" className="visually-hidden skip-link print:hidden">
        Lewati ke konten utama
      </a>

      {/* ============================================================== */}
      {/* MOBILE DRAWER OVERLAY                                          */}
      {/* ============================================================== */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ============================================================== */}
      {/* MOBILE DRAWER SIDEBAR (slide-in dari kiri)                     */}
      {/* ============================================================== */}
      <aside
        id="mobile-nav-drawer"
        aria-label="Menu navigasi mobile"
        aria-hidden={!drawerOpen || undefined}
        {...(!drawerOpen ? ({ inert: "" } as Record<string, unknown>) : {})}
        className={cn(
          "fixed left-0 top-0 z-50 flex h-full w-72 flex-col border-r border-sidebar-border/70 bg-sidebar/98 p-3.5 backdrop-blur-md transition-transform duration-250 ease-out md:hidden print:hidden",
          drawerOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full",
        )}
      >
        <SidebarContent onClose={() => setDrawerOpen(false)} navLabel="Navigasi mobile" />
      </aside>

      {/* ============================================================== */}
      {/* SIDEBAR MODERN DESKTOP                                         */}
      {/* ============================================================== */}
      <aside className="sticky top-0 z-30 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border/70 bg-sidebar/95 p-3.5 backdrop-blur-md md:flex lg:w-72 print:hidden">
        <SidebarContent navLabel="Navigasi utama" />
      </aside>

      {/* ============================================================== */}
      {/* HEADER MOBILE & KONTEN HALAMAN UTAMA                           */}
      {/* ============================================================== */}
      <div className="flex min-w-0 flex-1 flex-col print:block">
        {/* Header Mobile: hanya tampil di layar kecil */}
        <header className="sticky top-0 z-20 border-b border-border/70 bg-background/92 backdrop-blur-md md:hidden print:hidden">
          <div className="flex items-center gap-2 px-3 py-2.5">
            {/* Tombol hamburger untuk membuka drawer sidebar */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors"
              aria-label="Buka menu navigasi"
            >
              <Menu className="size-5" />
            </button>

            <div className="flex-1 min-w-0">
              <Brand compact defaultRoute={defaultRoute} />
            </div>

            {/* Info pengguna & logout / tombol masuk */}
            {session ? (
              <div className="flex items-center gap-1.5">
                <div className="text-right hidden xs:block">
                  <p className="max-w-[100px] truncate text-[11px] font-semibold leading-tight text-foreground">
                    {liveNama.split(" ")[0]}
                  </p>
                  <span className="block text-[11px] text-muted-foreground">
                    {session.role === "admin_bk"
                      ? "Admin BK"
                      : session.role === "wali_kelas"
                        ? `Wali ${session.kelas}`
                        : `Siswa`}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => logout()}
                  className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive"
                  title="Keluar"
                  aria-label="Keluar dari akun"
                >
                  <LogOut className="size-4" />
                </Button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs"
              >
                <LogIn className="size-3.5" />
                <span>Masuk</span>
              </Link>
            )}
          </div>

          {/* Indikator halaman aktif (breadcrumb mini) + Sync Badge */}
          <div className="flex items-center justify-between px-4 pb-2">
            {(() => {
              const currentItem = ALL_NAV_FLAT.find((item) =>
                item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
              );
              return currentItem ? (
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <currentItem.icon className="size-3.5 text-emerald-600" />
                  <span className="font-medium text-foreground">{currentItem.label}</span>
                </div>
              ) : null;
            })()}
            <SyncStatusBadge compact />
          </div>
        </header>

        {/* Desktop Top Header Bar (Breadcrumb + Realtime Sync Indicator) */}
        <header className="sticky top-0 z-20 hidden border-b border-border/70 bg-background/90 px-6 py-3 backdrop-blur-md md:flex md:items-center md:justify-between print:hidden">
          <div className="flex items-center gap-2 text-xs min-w-0">
            {(() => {
              const currentItem = ALL_NAV_FLAT.find((item) =>
                item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
              );
              return currentItem ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-800 dark:text-emerald-300">
                    <currentItem.icon className="size-4" />
                  </span>
                  <span className="truncate font-semibold text-foreground text-sm">{currentItem.label}</span>
                </div>
              ) : null;
            })()}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <SyncStatusBadge />
            {!session && (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition-opacity"
              >
                <LogIn className="size-3.5" />
                <span>Masuk Portal</span>
              </Link>
            )}
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8 print:m-0 print:p-0 print:max-w-none print:w-full">
          {pageContent}
        </main>

        <footer className="px-6 pb-8 pt-2 text-center text-xs text-muted-foreground print:hidden">
          SMART SNBP AI · {NAMA_SEKOLAH} · Hasil AI merupakan estimasi peluang, bukan kepastian
          diterima.
        </footer>
      </div>

      {/* Dialog Modal Ubah Kata Sandi Siswa */}
      <Dialog open={passwordModalOpen} onOpenChange={setPasswordModalOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader className="text-left">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                <KeyRound className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold">
                  Ubah Kata Sandi Akun Siswa
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Lindungi nilai dan akun Anda agar tidak dapat dibuka oleh siswa lain.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleUpdatePassword} className="mt-3 space-y-3.5">
            {pwError && (
              <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{pwError}</span>
              </div>
            )}

            {pwSuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                <span>{pwSuccess}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Kata Sandi Saat Ini / NIS
              </label>
              <Input
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="Masukkan kata sandi lama atau NIS Anda"
                className="text-xs"
                required
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Jika belum pernah diubah, kata sandi awal adalah <code className="bg-muted px-1 rounded">Smanuk28</code>.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Kata Sandi Baru (Min. 6 Karakter)
              </label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Masukkan kata sandi baru"
                className="text-xs"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Ulangi Kata Sandi Baru
              </label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Konfirmasi kata sandi baru"
                className="text-xs"
                required
              />
            </div>

            <DialogFooter className="mt-4 gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPasswordModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium">
                Simpan Kata Sandi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Dialog Modal Edit Biodata Pribadi Siswa */}
      <Dialog open={biodataModalOpen} onOpenChange={setBiodataModalOpen}>
        <DialogContent className="max-w-lg p-6 max-h-[92vh] overflow-y-auto">
          <DialogHeader className="text-left">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Pencil className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold">
                  Edit Biodata Pribadi Siswa
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Perbarui identitas, kontak, dan organisasi pribadi Anda ({currentSiswa?.kelas}).
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveBiodata} className="mt-3 space-y-3">
            {bioSuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
                <span>{bioSuccess}</span>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Nama Lengkap</label>
              <Input
                value={bioNama}
                onChange={(e) => setBioNama(e.target.value)}
                required
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">NIS</label>
                <Input
                  value={bioNis}
                  onChange={(e) => setBioNis(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">NISN</label>
                <Input
                  value={bioNisn}
                  onChange={(e) => setBioNisn(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">Jenis Kelamin</label>
                <select
                  value={bioJk}
                  onChange={(e) => setBioJk(e.target.value as Siswa["jenisKelamin"])}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs font-medium text-foreground"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">Tempat Lahir</label>
                <Input
                  value={bioTempat}
                  onChange={(e) => setBioTempat(e.target.value)}
                  placeholder="Indramayu"
                  className="text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">Tanggal Lahir</label>
                <Input
                  value={bioTanggal}
                  onChange={(e) => setBioTanggal(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Nama Orang Tua / Wali</label>
              <Input
                value={bioNamaOrtu}
                onChange={(e) => setBioNamaOrtu(e.target.value)}
                placeholder="Nama ayah / ibu / wali"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">No. HP Siswa</label>
                <Input
                  value={bioHp}
                  onChange={(e) => setBioHp(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">No. WA Orang Tua</label>
                <Input
                  value={bioWaOrtu}
                  onChange={(e) => setBioWaOrtu(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">Alamat Lengkap</label>
              <Input
                value={bioAlamat}
                onChange={(e) => setBioAlamat(e.target.value)}
                placeholder="Desa/Kelurahan, Kecamatan, Kab. Indramayu"
                className="text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Organisasi / Ekstrakurikuler (pisahkan dengan koma)
              </label>
              <Input
                value={bioOrg}
                onChange={(e) => setBioOrg(e.target.value)}
                placeholder="Contoh: OSIS, Pramuka, PMR"
                className="text-xs"
              />
            </div>

            <DialogFooter className="mt-4 gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBiodataModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium">
                Simpan Biodata
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Brand({
  compact,
  defaultRoute = "/",
}: {
  compact?: boolean;
  defaultRoute?: string;
}) {
  const profil = useProfilSekolah();
  return (
    <Link to={defaultRoute} preload="intent" className="group flex items-center gap-2.5">
      <div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-700/20 bg-white p-0.5 shadow-md ring-2 ring-emerald-800/10 transition-transform group-hover:scale-105">
        <img
          src={profil.logoUrl || "/logo-smanu.jpg"}
          alt={`Logo ${profil.nama}`}
          className="size-full object-contain"
        />
      </div>
      <span className="leading-tight">
        <span className="font-display block text-[15px] font-bold tracking-tight text-foreground">
          SMART SNBP AI
        </span>
        <span
          className="block max-w-[170px] truncate text-[11px] font-medium text-emerald-800 dark:text-emerald-400"
          title={profil.nama}
        >
          {compact ? profil.nama : profil.nama}
        </span>
      </span>
    </Link>
  );
}

function SyncStatusBadge({ compact }: { compact?: boolean }) {
  const [syncInfo, setSyncInfo] = useState<SyncInfo>(getSyncStatus());

  useEffect(() => {
    return subscribeSyncStatus(setSyncInfo);
  }, []);

  const badgeText = compact
    ? syncInfo.state === "syncing" || syncInfo.state === "idle"
      ? "Sync..."
      : syncInfo.state === "synced"
        ? "Firebase Live"
        : syncInfo.state === "unconfigured"
          ? "Lokal"
          : syncInfo.state === "error"
            ? "Rekonek..."
            : "Offline"
    : syncInfo.state === "idle"
      ? "Menghubungkan ke Firebase..."
      : syncInfo.state === "error"
        ? syncInfo.message || "Gangguan Koneksi"
        : syncInfo.message || "Firebase Realtime";

  const tooltipText = syncInfo.lastSyncedAt
    ? `Tersimpan di Firebase Firestore${syncInfo.projectId ? ` (${syncInfo.projectId})` : ""} · ${syncInfo.lastSyncedAt.toLocaleTimeString()} · Klik untuk kelola/rekonek`
    : syncInfo.state === "unconfigured"
      ? "Firebase belum dikonfigurasi — klik untuk atur koneksi Firebase & Backup Drive/Colab"
      : "Status koneksi Firebase Firestore Real-Time — klik untuk rekonek atau buka panel Backup";

  return (
    <Link
      to="/laporan"
      search={{ tab: "backup" }}
      onClick={() => {
        if (syncInfo.state !== "synced") {
          void ensureFirebaseActive(true);
        }
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all shadow-2xs select-none hover:opacity-90",
        (syncInfo.state === "syncing" || syncInfo.state === "idle") &&
          "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30",
        syncInfo.state === "synced" && "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30",
        syncInfo.state === "offline" && "bg-muted text-muted-foreground border border-border",
        syncInfo.state === "unconfigured" && "bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30",
        syncInfo.state === "error" && "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30",
      )}
      title={tooltipText}
    >
      <span
        className={cn(
          "size-1.5 rounded-full shrink-0",
          syncInfo.state === "syncing" && "bg-amber-500 animate-ping",
          syncInfo.state === "idle" && "bg-amber-400 animate-pulse",
          syncInfo.state === "synced" && "bg-emerald-500",
          syncInfo.state === "offline" && "bg-slate-400",
          syncInfo.state === "unconfigured" && "bg-amber-500",
          syncInfo.state === "error" && "bg-rose-500 animate-pulse",
        )}
      />
      <span className="font-semibold tracking-tight">{badgeText}</span>
    </Link>
  );
}
