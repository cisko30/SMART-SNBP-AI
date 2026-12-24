// Real-Time Cloud Firestore Sync Engine (Database Utama Multi-Device)
// SMART-SNBP-AI — SMA NU Kaplongan

import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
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
  wakeFirebaseNetwork,
} from "./firebase";
import {
  isCollectionBlocked,
  isPermissionDeniedError,
  markCollectionBlocked,
} from "./firestore-resilient";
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
  message: "Menunggu inisialisasi Firebase...",
  source: "local",
  projectId: null,
  realtimeActive: false,
  docsSynced: 0,
};

const listeners = new Set<(info: SyncInfo) => void>();
const unsubscribers: Unsubscribe[] = [];
const debounceTimers = new Map<string, number>();
const pendingPayloads = new Map<string, unknown>();

let isInitialized = false;
let initInFlightPromise: Promise<void> | null = null;
let networkListenersBound = false;
let lastProdiBundleSignature = "";
let reconnectTimer: number | null = null;
let reconnectAttempts = 0;
let lastErrorExhaustedAt = 0;
let lastHeartbeatAt = 0;
let reconnectInFlight = false;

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

function clearReconnectTimer() {
  if (reconnectTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function markSynced(message = "Firebase Realtime Aktif", docsSynced?: number) {
  const info = getFirebaseProjectInfo();
  reconnectAttempts = 0;
  lastErrorExhaustedAt = 0;
  clearReconnectTimer();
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

function scheduleReconnect(reason?: string) {
  if (typeof window === "undefined" || !navigator.onLine || !isFirebaseConfigured()) return;
  if (reconnectTimer !== null || reconnectAttempts >= 5) return;
  const delayMs = Math.min(30_000, 3_000 * 2 ** reconnectAttempts);
  reconnectAttempts += 1;
  if (reason) {
    updateInfo({
      state: "syncing",
      message: `Menghubungkan ulang Firebase (${reconnectAttempts}/5)...`,
    });
  }
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    void ensureFirebaseActive(true);
  }, delayMs);
}

/**
 * Menjaga UI status sync tetap berada pada mode 'syncing' (rekonek otomatis)
 * selama percobaan ulang masih berjalan, dan hanya masuk ke 'error' jika seluruh
 * kuota retry habis atau terjadi kesalahan izin yang tidak bisa dipulihkan jaringan.
 */
function handleSyncFailure(err: unknown, context: string, fallbackErrorMessage: string) {
  console.warn(`[Firebase Sync ${context}]`, err);
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    updateInfo({
      state: "offline",
      message: "Offline (Cache Firestore Aktif)",
    });
    return;
  }
  if (isPermissionDeniedError(err)) {
    updateInfo({
      state: "error",
      message: "Izin Firebase terbatas (Tersimpan lokal)",
    });
    return;
  }
  if (
    reconnectTimer === null &&
    reconnectAttempts >= 5 &&
    lastErrorExhaustedAt > 0 &&
    Date.now() - lastErrorExhaustedAt > 120_000
  ) {
    reconnectAttempts = 0;
    lastErrorExhaustedAt = 0;
  }
  if (reconnectTimer !== null) {
    updateInfo({
      state: "syncing",
      message: `Menghubungkan ulang Firebase (${Math.max(1, reconnectAttempts)}/5)...`,
    });
    return;
  }
  if (reconnectAttempts < 5 && isFirebaseConfigured()) {
    scheduleReconnect(context);
    return;
  }
  if (lastErrorExhaustedAt === 0) {
    lastErrorExhaustedAt = Date.now();
  }
  updateInfo({
    state: "error",
    message: fallbackErrorMessage,
  });
}

function handleListenerError(label: string, err: unknown) {
  console.warn(`[Firestore Listener ${label}]`, err);
  if (isPermissionDeniedError(err)) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    updateInfo({ state: "offline", message: "Offline (Cache Firestore Aktif)" });
    return;
  }
  scheduleReconnect(label);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error("Firestore request timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

export async function flushPendingSyncs(): Promise<void> {
  if (typeof window === "undefined" || pendingPayloads.size === 0) return;
  const { db } = getFirebaseClient();
  if (!db) return;
  for (const [key, tId] of debounceTimers.entries()) {
    window.clearTimeout(tId);
    debounceTimers.delete(key);
  }
  const entries = [...pendingPayloads.entries()];
  pendingPayloads.clear();
  await Promise.all(
    entries.map(async ([key, payload]) => {
      try {
        await withTimeout(writeKeyToFirestore(db, key, payload), 15_000);
      } catch (err) {
        console.warn(`[Firebase Flush Pending ${key}]`, err);
        if (!pendingPayloads.has(key)) {
          pendingPayloads.set(key, payload);
        }
      }
    }),
  );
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
    await withTimeout(batch.commit(), 20_000);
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
    handleSyncFailure(e, "siswa", "Tersimpan lokal (Gagal sinkron)");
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
    handleSyncFailure(e, "nilai", "Gagal sinkron nilai");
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
    handleSyncFailure(e, "tryout", "Gagal sinkron Try Out");
    return false;
  }
}

async function writeAppStateWithMirror(
  db: Firestore,
  docId: string,
  payload: Record<string, unknown>,
  merge = false,
): Promise<void> {
  const trackKey = `app_state:${docId}`;
  const cleanPayload = stripUndefined(payload);
  if (!isCollectionBlocked(trackKey)) {
    try {
      await setDoc(doc(db, "app_state", docId), cleanPayload, merge ? { merge: true } : {});
      return;
    } catch (err) {
      if (!isPermissionDeniedError(err)) throw err;
      markCollectionBlocked(trackKey);
    }
  }
  await setDoc(
    doc(db, "master_data", `v1_mirror_${docId}`),
    cleanPayload,
    merge ? { merge: true } : {},
  );
}

async function writeKeyToFirestore(db: Firestore, key: string, data: unknown): Promise<void> {
  const now = new Date().toISOString();
  if (key.startsWith("pilihan_target:")) {
    const siswaId = key.slice("pilihan_target:".length);
    if (siswaId) {
      await writeAppStateWithMirror(
        db,
        "pilihan_target",
        { targets: { [siswaId]: data }, updatedAt: now },
        true,
      );
    }
    return;
  }
  if (key.startsWith("tka_siswa:")) {
    const siswaId = key.slice("tka_siswa:".length);
    if (siswaId) {
      const row = (data ?? {}) as Record<string, number>;
      const val = Object.keys(row).length > 0 ? stripUndefined(row) : deleteField();
      await setDoc(
        doc(db, "app_state", "tka"),
        { nilai: { [siswaId]: val }, updatedAt: now },
        { merge: true },
      );
    }
    return;
  }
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
        { merge: true },
      );
      return;
    case "tka_mapel":
      await setDoc(
        doc(db, "app_state", "tka"),
        stripUndefined({ mapel: data ?? {}, updatedAt: now }),
        { merge: true },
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
      await writeAppStateWithMirror(
        db,
        "pilihan_target",
        { targets: data ?? {}, updatedAt: now },
        true,
      );
      return;
    case "jadwal_custom": {
      const payload = data as { items?: ItemJadwal[] } | ItemJadwal[] | undefined;
      const items = Array.isArray(payload) ? payload : payload?.items ?? [];
      await writeAppStateWithMirror(db, "jadwal_custom", { items, updatedAt: now });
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
      await writeAppStateWithMirror(db, key, { data, updatedAt: now });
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

  if (!navigator.onLine) {
    pendingPayloads.set(key, data);
    updateInfo({
      state: "offline",
      message: "Offline (Tersimpan lokal, otomatis tersinkron saat online)",
    });
    return false;
  }

  updateInfo({ state: "syncing", message: "Menyimpan ke Firebase..." });
  try {
    await wakeFirebaseNetwork();
    await withTimeout(writeKeyToFirestore(db, key, data), 15_000);
    markSynced("Tersimpan permanen di Firebase (Semua Perangkat)");
    return true;
  } catch (e) {
    if (!pendingPayloads.has(key)) {
      pendingPayloads.set(key, data);
    }
    handleSyncFailure(e, "immediate", "Tersimpan lokal (Error jaringan)");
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

  pendingPayloads.set(key, data);
  if (!navigator.onLine) {
    updateInfo({
      state: "offline",
      message: "Offline (Tersimpan lokal, otomatis tersinkron saat online)",
    });
    return;
  }

  updateInfo({ state: "syncing", message: "Menyinkronkan ke Firebase..." });

  const existingTimer = debounceTimers.get(key);
  if (existingTimer) {
    window.clearTimeout(existingTimer);
  }

  const timer = window.setTimeout(async () => {
    debounceTimers.delete(key);
    const latestPayload = pendingPayloads.get(key);
    pendingPayloads.delete(key);
    try {
      const client = getFirebaseClient();
      if (!client.db) return;
      await wakeFirebaseNetwork();
      await withTimeout(writeKeyToFirestore(client.db, key, latestPayload), 15_000);
      markSynced("Tersinkron ke Firebase");
    } catch (e) {
      if (!pendingPayloads.has(key) && latestPayload !== undefined) {
        pendingPayloads.set(key, latestPayload);
      }
      handleSyncFailure(e, "push", "Tersimpan lokal (Koneksi terganggu)");
    }
  }, 350);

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
    const mirrorResults = await Promise.allSettled([
      withTimeout(
        writeAppStateWithMirror(db, "pilihan_target", {
          targets: getPilihanTargetMap(),
          updatedAt: now,
        }),
        15_000,
      ),
      withTimeout(
        writeAppStateWithMirror(db, "jadwal_custom", {
          items: getCustomJadwal(),
          updatedAt: now,
        }),
        15_000,
      ),
    ]);
    let mirrorSucceeded = 0;
    for (const res of mirrorResults) {
      if (res.status === "fulfilled") {
        mirrorSucceeded += 1;
      } else {
        console.warn("[Firebase Seed Mirror Warning]", res.reason);
      }
    }
    const totalWritten = ops.length + mirrorSucceeded;
    markSynced("Seluruh database aktif di Firebase", totalWritten);
    return { ok: true, docsWritten: totalWritten };
  } catch (e) {
    const errMsg = (e as Error).message || "Gagal mengunggah database ke Firebase.";
    console.error("[Firebase Seed Error]", e);
    handleSyncFailure(e, "seed", errMsg);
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
          if (!snap.metadata.fromCache) markSynced();
        }
      },
      (err) => handleListenerError("profil_sekolah", err),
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
        }
        if (!snap.metadata.fromCache) {
          markSynced("Firebase Realtime Aktif", snap.size);
        }
      },
      (err) => handleListenerError("siswa", err),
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
          if (!snap.metadata.fromCache) markSynced();
        }
      },
      (err) => handleListenerError("nilai_override", err),
    ),
  );

  // 4. Nilai & Mapel TKA
  unsubscribers.push(
    onSnapshot(
      doc(db, "app_state", "tka"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as {
            mapel?: Partial<MapelTKA>;
            nilai?: NilaiTKA;
            seedVersion?: string;
            updatedAt?: string;
          };
          const applied = applyCloudTKA(d);
          if (!applied && !snap.metadata.fromCache) {
            pushCloudSync("tka", getTKASnapshot());
          } else if (!snap.metadata.fromCache) {
            markSynced();
          }
        }
      },
      (err) => handleListenerError("tka", err),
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
        if (!snap.metadata.fromCache) markSynced();
      },
      (err) => handleListenerError("tryout", err),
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
          if (!snap.metadata.fromCache) markSynced();
        }
      },
      (err) => handleListenerError("pemetaan", err),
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
          if (!snap.metadata.fromCache) markSynced();
        }
      },
      (err) => handleListenerError("student_passwords", err),
    ),
  );

  // 8. Jadwal Pembukaan PTN & PTS Kustom (utama + cermin master_data)
  for (const col of ["app_state", "master_data"] as const) {
    const docId = col === "app_state" ? "jadwal_custom" : "v1_mirror_jadwal_custom";
    unsubscribers.push(
      onSnapshot(
        doc(db, col, docId),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as { items?: ItemJadwal[]; data?: { items?: ItemJadwal[] } };
            applyCloudJadwalCustom(d.items ?? d.data?.items ?? []);
            if (!snap.metadata.fromCache) markSynced();
          }
        },
        (err) => handleListenerError(`${col}_jadwal_custom`, err),
      ),
    );
  }

  // 8b. Target Pilihan PTN & Prodi Siswa (utama + cermin master_data)
  for (const col of ["app_state", "master_data"] as const) {
    const docId = col === "app_state" ? "pilihan_target" : "v1_mirror_pilihan_target";
    unsubscribers.push(
      onSnapshot(
        doc(db, col, docId),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as { targets?: Record<string, PilihanTargetSiswa> };
            if (d.targets) {
              applyCloudPilihanTarget(d.targets);
              if (!snap.metadata.fromCache) markSynced();
            }
          }
        },
        (err) => handleListenerError(`${col}_pilihan_target`, err),
      ),
    );
  }

  // 9. Master Alumni SMA NU Kaplongan
  unsubscribers.push(
    onSnapshot(
      doc(db, "master_data", "alumni_bundle"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { items?: AlumniItem[] };
          if (Array.isArray(d.items) && d.items.length > 0) {
            applyCloudMasterData({ alumni: d.items });
            if (!snap.metadata.fromCache) markSynced();
          }
        }
      },
      (err) => handleListenerError("alumni_bundle", err),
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
            if (!snap.metadata.fromCache) markSynced();
          }
        }
      },
      (err) => handleListenerError("ptn_bundle", err),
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
              if (!snap.metadata.fromCache) markSynced();
            } catch {
              // ignore malformed prodi payload
            }
          }
        }
      },
      (err) => handleListenerError("prodi_bundle", err),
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

/** Menghapus kata sandi kustom 1 siswa secara atomik (tanpa menimpa siswa lain). */
export async function deleteSingleStudentPassword(nis: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { db } = getFirebaseClient();
  if (!db) return false;
  try {
    const cleanNis = nis.trim().toLowerCase();
    await setDoc(
      doc(db, "app_state", "student_passwords"),
      {
        passwords: { [cleanNis]: deleteField() },
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    markSynced("Reset kata sandi tersinkron ke Firebase");
    return true;
  } catch (e) {
    console.warn("[deleteSingleStudentPassword]", e);
    return false;
  }
}

/** Menyimpan pilihan target PTN 1 siswa secara atomik per ID siswa agar tidak menimpa siswa lain. */
export function pushSinglePilihanTarget(siswaId: string, entry: PilihanTargetSiswa): void {
  if (!siswaId) return;
  pushCloudSync(`pilihan_target:${siswaId}`, entry);
}

/** Menyimpan nilai TKA 1 siswa secara atomik per ID siswa. */
export function pushSingleTkaSiswa(siswaId: string, row: Record<string, number>): void {
  if (!siswaId) return;
  pushCloudSync(`tka_siswa:${siswaId}`, row);
}

/** Menyimpan daftar mapel TKA tanpa menimpa nilai siswa yang sedang diinput paralel. */
export function pushTkaMapelConfig(mapel: MapelTKA): void {
  pushCloudSync("tka_mapel", mapel);
}

/**
 * Memulai sinkronisasi Real-Time Firebase Firestore saat aplikasi dimuat.
 */
export async function initFirebaseSync(forceReinit = false): Promise<void> {
  if (typeof window === "undefined") return;
  loadMasterDataLocal();
  if (initInFlightPromise && !forceReinit) return initInFlightPromise;
  if (isInitialized && !forceReinit) return;
  isInitialized = true;

  const task = (async () => {
    if (!networkListenersBound) {
      networkListenersBound = true;
      window.addEventListener("online", () => {
        if (isFirebaseConfigured()) {
          reconnectAttempts = 0;
          clearReconnectTimer();
          void ensureFirebaseActive(true);
        }
      });
      window.addEventListener("offline", () => {
        clearReconnectTimer();
        updateInfo({
          state: "offline",
          message: "Offline (Cache Lokal Firestore Aktif)",
        });
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          void flushPendingSyncs();
        } else if (document.visibilityState === "visible" && navigator.onLine && isFirebaseConfigured()) {
          const stale =
            currentInfo.state !== "synced" || Date.now() - lastHeartbeatAt > 45_000;
          if (stale) void ensureFirebaseActive(currentInfo.state !== "synced");
        }
      });
      window.addEventListener("pagehide", () => {
        void flushPendingSyncs();
      });
      window.addEventListener("focus", () => {
        if (navigator.onLine && isFirebaseConfigured() && currentInfo.state !== "synced") {
          void ensureFirebaseActive(true);
        }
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
      await wakeFirebaseNetwork();
      // Pasang listener realtime terlebih dahulu agar cache offline langsung aktif
      attachRealtimeListeners(db);

      // Cek apakah database Firebase masih kosong; jika ya, seed otomatis seluruh database awal
      if (navigator.onLine) {
        const metaSnap = await withTimeout(getDoc(doc(db, "app_state", "meta")), 7_500);
        lastHeartbeatAt = Date.now();
        if (!metaSnap.exists()) {
          const existingSiswa = await withTimeout(getDocs(collection(db, "siswa")), 7_500);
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
          const ptnBundleSnap = await withTimeout(getDoc(doc(db, "master_data", "ptn_bundle")), 7_500);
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
        markSynced("Firebase Realtime Aktif");
      } else {
        updateInfo({
          state: "offline",
          source: "firebase",
          projectId: projectInfo.projectId,
          realtimeActive: true,
          message: "Offline (Cache Lokal Aktif)",
        });
      }
    } catch (e) {
      isInitialized = false;
      updateInfo({
        source: "firebase",
        projectId: projectInfo.projectId,
      });
      handleSyncFailure(e, "init", "Koneksi Firebase terganggu — klik Reconnect");
    }
  })().finally(() => {
    initInFlightPromise = null;
  });

  initInFlightPromise = task;
  return task;
}

/** Menghidupkan kembali transport jaringan Firestore & listener tanpa refresh browser penuh. */
export async function ensureFirebaseActive(reattachIfError = false): Promise<boolean> {
  if (typeof window === "undefined" || reconnectInFlight) return false;
  const { db } = getFirebaseClient();
  if (!db) return false;

  reconnectInFlight = true;
  try {
    await wakeFirebaseNetwork();
    await flushPendingSyncs();
    if (reattachIfError || unsubscribers.length === 0) {
      attachRealtimeListeners(db);
    }
    const snap = await withTimeout(getDoc(doc(db, "app_state", "meta")), 6_500);
    lastHeartbeatAt = Date.now();
    if (snap.exists() || !snap.metadata.fromCache) {
      markSynced("Firebase Realtime Aktif");
      return true;
    }
    handleSyncFailure(
      new Error("Firestore masih membaca cache lokal"),
      "heartbeat",
      "Koneksi Firebase terputus — klik Reconnect",
    );
    return false;
  } catch (e) {
    handleSyncFailure(e, "heartbeat", "Koneksi Firebase terputus — klik Reconnect");
    return false;
  } finally {
    reconnectInFlight = false;
  }
}

export interface CollectionHealthItem {
  koleksi: string;
  tier: "v1" | "v2" | "v3";
  ok: boolean;
  reason?: string;
}

/** Mengaudit akses baca aktual semua koleksi v1/v2/v3 terhadap Firestore Rules yang aktif di server. */
export async function auditFirestoreCollections(): Promise<CollectionHealthItem[]> {
  const { db } = getFirebaseClient();
  if (!db) return [];
  const targets: Array<{ koleksi: string; tier: "v1" | "v2" | "v3" }> = [
    { koleksi: "siswa", tier: "v1" },
    { koleksi: "app_state", tier: "v1" },
    { koleksi: "tryout", tier: "v1" },
    { koleksi: "master_data", tier: "v1" },
    { koleksi: "riasecHasil", tier: "v2" },
    { koleksi: "seleksiStatus", tier: "v2" },
    { koleksi: "snbt_strategy_plans", tier: "v3" },
    { koleksi: "ptn_prodi_finance", tier: "v3" },
    { koleksi: "live_sync_staging", tier: "v3" },
  ];
  return Promise.all(
    targets.map(async (t) => {
      try {
        await withTimeout(getDocs(query(collection(db, t.koleksi), limit(1))), 4_500);
        return { ...t, ok: true };
      } catch (err) {
        const msg = (err as { code?: string; message?: string })?.code || (err as Error)?.message || "error";
        return { ...t, ok: false, reason: msg };
      }
    }),
  );
}

export async function reinitFirebaseSync(): Promise<void> {
  reconnectAttempts = 0;
  lastErrorExhaustedAt = 0;
  clearReconnectTimer();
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
