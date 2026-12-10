// Real-Time Cloud Firestore Sync Engine (Database Utama Multi-Device)
// SMART-SNBP-AI — SMA NU Kaplongan

import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import {
  getFirebaseClient,
  getFirebaseProjectInfo,
  isFirebaseConfigured,
  stripUndefined,
} from "./firebase";
import {
  ALUMNI,
  PTN_LIST,
  applyCloudMasterData,
  applyCloudSiswaDocs,
  applyLegacyCloudDeletedIds,
  getAllSiswaMaster,
  getCompactProdiPayload,
  isSiswaDeleted,
  loadMasterDataLocal,
  type AlumniItem,
  type CompactProdiPayload,
  type FirebaseSiswaDoc,
  type PTN,
  type Siswa,
} from "./data";
import {
  applyCloudProfil,
  getProfilSekolah,
  notifyProfilSekolah,
  type ProfilSekolah,
} from "./profil-sekolah";
import {
  applyCloudNilaiOverride,
  getNilaiOverride,
  loadNilaiRapor,
  type NilaiOverride,
} from "./import-nilai";
import { applyCloudPemetaan, getPemetaanSnapshot, loadPemetaan } from "./pemetaan";
import { applyCloudTKA, getTKASnapshot, loadTKA, type MapelTKA, type NilaiTKA } from "./tka";
import {
  applyCloudTryOut,
  getTryOutSnapshot,
  loadTO,
  type DataTryOut,
  type TryOut,
} from "./tryout";
import { applyCloudStudentPasswords, getCustomStudentPasswords } from "./auth";
import { applyCloudJadwalCustom, getCustomJadwal, type ItemJadwal } from "./jadwal";
import {
  applyCloudPilihanTarget,
  getPilihanTargetMap,
  type PilihanTargetSiswa,
} from "./adapter-v1";

export type SyncState = "idle" | "syncing" | "synced" | "offline" | "error" | "unconfigured";

export interface SyncInfo {
  state: SyncState;
  lastSyncedAt: Date | null;
  message?: string;
  source: "firebase" | "cloud" | "local";
  projectId?: string | null;
  realtimeActive?: boolean;
  docsSynced?: number;
}

let currentInfo: SyncInfo = {
  state: "idle",
  lastSyncedAt: null,
  source: "local",
  projectId: null,
  realtimeActive: false,
  docsSynced: 0,
};

const listeners = new Set<(info: SyncInfo) => void>();
const unsubscribers: Unsubscribe[] = [];
const debounceTimers = new Map<string, number>();

let isInitialized = false;
let networkListenersBound = false;
let lastProdiBundleSignature = "";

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

function stopRealtimeListeners() {
  while (unsubscribers.length > 0) {
    const unsub = unsubscribers.pop();
    try {
      unsub?.();
    } catch {
      // ignore
    }
  }
}

function markSynced(message = "Firebase Realtime Aktif", docsSynced?: number) {
  const info = getFirebaseProjectInfo();
  updateInfo({
    state: navigator.onLine ? "synced" : "offline",
    lastSyncedAt: new Date(),
    message: navigator.onLine ? message : "Mode Offline (Cache Firestore Aktif)",
    source: "firebase",
    projectId: info.projectId,
    realtimeActive: true,
    ...(docsSynced !== undefined ? { docsSynced } : {}),
  });
}

async function writeBatchInChunks(
  db: Firestore,
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
): Promise<void> {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const applyOp of ops.slice(i, i + CHUNK)) {
      applyOp(batch);
    }
    await batch.commit();
  }
}

/**
 * Mengirim daftar dokumen siswa ke koleksi `siswa/{id}` Firestore
 */
export async function pushSiswaDocs(siswaList: Siswa[]): Promise<boolean> {
  if (typeof window === "undefined" || !siswaList.length) return false;
  const { db } = getFirebaseClient();
  if (!db) return false;

  updateInfo({ state: "syncing", message: "Menyimpan data siswa ke Firebase..." });
  try {
    const now = new Date().toISOString();
    const ops = siswaList.map((s) => (batch: ReturnType<typeof writeBatch>) => {
      const payload: FirebaseSiswaDoc = stripUndefined({
        ...s,
        deleted: isSiswaDeleted(s.id),
        updatedAt: now,
      });
      batch.set(doc(db, "siswa", s.id), payload);
    });
    await writeBatchInChunks(db, ops);
    markSynced("Data siswa tersinkron ke Firebase");
    return true;
  } catch (e) {
    console.warn("[Firebase Push Siswa Error]", e);
    updateInfo({
      state: navigator.onLine ? "error" : "offline",
      message: navigator.onLine ? "Tersimpan lokal (Gagal sinkron)" : "Offline (Tersimpan lokal)",
    });
    return false;
  }
}

/**
 * Mengirim update nilai rapor (override + dokumen siswa terdampak) ke Firestore
 */
export async function pushNilaiSync(
  override: NilaiOverride,
  affectedSiswaIds?: string[],
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { db } = getFirebaseClient();
  if (!db) return false;

  updateInfo({ state: "syncing", message: "Menyimpan nilai ke Firebase..." });
  try {
    const now = new Date().toISOString();
    await setDoc(
      doc(db, "app_state", "nilai_override"),
      stripUndefined({ override, updatedAt: now }),
    );
    if (affectedSiswaIds && affectedSiswaIds.length > 0) {
      const idSet = new Set(affectedSiswaIds);
      const targets = getAllSiswaMaster().filter((s) => idSet.has(s.id));
      if (targets.length > 0) {
        await pushSiswaDocs(targets);
      }
    }
    markSynced("Nilai rapor tersinkron ke Firebase");
    return true;
  } catch (e) {
    console.warn("[Firebase Push Nilai Error]", e);
    updateInfo({
      state: navigator.onLine ? "error" : "offline",
      message: navigator.onLine ? "Gagal sinkron nilai" : "Offline (Cache lokal)",
    });
    return false;
  }
}

/**
 * Mengirim riwayat Try Out satu siswa ke koleksi `tryout/{siswaId}` Firestore
 */
export async function pushTryOutDoc(siswaId: string, items: TryOut[]): Promise<boolean> {
  if (typeof window === "undefined" || !siswaId) return false;
  const { db } = getFirebaseClient();
  if (!db) return false;

  updateInfo({ state: "syncing", message: "Menyimpan Try Out ke Firebase..." });
  try {
    await setDoc(
      doc(db, "tryout", siswaId),
      stripUndefined({
        siswaId,
        items,
        updatedAt: new Date().toISOString(),
      }),
    );
    markSynced("Try Out tersinkron ke Firebase");
    return true;
  } catch (e) {
    console.warn("[Firebase Push TryOut Error]", e);
    updateInfo({
      state: navigator.onLine ? "error" : "offline",
      message: navigator.onLine ? "Gagal sinkron Try Out" : "Offline (Cache lokal)",
    });
    return false;
  }
}

async function writeKeyToFirestore(db: Firestore, key: string, data: unknown): Promise<void> {
  const now = new Date().toISOString();
  switch (key) {
    case "profil_sekolah":
      await setDoc(
        doc(db, "config", "profil_sekolah"),
        stripUndefined({ ...(data as Record<string, unknown>), updatedAt: now }),
      );
      return;
    case "nilai_override":
      await setDoc(
        doc(db, "app_state", "nilai_override"),
        stripUndefined({ override: data ?? {}, updatedAt: now }),
      );
      return;
    case "tka":
      await setDoc(
        doc(db, "app_state", "tka"),
        stripUndefined({ ...(data as Record<string, unknown>), updatedAt: now }),
      );
      return;
    case "pemetaan":
      await setDoc(
        doc(db, "app_state", "pemetaan"),
        stripUndefined({ ...(data as Record<string, unknown>), updatedAt: now }),
      );
      return;
    case "student_passwords":
      await setDoc(
        doc(db, "app_state", "student_passwords"),
        stripUndefined({ passwords: data ?? {}, updatedAt: now }),
      );
      return;
    case "pilihan_target":
      await setDoc(
        doc(db, "app_state", "pilihan_target"),
        stripUndefined({ targets: data ?? {}, updatedAt: now }),
      );
      return;
    case "jadwal_custom": {
      const payload = data as { items?: ItemJadwal[] } | ItemJadwal[] | undefined;
      const items = Array.isArray(payload) ? payload : payload?.items ?? [];
      await setDoc(
        doc(db, "app_state", "jadwal_custom"),
        stripUndefined({ items, updatedAt: now }),
      );
      return;
    }
    case "tryout": {
      const map = (data ?? {}) as DataTryOut;
      const ops = Object.entries(map).map(
        ([siswaId, items]) =>
          (batch: ReturnType<typeof writeBatch>) => {
            batch.set(
              doc(db, "tryout", siswaId),
              stripUndefined({ siswaId, items, updatedAt: now }),
            );
          },
      );
      if (ops.length > 0) await writeBatchInChunks(db, ops);
      return;
    }
    case "deleted_siswa":
    case "custom_siswa":
      await pushSiswaDocs(getAllSiswaMaster());
      return;
    case "alumni":
      await setDoc(
        doc(db, "master_data", "alumni_bundle"),
        stripUndefined({ items: data ?? [], updatedAt: now }),
      );
      return;
    case "ptn":
      await setDoc(
        doc(db, "master_data", "ptn_bundle"),
        stripUndefined({ items: data ?? [], updatedAt: now }),
      );
      return;
    case "prodi":
      await setDoc(
        doc(db, "master_data", "prodi_bundle"),
        stripUndefined({
          compactJson: typeof data === "string" ? data : JSON.stringify(data),
          updatedAt: now,
        }),
      );
      return;
    default:
      await setDoc(doc(db, "app_state", key), stripUndefined({ data, updatedAt: now }));
  }
}

/**
 * Mengirim data langsung ke Firebase Firestore (tanpa debounce)
 */
export async function pushCloudSyncImmediate(key: string, data: unknown): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { db } = getFirebaseClient();
  if (!db) {
    updateInfo({
      state: isFirebaseConfigured() ? "offline" : "unconfigured",
      message: isFirebaseConfigured()
        ? "Offline (Tersimpan lokal)"
        : "Mode Lokal (Firebase belum dikonfigurasi)",
    });
    return false;
  }

  updateInfo({ state: "syncing", message: "Menyimpan ke Firebase..." });
  try {
    await writeKeyToFirestore(db, key, data);
    markSynced("Tersimpan permanen di Firebase (Semua Perangkat)");
    return true;
  } catch (e) {
    console.warn("[Firebase Sync Immediate Warning]", e);
    updateInfo({
      state: navigator.onLine ? "error" : "offline",
      message: navigator.onLine ? "Tersimpan lokal (Error jaringan)" : "Offline (Tersimpan lokal)",
    });
    return false;
  }
}

/**
 * Mengirim data spesifik ke Firebase Firestore di latar belakang (Debounced 400ms per key).
 */
export function pushCloudSync(key: string, data: unknown) {
  if (typeof window === "undefined") return;
  const { db } = getFirebaseClient();
  if (!db) return;

  updateInfo({ state: "syncing", message: "Menyinkronkan ke Firebase..." });

  const existingTimer = debounceTimers.get(key);
  if (existingTimer) {
    window.clearTimeout(existingTimer);
  }

  const timer = window.setTimeout(async () => {
    debounceTimers.delete(key);
    try {
      const client = getFirebaseClient();
      if (!client.db) return;
      await writeKeyToFirestore(client.db, key, data);
      markSynced("Tersinkron ke Firebase");
    } catch (e) {
      console.warn("[Firebase Sync Push Warning]", e);
      updateInfo({
        state: navigator.onLine ? "error" : "offline",
        message: navigator.onLine ? "Tersimpan lokal (Jaringan lambat)" : "Offline (Cache lokal)",
      });
    }
  }, 400);

  debounceTimers.set(key, timer);
}

/**
 * Melakukan migrasi / seeding penuh seluruh dataset aplikasi ke Firebase Firestore.
 */
export async function seedAllToFirebase(options?: {
  includeMaster?: boolean;
}): Promise<{ ok: boolean; docsWritten: number; error?: string }> {
  if (typeof window === "undefined") {
    return { ok: false, docsWritten: 0, error: "Hanya tersedia di browser" };
  }
  const { db } = getFirebaseClient();
  if (!db) {
    return { ok: false, docsWritten: 0, error: "Konfigurasi Firebase belum diisi." };
  }

  const includeMaster = options?.includeMaster ?? true;
  updateInfo({ state: "syncing", message: "Mengunggah seluruh database ke Firebase..." });

  try {
    loadNilaiRapor();
    loadTKA();
    loadTO();
    loadPemetaan();

    const now = new Date().toISOString();
    const profil = getProfilSekolah();
    const allSiswa = getAllSiswaMaster();
    const nilaiOverride = getNilaiOverride();
    const tka = getTKASnapshot();
    const tryout = getTryOutSnapshot();
    const pemetaan = getPemetaanSnapshot();
    const studentPasswords = getCustomStudentPasswords();

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    ops.push((b) =>
      b.set(doc(db, "config", "profil_sekolah"), stripUndefined({ ...profil, updatedAt: now })),
    );

    for (const s of allSiswa) {
      const payload: FirebaseSiswaDoc = stripUndefined({
        ...s,
        deleted: isSiswaDeleted(s.id),
        updatedAt: now,
      });
      ops.push((b) => b.set(doc(db, "siswa", s.id), payload));
    }

    ops.push((b) =>
      b.set(
        doc(db, "app_state", "nilai_override"),
        stripUndefined({ override: nilaiOverride, updatedAt: now }),
      ),
    );
    ops.push((b) => b.set(doc(db, "app_state", "tka"), stripUndefined({ ...tka, updatedAt: now })));
    ops.push((b) =>
      b.set(doc(db, "app_state", "pemetaan"), stripUndefined({ ...pemetaan, updatedAt: now })),
    );
    ops.push((b) =>
      b.set(
        doc(db, "app_state", "student_passwords"),
        stripUndefined({ passwords: studentPasswords, updatedAt: now }),
      ),
    );
    ops.push((b) =>
      b.set(
        doc(db, "app_state", "pilihan_target"),
        stripUndefined({ targets: getPilihanTargetMap(), updatedAt: now }),
      ),
    );
    ops.push((b) =>
      b.set(
        doc(db, "app_state", "jadwal_custom"),
        stripUndefined({ items: getCustomJadwal(), updatedAt: now }),
      ),
    );

    for (const [siswaId, items] of Object.entries(tryout)) {
      ops.push((b) =>
        b.set(doc(db, "tryout", siswaId), stripUndefined({ siswaId, items, updatedAt: now })),
      );
    }

    if (includeMaster) {
      ops.push((b) =>
        b.set(
          doc(db, "master_data", "alumni_bundle"),
          stripUndefined({ items: ALUMNI, updatedAt: now }),
        ),
      );
      ops.push((b) =>
        b.set(
          doc(db, "master_data", "ptn_bundle"),
          stripUndefined({ items: PTN_LIST, updatedAt: now }),
        ),
      );
      ops.push((b) =>
        b.set(
          doc(db, "master_data", "prodi_bundle"),
          stripUndefined({
            compactJson: JSON.stringify(getCompactProdiPayload()),
            totalProdi: getCompactProdiPayload().p.length,
            updatedAt: now,
          }),
        ),
      );
    }

    ops.push((b) =>
      b.set(
        doc(db, "app_state", "meta"),
        stripUndefined({
          schemaVersion: 1,
          app: "SMART-SNBP-AI",
          school: profil.nama,
          totalSiswa: allSiswa.length,
          seededAt: now,
          updatedAt: now,
        }),
      ),
    );

    await writeBatchInChunks(db, ops);
    markSynced("Seluruh database aktif di Firebase", ops.length);
    return { ok: true, docsWritten: ops.length };
  } catch (e) {
    const errMsg = (e as Error).message || "Gagal mengunggah database ke Firebase.";
    console.error("[Firebase Seed Error]", e);
    updateInfo({ state: "error", message: errMsg });
    return { ok: false, docsWritten: 0, error: errMsg };
  }
}

export async function syncAllToCloud(): Promise<boolean> {
  const res = await seedAllToFirebase({ includeMaster: true });
  return res.ok;
}

export async function testFirebaseConnection(): Promise<{
  ok: boolean;
  projectId: string | null;
  docsFound: number;
  message: string;
}> {
  const info = getFirebaseProjectInfo();
  const { db } = getFirebaseClient();
  if (!db) {
    return {
      ok: false,
      projectId: null,
      docsFound: 0,
      message: "Konfigurasi Firebase belum diisi (.env atau pengaturan UI).",
    };
  }
  try {
    const [metaSnap, siswaSnap] = await Promise.all([
      getDoc(doc(db, "app_state", "meta")),
      getDocs(collection(db, "siswa")),
    ]);
    return {
      ok: true,
      projectId: info.projectId,
      docsFound: siswaSnap.size,
      message: metaSnap.exists()
        ? `Terhubung ke project ${info.projectId} (${siswaSnap.size} dokumen siswa aktif di Firestore).`
        : `Terhubung ke project ${info.projectId}, database masih kosong dan siap di-seed.`,
    };
  } catch (e) {
    return {
      ok: false,
      projectId: info.projectId,
      docsFound: 0,
      message: (e as Error).message || "Gagal menghubungi Firestore.",
    };
  }
}

function attachRealtimeListeners(db: Firestore) {
  stopRealtimeListeners();

  // 1. Profil Sekolah & Lembaga
  unsubscribers.push(
    onSnapshot(
      doc(db, "config", "profil_sekolah"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<ProfilSekolah>;
          applyCloudProfil(data);
          notifyProfilSekolah();
          markSynced();
        }
      },
      (err) => {
        console.warn("[Firestore Listener profil_sekolah]", err);
      },
    ),
  );

  // 2. Koleksi Siswa (Identitas, Nilai Rapor, Catatan BK/Wali, Prestasi, SP, Status Hapus)
  unsubscribers.push(
    onSnapshot(
      collection(db, "siswa"),
      (snap) => {
        if (!snap.empty) {
          const docs = snap.docs.map((d) => d.data() as FirebaseSiswaDoc);
          applyCloudSiswaDocs(docs);
          markSynced("Firebase Realtime Aktif", snap.size);
        }
      },
      (err) => {
        console.warn("[Firestore Listener siswa]", err);
      },
    ),
  );

  // 3. Nilai Override Hasil Upload
  unsubscribers.push(
    onSnapshot(
      doc(db, "app_state", "nilai_override"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { override?: NilaiOverride };
          applyCloudNilaiOverride(d.override ?? {});
          markSynced();
        }
      },
      (err) => {
        console.warn("[Firestore Listener nilai_override]", err);
      },
    ),
  );

  // 4. Nilai & Mapel TKA
  unsubscribers.push(
    onSnapshot(
      doc(db, "app_state", "tka"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { mapel?: Partial<MapelTKA>; nilai?: NilaiTKA };
          applyCloudTKA(d);
          markSynced();
        }
      },
      (err) => {
        console.warn("[Firestore Listener tka]", err);
      },
    ),
  );

  // 5. Try Out UTBK per Siswa
  unsubscribers.push(
    onSnapshot(
      collection(db, "tryout"),
      (snap) => {
        const map: DataTryOut = {};
        snap.docs.forEach((d) => {
          const payload = d.data() as { siswaId?: string; items?: TryOut[] };
          const id = payload.siswaId || d.id;
          if (Array.isArray(payload.items) && payload.items.length > 0) {
            map[id] = payload.items;
          }
        });
        applyCloudTryOut(map);
        markSynced();
      },
      (err) => {
        console.warn("[Firestore Listener tryout]", err);
      },
    ),
  );

  // 6. Pemetaan Mapel & Peserta SNBP/SPAN
  unsubscribers.push(
    onSnapshot(
      doc(db, "app_state", "pemetaan"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Parameters<typeof applyCloudPemetaan>[0];
          applyCloudPemetaan(d);
          markSynced();
        }
      },
      (err) => {
        console.warn("[Firestore Listener pemetaan]", err);
      },
    ),
  );

  // 7. Password Kustom Siswa
  unsubscribers.push(
    onSnapshot(
      doc(db, "app_state", "student_passwords"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { passwords?: Record<string, string> };
          applyCloudStudentPasswords(d.passwords ?? {});
          markSynced();
        }
      },
      (err) => {
        console.warn("[Firestore Listener student_passwords]", err);
      },
    ),
  );

  // 8. Jadwal Pembukaan PTN & PTS Kustom
  unsubscribers.push(
    onSnapshot(
      doc(db, "app_state", "jadwal_custom"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { items?: ItemJadwal[]; data?: { items?: ItemJadwal[] } };
          applyCloudJadwalCustom(d.items ?? d.data?.items ?? []);
          markSynced();
        }
      },
      (err) => {
        console.warn("[Firestore Listener jadwal_custom]", err);
      },
    ),
  );

  // 8b. Target Pilihan PTN & Prodi Siswa
  unsubscribers.push(
    onSnapshot(
      doc(db, "app_state", "pilihan_target"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { targets?: Record<string, PilihanTargetSiswa> };
          if (d.targets) {
            applyCloudPilihanTarget(d.targets);
            markSynced();
          }
        }
      },
      (err) => {
        console.warn("[Firestore Listener pilihan_target]", err);
      },
    ),
  );

  // 9. Master Alumni SMA NU Kaplongan
  unsubscribers.push(
    onSnapshot(
      doc(db, "master_data", "alumni_bundle"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { items?: AlumniItem[] };
          if (Array.isArray(d.items) && d.items.length > 0) {
            applyCloudMasterData({ alumni: d.items });
            markSynced();
          }
        }
      },
      (err) => {
        console.warn("[Firestore Listener alumni_bundle]", err);
      },
    ),
  );

  // 9. Master PTN
  unsubscribers.push(
    onSnapshot(
      doc(db, "master_data", "ptn_bundle"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { items?: PTN[] };
          if (Array.isArray(d.items) && d.items.length > 0) {
            applyCloudMasterData({ ptn: d.items });
          }
        }
      },
      (err) => {
        console.warn("[Firestore Listener ptn_bundle]", err);
      },
    ),
  );

  // 10. Master Prodi SNPMB (compact JSON)
  unsubscribers.push(
    onSnapshot(
      doc(db, "master_data", "prodi_bundle"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { compactJson?: string; updatedAt?: string };
          if (d.compactJson && d.updatedAt !== lastProdiBundleSignature) {
            lastProdiBundleSignature = d.updatedAt || String(d.compactJson.length);
            try {
              const parsed = JSON.parse(d.compactJson) as CompactProdiPayload;
              applyCloudMasterData({ prodiCompact: parsed });
            } catch {
              // ignore malformed prodi payload
            }
          }
        }
      },
      (err) => {
        console.warn("[Firestore Listener prodi_bundle]", err);
      },
    ),
  );
}

/**
 * Mengambil peta kata sandi siswa terbaru langsung dari Firestore (dipakai saat login).
 */
export async function syncStudentPasswordsFromCloud(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { db } = getFirebaseClient();
  if (!db) return false;
  try {
    const snap = await getDoc(doc(db, "app_state", "student_passwords"));
    if (snap.exists()) {
      const d = snap.data() as { passwords?: Record<string, string> };
      applyCloudStudentPasswords(d.passwords ?? {});
    }
    return true;
  } catch (e) {
    console.warn("[syncStudentPasswordsFromCloud]", e);
    return false;
  }
}

/**
 * Menyimpan 1 kata sandi siswa secara atomik (merge) ke Firestore agar tidak menimpa perubahan siswa lain.
 */
export async function pushSingleStudentPassword(nis: string, newPass: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { db } = getFirebaseClient();
  if (!db) return false;
  try {
    const cleanNis = nis.trim().toLowerCase();
    await setDoc(
      doc(db, "app_state", "student_passwords"),
      stripUndefined({
        passwords: { [cleanNis]: newPass },
        updatedAt: new Date().toISOString(),
      }),
      { merge: true },
    );
    markSynced("Kata sandi tersimpan ke Firebase");
    return true;
  } catch (e) {
    console.warn("[pushSingleStudentPassword]", e);
    return false;
  }
}

/**
 * Memulai sinkronisasi Real-Time Firebase Firestore saat aplikasi dimuat.
 */
export async function initFirebaseSync(forceReinit = false): Promise<void> {
  if (typeof window === "undefined") return;
  loadMasterDataLocal();
  if (isInitialized && !forceReinit) return;
  isInitialized = true;

  if (!networkListenersBound) {
    networkListenersBound = true;
    window.addEventListener("online", () => {
      if (isFirebaseConfigured()) {
        updateInfo({
          state: "synced",
          message: "Online · Firebase Realtime Aktif",
          lastSyncedAt: new Date(),
        });
      }
    });
    window.addEventListener("offline", () => {
      updateInfo({
        state: "offline",
        message: "Offline (Mode Cache Lokal Firestore)",
      });
    });
  }

  const { db } = getFirebaseClient();
  const projectInfo = getFirebaseProjectInfo();

  if (!db) {
    stopRealtimeListeners();
    updateInfo({
      state: "unconfigured",
      source: "local",
      projectId: null,
      realtimeActive: false,
      message: "Mode Lokal (Config Firebase belum diisi)",
    });
    return;
  }

  updateInfo({
    state: "syncing",
    source: "firebase",
    projectId: projectInfo.projectId,
    message: "Menghubungkan ke Firebase Firestore...",
  });

  try {
    // Pasang listener realtime terlebih dahulu agar cache offline langsung aktif
    attachRealtimeListeners(db);

    // Cek apakah database Firebase masih kosong; jika ya, seed otomatis seluruh database awal
    if (navigator.onLine) {
      const metaSnap = await getDoc(doc(db, "app_state", "meta"));
      if (!metaSnap.exists()) {
        const existingSiswa = await getDocs(collection(db, "siswa"));
        if (existingSiswa.empty) {
          await seedAllToFirebase({ includeMaster: true });
        } else {
          await setDoc(
            doc(db, "app_state", "meta"),
            stripUndefined({
              schemaVersion: 1,
              app: "SMART-SNBP-AI",
              school: getProfilSekolah().nama,
              totalSiswa: existingSiswa.size,
              updatedAt: new Date().toISOString(),
            }),
          );
        }
      } else {
        // Pastikan master_data (ptn/prodi/alumni) juga sudah ter-seed jika sebelumnya belum ada
        const ptnBundleSnap = await getDoc(doc(db, "master_data", "ptn_bundle"));
        if (!ptnBundleSnap.exists()) {
          const now = new Date().toISOString();
          await Promise.all([
            setDoc(
              doc(db, "master_data", "alumni_bundle"),
              stripUndefined({ items: ALUMNI, updatedAt: now }),
            ),
            setDoc(
              doc(db, "master_data", "ptn_bundle"),
              stripUndefined({ items: PTN_LIST, updatedAt: now }),
            ),
            setDoc(
              doc(db, "master_data", "prodi_bundle"),
              stripUndefined({
                compactJson: JSON.stringify(getCompactProdiPayload()),
                totalProdi: getCompactProdiPayload().p.length,
                updatedAt: now,
              }),
            ),
          ]);
        }
      }
    }

    markSynced("Firebase Realtime Aktif");
  } catch (e) {
    console.warn("Gagal inisialisasi Firebase Firestore:", e);
    updateInfo({
      state: navigator.onLine ? "error" : "offline",
      source: "firebase",
      projectId: projectInfo.projectId,
      message: navigator.onLine
        ? "Koneksi Firebase terganggu (Cache Lokal Aktif)"
        : "Offline (Cache Lokal Aktif)",
    });
  }
}

export async function reinitFirebaseSync(): Promise<void> {
  isInitialized = false;
  await initFirebaseSync(true);
}

/**
 * Menerapkan data hasil restore JSON (dari backup Google Drive / Colab) ke state lokal & Firebase.
 */
export async function restoreSnapshotToFirebase(payload: {
  profil_sekolah?: Partial<ProfilSekolah>;
  siswa?: FirebaseSiswaDoc[];
  deleted_siswa?: string[];
  nilai_override?: NilaiOverride;
  tka?: { mapel?: Partial<MapelTKA>; nilai?: NilaiTKA };
  tryout?: DataTryOut;
  pemetaan?: Parameters<typeof applyCloudPemetaan>[0];
  student_passwords?: Record<string, string>;
  pilihan_target?: Record<string, PilihanTargetSiswa>;
  jadwal_custom?: ItemJadwal[];
  alumni?: AlumniItem[];
  ptn?: PTN[];
  prodi_compact?: CompactProdiPayload;
}): Promise<{ ok: boolean; docsWritten: number; error?: string }> {
  if (payload.profil_sekolah) {
    applyCloudProfil(payload.profil_sekolah);
    notifyProfilSekolah();
  }
  if (Array.isArray(payload.siswa) && payload.siswa.length > 0) {
    const deletedSet = new Set(payload.deleted_siswa ?? []);
    const normalizedDocs: FirebaseSiswaDoc[] = payload.siswa.map((s) => ({
      ...s,
      deleted: Boolean(s.deleted || deletedSet.has(s.id)),
    }));
    applyCloudSiswaDocs(normalizedDocs);
  } else if (Array.isArray(payload.deleted_siswa)) {
    applyLegacyCloudDeletedIds(payload.deleted_siswa);
  }
  if (payload.nilai_override) {
    applyCloudNilaiOverride(payload.nilai_override);
  }
  if (payload.tka) {
    applyCloudTKA(payload.tka);
  }
  if (payload.tryout) {
    applyCloudTryOut(payload.tryout);
  }
  if (payload.pemetaan) {
    applyCloudPemetaan(payload.pemetaan);
  }
  if (payload.student_passwords) {
    applyCloudStudentPasswords(payload.student_passwords);
  }
  if (payload.pilihan_target) {
    applyCloudPilihanTarget(payload.pilihan_target);
  }
  if (payload.jadwal_custom) {
    applyCloudJadwalCustom(payload.jadwal_custom);
  }
  if (payload.alumni || payload.ptn || payload.prodi_compact) {
    applyCloudMasterData({
      alumni: payload.alumni,
      ptn: payload.ptn,
      prodiCompact: payload.prodi_compact,
    });
  }

  return seedAllToFirebase({ includeMaster: true });
}

// Ekspor kompatibilitas alias
export const initCloudSync = initFirebaseSync;
