// Lapisan ketahanan Firestore (v3.3): mencegah kegagalan senyap / unhandled rejection
// ketika sebagian koleksi v2/v3 terblokir rules server (`permission-denied`) atau offline,
// dengan mekanisme fallback cermin otomatis di koleksi `master_data`.
import {
  deleteField,
  doc,
  onSnapshot,
  setDoc,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { stripUndefined, wakeFirebaseNetwork } from "./firebase";

const blockedCollections = new Set<string>();

export function isPermissionDeniedError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === "string") {
    return /permission[-_\s]?denied|missing or insufficient permissions/i.test(err);
  }
  if (typeof err !== "object") return false;
  const e = err as { code?: unknown; message?: unknown };
  const normalizedCode =
    typeof e.code === "string" ? e.code.trim().toLowerCase().replace(/_/g, "-") : "";
  return (
    normalizedCode === "permission-denied" ||
    /permission[-_\s]?denied|missing or insufficient permissions/i.test(String(e.message ?? ""))
  );
}

export function isCollectionBlocked(koleksi: string): boolean {
  return blockedCollections.has(koleksi);
}

export function markCollectionBlocked(koleksi: string) {
  blockedCollections.add(koleksi);
}

export function mirrorDocRef(db: Firestore, tier: "v2" | "v3", koleksi: string) {
  return doc(db, "master_data", `${tier}_mirror_${koleksi}`);
}

/**
 * Menulis dokumen ke koleksi utama, dan jika terblokir rules (`permission-denied`)
 * otomatis menyimpan ke dokumen cermin per-koleksi di `master_data` secara atomik (per-key merge).
 */
export async function resilientMirrorWrite(params: {
  db: Firestore | null;
  tier: "v2" | "v3";
  koleksi: string;
  label: string;
  primaryWrite: (db: Firestore) => Promise<unknown>;
  mirrorEntries?: Record<string, unknown>;
  mirrorDeletes?: string[];
}): Promise<boolean> {
  const { db, tier, koleksi, label, primaryWrite, mirrorEntries, mirrorDeletes } = params;
  if (!db) return false;

  await wakeFirebaseNetwork();

  if (!blockedCollections.has(koleksi)) {
    try {
      await primaryWrite(db);
      return true;
    } catch (err) {
      if (!isPermissionDeniedError(err)) {
        console.warn(`[firestore:${label}]`, err);
        return false;
      }
      blockedCollections.add(koleksi);
    }
  }

  try {
    const itemsPatch: Record<string, unknown> = mirrorEntries ? stripUndefined({ ...mirrorEntries }) : {};
    if (mirrorDeletes) {
      for (const delId of mirrorDeletes) {
        itemsPatch[delId] = deleteField();
      }
    }
    if (Object.keys(itemsPatch).length === 0) return false;

    await setDoc(
      mirrorDocRef(db, tier, koleksi),
      {
        items: itemsPatch,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    return true;
  } catch (err) {
    console.warn(`[firestore-mirror:${label}]`, err);
    return false;
  }
}

/**
 * Memasang listener `onSnapshot` pada koleksi utama, lalu otomatis berpindah ke dokumen
 * cermin di `master_data` bila server mengembalikan `permission-denied`.
 */
export function resilientSubscribeWithMirror<T>(params: {
  db: Firestore;
  tier: "v2" | "v3";
  koleksi: string;
  attachPrimary: (
    onFallbackToMirror: () => void,
    onOtherError: (err: unknown) => void,
  ) => Unsubscribe;
  onMirrorData: (items: Record<string, T>, fromCache: boolean) => void;
  onTransientError?: (err: unknown) => void;
}): Unsubscribe {
  const { db, tier, koleksi, attachPrimary, onMirrorData, onTransientError } = params;
  let activeUnsub: Unsubscribe | null = null;
  let disposed = false;

  const attachMirror = () => {
    if (disposed) return;
    blockedCollections.add(koleksi);
    activeUnsub?.();
    activeUnsub = onSnapshot(
      mirrorDocRef(db, tier, koleksi),
      (snap) => {
        if (!snap.exists()) return;
        const raw = snap.data() as { items?: Record<string, T> };
        if (raw?.items && typeof raw.items === "object") {
          onMirrorData(raw.items, snap.metadata.fromCache);
        }
      },
      (err) => {
        console.warn(`[firestore-mirror:${koleksi}]`, err);
        onTransientError?.(err);
      },
    );
  };

  if (blockedCollections.has(koleksi)) {
    attachMirror();
  } else {
    activeUnsub = attachPrimary(attachMirror, (err) => {
      if (isPermissionDeniedError(err)) {
        attachMirror();
      } else {
        console.warn(`[firestore:${koleksi}]`, err);
        onTransientError?.(err);
      }
    });
  }

  return () => {
    disposed = true;
    activeUnsub?.();
  };
}
