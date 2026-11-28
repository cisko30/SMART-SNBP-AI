import { useState, useEffect } from "react";
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  MessageCircle,
  Phone,
  Search,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SISWA, useProfilSekolah } from "@/lib/data";
import { initFirebaseSync } from "@/lib/firebase-sync";
import {
  authenticateUnified,
  hasCustomStudentPassword,
  type UserRole,
} from "@/lib/auth";

export function LoginScreen() {
  const profil = useProfilSekolah();

  useEffect(() => {
    void initFirebaseSync();
  }, []);

  // Form states
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Modal Lupa Password
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResult, setLookupResult] = useState<{
    found: boolean;
    title?: string;
    message: string;
    type: "success" | "info" | "error";
  } | null>(null);

  const handleLogin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!username.trim()) {
      setError("Silakan masukkan username atau NIS Anda.");
      return;
    }
    setLoading(true);
    setError(null);

    setTimeout(() => {
      const res = authenticateUnified(username, password);

      if (!res.ok) {
        setError(res.error || "Gagal masuk. Periksa kembali username dan kata sandi Anda.");
      }
      setLoading(false);
    }, 200);
  };

  const handleCheckAccount = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = lookupQuery.trim().toLowerCase();
    if (!clean) {
      setLookupResult({
        found: false,
        message: "Silakan masukkan NIS atau nama lengkap Anda untuk dicek.",
        type: "error",
      });
      return;
    }

    // Cek apakah akun Admin BK
    if (clean === "admin" || clean === "bk" || clean === "gurubk") {
      setLookupResult({
        found: true,
        title: "Akun Pengelola Guru BK",
        message:
          "Akun Guru BK memiliki wewenang administrator penuh. Untuk pengaturan ulang kata sandi, hubungi Koordinator IT / Kepala Sekolah.",
        type: "info",
      });
      return;
    }

    // Cek apakah akun Wali Kelas
    if (clean.startsWith("wali") || clean.includes("ipa") || clean.includes("ips")) {
      setLookupResult({
        found: true,
        title: "Akun Wali Kelas",
        message:
          "Akun Wali Kelas terdaftar. Kata sandi default adalah 'wali123'. Jika telah diubah dan lupa, hubungi Admin Guru BK.",
        type: "info",
      });
      return;
    }

    // Cek apakah akun Siswa
    const student = SISWA.find(
      (s) =>
        s.nis.toLowerCase() === clean ||
        s.nisn.toLowerCase() === clean ||
        s.id.toLowerCase() === clean ||
        s.nama.toLowerCase().includes(clean),
    );

    if (student) {
      const hasCustom = hasCustomStudentPassword(student.nis);
      setLookupResult({
        found: true,
        title: `Akun Ditemukan: ${student.nama}`,
        message: hasCustom
          ? `Kelas: ${student.kelas} · NIS: ${student.nis}. Akun Anda telah memiliki kata sandi pribadi yang telah diubah sebelumnya. Jika lupa, silakan hubungi Guru BK untuk reset sandi ke NIS Anda.`
          : `Kelas: ${student.kelas} · NIS: ${student.nis}. Kata sandi default akun Anda adalah NIS Anda sendiri (${student.nis}). Masukkan NIS Anda sebagai kata sandi untuk masuk, lalu Anda dapat mengubahnya di dalam menu profil.`,
        type: "success",
      });
      setUsername(student.nis);
      if (!hasCustom) {
        setPassword(student.nis);
      } else {
        setPassword("");
      }
    } else {
      setLookupResult({
        found: false,
        message:
          "Data akun dengan NIS atau nama tersebut tidak ditemukan di database siswa. Pastikan ejaan nama atau NIS sudah benar, atau hubungi Guru BK.",
        type: "error",
      });
    }
  };

  // Bersihkan nomor telepon untuk link WhatsApp jika ada format khusus
  const cleanPhone = (profil.telepon || "08123456789").replace(/[^0-9]/g, "");
  const waPhone = cleanPhone.startsWith("0") ? `62${cleanPhone.slice(1)}` : cleanPhone;
  const waHelpMessage = encodeURIComponent(
    `Halo Guru BK ${profil.nama}, saya membutuhkan bantuan pemulihan kata sandi akun SMART SNBP AI saya. Terima kasih.`,
  );

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-md">
        {/* Kartu Header Branding Sekolah */}
        <div className="surface-card overflow-hidden shadow-lift border border-border">
          <div className="bg-gradient-to-r from-emerald-600 via-emerald-700 to-primary p-6 text-white text-center sm:p-8">
            <div className="mx-auto flex size-20 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/40 bg-white p-1.5 shadow-md">
              <img
                src={profil.logoUrl || "/logo-smanu.jpg"}
                alt={`Logo ${profil.nama}`}
                className="size-full object-contain"
              />
            </div>

            <h1 className="mt-3.5 font-display text-xl font-bold tracking-tight sm:text-2xl">
              SMART SNBP AI
            </h1>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
              {profil.nama} {profil.kabupaten}
            </p>
            <p className="mt-1 text-[11px] text-white/80">
              Sistem Pendukung Keputusan Seleksi Masuk PTN · TP {profil.tahunPelajaran}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[10px]">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-white backdrop-blur">
                Akreditasi {profil.akreditasi}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-white backdrop-blur">
                NPSN: {profil.npsn}
              </span>
            </div>
          </div>

          {/* Konten Form Login */}
          <div className="p-6 sm:p-8">
            <div className="mb-5 text-center">
              <h2 className="text-base font-bold text-foreground">
                Masuk ke Aplikasi
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Masukkan username dan kata sandi Anda untuk melanjutkan
              </p>
            </div>

            {/* Alert Error jika kredensial salah */}
            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Form Input */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Username / NIS
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                  <Input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username atau NIS"
                    className="pl-9"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-foreground">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setLookupQuery(username);
                      setLookupResult(null);
                      setIsForgotOpen(true);
                    }}
                    className="text-xs font-medium text-primary hover:text-primary/80 hover:underline transition-colors focus:outline-none"
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <Button type="submit" className="w-full h-10 font-semibold mt-2" disabled={loading}>
                {loading ? (
                  "Memverifikasi..."
                ) : (
                  <>
                    <LogIn className="mr-1.5 size-4" /> Masuk ke Aplikasi
                  </>
                )}
              </Button>
            </form>
          </div>
        </div>

        {/* Footer identitas dinas */}
        <p className="mt-4 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {profil.nama} Indramayu · Portal Bimbingan Konseling & Karir
        </p>
      </div>

      {/* Modal / Dialog Bantuan Lupa Kata Sandi */}
      <Dialog open={isForgotOpen} onOpenChange={setIsForgotOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader className="text-left">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <KeyRound className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold">
                  Bantuan Lupa Kata Sandi
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Panduan pemulihan akses akun portal {profil.nama}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="mt-3 space-y-4 text-xs">
            {/* Box Cek Cepat Akun Siswa */}
            <div className="rounded-xl border border-border/80 bg-muted/40 p-3.5">
              <p className="font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                <Search className="size-3.5 text-primary" /> Cek Kata Sandi Akun Siswa Mandiri:
              </p>
              <form onSubmit={handleCheckAccount} className="flex gap-2">
                <Input
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Ketik NIS atau Nama Anda"
                  className="h-8 text-xs bg-background"
                />
                <Button type="submit" size="sm" className="h-8 shrink-0 text-xs px-3">
                  Cek Akun
                </Button>
              </form>

              {lookupResult && (
                <div
                  className={`mt-2.5 rounded-lg p-2.5 border text-xs leading-relaxed ${
                    lookupResult.type === "success"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                      : lookupResult.type === "info"
                      ? "border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-300"
                      : "border-destructive/30 bg-destructive/10 text-destructive"
                  }`}
                >
                  {lookupResult.title && (
                    <p className="font-bold mb-1 flex items-center gap-1">
                      <CheckCircle2 className="size-3.5 shrink-0" />
                      {lookupResult.title}
                    </p>
                  )}
                  <p>{lookupResult.message}</p>
                </div>
              )}
            </div>

            {/* Petunjuk Default */}
            <div className="space-y-2 text-muted-foreground">
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <p className="font-semibold text-foreground">💡 Petunjuk Kata Sandi Default:</p>
                <ul className="mt-1 space-y-1 list-disc pl-4 text-[11px]">
                  <li>
                    <strong>Siswa:</strong> Gunakan <strong>Nomor Induk Siswa (NIS)</strong> masing-masing atau kata sandi default <code className="bg-muted px-1 rounded">siswa</code>.
                  </li>
                  <li>
                    <strong>Wali Kelas:</strong> Gunakan kata sandi default <code className="bg-muted px-1 rounded">wali123</code>.
                  </li>
                  <li>
                    <strong>Admin BK:</strong> Gunakan kata sandi default <code className="bg-muted px-1 rounded">admin123</code>.
                  </li>
                </ul>
              </div>

              {/* Bantuan Kontak Sekolah */}
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <p className="font-semibold text-foreground">📞 Hubungi Layanan BK Sekolah:</p>
                <p className="mt-1 text-[11px]">
                  Jika akun Anda terkunci atau masih tidak bisa masuk, silakan hubungi Guru BK ({profil.guruBK || "Ibu Zulaikha, S.Pd., Kons."}) atau staf IT sekolah:
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                  <a
                    href={`https://wa.me/${waPhone}?text=${waHelpMessage}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-white hover:bg-emerald-700 transition-colors"
                  >
                    <MessageCircle className="size-3" /> WhatsApp Layanan BK
                  </a>
                  <a
                    href={`mailto:${profil.email}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2.5 py-1 text-foreground hover:bg-muted transition-colors"
                  >
                    <Mail className="size-3" /> {profil.email}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="mt-4 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsForgotOpen(false)}
            >
              Kembali ke Login
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Tampilan pembatasan akses ketika Siswa mencoba membuka rute terlarang */
export function AksesTerbatas({
  nama,
  kelas,
  targetMenu,
}: {
  role?: UserRole;
  nama: string;
  kelas?: string;
  targetMenu: string;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="max-w-md text-center surface-card p-6 shadow-sm border border-border">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
          <ShieldAlert className="size-7" />
        </div>
        <h2 className="mt-4 font-display text-lg font-bold text-foreground">
          Akses Menu Dibatasi
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Halaman <strong>"{targetMenu}"</strong> dikhususkan untuk <strong>Admin Guru BK</strong> dan <strong>Wali Kelas</strong>.
          Akun Anda saat ini masuk sebagai <strong>Siswa ({nama} · {kelas})</strong>.
        </p>

        <div className="mt-4 rounded-xl border border-border/80 bg-muted/40 p-3 text-left text-xs">
          <p className="font-semibold text-foreground mb-1">Menu yang Dapat Anda Akses:</p>
          <ul className="space-y-1 text-muted-foreground list-disc pl-4">
            <li>Nilai Murni Semester 1-5</li>
            <li>Nilai Tes Kemampuan Akademik (TKA)</li>
            <li>Analisis Try Out & Target Kampus</li>
            <li>AI Prediksi Kelolosan PTN</li>
            <li>Database Perguruan Tinggi Negeri (PTN)</li>
          </ul>
        </div>

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button asChild size="sm">
            <a href="/nilai">Buka Nilai Murni Siswa →</a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="/tryout">Buka Analisis Try Out</a>
          </Button>
        </div>
      </div>
    </div>
  );
}
