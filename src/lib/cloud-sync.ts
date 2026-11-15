// Client-Side Cloud Sync Engine (Cloudflare D1 Real-Time Sync)
// SMART-SNBP-AI — SMA NU Kaplongan

import { loadCustomSiswa, refreshSiswaList } from "./data";
import { getProfilSekolah, notifyProfilSekolah, applyCloudProfil, type ProfilSekolah } from "./profil-sekolah";

export type SyncState = "idle" | "syncing" | "synced" | "offline" | "error";

export interface SyncInfo {
  state: SyncState;
  lastSyncedAt: Date | null;
  message?: string;
  source: "cloud" | "local";
}

let currentInfo: SyncInfo = {
  state: "idle",
  lastSyncedAt: null,
  source: "local",
};

const listeners = new Set<(info: SyncInfo) => void>();

function updateInfo(patch: Partial<SyncInfo>) {
  currentInfo = { ...currentInfo, ...patch };
  listeners.forEach((fn) => {
    try {
      fn(currentInfo);
    } catch (e) {
      console.warn("Error notifying sync listener:", e);
    }
  });
}

export function subscribeSyncStatus(fn: (info: SyncInfo) => void): () => void {
  listeners.add(fn);
  fn(currentInfo);
  return () => {
    listeners.delete(fn);
  };
}

export function getSyncStatus(): SyncInfo {
  return currentInfo;
}

let syncTimeout: number | undefined;

/**
 * Mengirim data langsung ke Cloud (tanpa debounce) saat tombol Simpan ditekan
 */
export async function pushCloudSyncImmediate(key: string, data: unknown): Promise<boolean> {
  if (typeof window === "undefined") return false;

  updateInfo({ state: "syncing", message: "Menyimpan ke Cloud..." });

  try {
    if (!navigator.onLine) {
      updateInfo({ state: "offline", message: "Tersimpan di perangkat (Offline)" });
      return false;
    }

    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, data }),
    });

    if (!res.ok) {
      throw new Error(`HTTP Error: ${res.status}`);
    }

    const json = (await res.json()) as { ok: boolean; syncedAt?: string; source?: string };
    if (json.ok) {
      updateInfo({
        state: "synced",
        lastSyncedAt: new Date(json.syncedAt || Date.now()),
        message: "Tersimpan permanen di Cloud (Semua Perangkat)",
        source: "cloud",
      });
      return true;
    }
  } catch (e) {
    console.warn("[Cloud Sync Immediate Warning]", e);
    updateInfo({
      state: navigator.onLine ? "error" : "offline",
      message: navigator.onLine ? "Tersimpan lokal" : "Offline (Tersimpan lokal)",
    });
  }
  return false;
}

/**
 * Mengirim data spesifik ke Cloudflare D1 di latar belakang (Debounced 500ms).
 */
export function pushCloudSync(key: string, data: unknown) {
  if (typeof window === "undefined") return;

  updateInfo({ state: "syncing", message: "Menyimpan ke Cloud..." });

  if (syncTimeout) {
    window.clearTimeout(syncTimeout);
  }

  syncTimeout = window.setTimeout(async () => {
    try {
      if (!navigator.onLine) {
        updateInfo({ state: "offline", message: "Tersimpan di perangkat (Offline)" });
        return;
      }

      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, data }),
      });

      if (!res.ok) {
        throw new Error(`HTTP Error: ${res.status}`);
      }

      const json = (await res.json()) as { ok: boolean; syncedAt?: string; source?: string };
      if (json.ok) {
        updateInfo({
          state: "synced",
          lastSyncedAt: new Date(json.syncedAt || Date.now()),
          message: json.source === "d1" ? "Tersimpan di Cloud (D1)" : "Tersimpan di Cloud",
          source: "cloud",
        });
      } else {
        updateInfo({ state: "synced", message: "Tersimpan lokal" });
      }
    } catch (e) {
      console.warn("[Cloud Sync Push Warning]", e);
      updateInfo({
        state: navigator.onLine ? "error" : "offline",
        message: navigator.onLine ? "Tersimpan lokal (Jaringan lambat)" : "Offline (Tersimpan lokal)",
      });
    }
  }, 500);
}

/**
 * Sinkronisasi penuh semua modul ke Cloud (Batch)
 */
export async function syncAllToCloud(): Promise<boolean> {
  if (typeof window === "undefined" || !navigator.onLine) return false;

  updateInfo({ state: "syncing", message: "Menyinkronkan seluruh data..." });

  try {
    const customSiswa = loadCustomSiswa();
    const deletedRaw = window.localStorage.getItem("smartsnbp.siswa.deleted.v1");
    const deletedSiswa = deletedRaw ? JSON.parse(deletedRaw) : [];
    const profil = getProfilSekolah();
    const nilaiRaw = window.localStorage.getItem("smart-snbp-nilai-override-v1");
    const nilaiOverride = nilaiRaw ? JSON.parse(nilaiRaw) : {};
    const pemetaanRaw = window.localStorage.getItem("smartsnbp.pemetaan.v1");
    const pemetaan = pemetaanRaw ? JSON.parse(pemetaanRaw) : null;
    const tkaRaw = window.localStorage.getItem("smartsnbp.tka.v1");
    const tka = tkaRaw ? JSON.parse(tkaRaw) : null;
    const tkaMapelRaw = window.localStorage.getItem("smartsnbp.tka.mapel.v1");
    const tkaMapel = tkaMapelRaw ? JSON.parse(tkaMapelRaw) : null;
    const tryoutRaw = window.localStorage.getItem("smart-snbp-tryout-v1");
    const tryout = tryoutRaw ? JSON.parse(tryoutRaw) : null;
    const studentPwRaw = window.localStorage.getItem("smart-snbp-student-passwords-v1");
    const studentPasswords = studentPwRaw ? JSON.parse(studentPwRaw) : null;

    const batch: Record<string, unknown> = {
      custom_siswa: customSiswa,
      deleted_siswa: deletedSiswa,
      profil_sekolah: profil,
      nilai_override: nilaiOverride,
      ...(pemetaan ? { pemetaan } : {}),
      ...(tka ? { tka } : {}),
      ...(tkaMapel ? { tka_mapel: tkaMapel } : {}),
      ...(tryout ? { tryout } : {}),
      ...(studentPasswords ? { student_passwords: studentPasswords } : {}),
    };

    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ batch }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.ok) {
        updateInfo({
          state: "synced",
          lastSyncedAt: new Date(),
          message: "Semua data tersinkron di Cloud",
          source: "cloud",
        });
        return true;
      }
    }
  } catch (err) {
    console.warn("Gagal sinkronisasi batch:", err);
  }

  updateInfo({ state: "synced", message: "Tersimpan lokal" });
  return false;
}

function applyIncomingStore(store: Record<string, unknown>): boolean {
  if (!store || typeof store !== "object") return false;
  let hasCloudData = false;

  // 1. Sinkronisasi Custom Siswa
  if (store.custom_siswa && typeof store.custom_siswa === "object") {
    window.localStorage.setItem("smartsnbp.siswa.custom.v1", JSON.stringify(store.custom_siswa));
    hasCloudData = true;
  }

  // 2. Sinkronisasi Siswa Terhapus
  if (Array.isArray(store.deleted_siswa)) {
    window.localStorage.setItem("smartsnbp.siswa.deleted.v1", JSON.stringify(store.deleted_siswa));
    hasCloudData = true;
  }

  // 3. Sinkronisasi Profil Sekolah & Identitas Lembaga
  if (store.profil_sekolah && typeof store.profil_sekolah === "object") {
    applyCloudProfil(store.profil_sekolah as Partial<ProfilSekolah>);
    notifyProfilSekolah();
    hasCloudData = true;
  }

  // 4. Sinkronisasi Nilai Override
  if (store.nilai_override && typeof store.nilai_override === "object") {
    window.localStorage.setItem("smart-snbp-nilai-override-v1", JSON.stringify(store.nilai_override));
    hasCloudData = true;
  }

  // 5. Sinkronisasi Pemetaan (Mapel & Peserta)
  if (store.pemetaan && typeof store.pemetaan === "object") {
    window.localStorage.setItem("smartsnbp.pemetaan.v1", JSON.stringify(store.pemetaan));
    import("./pemetaan").then((m) => m.applyCloudPemetaan(store.pemetaan as any)).catch(() => {});
    hasCloudData = true;
  }

  // 6. Sinkronisasi TKA
  if (store.tka && typeof store.tka === "object") {
    window.localStorage.setItem("smartsnbp.tka.v1", JSON.stringify(store.tka));
    hasCloudData = true;
  }
  if (store.tka_mapel && typeof store.tka_mapel === "object") {
    window.localStorage.setItem("smartsnbp.tka.mapel.v1", JSON.stringify(store.tka_mapel));
    hasCloudData = true;
  }

  // 7. Sinkronisasi Tryout
  if (store.tryout && typeof store.tryout === "object") {
    window.localStorage.setItem("smart-snbp-tryout-v1", JSON.stringify(store.tryout));
    hasCloudData = true;
  }

  // 8. Sinkronisasi Password Siswa
  if (store.student_passwords && typeof store.student_passwords === "object") {
    window.localStorage.setItem("smart-snbp-student-passwords-v1", JSON.stringify(store.student_passwords));
    hasCloudData = true;
  }

  return hasCloudData;
}

let isInitialized = false;

/**
 * Memulai sinkronisasi Cloud saat aplikasi pertama kali dimuat.
 * Mengambil data terbaru dari Cloudflare D1 dan menerapkan ke state lokal.
 */
export async function initCloudSync() {
  if (isInitialized || typeof window === "undefined") return;
  isInitialized = true;

  updateInfo({ state: "syncing", message: "Memeriksa data Cloud..." });

  try {
    if (!navigator.onLine) {
      updateInfo({ state: "offline", message: "Mode Offline (Data Lokal)" });
      return;
    }

    const res = await fetch("/api/sync", {
      headers: { "Cache-Control": "no-cache" },
    });

    if (!res.ok) {
      updateInfo({ state: "synced", message: "Siap (Penyimpanan Lokal)" });
      return;
    }

    const result = (await res.json()) as {
      ok: boolean;
      store?: Record<string, unknown>;
      source?: string;
    };

    if (result.ok && result.store) {
      const hasCloudData = applyIncomingStore(result.store);

      if (hasCloudData) {
        refreshSiswaList();
        updateInfo({
          state: "synced",
          lastSyncedAt: new Date(),
          message: "Sinkronisasi Real-Time Aktif",
          source: "cloud",
        });
      } else {
        // Jika database Cloud masih kosong, kirimkan dataset lokal saat ini sebagai baseline awal!
        await syncAllToCloud();
      }
    } else {
      updateInfo({ state: "synced", message: "Penyimpanan Lokal Aktif" });
    }
  } catch (e) {
    console.warn("Gagal inisialisasi cloud sync:", e);
    updateInfo({ state: "synced", message: "Penyimpanan Lokal Aktif" });
  }

  // Pasang listener online/offline
  window.addEventListener("online", () => {
    updateInfo({ state: "syncing", message: "Kembali online, menyinkronkan..." });
    initCloudSync();
  });

  window.addEventListener("offline", () => {
    updateInfo({ state: "offline", message: "Offline (Tersimpan di perangkat)" });
  });

  // Saat tab difokuskan kembali oleh guru, periksa apakah ada pembaruan dari guru lain / device lain
  window.addEventListener("focus", () => {
    if (navigator.onLine && currentInfo.state !== "syncing") {
      fetch("/api/sync")
        .then((r) => r.json())
        .then((res: { ok: boolean; store?: Record<string, unknown> }) => {
          if (res.ok && res.store) {
            const hasUpdate = applyIncomingStore(res.store);
            if (hasUpdate) {
              refreshSiswaList();
            }
          }
        })
        .catch(() => {});
    }
  });
}
