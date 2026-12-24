// Layer Store & Sinkronisasi Cloud/Local untuk Koleksi SMART SNBP AI v3.0
import { getFirebaseClient, stripUndefined } from "@/lib/firebase";
import { resilientMirrorWrite, resilientSubscribeWithMirror } from "@/lib/firestore-resilient";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  where,
  query,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import type {
  AlternativePathway,
  CareFlag,
  CounselingLog,
  MonitoringRoom,
  ParentAlignment,
  PsikotesRecord,
  PtnProdiFinance,
  LiveSyncStagingItem,
  SnbtStrategyPlan,
  WellbeingCheckin,
} from "@/types/v3";

export const KOLEKSI_V3 = {
  psikotes: "psikotes_records",
  rooms: "monitoring_rooms",
  counselingLogs: "counseling_logs",
  snbtPlans: "snbt_strategy_plans",
  alternativePathways: "alternative_pathways",
  wellbeing: "wellbeing_checkins",
  parentAlignment: "parent_alignment",
  ptnFinance: "ptn_prodi_finance",
  liveSyncStaging: "live_sync_staging",
} as const;

const LOCAL_KEYS = {
  psikotes: "smartsnbp.v3.psikotes.v1",
  rooms: "smartsnbp.v3.rooms.v1",
  counselingLogs: "smartsnbp.v3.counseling_logs.v1",
  snbtPlans: "smartsnbp.v3.snbt_plans.v1",
  alternativePathways: "smartsnbp.v3.alt_pathways.v1",
  wellbeing: "smartsnbp.v3.wellbeing.v1",
  parentAlignment: "smartsnbp.v3.parent_alignment.v1",
  ptnFinance: "smartsnbp.v3.ptn_finance.v1",
  liveSyncStaging: "smartsnbp.v3.staging.v1",
} as const;

const v3Listeners = new Map<string, Set<() => void>>();
const KEY_TO_CHANNEL: Record<string, string> = {
  [LOCAL_KEYS.psikotes]: "psikotes_v3",
  [LOCAL_KEYS.rooms]: "rooms_v3",
  [LOCAL_KEYS.counselingLogs]: "counseling_logs",
  [LOCAL_KEYS.snbtPlans]: "snbt_plans",
  [LOCAL_KEYS.alternativePathways]: "alt_pathways",
  [LOCAL_KEYS.wellbeing]: "wellbeing",
  [LOCAL_KEYS.parentAlignment]: "parent_alignment",
  [LOCAL_KEYS.ptnFinance]: "ptn_finance",
  [LOCAL_KEYS.liveSyncStaging]: "staging",
};

interface SharedV3Cache<T> {
  initialized: boolean;
  value: T;
  subs: Set<(v: T) => void>;
  unsubSnap: Unsubscribe | null;
  boundDb: Firestore | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

const sharedRecordStores = new Map<string, SharedV3Cache<Map<string, unknown>>>();
const sharedArrayStores = new Map<string, SharedV3Cache<unknown[]>>();

if (typeof window !== "undefined") {
  window.addEventListener("storage", (ev) => {
    if (!ev.key) return;
    const ch = KEY_TO_CHANNEL[ev.key];
    if (!ch) return;
    for (const [k, st] of sharedRecordStores.entries()) {
      if (k.startsWith(`${ev.key}|`)) st.initialized = false;
    }
    for (const [k, st] of sharedArrayStores.entries()) {
      if (k.startsWith(`${ev.key}|`)) st.initialized = false;
    }
    notifyV3(ch);
  });
}

export function exportV3LocalSnapshot(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, lsKey] of Object.entries(LOCAL_KEYS)) {
    out[name] = readLocal<unknown>(lsKey, null);
  }
  return out;
}

export function importV3LocalSnapshot(snap: Record<string, unknown>) {
  for (const [name, lsKey] of Object.entries(LOCAL_KEYS)) {
    const val = snap[name];
    if (val != null) {
      writeLocal(lsKey, KEY_TO_CHANNEL[lsKey], val);
    }
  }
}

function subChannel(ch: string, fn: () => void): () => void {
  const s = v3Listeners.get(ch) ?? new Set<() => void>();
  s.add(fn);
  v3Listeners.set(ch, s);
  return () => s.delete(fn);
}
function notifyV3(ch: string) {
  v3Listeners.get(ch)?.forEach((fn) => fn());
}

function dbOrNull(): Firestore | null {
  return getFirebaseClient().db;
}

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, ch: string, val: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
    for (const [k, st] of sharedRecordStores.entries()) {
      if (k.startsWith(`${key}|`) && val && typeof val === "object" && !Array.isArray(val)) {
        st.value = new Map(Object.entries(val as Record<string, unknown>));
        st.initialized = true;
      }
    }
    for (const [k, st] of sharedArrayStores.entries()) {
      if (k.startsWith(`${key}|`) && Array.isArray(val)) {
        st.value = val;
        st.initialized = true;
      }
    }
    notifyV3(ch);
  } catch {
    // ignore quota errors
  }
}

function subscribeRecordMap<T>(
  koleksi: string,
  localKey: string,
  channel: string,
  cb: (m: Map<string, T>) => void,
): Unsubscribe {
  const storeKey = `${localKey}|${koleksi}`;
  let st = sharedRecordStores.get(storeKey) as SharedV3Cache<Map<string, T>> | undefined;
  if (!st) {
    st = {
      initialized: false,
      value: new Map<string, T>(),
      subs: new Set(),
      unsubSnap: null,
      boundDb: null,
      idleTimer: null,
    };
    sharedRecordStores.set(storeKey, st as SharedV3Cache<Map<string, unknown>>);
  }
  const cache = st;
  if (!cache.initialized) {
    cache.value = new Map(Object.entries(readLocal<Record<string, T>>(localKey, {})));
    cache.initialized = true;
  }
  if (cache.idleTimer) {
    clearTimeout(cache.idleTimer);
    cache.idleTimer = null;
  }

  const publish = (next: Map<string, T>) => {
    cache.value = next;
    cache.subs.forEach((fn) => fn(next));
  };

  cache.subs.add(cb);
  cb(cache.value);

  const uLocal = subChannel(channel, () => {
    if (!cache.initialized) {
      cache.value = new Map(Object.entries(readLocal<Record<string, T>>(localKey, {})));
      cache.initialized = true;
    }
    cache.subs.forEach((fn) => fn(cache.value));
  });

  const db = dbOrNull();
  if (db && (!cache.unsubSnap || cache.boundDb !== db)) {
    cache.unsubSnap?.();
    cache.boundDb = db;
    cache.unsubSnap = resilientSubscribeWithMirror<T>({
      db,
      tier: "v3",
      koleksi,
      attachPrimary: (onFallback, onOtherError) =>
        onSnapshot(
          collection(db, koleksi),
          (s) => {
            if (s.docs.length === 0) return;
            const next = new Map(cache.value);
            s.docs.forEach((d) => {
              next.set(d.id, d.data() as T);
            });
            if (!s.metadata.fromCache && typeof window !== "undefined") {
              try {
                window.localStorage.setItem(localKey, JSON.stringify(Object.fromEntries(next)));
              } catch {
                // ignore storage quota error
              }
            }
            publish(next);
          },
          (err) => onOtherError(err),
        ),
      onMirrorData: (items, fromCache) => {
        const next = new Map(cache.value);
        for (const [k, v] of Object.entries(items)) {
          if (v != null) next.set(k, v);
        }
        if (!fromCache && typeof window !== "undefined") {
          try {
            window.localStorage.setItem(localKey, JSON.stringify(Object.fromEntries(next)));
          } catch {
            // ignore storage quota error
          }
        }
        publish(next);
      },
    });
  }

  return () => {
    uLocal();
    cache.subs.delete(cb);
    if (cache.subs.size === 0 && cache.unsubSnap) {
      cache.idleTimer = setTimeout(() => {
        if (cache.subs.size === 0) {
          cache.unsubSnap?.();
          cache.unsubSnap = null;
          cache.boundDb = null;
        }
        cache.idleTimer = null;
      }, 20_000);
    }
  };
}

function subscribeArray<T extends { id?: string }>(
  koleksi: string,
  localKey: string,
  channel: string,
  cb: (items: T[]) => void,
  filterFn?: (x: T) => boolean,
): Unsubscribe {
  const storeKey = `${localKey}|${koleksi}`;
  let st = sharedArrayStores.get(storeKey) as SharedV3Cache<T[]> | undefined;
  if (!st) {
    st = {
      initialized: false,
      value: [],
      subs: new Set(),
      unsubSnap: null,
      boundDb: null,
      idleTimer: null,
    };
    sharedArrayStores.set(storeKey, st as SharedV3Cache<unknown[]>);
  }
  const cache = st;
  if (!cache.initialized) {
    cache.value = readLocal<T[]>(localKey, []);
    cache.initialized = true;
  }
  if (cache.idleTimer) {
    clearTimeout(cache.idleTimer);
    cache.idleTimer = null;
  }

  const wrappedCb = (all: T[]) => cb(filterFn ? all.filter(filterFn) : all);
  cache.subs.add(wrappedCb);
  wrappedCb(cache.value);

  const uLocal = subChannel(channel, () => {
    if (!cache.initialized) {
      cache.value = readLocal<T[]>(localKey, []);
      cache.initialized = true;
    }
    cache.subs.forEach((fn) => fn(cache.value));
  });

  const db = dbOrNull();
  if (db && (!cache.unsubSnap || cache.boundDb !== db)) {
    cache.unsubSnap?.();
    cache.boundDb = db;
    cache.unsubSnap = resilientSubscribeWithMirror<T>({
      db,
      tier: "v3",
      koleksi,
      attachPrimary: (_onFallback, onOtherError) =>
        onSnapshot(
          collection(db, koleksi),
          (s) => {
            if (s.docs.length === 0) return;
            const docs = s.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
            cache.value = docs;
            if (!s.metadata.fromCache && typeof window !== "undefined") {
              try {
                window.localStorage.setItem(localKey, JSON.stringify(docs));
              } catch {
                // ignore storage quota error
              }
            }
            cache.subs.forEach((fn) => fn(docs));
          },
          (err) => onOtherError(err),
        ),
      onMirrorData: (items, fromCache) => {
        const docs = Object.entries(items)
          .filter(([, v]) => v != null)
          .map(([id, v]) => ({ ...(v as T), id }));
        if (docs.length === 0) return;
        cache.value = docs;
        if (!fromCache && typeof window !== "undefined") {
          try {
            window.localStorage.setItem(localKey, JSON.stringify(docs));
          } catch {
            // ignore storage quota error
          }
        }
        cache.subs.forEach((fn) => fn(docs));
      },
    });
  }

  return () => {
    uLocal();
    cache.subs.delete(wrappedCb);
    if (cache.subs.size === 0 && cache.unsubSnap) {
      cache.idleTimer = setTimeout(() => {
        if (cache.subs.size === 0) {
          cache.unsubSnap?.();
          cache.unsubSnap = null;
          cache.boundDb = null;
        }
        cache.idleTimer = null;
      }, 20_000);
    }
  };
}

async function writeV3WithMirror(
  koleksi: string,
  label: string,
  primaryWrite: (db: Firestore) => Promise<unknown>,
  mirrorEntries: Record<string, unknown>,
) {
  await resilientMirrorWrite({
    db: dbOrNull(),
    tier: "v3",
    koleksi,
    label,
    primaryWrite,
    mirrorEntries,
  });
}

// ---------- 1. Psikotes Records ----------
export function dengarSemuaPsikotesRecords(cb: (m: Map<string, PsikotesRecord>) => void): Unsubscribe {
  return subscribeRecordMap<PsikotesRecord>(KOLEKSI_V3.psikotes, LOCAL_KEYS.psikotes, "psikotes_v3", cb);
}

export function dengarPsikotesSiswa(siswaId: string, cb: (rec?: PsikotesRecord) => void): Unsubscribe {
  return dengarSemuaPsikotesRecords((m) => cb(m.get(siswaId)));
}

export async function simpanPsikotesRecord(rec: PsikotesRecord) {
  const cur = readLocal<Record<string, PsikotesRecord>>(LOCAL_KEYS.psikotes, {});
  cur[rec.siswaId] = rec;
  writeLocal(LOCAL_KEYS.psikotes, "psikotes_v3", cur);

  await writeV3WithMirror(
    KOLEKSI_V3.psikotes,
    "psikotes",
    (db) => setDoc(doc(db, KOLEKSI_V3.psikotes, rec.siswaId), stripUndefined(rec), { merge: true }),
    { [rec.siswaId]: stripUndefined(rec) },
  );
}

export async function imporPsikotesRecordBatch(items: PsikotesRecord[]) {
  const cur = readLocal<Record<string, PsikotesRecord>>(LOCAL_KEYS.psikotes, {});
  const mirrorEntries: Record<string, PsikotesRecord> = {};
  for (const r of items) {
    const clean = stripUndefined(r);
    cur[r.siswaId] = clean;
    mirrorEntries[r.siswaId] = clean;
  }
  writeLocal(LOCAL_KEYS.psikotes, "psikotes_v3", cur);

  await writeV3WithMirror(
    KOLEKSI_V3.psikotes,
    "psikotes_batch",
    async (db) => {
      for (let i = 0; i < items.length; i += 400) {
        const batch = writeBatch(db);
        for (const r of items.slice(i, i + 400)) {
          batch.set(doc(db, KOLEKSI_V3.psikotes, r.siswaId), stripUndefined(r), { merge: true });
        }
        await batch.commit();
      }
    },
    mirrorEntries,
  );
}

// ---------- 2. Well-Being Check-Ins & Safe Counseling Booking (Strict BK-Only) ----------
export async function simpanWellbeingCheckin(item: Omit<WellbeingCheckin, "id">) {
  const id = `wb-${item.siswaId}-${Date.now()}`;
  const full: WellbeingCheckin = stripUndefined({ ...item, id });
  const cur = readLocal<WellbeingCheckin[]>(LOCAL_KEYS.wellbeing, []);
  writeLocal(LOCAL_KEYS.wellbeing, "wellbeing", [full, ...cur]);

  await writeV3WithMirror(
    KOLEKSI_V3.wellbeing,
    "wellbeing",
    (db) => setDoc(doc(db, KOLEKSI_V3.wellbeing, id), full),
    { [id]: full },
  );
  return full;
}

export async function updateWellbeingBookingStatus(
  id: string,
  bookingStatus: NonNullable<WellbeingCheckin["bookingStatus"]>,
) {
  const cur = readLocal<WellbeingCheckin[]>(LOCAL_KEYS.wellbeing, []);
  const updated = cur.map((w) => (w.id === id ? { ...w, bookingStatus } : w));
  writeLocal(LOCAL_KEYS.wellbeing, "wellbeing", updated);
  const found = updated.find((w) => w.id === id);
  await writeV3WithMirror(
    KOLEKSI_V3.wellbeing,
    "wellbeing_status",
    (db) => updateDoc(doc(db, KOLEKSI_V3.wellbeing, id), { bookingStatus }),
    found ? { [id]: found } : { [id]: { id, bookingStatus } },
  );
}

/** Hanya untuk Guru BK (strict isolation dari wali_kelas & siswa lain). */
export function dengarWellbeingBK(cb: (items: WellbeingCheckin[]) => void): Unsubscribe {
  return subscribeArray<WellbeingCheckin>(
    KOLEKSI_V3.wellbeing,
    LOCAL_KEYS.wellbeing,
    "wellbeing",
    (arr) => cb([...arr].sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
  );
}

/** Siswa hanya membaca check-in dirinya sendiri. */
export function dengarWellbeingSiswa(siswaId: string, cb: (items: WellbeingCheckin[]) => void): Unsubscribe {
  const emitLocal = () =>
    cb(
      readLocal<WellbeingCheckin[]>(LOCAL_KEYS.wellbeing, [])
        .filter((x) => x.siswaId === siswaId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  const uLocal = subChannel("wellbeing", emitLocal);
  const db = dbOrNull();
  if (!db) {
    emitLocal();
    return uLocal;
  }
  const q = query(collection(db, KOLEKSI_V3.wellbeing), where("siswaId", "==", siswaId));
  const uSnap = resilientSubscribeWithMirror<WellbeingCheckin>({
    db,
    tier: "v3",
    koleksi: KOLEKSI_V3.wellbeing,
    attachPrimary: (_onFallback, onOtherError) =>
      onSnapshot(
        q,
        (s) => {
          const docs = s.docs
            .map((d) => ({ ...(d.data() as WellbeingCheckin), id: d.id }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          cb(docs.length ? docs : readLocal<WellbeingCheckin[]>(LOCAL_KEYS.wellbeing, []).filter((x) => x.siswaId === siswaId));
        },
        (err) => onOtherError(err),
      ),
    onMirrorData: (items) => {
      const docs = Object.entries(items)
        .map(([id, v]) => ({ ...(v as WellbeingCheckin), id }))
        .filter((x) => x.siswaId === siswaId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (docs.length) cb(docs);
      else emitLocal();
    },
    onTransientError: () => emitLocal(),
  });
  return () => {
    uLocal();
    uSnap();
  };
}

// ---------- 3. Parent Alignment Hub ----------
export function hitungExpectationGap(params: {
  parentExpectedPath: string;
  studentPrimaryPath?: string;
  allowedRadius: ParentAlignment["allowedRadius"];
  targetProvinsiP1?: string;
  maxAffordableUkt: number;
  targetUktMax?: number;
  hasKipkEligibility?: boolean;
}): ParentAlignment["expectationGapLevel"] {
  let gapPoints = 0;
  if (
    params.studentPrimaryPath &&
    params.parentExpectedPath &&
    !params.parentExpectedPath.toLowerCase().includes(params.studentPrimaryPath.toLowerCase())
  ) {
    gapPoints += 2;
  }
  if (params.targetProvinsiP1) {
    const isJabar = params.targetProvinsiP1 === "Jawa Barat";
    const isJawa = ["Jawa Barat", "DKI Jakarta", "Banten", "Jawa Tengah", "DI Yogyakarta", "Jawa Timur"].includes(
      params.targetProvinsiP1,
    );
    if (params.allowedRadius === "dalam_kota" && !isJabar) gapPoints += 2;
    else if (params.allowedRadius === "jawa_barat" && !isJabar) gapPoints += 2;
    else if (params.allowedRadius === "pulau_jawa" && !isJawa) gapPoints += 2;
  }
  if (
    !params.hasKipkEligibility &&
    params.targetUktMax &&
    params.maxAffordableUkt > 0 &&
    params.targetUktMax > params.maxAffordableUkt * 1.5
  ) {
    gapPoints += 2;
  }
  return gapPoints >= 3 ? "high_gap" : gapPoints >= 1 ? "moderate_gap" : "aligned";
}

export function dengarSemuaParentAlignment(cb: (m: Map<string, ParentAlignment>) => void): Unsubscribe {
  return subscribeRecordMap<ParentAlignment>(
    KOLEKSI_V3.parentAlignment,
    LOCAL_KEYS.parentAlignment,
    "parent_alignment",
    cb,
  );
}

export async function simpanParentAlignment(item: ParentAlignment) {
  const clean = stripUndefined(item);
  const cur = readLocal<Record<string, ParentAlignment>>(LOCAL_KEYS.parentAlignment, {});
  cur[clean.siswaId] = clean;
  writeLocal(LOCAL_KEYS.parentAlignment, "parent_alignment", cur);

  await writeV3WithMirror(
    KOLEKSI_V3.parentAlignment,
    "parent_alignment",
    (db) => setDoc(doc(db, KOLEKSI_V3.parentAlignment, clean.siswaId), clean, { merge: true }),
    { [clean.siswaId]: clean },
  );
}

// ---------- 4. SNBT Strategy Plans & Alternative Pathways ----------
export function dengarSemuaSnbtPlans(cb: (m: Map<string, SnbtStrategyPlan>) => void): Unsubscribe {
  return subscribeRecordMap<SnbtStrategyPlan>(
    KOLEKSI_V3.snbtPlans,
    LOCAL_KEYS.snbtPlans,
    "snbt_plans",
    cb,
  );
}

export async function simpanSnbtPlan(plan: SnbtStrategyPlan) {
  const clean = stripUndefined(plan);
  const cur = readLocal<Record<string, SnbtStrategyPlan>>(LOCAL_KEYS.snbtPlans, {});
  cur[clean.siswaId] = clean;
  writeLocal(LOCAL_KEYS.snbtPlans, "snbt_plans", cur);

  await writeV3WithMirror(
    KOLEKSI_V3.snbtPlans,
    "snbt_plans",
    (db) => setDoc(doc(db, KOLEKSI_V3.snbtPlans, clean.siswaId), clean, { merge: true }),
    { [clean.siswaId]: clean },
  );
}

export function dengarSemuaAlternativePathways(
  cb: (m: Map<string, AlternativePathway>) => void,
): Unsubscribe {
  return subscribeRecordMap<AlternativePathway>(
    KOLEKSI_V3.alternativePathways,
    LOCAL_KEYS.alternativePathways,
    "alt_pathways",
    cb,
  );
}

export async function simpanAlternativePathway(item: AlternativePathway) {
  const clean = stripUndefined(item);
  const cur = readLocal<Record<string, AlternativePathway>>(LOCAL_KEYS.alternativePathways, {});
  cur[clean.siswaId] = clean;
  writeLocal(LOCAL_KEYS.alternativePathways, "alt_pathways", cur);

  await writeV3WithMirror(
    KOLEKSI_V3.alternativePathways,
    "alt_pathways",
    (db) => setDoc(doc(db, KOLEKSI_V3.alternativePathways, clean.siswaId), clean, { merge: true }),
    { [clean.siswaId]: clean },
  );
}

// ---------- 5. Campus Financing & Live Sync Staging Queue ----------
export function dengarSemuaProdiFinance(cb: (m: Map<string, PtnProdiFinance>) => void): Unsubscribe {
  return subscribeRecordMap<PtnProdiFinance>(
    KOLEKSI_V3.ptnFinance,
    LOCAL_KEYS.ptnFinance,
    "ptn_finance",
    cb,
  );
}

export async function simpanProdiFinance(item: PtnProdiFinance) {
  const clean = stripUndefined(item);
  const cur = readLocal<Record<string, PtnProdiFinance>>(LOCAL_KEYS.ptnFinance, {});
  cur[clean.prodiId] = clean;
  writeLocal(LOCAL_KEYS.ptnFinance, "ptn_finance", cur);

  await writeV3WithMirror(
    KOLEKSI_V3.ptnFinance,
    "ptn_finance",
    (db) => setDoc(doc(db, KOLEKSI_V3.ptnFinance, clean.prodiId), clean, { merge: true }),
    { [clean.prodiId]: clean },
  );
}

export function dengarStagingLiveSync(cb: (items: LiveSyncStagingItem[]) => void): Unsubscribe {
  return subscribeArray<LiveSyncStagingItem>(
    KOLEKSI_V3.liveSyncStaging,
    LOCAL_KEYS.liveSyncStaging,
    "staging",
    (arr) => cb([...arr].sort((a, b) => b.stagedAt.localeCompare(a.stagedAt))),
  );
}

export async function tambahStagingLiveSync(items: Omit<LiveSyncStagingItem, "id">[]) {
  const stamped = items.map((x, idx) =>
    stripUndefined({ ...x, id: `stg-${x.prodiId}-${Date.now()}-${idx}` }),
  );
  const cur = readLocal<LiveSyncStagingItem[]>(LOCAL_KEYS.liveSyncStaging, []);
  writeLocal(LOCAL_KEYS.liveSyncStaging, "staging", [...stamped, ...cur]);

  await writeV3WithMirror(
    KOLEKSI_V3.liveSyncStaging,
    "staging",
    async (db) => {
      const batch = writeBatch(db);
      for (const s of stamped) batch.set(doc(db, KOLEKSI_V3.liveSyncStaging, s.id), s);
      await batch.commit();
    },
    Object.fromEntries(stamped.map((s) => [s.id, s])),
  );
  return stamped;
}

export async function setStatusStaging(id: string, status: LiveSyncStagingItem["status"]) {
  const cur = readLocal<LiveSyncStagingItem[]>(LOCAL_KEYS.liveSyncStaging, []);
  const updated = cur.map((s) => (s.id === id ? { ...s, status } : s));
  writeLocal(LOCAL_KEYS.liveSyncStaging, "staging", updated);
  const found = updated.find((s) => s.id === id);
  await writeV3WithMirror(
    KOLEKSI_V3.liveSyncStaging,
    "staging_status",
    (db) => updateDoc(doc(db, KOLEKSI_V3.liveSyncStaging, id), { status }),
    found ? { [id]: found } : { [id]: { id, status } },
  );
}

// ---------- 6. Counseling Logs & Monitoring Rooms v3 ----------
export function dengarCounselingLogs(cb: (items: CounselingLog[]) => void, isBK: boolean): Unsubscribe {
  return subscribeArray<CounselingLog>(
    KOLEKSI_V3.counselingLogs,
    LOCAL_KEYS.counselingLogs,
    "counseling_logs",
    cb,
    isBK ? undefined : (x) => !x.isSensitiveBkOnly,
  );
}

export async function simpanCounselingLog(item: Omit<CounselingLog, "id">) {
  const full: CounselingLog = stripUndefined({ ...item, id: `clog-${item.siswaId}-${Date.now()}` });
  const cur = readLocal<CounselingLog[]>(LOCAL_KEYS.counselingLogs, []);
  writeLocal(LOCAL_KEYS.counselingLogs, "counseling_logs", [full, ...cur]);

  await writeV3WithMirror(
    KOLEKSI_V3.counselingLogs,
    "counseling_logs",
    (db) => setDoc(doc(db, KOLEKSI_V3.counselingLogs, full.id), full),
    { [full.id]: full },
  );
  return full;
}

export function dengarMonitoringRoomsV3(cb: (items: MonitoringRoom[]) => void, isBK: boolean): Unsubscribe {
  return subscribeArray<MonitoringRoom>(
    KOLEKSI_V3.rooms,
    LOCAL_KEYS.rooms,
    "rooms_v3",
    cb,
    isBK ? undefined : (r) => r.visibility === "walas_shared",
  );
}

export async function simpanMonitoringRoomV3(room: Omit<MonitoringRoom, "id">) {
  const full: MonitoringRoom = stripUndefined({ ...room, id: `room-${Date.now()}` });
  const cur = readLocal<MonitoringRoom[]>(LOCAL_KEYS.rooms, []);
  writeLocal(LOCAL_KEYS.rooms, "rooms_v3", [...cur, full]);
  await writeV3WithMirror(
    KOLEKSI_V3.rooms,
    "rooms_v3",
    (db) => setDoc(doc(db, KOLEKSI_V3.rooms, full.id), full),
    { [full.id]: full },
  );
  return full;
}

/** Menghitung flag perawatan & silent struggle (hanya untuk pengelompokan BK/Pemantauan). */
export function hitungCareFlagsSiswa(
  siswaId: string,
  wellbeing: WellbeingCheckin[],
  parentAlign?: ParentAlignment,
): CareFlag[] {
  const flags: CareFlag[] = [];
  const wbSiswa = wellbeing.filter((w) => w.siswaId === siswaId);
  const latest = wbSiswa[0];
  const lowMoodCount = wbSiswa.slice(0, 4).filter((w) => w.moodLevel <= 2).length;
  if (latest && latest.moodLevel <= 2) flags.push("high_stress");
  if (lowMoodCount >= 2 || (latest && latest.selfEfficacyScore <= 2)) flags.push("silent_struggle");
  if (parentAlign?.expectationGapLevel === "high_gap") flags.push("parent_gap");
  if (parentAlign?.isFirstGenCollege) flags.push("first_gen");
  return flags;
}
