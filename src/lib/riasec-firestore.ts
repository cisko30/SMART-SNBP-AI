// Lapisan data Firestore untuk modul v2.0 (PRD bagian 10) dengan cache lokal fallback + sinkronisasi real-time.
import { getFirebaseClient, stripUndefined } from "@/lib/firebase";
import { resilientMirrorWrite, resilientSubscribeWithMirror } from "@/lib/firestore-resilient";
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  query,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import type { Konsistensi, Skor } from "./riasec";
import type { Jalur, StatusEligible, SubKelompok, TahapSeleksi } from "./seleksi";
import type { FilterPemantauan, StatusKonseling } from "./pemantauan-filter";

export const KOLEKSI = {
  sesi: "riasecSesi",
  hasil: "riasecHasil",
  psikotes: "psikotes",
  seleksi: "seleksiStatus",
  konseling: "konseling",
  ruang: "ruangTersimpan",
  persetujuan: "persetujuan",
  prodi: "prodi",
} as const;

export interface RiasecSesi {
  id?: string;
  tingkat: "X" | "XI" | "XII";
  rombel: string[];
  versiInstrumen: string;
  dibuka: Timestamp;
  ditutup: Timestamp;
  dibuatOleh: string;
  aktif: boolean;
}

export interface RiasecHasilDoc {
  id?: string;
  siswaId: string;
  sesiId: string | null;
  tingkat: "X" | "XI" | "XII";
  tanggal: Timestamp;
  jawaban: Record<string, number>;
  skorMentah: Skor;
  skor: Skor;
  kode: string;
  diferensiasi: number;
  konsistensi: Konsistensi;
  durasiDetik: number;
  flagTesUlang: boolean;
  sumber: "aplikasi" | "impor";
  versiInstrumen: string;
}

export interface PsikotesDoc {
  lembaga: string;
  tanggal: Timestamp;
  minat: Record<string, number | string>;
  bakat: Record<string, number | string>;
  kapasitasIntelektual: number | string | null;
  fileAsli?: string | null;
}

export interface RiwayatSeleksi {
  waktu: Timestamp;
  oleh: string;
  dari: string;
  ke: string;
  catatan?: string;
}

export interface SeleksiStatusDoc {
  siswaId: string;
  statusEligible: StatusEligible;
  subKelompok: SubKelompok;
  tahapSeleksi: TahapSeleksi;
  jalurRencana: Jalur[];
  hasilAkhir?: string | null;
  prodiDiterima?: string | null;
  tanggalPengumuman?: Timestamp | null;
  dikoreksiManual?: boolean;
  riwayat: RiwayatSeleksi[];
}

export interface KonselingDoc {
  id?: string;
  siswaId: string;
  tanggal: Timestamp;
  jenis: "individu" | "kelompok";
  topik: string;
  catatan: string;
  kerahasiaan: "umum" | "rahasia";
  status: StatusKonseling;
  tindakLanjut?: string;
  oleh: string;
}

export interface RuangTersimpanDoc {
  id?: string;
  nama: string;
  filter: FilterPemantauan;
  pemilik: string;
  dibagikanKe: string[];
}

export interface PersetujuanDoc {
  ortuSetuju: boolean;
  tanggal: Timestamp;
  cakupan: ("konseling" | "riset")[];
}

export interface KodeProdiOverride {
  kodeRiasec: string;
  kodeRiasecSumber: "otomatis" | "manual";
}

function dbOrNull(): Firestore | null {
  return getFirebaseClient().db;
}

export function toMillisSafe(
  t: Timestamp | { seconds?: number; toMillis?: () => number } | number | undefined | null,
): number {
  if (!t) return 0;
  if (typeof t === "number") return t;
  if (typeof (t as Timestamp).toMillis === "function") return (t as Timestamp).toMillis();
  if (typeof (t as { seconds?: number }).seconds === "number") {
    return ((t as { seconds: number }).seconds ?? 0) * 1000;
  }
  return 0;
}

function reviverTimestamp(val: unknown): unknown {
  if (val === null || typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map(reviverTimestamp);
  const o = val as Record<string, unknown>;
  if (typeof o.__tsMs === "number") return Timestamp.fromMillis(o.__tsMs);
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v !== null && typeof v === "object") {
      o[k] = reviverTimestamp(v);
    }
  }
  return o;
}

function replacerTimestamp(val: unknown): unknown {
  if (val === null || typeof val !== "object") return val;
  if (val instanceof Timestamp) return { __tsMs: val.toMillis() };
  const maybeTs = val as { toMillis?: () => number };
  if (typeof maybeTs.toMillis === "function") {
    return { __tsMs: maybeTs.toMillis() };
  }
  if (Array.isArray(val)) return val.map(replacerTimestamp);
  const o = val as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(o)) {
    out[k] = replacerTimestamp(o[k]);
  }
  return out;
}

function readRawJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return reviverTimestamp(JSON.parse(raw)) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, val: unknown, skipTsWalk = false) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(skipTsWalk ? val : replacerTimestamp(val)));
  } catch {
    // ignore storage quota errors
  }
}

// Local fallback stores agar perubahan selalu cepat, konsisten antar halaman, dan aman offline
const LOCAL_HASIL_KEY = "smartsnbp.v2.riasec_hasil.v1";
const LOCAL_PRODI_KEY = "smartsnbp.v2.prodi_riasec.v1";
const LOCAL_SESI_KEY = "smartsnbp.v2.riasec_sesi.v1";
const LOCAL_SELEKSI_KEY = "smartsnbp.v2.seleksi.v1";
const LOCAL_KONSELING_KEY = "smartsnbp.v2.konseling.v1";
const LOCAL_RUANG_KEY = "smartsnbp.v2.ruang.v1";
const LOCAL_PERSETUJUAN_KEY = "smartsnbp.v2.persetujuan.v1";
const LOCAL_PSIKOTES_KEY = "smartsnbp.v2.psikotes.v1";

const channelListeners = new Map<string, Set<() => void>>();
const seleksiSyncListeners = new Set<() => void>();
export function subscribeSeleksiSync(fn: () => void): () => void {
  seleksiSyncListeners.add(fn);
  return () => {
    seleksiSyncListeners.delete(fn);
  };
}
function notifySeleksiSync() {
  seleksiSyncListeners.forEach((fn) => fn());
}

function addChannelListener(channel: string, fn: () => void): () => void {
  const set = channelListeners.get(channel) ?? new Set<() => void>();
  set.add(fn);
  channelListeners.set(channel, set);
  return () => {
    set.delete(fn);
  };
}
function notifyChannel(channel: string) {
  channelListeners.get(channel)?.forEach((fn) => fn());
}

interface SharedStream<T> {
  initialized: boolean;
  value: T;
  subs: Set<(v: T) => void>;
  unsubSnap: Unsubscribe | null;
  boundDb: Firestore | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

function subscribeSharedStream<T>(
  stream: SharedStream<T>,
  loadInitial: () => T,
  channel: string,
  refreshFromMem: () => T,
  attachFirestore: ((db: Firestore, publish: (next: T) => void) => Unsubscribe) | null,
  cb: (v: T) => void,
): Unsubscribe {
  if (!stream.initialized) {
    stream.value = loadInitial();
    stream.initialized = true;
  }
  if (stream.idleTimer) {
    clearTimeout(stream.idleTimer);
    stream.idleTimer = null;
  }
  const publish = (next: T) => {
    stream.value = next;
    stream.subs.forEach((fn) => fn(next));
  };

  stream.subs.add(cb);
  cb(stream.value);

  const unsubLocal = addChannelListener(channel, () => publish(refreshFromMem()));
  const db = dbOrNull();
  if (db && attachFirestore && (!stream.unsubSnap || stream.boundDb !== db)) {
    stream.unsubSnap?.();
    stream.boundDb = db;
    stream.unsubSnap = attachFirestore(db, publish);
  }

  return () => {
    unsubLocal();
    stream.subs.delete(cb);
    if (stream.subs.size === 0 && stream.unsubSnap) {
      stream.idleTimer = setTimeout(() => {
        if (stream.subs.size === 0) {
          stream.unsubSnap?.();
          stream.unsubSnap = null;
          stream.boundDb = null;
        }
        stream.idleTimer = null;
      }, 20_000);
    }
  };
}

const hasilStream: SharedStream<RiasecHasilDoc[]> = { initialized: false, value: [], subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };
const sesiStream: SharedStream<RiasecSesi[]> = { initialized: false, value: [], subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };
const psikotesStream: SharedStream<Map<string, PsikotesDoc>> = { initialized: false, value: new Map(), subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };
const seleksiStream: SharedStream<Map<string, SeleksiStatusDoc>> = { initialized: false, value: new Map(), subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };
const konselingAllStream: SharedStream<KonselingDoc[]> = { initialized: false, value: [], subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };
const konselingUmumStream: SharedStream<KonselingDoc[]> = { initialized: false, value: [], subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };
const persetujuanStream: SharedStream<Map<string, PersetujuanDoc>> = { initialized: false, value: new Map(), subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };
const prodiKodeStream: SharedStream<Map<string, KodeProdiOverride>> = { initialized: false, value: new Map(), subs: new Set(), unsubSnap: null, boundDb: null, idleTimer: null };

function readLocalHasil(): RiasecHasilDoc[] {
  const arr = readLocalJson<(RiasecHasilDoc & { tanggalMs?: number })[]>(LOCAL_HASIL_KEY, []);
  return arr.map((x) => ({
    ...x,
    tanggal: x.tanggal instanceof Timestamp ? x.tanggal : Timestamp.fromMillis(x.tanggalMs ?? Date.now()),
  }));
}

function writeLocalHasil(items: RiasecHasilDoc[]) {
  hasilStream.value = items;
  hasilStream.initialized = true;
  writeLocalJson(LOCAL_HASIL_KEY, items);
  notifyChannel("hasil");
}

function readLocalRecord<T>(key: string): Record<string, T> {
  return readLocalJson<Record<string, T>>(key, {});
}

function writeLocalRecord<T>(key: string, channel: string, rec: Record<string, T>) {
  writeLocalJson(key, rec);
  if (key === LOCAL_SELEKSI_KEY) {
    seleksiStream.value = new Map(Object.entries(rec as unknown as Record<string, SeleksiStatusDoc>));
    seleksiStream.initialized = true;
    notifySeleksiSync();
  }
  notifyChannel(channel);
}

/** Membaca koreksi manual status Eligible/Tidak Eligible BK secara sinkron untuk modul v1 & v2. */
export function getManualSeleksiOverrides(): Map<string, SeleksiStatusDoc> {
  const entries = seleksiStream.initialized
    ? Array.from(seleksiStream.value.entries())
    : Object.entries(readLocalRecord<SeleksiStatusDoc>(LOCAL_SELEKSI_KEY));
  const out = new Map<string, SeleksiStatusDoc>();
  for (const [id, doc] of entries) {
    if (doc?.dikoreksiManual) out.set(id, doc);
  }
  return out;
}

let prodiOverrideMemCache: Map<string, KodeProdiOverride> | null = null;

export function getCachedProdiOverrides(): Map<string, KodeProdiOverride> {
  if (!prodiOverrideMemCache) {
    prodiOverrideMemCache = new Map(Object.entries(readRawJson<Record<string, KodeProdiOverride>>(LOCAL_PRODI_KEY, {})));
  }
  return prodiOverrideMemCache;
}

function saveCachedProdiOverrides(m: Map<string, KodeProdiOverride>) {
  prodiOverrideMemCache = m;
  prodiKodeStream.value = m;
  prodiKodeStream.initialized = true;
  writeLocalJson(LOCAL_PRODI_KEY, Object.fromEntries(m), true);
}

// ---------- RIASEC ----------
export async function simpanHasilRiasec(h: Omit<RiasecHasilDoc, "id" | "tanggal">) {
  const now = Timestamp.now();
  const localItem: RiasecHasilDoc = { ...h, id: `local-${Date.now()}`, tanggal: now };
  writeLocalHasil([...readLocalHasil(), localItem]);

  const db = dbOrNull();
  if (!db) return localItem;
  const payload = stripUndefined({ ...h, tanggal: now });
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.hasil,
    label: "simpanHasilRiasec",
    primaryWrite: (client) => addDoc(collection(client, KOLEKSI.hasil), payload),
    mirrorEntries: { [localItem.id!]: { ...payload, id: localItem.id } },
  });
  return localItem;
}

export function dengarHasilSiswa(siswaId: string, cb: (h: RiasecHasilDoc[]) => void): Unsubscribe {
  const emitLocal = () => {
    const filtered = readLocalHasil()
      .filter((x) => x.siswaId === siswaId)
      .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
    cb(filtered);
  };

  const db = dbOrNull();
  const unsubLocal = addChannelListener("hasil", emitLocal);
  if (!db) {
    emitLocal();
    return unsubLocal;
  }

  const q = query(collection(db, KOLEKSI.hasil), where("siswaId", "==", siswaId));
  const unsubSnap = resilientSubscribeWithMirror<RiasecHasilDoc>({
    db,
    tier: "v2",
    koleksi: KOLEKSI.hasil,
    attachPrimary: (_onFallback, onOtherError) =>
      onSnapshot(
        q,
        (s) => {
          const docs = s.docs
            .map((d) => ({ id: d.id, ...(d.data() as RiasecHasilDoc) }))
            .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
          if (docs.length > 0) cb(docs);
          else emitLocal();
        },
        (err) => onOtherError(err),
      ),
    onMirrorData: (items) => {
      const docs = Object.entries(items)
        .map(([id, v]) => ({ ...(v as RiasecHasilDoc), id }))
        .filter((x) => x.siswaId === siswaId)
        .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
      if (docs.length > 0) cb(docs);
      else emitLocal();
    },
    onTransientError: () => emitLocal(),
  });
  return () => {
    unsubLocal();
    unsubSnap();
  };
}

/** Khusus admin_bk / wali_kelas (dibatasi rules & UI). */
export function dengarSemuaHasil(cb: (h: RiasecHasilDoc[]) => void): Unsubscribe {
  const loadSorted = () =>
    readLocalHasil().sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
  return subscribeSharedStream(
    hasilStream,
    loadSorted,
    "hasil",
    () => (hasilStream.value.length ? hasilStream.value : loadSorted()),
    (db, publish) =>
      resilientSubscribeWithMirror<RiasecHasilDoc>({
        db,
        tier: "v2",
        koleksi: KOLEKSI.hasil,
        attachPrimary: (_onFallback, onOtherError) =>
          onSnapshot(
            collection(db, KOLEKSI.hasil),
            (s) => {
              if (s.docs.length === 0) return;
              const docs = s.docs
                .map((d) => ({ id: d.id, ...(d.data() as RiasecHasilDoc) }))
                .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
              if (!s.metadata.fromCache) writeLocalJson(LOCAL_HASIL_KEY, docs);
              publish(docs);
            },
            (err) => onOtherError(err),
          ),
        onMirrorData: (items, fromCache) => {
          const docs = Object.entries(items)
            .filter(([, v]) => v != null)
            .map(([id, v]) => ({ ...(v as RiasecHasilDoc), id }))
            .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
          if (docs.length === 0) return;
          if (!fromCache) writeLocalJson(LOCAL_HASIL_KEY, docs);
          publish(docs);
        },
      }),
    cb,
  );
}

export async function buatSesi(s: Omit<RiasecSesi, "id">) {
  const localItem: RiasecSesi = { ...s, id: `local-sesi-${Date.now()}` };
  const cur = readLocalJson<RiasecSesi[]>(LOCAL_SESI_KEY, []);
  writeLocalJson(LOCAL_SESI_KEY, [localItem, ...cur]);
  notifyChannel("sesi");

  const db = dbOrNull();
  if (!db) return localItem;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.sesi,
    label: "buatSesi",
    primaryWrite: (client) => addDoc(collection(client, KOLEKSI.sesi), stripUndefined(s)),
    mirrorEntries: { [localItem.id!]: stripUndefined(localItem) },
  });
  return localItem;
}

export async function tutupSesi(id: string) {
  const now = Timestamp.now();
  const cur = readLocalJson<RiasecSesi[]>(LOCAL_SESI_KEY, []);
  const next = cur.map((s) => (s.id === id ? { ...s, aktif: false, ditutup: now } : s));
  writeLocalJson(LOCAL_SESI_KEY, next);
  notifyChannel("sesi");

  const db = dbOrNull();
  if (!db) return;
  const found = next.find((s) => s.id === id);
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.sesi,
    label: "tutupSesi",
    primaryWrite: (client) =>
      id.startsWith("local-")
        ? Promise.resolve()
        : updateDoc(doc(client, KOLEKSI.sesi, id), { aktif: false, ditutup: now }),
    mirrorEntries: found ? { [id]: stripUndefined(found) } : undefined,
  });
}

export function dengarSesi(cb: (s: RiasecSesi[]) => void): Unsubscribe {
  const loadSorted = () =>
    readLocalJson<RiasecSesi[]>(LOCAL_SESI_KEY, []).sort(
      (a, b) => toMillisSafe(b.dibuka) - toMillisSafe(a.dibuka),
    );
  return subscribeSharedStream(
    sesiStream,
    loadSorted,
    "sesi",
    loadSorted,
    (db, publish) =>
      resilientSubscribeWithMirror<RiasecSesi>({
        db,
        tier: "v2",
        koleksi: KOLEKSI.sesi,
        attachPrimary: (_onFallback, onOtherError) =>
          onSnapshot(
            collection(db, KOLEKSI.sesi),
            (s) => {
              if (s.docs.length === 0) return;
              const list = s.docs
                .map((d) => ({ id: d.id, ...(d.data() as RiasecSesi) }))
                .sort((a, b) => toMillisSafe(b.dibuka) - toMillisSafe(a.dibuka));
              if (!s.metadata.fromCache) writeLocalJson(LOCAL_SESI_KEY, list);
              publish(list);
            },
            (err) => onOtherError(err),
          ),
        onMirrorData: (items, fromCache) => {
          const list = Object.entries(items)
            .filter(([, v]) => v != null)
            .map(([id, v]) => ({ ...(v as RiasecSesi), id }))
            .sort((a, b) => toMillisSafe(b.dibuka) - toMillisSafe(a.dibuka));
          if (list.length === 0) return;
          if (!fromCache) writeLocalJson(LOCAL_SESI_KEY, list);
          publish(list);
        },
      }),
    cb,
  );
}

/** Impor hasil psikotes/RIASEC lembaga secara batch (maks. 450 tulis per batch). */
export async function imporBatch(
  items: { psikotes?: [string, PsikotesDoc]; hasil?: Omit<RiasecHasilDoc, "id"> }[],
) {
  const psikoRec = readLocalRecord<PsikotesDoc>(LOCAL_PSIKOTES_KEY);
  const hasilCur = readLocalHasil();
  const mirrorPsiko: Record<string, PsikotesDoc> = {};
  const mirrorHasil: Record<string, RiasecHasilDoc> = {};
  for (const it of items) {
    if (it.psikotes) {
      psikoRec[it.psikotes[0]] = it.psikotes[1];
      mirrorPsiko[it.psikotes[0]] = stripUndefined(it.psikotes[1]);
    }
    if (it.hasil) {
      const id = `local-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const full = { ...it.hasil, id };
      hasilCur.push(full);
      mirrorHasil[id] = stripUndefined(full);
    }
  }
  writeLocalRecord(LOCAL_PSIKOTES_KEY, "psikotes", psikoRec);
  writeLocalHasil(hasilCur);

  const db = dbOrNull();
  if (!db) return;
  if (Object.keys(mirrorPsiko).length > 0) {
    await resilientMirrorWrite({
      db,
      tier: "v2",
      koleksi: KOLEKSI.psikotes,
      label: "imporBatch_psikotes",
      primaryWrite: async (client) => {
        const entries = items.filter((x) => x.psikotes);
        for (let i = 0; i < entries.length; i += 400) {
          const batch = writeBatch(client);
          for (const it of entries.slice(i, i + 400)) {
            if (it.psikotes) batch.set(doc(client, KOLEKSI.psikotes, it.psikotes[0]), stripUndefined(it.psikotes[1]), { merge: true });
          }
          await batch.commit();
        }
      },
      mirrorEntries: mirrorPsiko,
    });
  }
  if (Object.keys(mirrorHasil).length > 0) {
    await resilientMirrorWrite({
      db,
      tier: "v2",
      koleksi: KOLEKSI.hasil,
      label: "imporBatch_hasil",
      primaryWrite: async (client) => {
        const entries = items.filter((x) => x.hasil);
        for (let i = 0; i < entries.length; i += 400) {
          const batch = writeBatch(client);
          for (const it of entries.slice(i, i + 400)) {
            if (it.hasil) batch.set(doc(collection(client, KOLEKSI.hasil)), stripUndefined(it.hasil));
          }
          await batch.commit();
        }
      },
      mirrorEntries: mirrorHasil,
    });
  }
}

export function dengarPsikotes(cb: (m: Map<string, PsikotesDoc>) => void): Unsubscribe {
  const loadMap = () => new Map(Object.entries(readLocalRecord<PsikotesDoc>(LOCAL_PSIKOTES_KEY)));
  return subscribeSharedStream(
    psikotesStream,
    loadMap,
    "psikotes",
    loadMap,
    (db, publish) =>
      resilientSubscribeWithMirror<PsikotesDoc>({
        db,
        tier: "v2",
        koleksi: KOLEKSI.psikotes,
        attachPrimary: (_onFallback, onOtherError) =>
          onSnapshot(
            collection(db, KOLEKSI.psikotes),
            (s) => {
              if (s.docs.length === 0) return;
              const next = new Map(psikotesStream.value);
              s.docs.forEach((d) => next.set(d.id, d.data() as PsikotesDoc));
              if (!s.metadata.fromCache) writeLocalJson(LOCAL_PSIKOTES_KEY, Object.fromEntries(next));
              publish(next);
            },
            (err) => onOtherError(err),
          ),
        onMirrorData: (items, fromCache) => {
          const next = new Map(psikotesStream.value);
          for (const [k, v] of Object.entries(items)) {
            if (v != null) next.set(k, v);
          }
          if (!fromCache) writeLocalJson(LOCAL_PSIKOTES_KEY, Object.fromEntries(next));
          publish(next);
        },
      }),
    cb,
  );
}

// ---------- Seleksi ----------
export function dengarSeleksi(cb: (m: Map<string, SeleksiStatusDoc>) => void): Unsubscribe {
  const loadMap = () => new Map(Object.entries(readLocalRecord<SeleksiStatusDoc>(LOCAL_SELEKSI_KEY)));
  return subscribeSharedStream(
    seleksiStream,
    loadMap,
    "seleksi",
    loadMap,
    (db, publish) => {
      const publishSeleksi = (next: Map<string, SeleksiStatusDoc>) => {
        publish(next);
        notifySeleksiSync();
      };
      return resilientSubscribeWithMirror<SeleksiStatusDoc>({
        db,
        tier: "v2",
        koleksi: KOLEKSI.seleksi,
        attachPrimary: (_onFallback, onOtherError) =>
          onSnapshot(
            collection(db, KOLEKSI.seleksi),
            (s) => {
              if (s.docs.length === 0) return;
              const next = new Map(seleksiStream.value);
              s.docs.forEach((d) => next.set(d.id, d.data() as SeleksiStatusDoc));
              if (!s.metadata.fromCache) writeLocalJson(LOCAL_SELEKSI_KEY, Object.fromEntries(next));
              publishSeleksi(next);
            },
            (err) => onOtherError(err),
          ),
        onMirrorData: (items, fromCache) => {
          const next = new Map(seleksiStream.value);
          for (const [k, v] of Object.entries(items)) {
            if (v != null) next.set(k, v);
          }
          if (!fromCache) writeLocalJson(LOCAL_SELEKSI_KEY, Object.fromEntries(next));
          publishSeleksi(next);
        },
      });
    },
    cb,
  );
}

function updateSeleksiLocal(
  siswaId: string,
  updater: (lama?: SeleksiStatusDoc) => SeleksiStatusDoc,
): SeleksiStatusDoc {
  const rec = readLocalRecord<SeleksiStatusDoc>(LOCAL_SELEKSI_KEY);
  const next = updater(rec[siswaId]);
  rec[siswaId] = next;
  writeLocalRecord(LOCAL_SELEKSI_KEY, "seleksi", rec);
  return next;
}

export async function ubahTahap(siswaId: string, ke: TahapSeleksi, oleh: string, catatan?: string) {
  const now = Timestamp.now();
  const nextLocal = updateSeleksiLocal(siswaId, (lama) => ({
    siswaId,
    statusEligible: lama?.statusEligible ?? "Belum Ditentukan",
    subKelompok: lama?.subKelompok ?? "C",
    tahapSeleksi: ke,
    jalurRencana: lama?.jalurRencana ?? [],
    hasilAkhir: lama?.hasilAkhir ?? null,
    prodiDiterima: lama?.prodiDiterima ?? null,
    tanggalPengumuman: lama?.tanggalPengumuman ?? null,
    dikoreksiManual: lama?.dikoreksiManual,
    riwayat: [
      ...(lama?.riwayat ?? []),
      { waktu: now, oleh, dari: lama?.tahapSeleksi ?? "-", ke, ...(catatan ? { catatan } : {}) },
    ],
  }));

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.seleksi,
    label: "ubahTahap",
    primaryWrite: async (client) => {
      const ref = doc(client, KOLEKSI.seleksi, siswaId);
      const lama = (await getDoc(ref)).data() as SeleksiStatusDoc | undefined;
      await setDoc(
        ref,
        {
          ...nextLocal,
          riwayat: arrayUnion({
            waktu: now,
            oleh,
            dari: lama?.tahapSeleksi ?? "-",
            ke,
            ...(catatan ? { catatan } : {}),
          }),
        },
        { merge: true },
      );
    },
    mirrorEntries: { [siswaId]: nextLocal },
  });
}

export async function ubahJalur(siswaId: string, jalurRencana: Jalur[]) {
  const nextLocal = updateSeleksiLocal(siswaId, (lama) => ({
    siswaId,
    statusEligible: lama?.statusEligible ?? "Belum Ditentukan",
    subKelompok: lama?.subKelompok ?? "C",
    tahapSeleksi: lama?.tahapSeleksi ?? "Belum Ditentukan",
    jalurRencana,
    hasilAkhir: lama?.hasilAkhir ?? null,
    prodiDiterima: lama?.prodiDiterima ?? null,
    tanggalPengumuman: lama?.tanggalPengumuman ?? null,
    dikoreksiManual: lama?.dikoreksiManual,
    riwayat: lama?.riwayat ?? [],
  }));

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.seleksi,
    label: "ubahJalur",
    primaryWrite: (client) => setDoc(doc(client, KOLEKSI.seleksi, siswaId), { siswaId, jalurRencana }, { merge: true }),
    mirrorEntries: { [siswaId]: nextLocal },
  });
}

export async function koreksiEligibleManual(
  siswaId: string,
  statusEligible: StatusEligible,
  subKelompok: SubKelompok,
  oleh: string,
  catatan = "Koreksi manual Guru BK",
) {
  const now = Timestamp.now();
  const tahapDefault: TahapSeleksi =
    statusEligible === "Eligible"
      ? "Eligible"
      : statusEligible === "Tidak Eligible"
        ? "Tidak Eligible"
        : "Belum Ditentukan";
  const nextLocal = updateSeleksiLocal(siswaId, (lama) => ({
    siswaId,
    statusEligible,
    subKelompok,
    tahapSeleksi:
      lama && !["Belum Ditentukan", "Eligible", "Tidak Eligible"].includes(lama.tahapSeleksi)
        ? lama.tahapSeleksi
        : tahapDefault,
    jalurRencana: lama?.jalurRencana ?? [],
    hasilAkhir: lama?.hasilAkhir ?? null,
    prodiDiterima: lama?.prodiDiterima ?? null,
    tanggalPengumuman: lama?.tanggalPengumuman ?? now,
    dikoreksiManual: true,
    riwayat: [
      ...(lama?.riwayat ?? []),
      { waktu: now, oleh, dari: lama?.subKelompok ?? "-", ke: subKelompok, catatan },
    ],
  }));

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.seleksi,
    label: "koreksiEligibleManual",
    primaryWrite: async (client) => {
      const ref = doc(client, KOLEKSI.seleksi, siswaId);
      const lama = (await getDoc(ref)).data() as SeleksiStatusDoc | undefined;
      await setDoc(
        ref,
        {
          ...nextLocal,
          riwayat: arrayUnion({
            waktu: now,
            oleh,
            dari: lama?.subKelompok ?? "-",
            ke: subKelompok,
            catatan,
          }),
        },
        { merge: true },
      );
    },
    mirrorEntries: { [siswaId]: nextLocal },
  });
}

export async function setHasilAkhirSeleksi(
  siswaId: string,
  tahapSeleksi: TahapSeleksi,
  hasilAkhir: string | null,
  prodiDiterima: string | null,
  oleh: string,
) {
  const now = Timestamp.now();
  const nextLocal = updateSeleksiLocal(siswaId, (lama) => ({
    siswaId,
    statusEligible: lama?.statusEligible ?? "Belum Ditentukan",
    subKelompok: lama?.subKelompok ?? "C",
    tahapSeleksi,
    jalurRencana: lama?.jalurRencana ?? [],
    hasilAkhir,
    prodiDiterima,
    tanggalPengumuman: lama?.tanggalPengumuman ?? now,
    dikoreksiManual: lama?.dikoreksiManual,
    riwayat: [
      ...(lama?.riwayat ?? []),
      {
        waktu: now,
        oleh,
        dari: lama?.tahapSeleksi ?? "-",
        ke: tahapSeleksi,
        catatan: hasilAkhir ? `Hasil: ${hasilAkhir}${prodiDiterima ? ` (${prodiDiterima})` : ""}` : undefined,
      },
    ],
  }));

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.seleksi,
    label: "setHasilAkhirSeleksi",
    primaryWrite: async (client) => {
      const ref = doc(client, KOLEKSI.seleksi, siswaId);
      const lama = (await getDoc(ref)).data() as SeleksiStatusDoc | undefined;
      await setDoc(
        ref,
        {
          ...nextLocal,
          riwayat: arrayUnion({
            waktu: now,
            oleh,
            dari: lama?.tahapSeleksi ?? "-",
            ke: tahapSeleksi,
            ...(hasilAkhir ? { catatan: `Hasil: ${hasilAkhir}${prodiDiterima ? ` (${prodiDiterima})` : ""}` } : {}),
          }),
        },
        { merge: true },
      );
    },
    mirrorEntries: { [siswaId]: nextLocal },
  });
}

async function commitSeleksiPatchBatch(
  siswaIds: string[],
  label: string,
  buildNext: (siswaId: string, lama: SeleksiStatusDoc | undefined, now: Timestamp) => SeleksiStatusDoc,
) {
  if (!siswaIds.length) return;
  const now = Timestamp.now();
  const rec = readLocalRecord<SeleksiStatusDoc>(LOCAL_SELEKSI_KEY);
  const mirrorPatch: Record<string, SeleksiStatusDoc> = {};

  for (const siswaId of siswaIds) {
    const lama = seleksiStream.value.get(siswaId) ?? rec[siswaId];
    const next = buildNext(siswaId, lama, now);
    rec[siswaId] = next;
    mirrorPatch[siswaId] = next;
  }
  writeLocalRecord(LOCAL_SELEKSI_KEY, "seleksi", rec);

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.seleksi,
    label,
    primaryWrite: async (client) => {
      for (let i = 0; i < siswaIds.length; i += 400) {
        const batch = writeBatch(client);
        for (const siswaId of siswaIds.slice(i, i + 400)) {
          batch.set(doc(client, KOLEKSI.seleksi, siswaId), mirrorPatch[siswaId], { merge: true });
        }
        await batch.commit();
      }
    },
    mirrorEntries: mirrorPatch,
  });
}

/** Menetapkan kelompok Eligible / Tidak Eligible secara massal (koreksi BK) dalam batch aman. */
export async function koreksiEligibleMassal(
  siswaIds: string[],
  subKelompok: SubKelompok,
  oleh: string,
  catatan = "Penetapan manual massal Guru BK",
) {
  const statusEligible: StatusEligible =
    subKelompok === "A" ? "Eligible" : subKelompok === "C" ? "Belum Ditentukan" : "Tidak Eligible";
  const tahapDefault: TahapSeleksi =
    subKelompok === "A" ? "Eligible" : subKelompok === "C" ? "Belum Ditentukan" : "Tidak Eligible";

  await commitSeleksiPatchBatch(siswaIds, "koreksiEligibleMassal", (siswaId, lama, now) => ({
    siswaId,
    statusEligible,
    subKelompok,
    tahapSeleksi:
      lama && !["Belum Ditentukan", "Eligible", "Tidak Eligible"].includes(lama.tahapSeleksi)
        ? lama.tahapSeleksi
        : tahapDefault,
    jalurRencana: lama?.jalurRencana ?? [],
    hasilAkhir: lama?.hasilAkhir ?? null,
    prodiDiterima: lama?.prodiDiterima ?? null,
    tanggalPengumuman: lama?.tanggalPengumuman ?? now,
    dikoreksiManual: true,
    riwayat: [
      ...(lama?.riwayat ?? []),
      { waktu: now, oleh, dari: lama?.subKelompok ?? "-", ke: subKelompok, catatan },
    ],
  }));
}

/** Menghapus kunci koreksi manual agar status Eligible siswa kembali mengikuti penghitungan Rapor & SP otomatis. */
export async function resetKoreksiEligibleManual(
  siswaIds: string[],
  oleh: string,
  otomatisMap?: Map<string, SubKelompok>,
) {
  await commitSeleksiPatchBatch(siswaIds, "resetKoreksiEligibleManual", (siswaId, lama, now) => {
    const subAuto = otomatisMap?.get(siswaId) ?? lama?.subKelompok ?? "C";
    const statusAuto: StatusEligible =
      subAuto === "A" ? "Eligible" : subAuto === "C" ? "Belum Ditentukan" : "Tidak Eligible";
    const tahapAuto: TahapSeleksi =
      subAuto === "A" ? "Eligible" : subAuto === "C" ? "Belum Ditentukan" : "Tidak Eligible";
    return {
      siswaId,
      statusEligible: statusAuto,
      subKelompok: subAuto,
      tahapSeleksi:
        lama && !["Belum Ditentukan", "Eligible", "Tidak Eligible"].includes(lama.tahapSeleksi)
          ? lama.tahapSeleksi
          : tahapAuto,
      jalurRencana: lama?.jalurRencana ?? [],
      hasilAkhir: lama?.hasilAkhir ?? null,
      prodiDiterima: lama?.prodiDiterima ?? null,
      tanggalPengumuman: lama?.tanggalPengumuman ?? null,
      dikoreksiManual: false,
      riwayat: [
        ...(lama?.riwayat ?? []),
        {
          waktu: now,
          oleh,
          dari: lama?.subKelompok ?? "-",
          ke: subAuto,
          catatan: "Reset koreksi manual ke hitung otomatis Rapor & SP",
        },
      ],
    };
  });
}

/** Menyimpan hasil hitungEligible() untuk seluruh angkatan dalam batch aman. */
export async function simpanEligibleMassal(
  data: { siswaId: string; subKelompok: SubKelompok; status: StatusEligible }[],
  oleh: string,
  existing: Map<string, SeleksiStatusDoc>,
  timpaManual = false,
) {
  const now = Timestamp.now();
  const rec = readLocalRecord<SeleksiStatusDoc>(LOCAL_SELEKSI_KEY);

  for (const d of data) {
    const lama = existing.get(d.siswaId) ?? rec[d.siswaId];
    if (lama?.dikoreksiManual && !timpaManual) continue;
    const tahap: TahapSeleksi =
      d.status === "Eligible"
        ? "Eligible"
        : d.status === "Tidak Eligible"
          ? "Tidak Eligible"
          : "Belum Ditentukan";
    const tahapBerikutnya =
      !timpaManual && lama && lama.tahapSeleksi !== "Belum Ditentukan"
        ? lama.tahapSeleksi
        : tahap;
    rec[d.siswaId] = {
      siswaId: d.siswaId,
      statusEligible: d.status,
      subKelompok: d.subKelompok,
      tahapSeleksi: tahapBerikutnya,
      dikoreksiManual: timpaManual ? false : lama?.dikoreksiManual,
      jalurRencana: lama?.jalurRencana ?? [],
      hasilAkhir: lama?.hasilAkhir ?? null,
      prodiDiterima: lama?.prodiDiterima ?? null,
      tanggalPengumuman: lama?.tanggalPengumuman ?? now,
      riwayat: [
        ...(lama?.riwayat ?? []),
        { waktu: now, oleh, dari: lama?.subKelompok ?? "-", ke: d.subKelompok, catatan: timpaManual ? "Hitung ulang kuota" : "Hitung otomatis kuota" },
      ],
    };
  }
  writeLocalRecord(LOCAL_SELEKSI_KEY, "seleksi", rec);

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.seleksi,
    label: "simpanEligibleMassal",
    primaryWrite: async (client) => {
      for (let i = 0; i < data.length; i += 400) {
        const batch = writeBatch(client);
        for (const d of data.slice(i, i + 400)) {
          const lama = existing.get(d.siswaId);
          if (lama?.dikoreksiManual && !timpaManual) continue;
          const tahap: TahapSeleksi =
            d.status === "Eligible"
              ? "Eligible"
              : d.status === "Tidak Eligible"
                ? "Tidak Eligible"
                : "Belum Ditentukan";
          const tahapBerikutnya =
            !timpaManual && lama && lama.tahapSeleksi !== "Belum Ditentukan"
              ? lama.tahapSeleksi
              : tahap;
          batch.set(
            doc(client, KOLEKSI.seleksi, d.siswaId),
            {
              siswaId: d.siswaId,
              statusEligible: d.status,
              subKelompok: d.subKelompok,
              tahapSeleksi: tahapBerikutnya,
              ...(timpaManual ? { dikoreksiManual: false } : {}),
              jalurRencana: lama?.jalurRencana ?? [],
              tanggalPengumuman: lama?.tanggalPengumuman ?? now,
              riwayat: arrayUnion({
                waktu: now,
                oleh,
                dari: lama?.subKelompok ?? "-",
                ke: d.subKelompok,
                catatan: timpaManual ? "Hitung ulang kuota" : "Hitung otomatis kuota",
              }),
            },
            { merge: true },
          );
        }
        await batch.commit();
      }
    },
    mirrorEntries: rec,
  });
}

// ---------- Konseling & ruang tersimpan ----------
export async function tambahKonseling(k: Omit<KonselingDoc, "id">) {
  const localItem: KonselingDoc = { ...k, id: `local-kons-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
  const cur = readLocalJson<KonselingDoc[]>(LOCAL_KONSELING_KEY, []);
  writeLocalJson(LOCAL_KONSELING_KEY, [localItem, ...cur]);
  notifyChannel("konseling");

  const db = dbOrNull();
  if (!db) return localItem;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.konseling,
    label: "tambahKonseling",
    primaryWrite: (client) => addDoc(collection(client, KOLEKSI.konseling), stripUndefined(k)),
    mirrorEntries: { [localItem.id!]: stripUndefined(localItem) },
  });
  return localItem;
}

export async function ubahStatusKonseling(id: string, status: StatusKonseling, tindakLanjut?: string) {
  const cur = readLocalJson<KonselingDoc[]>(LOCAL_KONSELING_KEY, []);
  const next = cur.map((x) => (x.id === id ? { ...x, status, ...(tindakLanjut !== undefined ? { tindakLanjut } : {}) } : x));
  writeLocalJson(LOCAL_KONSELING_KEY, next);
  notifyChannel("konseling");

  const db = dbOrNull();
  if (!db) return;
  const found = next.find((x) => x.id === id);
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.konseling,
    label: "ubahStatusKonseling",
    primaryWrite: (client) =>
      id.startsWith("local-")
        ? Promise.resolve()
        : updateDoc(doc(client, KOLEKSI.konseling, id), {
            status,
            ...(tindakLanjut !== undefined ? { tindakLanjut } : {}),
          }),
    mirrorEntries: found ? { [id]: stripUndefined(found) } : undefined,
  });
}

export function dengarKonseling(cb: (k: KonselingDoc[]) => void, hanyaUmum = false): Unsubscribe {
  const filterSort = (list: KonselingDoc[]) =>
    list
      .filter((k) => !hanyaUmum || k.kerahasiaan === "umum")
      .sort((a, b) => toMillisSafe(b.tanggal) - toMillisSafe(a.tanggal));
  const stream = hanyaUmum ? konselingUmumStream : konselingAllStream;
  const loadList = () => filterSort(readLocalJson<KonselingDoc[]>(LOCAL_KONSELING_KEY, []));
  return subscribeSharedStream(
    stream,
    loadList,
    "konseling",
    loadList,
    (db, publish) => {
      const base = collection(db, KOLEKSI.konseling);
      const q = hanyaUmum ? query(base, where("kerahasiaan", "==", "umum")) : base;
      return resilientSubscribeWithMirror<KonselingDoc>({
        db,
        tier: "v2",
        koleksi: KOLEKSI.konseling,
        attachPrimary: (_onFallback, onOtherError) =>
          onSnapshot(
            q,
            (s) => {
              if (s.docs.length === 0) return;
              const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as KonselingDoc) }));
              if (!hanyaUmum && !s.metadata.fromCache) writeLocalJson(LOCAL_KONSELING_KEY, list);
              publish(filterSort(list));
            },
            (err) => onOtherError(err),
          ),
        onMirrorData: (items, fromCache) => {
          const list = Object.entries(items)
            .filter(([, v]) => v != null)
            .map(([id, v]) => ({ ...(v as KonselingDoc), id }));
          if (list.length === 0) return;
          if (!hanyaUmum && !fromCache) writeLocalJson(LOCAL_KONSELING_KEY, list);
          publish(filterSort(list));
        },
      });
    },
    cb,
  );
}

export async function simpanRuang(r: Omit<RuangTersimpanDoc, "id">) {
  const localItem: RuangTersimpanDoc = { ...r, id: `local-ruang-${Date.now()}` };
  const cur = readLocalJson<RuangTersimpanDoc[]>(LOCAL_RUANG_KEY, []);
  writeLocalJson(LOCAL_RUANG_KEY, [...cur, localItem]);
  notifyChannel("ruang");

  const db = dbOrNull();
  if (!db) return localItem;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.ruang,
    label: "simpanRuang",
    primaryWrite: (client) => addDoc(collection(client, KOLEKSI.ruang), stripUndefined(r)),
    mirrorEntries: { [localItem.id!]: stripUndefined(localItem) },
  });
  return localItem;
}

export async function hapusRuang(id: string) {
  const cur = readLocalJson<RuangTersimpanDoc[]>(LOCAL_RUANG_KEY, []);
  writeLocalJson(
    LOCAL_RUANG_KEY,
    cur.filter((r) => r.id !== id),
  );
  notifyChannel("ruang");

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.ruang,
    label: "hapusRuang",
    primaryWrite: (client) =>
      id.startsWith("local-") ? Promise.resolve() : deleteDoc(doc(client, KOLEKSI.ruang, id)),
    mirrorDeletes: [id],
  });
}

export function dengarRuang(uid: string, cb: (r: RuangTersimpanDoc[]) => void): Unsubscribe[] {
  const emitLocal = () => {
    const all = readLocalJson<RuangTersimpanDoc[]>(LOCAL_RUANG_KEY, []);
    cb(all.filter((r) => r.pemilik === uid || r.dibagikanKe.includes(uid)));
  };
  const unsubLocal = addChannelListener("ruang", emitLocal);
  const db = dbOrNull();
  if (!db) {
    emitLocal();
    return [unsubLocal];
  }
  let milik: RuangTersimpanDoc[] = [];
  let dibagi: RuangTersimpanDoc[] = [];
  const emit = () => {
    const merged = [...milik, ...dibagi.filter((d) => !milik.some((m) => m.id === d.id))];
    if (merged.length > 0) cb(merged);
    else emitLocal();
  };
  const subMirrorOrQuery = (q: ReturnType<typeof query>, simpan: (r: RuangTersimpanDoc[]) => void) =>
    resilientSubscribeWithMirror<RuangTersimpanDoc>({
      db,
      tier: "v2",
      koleksi: KOLEKSI.ruang,
      attachPrimary: (_onFallback, onOtherError) =>
        onSnapshot(
          q,
          (s) => simpan(s.docs.map((d) => ({ id: d.id, ...(d.data() as RuangTersimpanDoc) }))),
          (err) => onOtherError(err),
        ),
      onMirrorData: (items) => {
        const list = Object.entries(items)
          .filter(([, v]) => v != null)
          .map(([id, v]) => ({ ...(v as RuangTersimpanDoc), id }))
          .filter((r) => r.pemilik === uid || (r.dibagikanKe ?? []).includes(uid));
        if (list.length > 0) cb(list);
        else emitLocal();
      },
      onTransientError: () => emitLocal(),
    });
  return [
    unsubLocal,
    subMirrorOrQuery(query(collection(db, KOLEKSI.ruang), where("pemilik", "==", uid)), (r) => {
      milik = r;
      emit();
    }),
    subMirrorOrQuery(query(collection(db, KOLEKSI.ruang), where("dibagikanKe", "array-contains", uid)), (r) => {
      dibagi = r;
      emit();
    }),
  ];
}

export async function simpanPersetujuan(siswaId: string, p: Omit<PersetujuanDoc, "tanggal">) {
  const item: PersetujuanDoc = { ...p, tanggal: Timestamp.now() };
  const rec = readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY);
  rec[siswaId] = item;
  writeLocalRecord(LOCAL_PERSETUJUAN_KEY, "persetujuan", rec);

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.persetujuan,
    label: "simpanPersetujuan",
    primaryWrite: (client) => setDoc(doc(client, KOLEKSI.persetujuan, siswaId), item),
    mirrorEntries: { [siswaId]: stripUndefined(item) },
  });
}

export async function simpanPersetujuanMassal(
  siswaIds: string[],
  p: Omit<PersetujuanDoc, "tanggal">,
) {
  const now = Timestamp.now();
  const item: PersetujuanDoc = { ...p, tanggal: now };
  const rec = readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY);
  const mirrorEntries: Record<string, PersetujuanDoc> = {};
  for (const id of siswaIds) {
    rec[id] = item;
    mirrorEntries[id] = stripUndefined(item);
  }
  writeLocalRecord(LOCAL_PERSETUJUAN_KEY, "persetujuan", rec);

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.persetujuan,
    label: "simpanPersetujuanMassal",
    primaryWrite: async (client) => {
      for (let i = 0; i < siswaIds.length; i += 400) {
        const batch = writeBatch(client);
        for (const id of siswaIds.slice(i, i + 400)) {
          batch.set(doc(client, KOLEKSI.persetujuan, id), item);
        }
        await batch.commit();
      }
    },
    mirrorEntries,
  });
}

export async function ambilPersetujuan(siswaId: string) {
  const db = dbOrNull();
  if (!db) return readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY)[siswaId];
  try {
    return (await getDoc(doc(db, KOLEKSI.persetujuan, siswaId))).data() as PersetujuanDoc | undefined;
  } catch {
    return readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY)[siswaId];
  }
}

export function dengarPersetujuan(cb: (m: Map<string, PersetujuanDoc>) => void): Unsubscribe {
  const loadMap = () => new Map(Object.entries(readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY)));
  return subscribeSharedStream(
    persetujuanStream,
    loadMap,
    "persetujuan",
    loadMap,
    (db, publish) =>
      resilientSubscribeWithMirror<PersetujuanDoc>({
        db,
        tier: "v2",
        koleksi: KOLEKSI.persetujuan,
        attachPrimary: (_onFallback, onOtherError) =>
          onSnapshot(
            collection(db, KOLEKSI.persetujuan),
            (s) => {
              if (s.docs.length === 0) return;
              const next = new Map(persetujuanStream.value);
              s.docs.forEach((d) => next.set(d.id, d.data() as PersetujuanDoc));
              if (!s.metadata.fromCache) writeLocalJson(LOCAL_PERSETUJUAN_KEY, Object.fromEntries(next));
              publish(next);
            },
            (err) => onOtherError(err),
          ),
        onMirrorData: (items, fromCache) => {
          const next = new Map(persetujuanStream.value);
          for (const [k, v] of Object.entries(items)) {
            if (v != null) next.set(k, v);
          }
          if (!fromCache) writeLocalJson(LOCAL_PERSETUJUAN_KEY, Object.fromEntries(next));
          publish(next);
        },
      }),
    cb,
  );
}

export async function setKodeProdi(
  prodiId: string,
  kodeRiasec: string,
  sumber: "otomatis" | "manual",
) {
  const map = new Map(getCachedProdiOverrides());
  const val: KodeProdiOverride = { kodeRiasec, kodeRiasecSumber: sumber };
  map.set(prodiId, val);
  saveCachedProdiOverrides(map);
  notifyChannel("prodi");

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.prodi,
    label: "setKodeProdi",
    primaryWrite: (client) => setDoc(doc(client, KOLEKSI.prodi, prodiId), val, { merge: true }),
    mirrorEntries: { [prodiId]: val },
  });
}

export async function setKodeProdiBatch(
  entries: { prodiId: string; kodeRiasec: string; sumber: "otomatis" | "manual" }[],
) {
  const map = new Map(getCachedProdiOverrides());
  const mirrorEntries: Record<string, KodeProdiOverride> = {};
  for (const e of entries) {
    const val: KodeProdiOverride = { kodeRiasec: e.kodeRiasec, kodeRiasecSumber: e.sumber };
    map.set(e.prodiId, val);
    mirrorEntries[e.prodiId] = val;
  }
  saveCachedProdiOverrides(map);
  notifyChannel("prodi");

  const db = dbOrNull();
  if (!db) return;
  await resilientMirrorWrite({
    db,
    tier: "v2",
    koleksi: KOLEKSI.prodi,
    label: "setKodeProdiBatch",
    primaryWrite: async (client) => {
      for (let i = 0; i < entries.length; i += 400) {
        const batch = writeBatch(client);
        for (const e of entries.slice(i, i + 400)) {
          batch.set(
            doc(client, KOLEKSI.prodi, e.prodiId),
            { kodeRiasec: e.kodeRiasec, kodeRiasecSumber: e.sumber },
            { merge: true },
          );
        }
        await batch.commit();
      }
    },
    mirrorEntries,
  });
}

export function dengarKodeProdi(cb: (m: Map<string, KodeProdiOverride>) => void): Unsubscribe {
  return subscribeSharedStream(
    prodiKodeStream,
    getCachedProdiOverrides,
    "prodi",
    getCachedProdiOverrides,
    (db, publish) =>
      resilientSubscribeWithMirror<KodeProdiOverride>({
        db,
        tier: "v2",
        koleksi: KOLEKSI.prodi,
        attachPrimary: (_onFallback, onOtherError) =>
          onSnapshot(
            collection(db, KOLEKSI.prodi),
            (s) => {
              if (s.docs.length === 0) return;
              const next = new Map(getCachedProdiOverrides());
              s.docs.forEach((d) => {
                const data = d.data() as Partial<KodeProdiOverride>;
                if (data.kodeRiasec) {
                  next.set(d.id, {
                    kodeRiasec: data.kodeRiasec,
                    kodeRiasecSumber: data.kodeRiasecSumber ?? "otomatis",
                  });
                }
              });
              prodiOverrideMemCache = next;
              if (!s.metadata.fromCache) {
                writeLocalJson(LOCAL_PRODI_KEY, Object.fromEntries(next), true);
              }
              publish(next);
            },
            (err) => onOtherError(err),
          ),
        onMirrorData: (items, fromCache) => {
          const next = new Map(getCachedProdiOverrides());
          for (const [id, data] of Object.entries(items)) {
            if (data?.kodeRiasec) {
              next.set(id, {
                kodeRiasec: data.kodeRiasec,
                kodeRiasecSumber: data.kodeRiasecSumber ?? "otomatis",
              });
            }
          }
          prodiOverrideMemCache = next;
          if (!fromCache) {
            writeLocalJson(LOCAL_PRODI_KEY, Object.fromEntries(next), true);
          }
          publish(next);
        },
      }),
    cb,
  );
}
