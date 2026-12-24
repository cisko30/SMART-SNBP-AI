import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeDocRef {
  col: string;
  id: string;
  path: string;
}

const firestoreMockState = {
  blockedPaths: new Set<string>(["app_state/pilihan_target", "app_state/jadwal_custom"]),
  transientErrorPaths: new Set<string>(),
  setDocCalls: [] as Array<{ path: string; data: Record<string, unknown> }>,
  batchPaths: [] as string[],
};

vi.mock("firebase/firestore", () => {
  return {
    collection: vi.fn((_db: unknown, col: string) => ({ col })),
    deleteField: vi.fn(() => "__DELETE__"),
    doc: vi.fn((_db: unknown, col: string, id: string): FakeDocRef => ({
      col,
      id,
      path: `${col}/${id}`,
    })),
    getDoc: vi.fn(async (ref: FakeDocRef) => ({
      exists: () => ref.path === "app_state/meta",
      metadata: { fromCache: false },
      data: () => ({}),
    })),
    getDocs: vi.fn(async () => ({ empty: true, size: 0, docs: [], forEach: () => {} })),
    limit: vi.fn((n: number) => n),
    onSnapshot: vi.fn(() => () => {}),
    query: vi.fn((target: unknown) => target),
    setDoc: vi.fn(async (ref: FakeDocRef, data: Record<string, unknown>) => {
      firestoreMockState.setDocCalls.push({ path: ref.path, data });
      if (firestoreMockState.blockedPaths.has(ref.path)) {
        const err = new Error("Missing or insufficient permissions.") as Error & { code?: string };
        err.code = "permission-denied";
        throw err;
      }
      if (firestoreMockState.transientErrorPaths.has(ref.path)) {
        throw new Error("Simulated transient network error");
      }
    }),
    writeBatch: vi.fn(() => {
      const staged: Array<{ path: string }> = [];
      return {
        set(ref: FakeDocRef) {
          staged.push({ path: ref.path });
        },
        async commit() {
          for (const op of staged) {
            firestoreMockState.batchPaths.push(op.path);
            if (firestoreMockState.blockedPaths.has(op.path)) {
              const err = new Error("Batch rejected due to live Firestore rules.") as Error & {
                code?: string;
              };
              err.code = "permission-denied";
              throw err;
            }
          }
        },
      };
    }),
  };
});

vi.mock("../firebase", () => ({
  getFirebaseClient: vi.fn(() => ({ app: {}, db: {} })),
  getFirebaseProjectInfo: vi.fn(() => ({
    configured: true,
    projectId: "smart-snbp-kaplongan",
    source: "env",
  })),
  isFirebaseConfigured: vi.fn(() => true),
  stripUndefined: <T>(obj: T): T => obj,
  wakeFirebaseNetwork: vi.fn(async () => {}),
}));

import {
  pushCloudSync,
  pushCloudSyncImmediate,
  seedAllToFirebase,
  subscribeSyncStatus,
  type SyncInfo,
} from "../firebase-sync";
import { isCollectionBlocked } from "../firestore-resilient";

function installBrowserStubs(onLine = true) {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storage.set(k, v);
    },
    removeItem: (k: string) => {
      storage.delete(k);
    },
    clear: () => {
      storage.clear();
    },
  });
  vi.stubGlobal("navigator", { onLine });
  vi.stubGlobal("window", {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  });
}

describe("ketahanan Firebase Sync terhadap live rules & gangguan jaringan sementara", () => {
  beforeEach(() => {
    firestoreMockState.setDocCalls = [];
    firestoreMockState.batchPaths = [];
    firestoreMockState.transientErrorPaths.clear();
    installBrowserStubs(true);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("mengalihkan app_state/pilihan_target ke master_data/v1_mirror_pilihan_target saat ditolak rules", async () => {
    const ok1 = await pushCloudSyncImmediate("pilihan_target:s01", { ptn1: "ui" });
    expect(ok1).toBe(true);
    expect(isCollectionBlocked("app_state:pilihan_target")).toBe(true);
    expect(firestoreMockState.setDocCalls.map((c) => c.path)).toEqual([
      "app_state/pilihan_target",
      "master_data/v1_mirror_pilihan_target",
    ]);

    firestoreMockState.setDocCalls = [];
    const ok2 = await pushCloudSyncImmediate("pilihan_target:s02", { ptn1: "ugm" });
    expect(ok2).toBe(true);
    expect(firestoreMockState.setDocCalls.map((c) => c.path)).toEqual([
      "master_data/v1_mirror_pilihan_target",
    ]);
  });

  it("mengisolasi pilihan_target & jadwal_custom dari batch utama seedAllToFirebase agar tidak memicu PERMISSION_DENIED", async () => {
    const result = await seedAllToFirebase({ includeMaster: true });
    expect(result.ok).toBe(true);
    expect(result.docsWritten).toBeGreaterThan(75);
    expect(firestoreMockState.batchPaths).not.toContain("app_state/pilihan_target");
    expect(firestoreMockState.batchPaths).not.toContain("app_state/jadwal_custom");
    expect(firestoreMockState.setDocCalls.map((c) => c.path)).toContain(
      "master_data/v1_mirror_pilihan_target",
    );
    expect(firestoreMockState.setDocCalls.map((c) => c.path)).toContain(
      "master_data/v1_mirror_jadwal_custom",
    );
  });

  it("menjaga status tetap 'syncing' (rekonek otomatis) dan tidak memunculkan badge merah 'error' saat kegagalan jaringan sementara", async () => {
    vi.useFakeTimers();
    installBrowserStubs(true);
    firestoreMockState.transientErrorPaths.add("config/profil_sekolah");

    const history: SyncInfo[] = [];
    const unsub = subscribeSyncStatus((info) => history.push({ ...info }));

    pushCloudSync("profil_sekolah", { nama: "SMA NU Kaplongan" });
    await vi.advanceTimersByTimeAsync(400);

    unsub();
    expect(history.some((h) => h.state === "error")).toBe(false);
    expect(history.some((h) => h.state === "syncing" && /Menghubungkan ulang Firebase/.test(h.message ?? ""))).toBe(
      true,
    );
  });

  it("menempatkan penulisan saat offline ke mode 'offline' tanpa memicu status merah 'error'", () => {
    installBrowserStubs(false);
    const history: SyncInfo[] = [];
    const unsub = subscribeSyncStatus((info) => history.push({ ...info }));

    pushCloudSync("pemetaan", { sample: true });
    unsub();

    const latest = history[history.length - 1];
    expect(latest?.state).toBe("offline");
    expect(history.some((h) => h.state === "error")).toBe(false);
  });
});
