// Konfigurasi & Singleton Client Firebase Cloud Firestore
// SMART-SNBP-AI — SMA NU Kaplongan
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  enableNetwork,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  databaseURL?: string;
  measurementId?: string;
}

const RUNTIME_CONFIG_KEY = "smartsnbp.firebase.config.v1";

/**
 * Konfigurasi publik Web App Firebase resmi SMA NU Kaplongan (projectId: smart-snbp-kaplongan).
 * Dipakai sebagai fallback otomatis pada deployment cloud (Lovable/Cloudflare/Vercel) dan semua
 * perangkat lain agar tetap terhubung real-time meski file `.env` tidak ikut di-commit ke Git.
 */
const DEFAULT_FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: "AIzaSyBuHH06yj0uLDNuiXo9xSBDQkXW67I7VI8",
  authDomain: "smart-snbp-kaplongan.firebaseapp.com",
  projectId: "smart-snbp-kaplongan",
  storageBucket: "smart-snbp-kaplongan.firebasestorage.app",
  messagingSenderId: "323511192121",
  appId: "1:323511192121:web:6ed2046b52736c2f129be8",
};

export type FirebaseConfigSource = "env" | "local" | "default" | "none";

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let activeConfigSource: FirebaseConfigSource = "none";

function getEnvString(key: string): string {
  // 1. Vite import.meta.env
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    if (metaEnv && typeof metaEnv[key] === "string" && metaEnv[key]!.trim()) {
      return metaEnv[key]!.trim();
    }
  } catch {
    // ignore
  }
  // 2. Node process.env (untuk skrip CLI / SSR)
  try {
    if (typeof process !== "undefined" && process.env && typeof process.env[key] === "string") {
      return process.env[key]!.trim();
    }
  } catch {
    // ignore
  }
  return "";
}

export function getEnvFirebaseConfig(): FirebaseWebConfig | null {
  const apiKey = getEnvString("VITE_FIREBASE_API_KEY");
  const projectId = getEnvString("VITE_FIREBASE_PROJECT_ID");
  if (!apiKey || !projectId) return null;

  return {
    apiKey,
    authDomain: getEnvString("VITE_FIREBASE_AUTH_DOMAIN") || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket:
      getEnvString("VITE_FIREBASE_STORAGE_BUCKET") || `${projectId}.firebasestorage.app`,
    messagingSenderId: getEnvString("VITE_FIREBASE_MESSAGING_SENDER_ID") || undefined,
    appId: getEnvString("VITE_FIREBASE_APP_ID") || undefined,
    databaseURL: getEnvString("VITE_FIREBASE_DATABASE_URL") || undefined,
    measurementId: getEnvString("VITE_FIREBASE_MEASUREMENT_ID") || undefined,
  };
}

export function getRuntimeFirebaseConfig(): FirebaseWebConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>;
    if (!parsed.apiKey || !parsed.projectId) return null;
    return {
      apiKey: String(parsed.apiKey).trim(),
      authDomain: String(parsed.authDomain || `${parsed.projectId}.firebaseapp.com`).trim(),
      projectId: String(parsed.projectId).trim(),
      storageBucket: parsed.storageBucket ? String(parsed.storageBucket).trim() : undefined,
      messagingSenderId: parsed.messagingSenderId
        ? String(parsed.messagingSenderId).trim()
        : undefined,
      appId: parsed.appId ? String(parsed.appId).trim() : undefined,
      databaseURL: parsed.databaseURL ? String(parsed.databaseURL).trim() : undefined,
      measurementId: parsed.measurementId ? String(parsed.measurementId).trim() : undefined,
    };
  } catch {
    return null;
  }
}

export function getFirebaseConfig(): {
  config: FirebaseWebConfig | null;
  source: FirebaseConfigSource;
} {
  const envCfg = getEnvFirebaseConfig();
  if (envCfg) return { config: envCfg, source: "env" };
  const localCfg = getRuntimeFirebaseConfig();
  if (localCfg) return { config: localCfg, source: "local" };
  return { config: DEFAULT_FIREBASE_CONFIG, source: "default" };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfig().config !== null;
}

export function getFirebaseProjectInfo(): {
  configured: boolean;
  projectId: string | null;
  source: FirebaseConfigSource;
} {
  const { config, source } = getFirebaseConfig();
  return {
    configured: config !== null,
    projectId: config?.projectId ?? null,
    source,
  };
}

/**
 * Mengurai input konfigurasi baik berupa JSON murni maupun snippet JavaScript
 * langsung yang disalin dari Firebase Console (const firebaseConfig = { ... };).
 */
export function parseFirebaseConfigInput(rawInput: string): FirebaseWebConfig {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Konfigurasi Firebase tidak boleh kosong.");
  }

  let candidate = trimmed;
  // Ekstrak blok {...} jika user menempelkan `const firebaseConfig = { ... };`
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidate = trimmed.slice(firstBrace, lastBrace + 1);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    // Konversi JS object literal (key tanpa tanda kutip & trailing comma) ke JSON valid
    const normalized = candidate
      .replace(/\/\/.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(['"])?([a-zA-Z0-9_]+)\1\s*:/g, '"$2":')
      .replace(/'/g, '"')
      .replace(/,\s*([}\]])/g, "$1");
    parsed = JSON.parse(normalized) as Record<string, unknown>;
  }

  const apiKey = typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "";
  const projectId = typeof parsed.projectId === "string" ? parsed.projectId.trim() : "";

  if (!apiKey || !projectId) {
    throw new Error("Field 'apiKey' dan 'projectId' wajib ada pada konfigurasi Firebase.");
  }

  return {
    apiKey,
    authDomain:
      typeof parsed.authDomain === "string" && parsed.authDomain.trim()
        ? parsed.authDomain.trim()
        : `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket:
      typeof parsed.storageBucket === "string" && parsed.storageBucket.trim()
        ? parsed.storageBucket.trim()
        : `${projectId}.firebasestorage.app`,
    messagingSenderId:
      typeof parsed.messagingSenderId === "string" && parsed.messagingSenderId.trim()
        ? parsed.messagingSenderId.trim()
        : undefined,
    appId:
      typeof parsed.appId === "string" && parsed.appId.trim() ? parsed.appId.trim() : undefined,
    databaseURL:
      typeof parsed.databaseURL === "string" && parsed.databaseURL.trim()
        ? parsed.databaseURL.trim()
        : undefined,
    measurementId:
      typeof parsed.measurementId === "string" && parsed.measurementId.trim()
        ? parsed.measurementId.trim()
        : undefined,
  };
}

export function saveRuntimeFirebaseConfig(config: FirebaseWebConfig): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(config));
  cachedApp = null;
  cachedDb = null;
}

export function clearRuntimeFirebaseConfig(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
  cachedApp = null;
  cachedDb = null;
}

export function getFirebaseClient(): {
  app: FirebaseApp | null;
  db: Firestore | null;
  source: FirebaseConfigSource;
} {
  if (typeof window === "undefined") {
    return { app: null, db: null, source: "none" };
  }

  const { config, source } = getFirebaseConfig();
  if (!config) {
    return { app: null, db: null, source: "none" };
  }

  if (cachedApp && cachedDb && activeConfigSource === source) {
    return { app: cachedApp, db: cachedDb, source };
  }

  activeConfigSource = source;

  const existingApps = getApps();
  const app = existingApps.length > 0 ? getApp() : initializeApp(config);

  let db: Firestore;
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true,
    });
  } catch {
    try {
      // Fallback aman bila IndexedDB terkunci/private mode agar long-polling & ignoreUndefined tetap aktif
      db = initializeFirestore(app, {
        localCache: memoryLocalCache(),
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      });
    } catch {
      // Jika Firestore sudah terinisialisasi sebelumnya (mis. saat HMR)
      db = getFirestore(app);
    }
  }

  cachedApp = app;
  cachedDb = db;
  return { app, db, source };
}

/** Memastikan transport jaringan Firestore aktif kembali setelah mode tidur / putus jaringan. */
export async function wakeFirebaseNetwork(): Promise<boolean> {
  const { db } = getFirebaseClient();
  if (!db) return false;
  try {
    await enableNetwork(db);
    return true;
  } catch {
    return false;
  }
}

/** Menghapus properti `undefined` secara rekursif sebelum menulis ke Firestore. */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}
