// SMART SNBP AI — Sistem Otentikasi & Kontrol Hak Akses Berbasis Peran (RBAC)
// Mendukung 3 Peran: Admin BK, Wali Kelas, dan Siswa.

import { useEffect, useState } from "react";
import { SISWA, GURU_BK, type Siswa } from "./data";
import {
  getDaftarWaliKelas,
  getProfilSekolah,
  getWaliKelasByKelas,
  subscribeProfil,
  type WaliKelasItem,
} from "./profil-sekolah";
import {
  generateFastSessionToken,
  logSecurityEvent,
  verifySessionToken,
} from "./security";

export type UserRole = "admin_bk" | "wali_kelas" | "siswa";

export interface UserSession {
  role: UserRole;
  username: string;
  nama: string;
  nis?: string;
  siswaId?: string;
  kelas?: string;
  jurusan?: string;
  nip?: string;
  fotoUrl?: string;
  loginAt: string;
  signature?: string;
}

export const ROLE_CONFIG: Record<
  UserRole,
  {
    label: string;
    badgeLabel: string;
    tone: "primary" | "info" | "success";
    deskripsi: string;
    menuDiizinkan: string[];
  }
> = {
  admin_bk: {
    label: "Admin Bimbingan Konseling (Guru BK)",
    badgeLabel: "Guru BK / Admin",
    tone: "primary",
    deskripsi: "Akses penuh seluruh dashboard, data siswa, monitoring SNBP/SPAN, dan profil lembaga.",
    menuDiizinkan: [
      "/",
      "/siswa",
      "/nilai",
      "/tka",
      "/tryout",
      "/prediksi",
      "/ptn",
      "/jadwal",
      "/asisten",
      "/snbp",
      "/span",
      "/laporan",
      "/riasec",
      "/riasec/tes",
      "/riasec/riset",
      "/psikotes",
      "/pemantauan",
      "/ruang-pantau",
      "/persiapan-snbt",
      "/jalur-alternatif",
      "/student-care",
      "/parent-align",
    ],
  },
  wali_kelas: {
    label: "Wali Kelas XII",
    badgeLabel: "Wali Kelas",
    tone: "info",
    deskripsi: "Akses monitoring seluruh kelas binaan, nilai murni, RIASEC/psikotes read-only, dan strategi PTN.",
    menuDiizinkan: [
      "/",
      "/siswa",
      "/nilai",
      "/tka",
      "/tryout",
      "/prediksi",
      "/persiapan-snbt",
      "/jalur-alternatif",
      "/ptn",
      "/jadwal",
      "/asisten",
      "/snbp",
      "/span",
      "/laporan",
      "/riasec",
      "/psikotes",
      "/pemantauan",
      "/ruang-pantau",
    ],
  },
  siswa: {
    label: "Peserta Didik (SMA NU Kaplongan)",
    badgeLabel: "Siswa",
    tone: "success",
    deskripsi:
      "Akses pribadi siswa untuk Nilai Murni, TKA, Try Out, AI Prediksi PTN, Tes Minat, Psikotes, Persiapan SNBT, Jalur Alternatif, Student Care, dan AI Guru BK Pengganti.",
    menuDiizinkan: [
      "/nilai",
      "/tka",
      "/tryout",
      "/prediksi",
      "/persiapan-snbt",
      "/jalur-alternatif",
      "/ptn",
      "/jadwal",
      "/riasec/tes",
      "/psikotes",
      "/student-care",
      "/parent-align",
      "/asisten",
    ],
  },
};

export const DAFTAR_WALI_KELAS = getDaftarWaliKelas();
export { getDaftarWaliKelas };

const STORAGE_KEY = "smartsnbp.auth.session.v1";
let currentSession: UserSession | null = null;
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeAuth(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getSession(): UserSession | null {
  if (initialized) return currentSession;
  initialized = true;

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: UserSession = JSON.parse(raw);

        // Validasi tanda tangan integritas sesi (Anti-Tampering)
        if (parsed.signature) {
          const isValid = verifySessionToken(
            parsed.username,
            parsed.role,
            parsed.loginAt,
            parsed.signature,
          );

          if (!isValid) {
            console.error("[SECURITY] Sesi terdeteksi dimanipulasi secara ilegal. Menghapus sesi.");
            logSecurityEvent({
              ip: "client-local",
              tipe: "TAMPER_DETECTED",
              keparahan: "CRITICAL",
              path: "/auth/session",
              detail: `Percobaan manipulasi role/sesi untuk username '${parsed.username}' sebagai role '${parsed.role}'`,
            });
            window.localStorage.removeItem(STORAGE_KEY);
            currentSession = null;
            return null;
          }
        }

        currentSession = parsed;
      }
    } catch (e) {
      console.warn("Gagal membaca session auth:", e);
    }
  }

  return currentSession;
}

export function setSession(session: UserSession | null): void {
  if (session && !session.signature) {
    session.signature = generateFastSessionToken(
      session.username,
      session.role,
      session.loginAt,
    );
  }

  currentSession = session;
  if (typeof window !== "undefined") {
    try {
      if (session) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch (e) {
      console.warn("Gagal menyimpan session auth:", e);
    }
  }
  notify();
}

// ============================================================================
// PERLINDUNGAN ANTI-BRUTE FORCE LOGIN (RATE LIMIT LOGIN)
// ============================================================================
const FAILED_LOGIN_STORAGE = "smartsnbp.auth.failed_attempts.v1";
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 menit

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

function getAttemptMap(): Record<string, AttemptRecord> {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(FAILED_LOGIN_STORAGE);
      if (raw) return JSON.parse(raw);
    } catch {
      // fallback
    }
  }
  return {};
}

function saveAttemptMap(map: Record<string, AttemptRecord>) {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FAILED_LOGIN_STORAGE, JSON.stringify(map));
    } catch {
      // fallback
    }
  }
}

/**
 * Mengecek apakah akun sedang terkunci karena salah memasukkan password berulang kali
 */
export function isAccountLocked(username: string): {
  locked: boolean;
  remainingMinutes: number;
} {
  const map = getAttemptMap();
  const clean = username.trim().toLowerCase();
  const rec = map[clean];
  const now = Date.now();

  if (rec && rec.lockedUntil > now) {
    const remainingMinutes = Math.ceil((rec.lockedUntil - now) / 60000);
    return { locked: true, remainingMinutes };
  }

  return { locked: false, remainingMinutes: 0 };
}

/**
 * Mencatat percobaan login yang gagal (Gembok akun jika mencapai 5x kesalahan)
 */
export function recordLoginFailure(username: string): {
  isNowLocked: boolean;
  remainingAttempts: number;
} {
  const map = getAttemptMap();
  const clean = username.trim().toLowerCase();
  const now = Date.now();
  const rec = map[clean] || { count: 0, lockedUntil: 0 };

  // Reset jika durasi penguncian sudah lewat
  if (rec.lockedUntil > 0 && rec.lockedUntil < now) {
    rec.count = 0;
    rec.lockedUntil = 0;
  }

  rec.count += 1;

  if (rec.count >= MAX_FAILED_ATTEMPTS) {
    rec.lockedUntil = now + LOCKOUT_DURATION_MS;
    map[clean] = rec;
    saveAttemptMap(map);

    logSecurityEvent({
      ip: "client-local",
      tipe: "AUTH_FAILURE",
      keparahan: "HIGH",
      path: "/login",
      detail: `Akun '${username}' terkunci sementara selama 15 menit setelah 5x gagal login berturut-turut`,
    });

    return { isNowLocked: true, remainingAttempts: 0 };
  }

  map[clean] = rec;
  saveAttemptMap(map);
  return { isNowLocked: false, remainingAttempts: MAX_FAILED_ATTEMPTS - rec.count };
}

/**
 * Mereset catatan kegagalan saat login berhasil
 */
export function recordLoginSuccess(username: string): void {
  const map = getAttemptMap();
  const clean = username.trim().toLowerCase();
  if (map[clean]) {
    delete map[clean];
    saveAttemptMap(map);
  }
}

export function logout(): void {
  setSession(null);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      // Bersihkan dan arahkan langsung ke root agar seluruh state ter-refresh bersih
      window.location.href = "/";
    } catch {
      // ignore
    }
  }
}

/** Login sebagai Admin Guru BK */
export function loginAsAdminBK(): UserSession {
  const prof = getProfilSekolah();
  const session: UserSession = {
    role: "admin_bk",
    username: "admin_bk",
    nama: prof.guruBK || GURU_BK,
    nip: prof.nipGuruBK || "19780412 200501 2 008",
    loginAt: new Date().toISOString(),
  };
  setSession(session);
  return session;
}

/** Login sebagai Wali Kelas */
export function loginAsWaliKelas(indexWali = 0): UserSession {
  const list = getDaftarWaliKelas();
  const wali = list[indexWali] ?? list[0] ?? {
    kelas: "XII IPA 1",
    nama: "Fauzi Nurul Ismi, S.Pd",
    nip: "-",
  };
  const cleanKelas = (wali?.kelas || "XII IPA 1").trim();
  const session: UserSession = {
    role: "wali_kelas",
    username: `wali_${cleanKelas.toLowerCase().replace(/\s+/g, "_")}`,
    nama: wali?.nama || "Wali Kelas",
    kelas: cleanKelas,
    nip: wali?.nip || "-",
    loginAt: new Date().toISOString(),
  };
  setSession(session);
  return session;
}

// Sinkronisasi otomatis session yang sedang aktif jika nama Guru BK atau Walas diubah pada Profil Sekolah
if (typeof window !== "undefined") {
  subscribeProfil(() => {
    const prof = getProfilSekolah();
    const sess = getSession();
    if (sess) {
      if (sess.role === "admin_bk" && (sess.nama !== prof.guruBK || sess.nip !== prof.nipGuruBK)) {
        setSession({
          ...sess,
          nama: prof.guruBK,
          nip: prof.nipGuruBK,
        });
      } else if (sess.role === "wali_kelas" && sess.kelas) {
        const walas = getWaliKelasByKelas(sess.kelas);
        if (walas && (sess.nama !== walas.nama || sess.nip !== walas.nip)) {
          setSession({
            ...sess,
            nama: walas.nama,
            nip: walas.nip,
          });
        }
      }
    }
  });
}

// ============================================================================
// MANAJEMEN KATA SANDI MANDIRI SISWA (CUSTOM STUDENT PASSWORDS)
// ============================================================================
const STUDENT_PASSWORDS_STORAGE = "smartsnbp.student_passwords.v1";
let cloudPasswordsSynced = false;

export function hasCloudPasswordsSynced(): boolean {
  return cloudPasswordsSynced;
}

export function getCustomStudentPasswords(): Record<string, string> {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STUDENT_PASSWORDS_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        const normalized: Record<string, string> = {};
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === "string" && v.trim()) {
            normalized[k.trim().toLowerCase()] = v;
          }
        });
        return normalized;
      }
    } catch {
      // fallback
    }
  }
  return {};
}

export function hasCustomStudentPassword(nis: string): boolean {
  const map = getCustomStudentPasswords();
  return Boolean(map[nis.trim().toLowerCase()]);
}

export function applyCloudStudentPasswords(nextMap: Record<string, string>): void {
  if (!nextMap || typeof nextMap !== "object") return;
  cloudPasswordsSynced = true;
  if (typeof window !== "undefined") {
    try {
      const normalized: Record<string, string> = {};
      Object.entries(nextMap).forEach(([k, v]) => {
        if (typeof v === "string" && v.trim()) {
          normalized[k.trim().toLowerCase()] = v;
        }
      });
      window.localStorage.setItem(STUDENT_PASSWORDS_STORAGE, JSON.stringify(normalized));
    } catch {
      // fallback
    }
  }
  notify();
}

export function setCustomStudentPassword(nis: string, newPass: string): Promise<boolean> {
  const cleanNis = nis.trim().toLowerCase();
  const map = getCustomStudentPasswords();
  map[cleanNis] = newPass;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STUDENT_PASSWORDS_STORAGE, JSON.stringify(map));
      notify();
      return import("./firebase-sync")
        .then((m) => m.pushSingleStudentPassword(cleanNis, newPass))
        .catch(() => false);
    } catch {
      // fallback
    }
  }
  notify();
  return Promise.resolve(false);
}

export function resetStudentPasswordToDefault(nis: string): void {
  const cleanNis = nis.trim().toLowerCase();
  const map = getCustomStudentPasswords();
  delete map[cleanNis];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STUDENT_PASSWORDS_STORAGE, JSON.stringify(map));
      import("./firebase-sync")
        .then((m) => m.deleteSingleStudentPassword(cleanNis))
        .catch(() => {});
    } catch {
      // fallback
    }
  }
  notify();
}

export function changeStudentPassword(
  nis: string,
  oldPass: string,
  newPass: string,
): { ok: boolean; error?: string } {
  const cleanNis = nis.trim().toLowerCase();
  const student = SISWA.find((s) => s.nis.toLowerCase() === cleanNis || s.id.toLowerCase() === cleanNis);
  if (!student) {
    return { ok: false, error: "Data siswa tidak ditemukan." };
  }

  const map = getCustomStudentPasswords();
  const currentSavedPass = map[student.nis.toLowerCase()];
  const cleanOld = oldPass.trim();

  // Verifikasi password lama (mendukung password default Smanuk28 maupun fallback NIS/NISN)
  const isValidOld = currentSavedPass
    ? cleanOld === currentSavedPass
    : cleanOld === "Smanuk28" ||
      cleanOld === student.nis ||
      cleanOld === student.nisn ||
      cleanOld === "siswa" ||
      cleanOld === "123456";

  if (!isValidOld) {
    return { ok: false, error: "Kata sandi lama yang Anda masukkan salah." };
  }

  if (newPass.trim().length < 6) {
    return { ok: false, error: "Kata sandi baru minimal harus terdiri dari 6 karakter demi keamanan." };
  }

  void setCustomStudentPassword(student.nis, newPass.trim());
  return { ok: true };
}

export async function changeStudentPasswordWithSync(
  nis: string,
  oldPass: string,
  newPass: string,
): Promise<{ ok: boolean; syncedCloud?: boolean; error?: string }> {
  const cleanNis = nis.trim().toLowerCase();
  const student = SISWA.find((s) => s.nis.toLowerCase() === cleanNis || s.id.toLowerCase() === cleanNis);
  if (!student) {
    return { ok: false, error: "Data siswa tidak ditemukan." };
  }

  const map = getCustomStudentPasswords();
  const currentSavedPass = map[student.nis.toLowerCase()];
  const cleanOld = oldPass.trim();

  const isValidOld = currentSavedPass
    ? cleanOld === currentSavedPass
    : cleanOld === "Smanuk28" ||
      cleanOld === student.nis ||
      cleanOld === student.nisn ||
      cleanOld === "siswa" ||
      cleanOld === "123456";

  if (!isValidOld) {
    return { ok: false, error: "Kata sandi lama yang Anda masukkan salah." };
  }

  if (newPass.trim().length < 6) {
    return { ok: false, error: "Kata sandi baru minimal harus terdiri dari 6 karakter demi keamanan." };
  }

  const syncedCloud = await setCustomStudentPassword(student.nis, newPass.trim());
  return { ok: true, syncedCloud };
}

/** Login sebagai Siswa */
export function loginAsSiswa(siswa: Siswa): UserSession {
  const session: UserSession = {
    role: "siswa",
    username: siswa.nis,
    nama: siswa.nama,
    nis: siswa.nis,
    siswaId: siswa.id,
    kelas: siswa.kelas,
    jurusan: siswa.jurusan,
    loginAt: new Date().toISOString(),
  };
  setSession(session);
  return session;
}

/** Cek otentikasi login manual dengan username dan password */
export function authenticate(
  role: UserRole,
  identity: string,
  pass: string,
  additionalData?: { waliIndex?: number; siswaId?: string },
): { ok: boolean; session?: UserSession; error?: string } {
  const cleanId = identity.trim().toLowerCase();
  const cleanPass = pass.trim();

  // Cek apakah akun sedang terkunci karena brute force
  const targetKey = cleanId || role;
  const lockStatus = isAccountLocked(targetKey);
  if (lockStatus.locked) {
    return {
      ok: false,
      error: `Akun ini terkunci sementara selama ${lockStatus.remainingMinutes} menit karena telah 5x gagal login. Harap tunggu demi keamanan sistem.`,
    };
  }

  if (role === "admin_bk") {
    // Validasi login Guru BK (user: admin, pass: admin123)
    const validUser = cleanId === "admin";
    const validPass = cleanPass === "admin123";
    if (validUser && validPass) {
      recordLoginSuccess(targetKey);
      return { ok: true, session: loginAsAdminBK() };
    }
    const fail = recordLoginFailure(targetKey);
    if (fail.isNowLocked) {
      return { ok: false, error: "Akun Guru BK terkunci sementara selama 15 menit karena 5x salah password." };
    }
    return { ok: false, error: `Username atau password Guru BK salah (Sisa percobaan: ${fail.remainingAttempts}x).` };
  }

  if (role === "wali_kelas") {
    // Validasi login Wali Kelas (user: walikelas, pass: wali123)
    const validUser = cleanId === "walikelas";
    const validPass = cleanPass === "wali123";
    if (validUser && validPass) {
      recordLoginSuccess(targetKey);
      const idx = additionalData?.waliIndex ?? 0;
      return { ok: true, session: loginAsWaliKelas(idx) };
    }
    const fail = recordLoginFailure(targetKey);
    if (fail.isNowLocked) {
      return { ok: false, error: "Akun Wali Kelas terkunci sementara selama 15 menit karena 5x salah password." };
    }
    return { ok: false, error: `Username atau password Wali Kelas salah (Sisa percobaan: ${fail.remainingAttempts}x).` };
  }

  if (role === "siswa") {
    const normInput = normalizeStudentIdentity(cleanId);
    const candidates = findStudentCandidates(cleanId, normInput, additionalData?.siswaId);

    if (!candidates.length) {
      return { ok: false, error: "Data murid dengan nama tersebut tidak ditemukan." };
    }

    const customPasswords = getCustomStudentPasswords();
    for (const target of candidates) {
      const siswaLock = isAccountLocked(target.nis);
      if (siswaLock.locked) {
        if (candidates.length === 1) {
          return {
            ok: false,
            error: `Akun siswa (${target.nama}) terkunci selama ${siswaLock.remainingMinutes} menit karena 5x salah password.`,
          };
        }
        continue;
      }

      const customPass = customPasswords[target.nis.toLowerCase()];
      const validPass = customPass
        ? cleanPass === customPass
        : cleanPass.toLowerCase() === "smanuk28";

      if (validPass) {
        recordLoginSuccess(target.nis);
        return { ok: true, session: loginAsSiswa(target) };
      }
    }

    const primary = candidates[0];
    const fail = recordLoginFailure(primary.nis);
    if (fail.isNowLocked) {
      return { ok: false, error: "Akun siswa ini terkunci sementara selama 15 menit karena 5x salah password." };
    }
    return { ok: false, error: `Password siswa tidak cocok (Sisa percobaan: ${fail.remainingAttempts}x).` };
  }

  return { ok: false, error: "Peran pengguna tidak valid." };
}

function normalizeStudentIdentity(val: string): string {
  return val
    .toLowerCase()
    .replace(/['’`.,-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function findStudentCandidates(cleanId: string, normInput: string, explicitId?: string): Siswa[] {
  if (explicitId) {
    const byId = SISWA.find((s) => s.id === explicitId);
    if (byId) return [byId];
  }
  const exact = SISWA.filter(
    (s) =>
      s.nama.toLowerCase().trim() === cleanId ||
      normalizeStudentIdentity(s.nama) === normInput ||
      s.nis.toLowerCase() === cleanId ||
      s.nisn.toLowerCase() === cleanId ||
      s.id.toLowerCase() === cleanId,
  );
  if (exact.length > 0) return exact;
  if (normInput.length >= 4) {
    return SISWA.filter(
      (s) =>
        s.nama.toLowerCase().includes(cleanId) ||
        normalizeStudentIdentity(s.nama).includes(normInput),
    );
  }
  return [];
}

/** Otentikasi Terpadu (Unified Login) tanpa perlu memilih peran terlebih dahulu */
export function authenticateUnified(
  identity: string,
  pass: string,
): { ok: boolean; session?: UserSession; error?: string } {
  const cleanId = identity.trim().toLowerCase();
  const normInput = normalizeStudentIdentity(identity);
  const cleanPass = pass.trim();

  if (!cleanId) {
    return { ok: false, error: "Silakan masukkan username atau NIS Anda." };
  }

  const lockStatus = isAccountLocked(cleanId);
  if (lockStatus.locked) {
    return {
      ok: false,
      error: `Akun ini terkunci sementara selama ${lockStatus.remainingMinutes} menit karena telah 5x gagal login. Harap tunggu demi keamanan sistem.`,
    };
  }

  // 1. Cek Kredensial Guru BK (user: admin, pass: admin123)
  if (cleanId === "admin" && cleanPass === "admin123") {
    recordLoginSuccess(cleanId);
    return { ok: true, session: loginAsAdminBK() };
  }

  // 2. Cek Kredensial Wali Kelas (user: walikelas, pass: wali123)
  if (cleanId === "walikelas" && cleanPass === "wali123") {
    recordLoginSuccess(cleanId);
    return { ok: true, session: loginAsWaliKelas(0) };
  }

  // 3. Cek Kredensial Murid / Siswa (Berdasarkan Nama Siswa masing-masing, atau NIS/NISN/ID)
  const studentCandidates = findStudentCandidates(cleanId, normInput);

  if (studentCandidates.length > 0) {
    if (!cleanPass) {
      return { ok: false, error: "Silakan masukkan kata sandi akun Anda." };
    }

    const customPasswords = getCustomStudentPasswords();
    for (const matchedSiswa of studentCandidates) {
      const customPass = customPasswords[matchedSiswa.nis.toLowerCase()];
      // Kata sandi default murid: Smanuk28 (mendukung case-insensitive untuk default awal)
      const isSiswaPass = customPass
        ? cleanPass === customPass
        : cleanPass.toLowerCase() === "smanuk28";

      if (isSiswaPass) {
        recordLoginSuccess(cleanId);
        return { ok: true, session: loginAsSiswa(matchedSiswa) };
      }
    }
  }

  // Jika tidak cocok, catat kegagalan
  const fail = recordLoginFailure(cleanId);
  if (fail.isNowLocked) {
    return {
      ok: false,
      error: "Akun ini terkunci sementara selama 15 menit karena 5x salah kata sandi berturut-turut.",
    };
  }

  return {
    ok: false,
    error: `Username atau kata sandi tidak cocok (Sisa percobaan: ${fail.remainingAttempts}x).`,
  };
}

/** Memeriksa apakah rute diizinkan untuk peran yang sedang aktif */
export function isRouteAllowed(
  role: UserRole | undefined,
  pathname: string,
  session?: UserSession | null,
): boolean {
  if (!role) return false;
  if (role === "admin_bk") return true;
  if (role === "wali_kelas") {
    if (pathname.startsWith("/riasec/riset")) return false;
    if (pathname.startsWith("/student-care")) return false;
    return true;
  }

  // Siswa hanya boleh mengakses menu & halaman pribadi miliknya:
  if (pathname.startsWith("/siswa/")) {
    const targetId = pathname.replace("/siswa/", "").replace(/\/$/, "");
    if (session?.siswaId && targetId === session.siswaId) {
      return true;
    }
    return false;
  }

  if (pathname === "/siswa" || pathname === "/siswa/") {
    return false;
  }

  const allowed = [
    "/nilai",
    "/tka",
    "/tryout",
    "/prediksi",
    "/persiapan-snbt",
    "/jalur-alternatif",
    "/ptn",
    "/jadwal",
    "/riasec/tes",
    "/psikotes",
    "/student-care",
    "/parent-align",
  ];
  return allowed.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** Hook React untuk state otentikasi reaktif */
export function useAuth() {
  const [session, setSessionState] = useState<UserSession | null>(() => getSession());

  useEffect(() => {
    setSessionState(getSession());
    return subscribeAuth(() => {
      setSessionState(getSession());
    });
  }, []);

  return {
    session,
    isAuthenticated: session !== null,
    role: session?.role,
    roleConfig: session?.role ? ROLE_CONFIG[session.role] : null,
    isAllowed: (path: string) => isRouteAllowed(session?.role, path, session),
    logout,
    loginAsAdminBK,
    loginAsWaliKelas,
    loginAsSiswa,
    authenticate,
    changeStudentPassword,
    hasCustomStudentPassword,
    resetStudentPasswordToDefault,
  };
}

