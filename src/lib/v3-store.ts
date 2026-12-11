// Layer Store & Sinkronisasi Cloud/Local untuk Koleksi SMART SNBP AI v3.0
import { getFirebaseClient, stripUndefined } from "@/lib/firebase";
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

if (typeof window !== "undefined") {
  window.addEventListener("storage", (ev) => {
    if (!ev.key) return;
    const ch = KEY_TO_CHANNEL[ev.key];
    if (ch) notifyV3(ch);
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
  const emitLocal = () => cb(new Map(Object.entries(readLocal<Record<string, T>>(localKey, {}))));
  const uLocal = subChannel(channel, emitLocal);
  const db = dbOrNull();
  if (!db) {
    emitLocal();
    return uLocal;
  }
  const uSnap = onSnapshot(
    collection(db, koleksi),
    (s) => {
      const merged = readLocal<Record<string, T>>(localKey, {});
      s.docs.forEach((d) => {
        merged[d.id] = d.data() as T;
      });
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(localKey, JSON.stringify(merged));
        } catch {}
      }
      cb(new Map(Object.entries(merged)));
    },
    () => emitLocal(),
  );
  return () => {
    uLocal();
    uSnap();
  };
}

function subscribeArray<T extends { id?: string }>(
  koleksi: string,
  localKey: string,
  channel: string,
  cb: (items: T[]) => void,
  filterFn?: (x: T) => boolean,
): Unsubscribe {
  const apply = (list: T[]) => cb(filterFn ? list.filter(filterFn) : list);
  const emitLocal = () => apply(readLocal<T[]>(localKey, []));
  const uLocal = subChannel(channel, emitLocal);
  const db = dbOrNull();
  if (!db) {
    emitLocal();
    return uLocal;
  }
  const uSnap = onSnapshot(
    collection(db, koleksi),
    (s) => {
      const docs = s.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
      if (docs.length > 0 && !filterFn) {
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(localKey, JSON.stringify(docs));
          } catch {}
        }
        apply(docs);
      } else if (docs.length > 0) {
        apply(docs);
      } else {
        emitLocal();
      }
    },
    () => emitLocal(),
  );
  return () => {
    uLocal();
    uSnap();
  };
}

async function safeFirestoreWrite(label: string, fn: (db: Firestore) => Promise<unknown>) {
  const db = dbOrNull();
  if (!db) return;
  try {
    await fn(db);
  } catch (err) {
    console.warn(`[v3-store:${label}]`, err);
  }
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

  await safeFirestoreWrite("psikotes", (db) =>
    setDoc(doc(db, KOLEKSI_V3.psikotes, rec.siswaId), stripUndefined(rec), { merge: true }),
  );
}

export async function imporPsikotesRecordBatch(items: PsikotesRecord[]) {
  const cur = readLocal<Record<string, PsikotesRecord>>(LOCAL_KEYS.psikotes, {});
  for (const r of items) cur[r.siswaId] = r;
  writeLocal(LOCAL_KEYS.psikotes, "psikotes_v3", cur);

  await safeFirestoreWrite("psikotes_batch", async (db) => {
    for (let i = 0; i < items.length; i += 400) {
      const batch = writeBatch(db);
      for (const r of items.slice(i, i + 400)) {
        batch.set(doc(db, KOLEKSI_V3.psikotes, r.siswaId), stripUndefined(r), { merge: true });
      }
      await batch.commit();
    }
  });
}

// ---------- 2. Well-Being Check-Ins & Safe Counseling Booking (Strict BK-Only) ----------
export async function simpanWellbeingCheckin(item: Omit<WellbeingCheckin, "id">) {
  const id = `wb-${item.siswaId}-${Date.now()}`;
  const full: WellbeingCheckin = stripUndefined({ ...item, id });
  const cur = readLocal<WellbeingCheckin[]>(LOCAL_KEYS.wellbeing, []);
  writeLocal(LOCAL_KEYS.wellbeing, "wellbeing", [full, ...cur]);

  await safeFirestoreWrite("wellbeing", (db) => setDoc(doc(db, KOLEKSI_V3.wellbeing, id), full));
  return full;
}

export async function updateWellbeingBookingStatus(
  id: string,
  bookingStatus: NonNullable<WellbeingCheckin["bookingStatus"]>,
) {
  const cur = readLocal<WellbeingCheckin[]>(LOCAL_KEYS.wellbeing, []);
  writeLocal(
    LOCAL_KEYS.wellbeing,
    "wellbeing",
    cur.map((w) => (w.id === id ? { ...w, bookingStatus } : w)),
  );
  await safeFirestoreWrite("wellbeing_status", (db) =>
    updateDoc(doc(db, KOLEKSI_V3.wellbeing, id), { bookingStatus }),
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
  const uSnap = onSnapshot(
    q,
    (s) => {
      const docs = s.docs
        .map((d) => ({ ...(d.data() as WellbeingCheckin), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      cb(docs.length ? docs : readLocal<WellbeingCheckin[]>(LOCAL_KEYS.wellbeing, []).filter((x) => x.siswaId === siswaId));
    },
    () => emitLocal(),
  );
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

  await safeFirestoreWrite("parent_alignment", (db) =>
    setDoc(doc(db, KOLEKSI_V3.parentAlignment, clean.siswaId), clean, { merge: true }),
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

  await safeFirestoreWrite("snbt_plans", (db) =>
    setDoc(doc(db, KOLEKSI_V3.snbtPlans, clean.siswaId), clean, { merge: true }),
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

  await safeFirestoreWrite("alt_pathways", (db) =>
    setDoc(doc(db, KOLEKSI_V3.alternativePathways, clean.siswaId), clean, { merge: true }),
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

  await safeFirestoreWrite("ptn_finance", (db) =>
    setDoc(doc(db, KOLEKSI_V3.ptnFinance, clean.prodiId), clean, { merge: true }),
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

  await safeFirestoreWrite("staging", async (db) => {
    const batch = writeBatch(db);
    for (const s of stamped) batch.set(doc(db, KOLEKSI_V3.liveSyncStaging, s.id), s);
    await batch.commit();
  });
  return stamped;
}

export async function setStatusStaging(id: string, status: LiveSyncStagingItem["status"]) {
  const cur = readLocal<LiveSyncStagingItem[]>(LOCAL_KEYS.liveSyncStaging, []);
  writeLocal(
    LOCAL_KEYS.liveSyncStaging,
    "staging",
    cur.map((s) => (s.id === id ? { ...s, status } : s)),
  );
  await safeFirestoreWrite("staging_status", (db) =>
    updateDoc(doc(db, KOLEKSI_V3.liveSyncStaging, id), { status }),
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

  await safeFirestoreWrite("counseling_logs", (db) =>
    setDoc(doc(db, KOLEKSI_V3.counselingLogs, full.id), full),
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
  await safeFirestoreWrite("rooms_v3", (db) => setDoc(doc(db, KOLEKSI_V3.rooms, full.id), full));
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
