// SMART SNBP AI — Manajemen Profil Sekolah & Lembaga
// Digunakan sebagai rujukan tunggal data administrasi sekolah pada seluruh dokumen cetak,
// lembar analisis try out, prediksi kelolosan, data walas, guru BK, dan laporan dinas bimbingan konseling.

import { useEffect, useState } from "react";

export interface WaliKelasItem {
  kelas: string;
  nama: string;
  nip: string;
}

export interface ProfilSekolah {
  yayasan: string;
  nama: string;
  npsn: string;
  nss: string;
  akreditasi: "A" | "Unggul" | "B" | "C";
  skAkreditasi: string;
  logoUrl: string;
  alamat: string;
  kelurahan: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  kodePos: string;
  telepon: string;
  email: string;
  website: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  guruBK: string;
  nipGuruBK: string;
  tahunPelajaran: string;
  semester: "Ganjil" | "Genap";
  kuotaSnbpPersen: number;
  tampilkanEligible?: boolean;
  kotaTandaTangan: string;
  visi: string;
  misi: string[];
  daftarWaliKelas: WaliKelasItem[];
  driveBackupFolderUrl?: string;
  driveWebhookUrl?: string;
}

export const DEFAULT_WALI_KELAS: WaliKelasItem[] = [
  { kelas: "XII IPA 1", nama: "Fauzi Nurul Ismi, S.Pd", nip: "-" },
  { kelas: "XII IPA 3", nama: "Aniq", nip: "-" },
  { kelas: "XII IPS 2", nama: "Jahidin.S.Hum", nip: "-" },
  { kelas: "XII IPS 4", nama: "Azizah", nip: "-" },
];

export const DEFAULT_PROFIL_SEKOLAH: ProfilSekolah = {
  yayasan: "Yayasan Darul Ma'arif Kaplongan",
  nama: "SMA NU Kaplongan",
  npsn: "20216200",
  nss: "302021207010",
  akreditasi: "A",
  skAkreditasi: "555/BAN-SM/SK/2023",
  logoUrl: "/logo-smanu.jpg",
  alamat: "Jl. Raya Kaplongan No. 28",
  kelurahan: "Kaplongan",
  kecamatan: "Karangampel",
  kabupaten: "Indramayu",
  provinsi: "Jawa Barat",
  kodePos: "45283",
  telepon: "(0234) 351419",
  email: "smanukaplongan@gmail.com",
  website: "https://smanukaplongan.sch.id",
  kepalaSekolah: "Ade Reza Muhammad,Lc",
  nipKepalaSekolah: "",
  guruBK: "Fatimah",
  nipGuruBK: "",
  tahunPelajaran: "2026/2027",
  semester: "Ganjil",
  kuotaSnbpPersen: 40,
  tampilkanEligible: false,
  kotaTandaTangan: "Indramayu",
  visi: "Terwujudnya Generasi Ahlussunnah wal Jama'ah yang Berakhlakul Karimah, Unggul dalam Prestasi Akademik, dan Berdaya Saing Global.",
  misi: [
    "Menyelenggarakan pendidikan bermutu berlandaskan nilai-nilai Aswaja An-Nahdliyyah dan integritas kebangsaan.",
    "Mengembangkan bimbingan karir dan pemetaan studi lanjut terarah menuju Perguruan Tinggi Negeri unggulan.",
    "Meningkatkan budaya riset, penguasaan sains, teknologi informasi, dan literasi digital.",
    "Membangun kolaborasi strategis dengan dunia pendidikan tinggi dan industri.",
  ],
  daftarWaliKelas: DEFAULT_WALI_KELAS,
  driveBackupFolderUrl: "",
  driveWebhookUrl: "",
};

const STORAGE_KEY = "smartsnbp.profil_sekolah.v1";
let currentProfil: ProfilSekolah = { ...DEFAULT_PROFIL_SEKOLAH };
let loaded = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function notifyProfilSekolah() {
  loaded = false;
  loadProfilSekolah(true);
  notify();
}

export function subscribeProfil(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function loadProfilSekolah(force = false): ProfilSekolah {
  if (loaded && !force) return currentProfil;
  loaded = true;
  if (typeof window !== "undefined") {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ||
        window.localStorage.getItem("smartsnbp.profil-sekolah.v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        let listWali: WaliKelasItem[] =
          Array.isArray(parsed.daftarWaliKelas) && parsed.daftarWaliKelas.length > 0
            ? parsed.daftarWaliKelas
            : DEFAULT_WALI_KELAS;

        // Migrasi otomatis data lama jika masih menyimpan kelas yang bukan 4 kelas aktif saat ini
        if (
          listWali.length > 4 ||
          listWali.some((w) => w.kelas.includes("MIPA") || w.kelas === "XII IPA 2" || w.kelas === "XII IPS 1" || w.kelas === "XII IPS 3")
        ) {
          const standardKelas = new Set(["XII IPA 1", "XII IPA 3", "XII IPS 2", "XII IPS 4"]);
          const filtered = listWali.filter((w) => standardKelas.has(w.kelas));
          listWali = filtered.length >= 3 ? filtered : DEFAULT_WALI_KELAS;
        }

        currentProfil = {
          ...DEFAULT_PROFIL_SEKOLAH,
          ...parsed,
          logoUrl: parsed.logoUrl || DEFAULT_PROFIL_SEKOLAH.logoUrl,
          daftarWaliKelas: listWali,
        };
      }
    } catch (e) {
      console.warn("Gagal membaca profil sekolah dari localStorage:", e);
    }
  }
  return currentProfil;
}

export function getProfilSekolah(): ProfilSekolah {
  return loadProfilSekolah();
}

export function getDaftarWaliKelas(): WaliKelasItem[] {
  const p = getProfilSekolah();
  return Array.isArray(p.daftarWaliKelas) && p.daftarWaliKelas.length > 0
    ? p.daftarWaliKelas
    : DEFAULT_WALI_KELAS;
}

export function getWaliKelasByKelas(kelas: string): WaliKelasItem {
  const list = getDaftarWaliKelas();
  const clean = (kelas || "").trim().toLowerCase();
  const found = list.find((w) => w && typeof w.kelas === "string" && w.kelas.toLowerCase() === clean);
  return (
    found ?? {
      kelas: kelas || "Kelas XII",
      nama: "Wali Kelas Belum Diatur",
      nip: "-",
    }
  );
}

export function getNamaWali(kelas: string): string {
  return getWaliKelasByKelas(kelas).nama;
}

export function applyCloudProfil(data: Partial<ProfilSekolah>) {
  if (!data || typeof data !== "object") return;
  currentProfil = {
    ...currentProfil,
    ...data,
    daftarWaliKelas:
      Array.isArray(data.daftarWaliKelas) && data.daftarWaliKelas.length > 0
        ? data.daftarWaliKelas
        : currentProfil.daftarWaliKelas || DEFAULT_WALI_KELAS,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentProfil));
      window.localStorage.setItem("smartsnbp.profil-sekolah.v1", JSON.stringify(currentProfil));
    } catch {}
  }
  notify();
}

export function saveProfilSekolah(next: Partial<ProfilSekolah>): ProfilSekolah {
  currentProfil = { ...currentProfil, ...next };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentProfil));
      window.localStorage.setItem("smartsnbp.profil-sekolah.v1", JSON.stringify(currentProfil));
      import("./firebase-sync")
        .then((m) => {
          if (m.pushCloudSyncImmediate) {
            void m.pushCloudSyncImmediate("profil_sekolah", currentProfil);
          } else {
            m.pushCloudSync("profil_sekolah", currentProfil);
          }
        })
        .catch(() => {});
    } catch (e) {
      console.warn("Gagal menyimpan profil sekolah ke localStorage:", e);
    }
  }
  notify();
  return currentProfil;
}

export async function saveProfilSekolahAsync(next: Partial<ProfilSekolah>): Promise<ProfilSekolah> {
  const res = saveProfilSekolah(next);
  if (typeof window !== "undefined") {
    const syncModule = await import("./firebase-sync").catch(() => null);
    if (syncModule?.pushCloudSyncImmediate) {
      await syncModule.pushCloudSyncImmediate("profil_sekolah", currentProfil);
    }
  }
  return res;
}

export function updateWaliKelas(kelas: string, nama: string, nip?: string): ProfilSekolah {
  const list = [...getDaftarWaliKelas()];
  const idx = list.findIndex((w) => w.kelas.toLowerCase() === (kelas || "").toLowerCase());
  if (idx >= 0) {
    list[idx] = { ...list[idx], nama, nip: nip ?? list[idx].nip };
  } else {
    list.push({ kelas, nama, nip: nip || "-" });
  }
  return saveProfilSekolah({ daftarWaliKelas: list });
}

export function tambahWaliKelas(item: WaliKelasItem): ProfilSekolah {
  const list = [...getDaftarWaliKelas()];
  const clean = item.kelas.trim();
  const idx = list.findIndex((w) => w.kelas.toLowerCase() === clean.toLowerCase());
  if (idx >= 0) {
    list[idx] = { ...item, kelas: clean };
  } else {
    list.push({ ...item, kelas: clean });
  }
  return saveProfilSekolah({ daftarWaliKelas: list });
}

export function hapusWaliKelas(kelas: string): ProfilSekolah {
  const list = getDaftarWaliKelas().filter((w) => w.kelas.toLowerCase() !== (kelas || "").trim().toLowerCase());
  return saveProfilSekolah({ daftarWaliKelas: list });
}

export function resetDaftarWaliKelas(): ProfilSekolah {
  return saveProfilSekolah({ daftarWaliKelas: [...DEFAULT_WALI_KELAS] });
}

export function resetProfilSekolah(): ProfilSekolah {
  currentProfil = { ...DEFAULT_PROFIL_SEKOLAH };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem("smartsnbp.profil-sekolah.v1");
      import("./firebase-sync")
        .then((m) => m.pushCloudSyncImmediate("profil_sekolah", currentProfil))
        .catch(() => {});
    } catch (e) {
      console.warn("Gagal mereset profil sekolah:", e);
    }
  }
  notify();
  return currentProfil;
}

/** Hook reaktif untuk komponen React agar otomatis me-render ulang saat profil diubah */
export function useProfilSekolah(): ProfilSekolah {
  const [profil, setProfil] = useState<ProfilSekolah>(() => getProfilSekolah());

  useEffect(() => {
    setProfil(getProfilSekolah());
    return subscribeProfil(() => {
      setProfil({ ...getProfilSekolah() });
    });
  }, []);

  return profil;
}
