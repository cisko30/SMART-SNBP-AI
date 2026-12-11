// Lapisan data Firestore untuk modul v2.0 (PRD bagian 10) dengan cache lokal fallback + sinkronisasi real-time.
import { getFirebaseClient } from "@/lib/firebase";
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
  notifyChannel(channel);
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
  return addDoc(collection(db, KOLEKSI.hasil), { ...h, tanggal: now });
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
  const unsubSnap = onSnapshot(
    q,
    (s) => {
      const docs = s.docs
        .map((d) => ({ id: d.id, ...(d.data() as RiasecHasilDoc) }))
        .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
      if (docs.length > 0) cb(docs);
      else emitLocal();
    },
    (err) => {
      console.warn("[dengarHasilSiswa]", err);
      emitLocal();
    },
  );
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
        (err) => console.warn("[dengarSemuaHasil]", err),
      ),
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
  return addDoc(collection(db, KOLEKSI.sesi), s);
}

export async function tutupSesi(id: string) {
  const cur = readLocalJson<RiasecSesi[]>(LOCAL_SESI_KEY, []);
  writeLocalJson(
    LOCAL_SESI_KEY,
    cur.map((s) => (s.id === id ? { ...s, aktif: false, ditutup: Timestamp.now() } : s)),
  );
  notifyChannel("sesi");

  const db = dbOrNull();
  if (!db || id.startsWith("local-")) return;
  return updateDoc(doc(db, KOLEKSI.sesi, id), { aktif: false, ditutup: Timestamp.now() });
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
        (err) => console.warn("[dengarSesi]", err),
      ),
    cb,
  );
}

/** Impor hasil psikotes/RIASEC lembaga secara batch (maks. 450 tulis per batch). */
export async function imporBatch(
  items: { psikotes?: [string, PsikotesDoc]; hasil?: Omit<RiasecHasilDoc, "id"> }[],
) {
  const psikoRec = readLocalRecord<PsikotesDoc>(LOCAL_PSIKOTES_KEY);
  const hasilCur = readLocalHasil();
  for (const it of items) {
    if (it.psikotes) psikoRec[it.psikotes[0]] = it.psikotes[1];
    if (it.hasil) hasilCur.push({ ...it.hasil, id: `local-imp-${Date.now()}-${Math.random()}` });
  }
  writeLocalRecord(LOCAL_PSIKOTES_KEY, "psikotes", psikoRec);
  writeLocalHasil(hasilCur);

  const db = dbOrNull();
  if (!db) return;
  for (let i = 0; i < items.length; i += 225) {
    const batch = writeBatch(db);
    for (const it of items.slice(i, i + 225)) {
      if (it.psikotes) batch.set(doc(db, KOLEKSI.psikotes, it.psikotes[0]), it.psikotes[1], { merge: true });
      if (it.hasil) batch.set(doc(collection(db, KOLEKSI.hasil)), it.hasil);
    }
    await batch.commit();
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
      onSnapshot(
        collection(db, KOLEKSI.psikotes),
        (s) => {
          if (s.docs.length === 0) return;
          const next = new Map(psikotesStream.value);
          s.docs.forEach((d) => next.set(d.id, d.data() as PsikotesDoc));
          if (!s.metadata.fromCache) writeLocalJson(LOCAL_PSIKOTES_KEY, Object.fromEntries(next));
          publish(next);
        },
        (err) => console.warn("[dengarPsikotes]", err),
      ),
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
    (db, publish) =>
      onSnapshot(
        collection(db, KOLEKSI.seleksi),
        (s) => {
          if (s.docs.length === 0) return;
          const next = new Map(seleksiStream.value);
          s.docs.forEach((d) => next.set(d.id, d.data() as SeleksiStatusDoc));
          if (!s.metadata.fromCache) writeLocalJson(LOCAL_SELEKSI_KEY, Object.fromEntries(next));
          publish(next);
        },
        (err) => console.warn("[dengarSeleksi]", err),
      ),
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
  const ref = doc(db, KOLEKSI.seleksi, siswaId);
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
}

export async function ubahJalur(siswaId: string, jalurRencana: Jalur[]) {
  updateSeleksiLocal(siswaId, (lama) => ({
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
  return setDoc(doc(db, KOLEKSI.seleksi, siswaId), { siswaId, jalurRencana }, { merge: true });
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
  const ref = doc(db, KOLEKSI.seleksi, siswaId);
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
  const ref = doc(db, KOLEKSI.seleksi, siswaId);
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
  for (let i = 0; i < data.length; i += 400) {
    const batch = writeBatch(db);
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
        doc(db, KOLEKSI.seleksi, d.siswaId),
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
}

// ---------- Konseling & ruang tersimpan ----------
export async function tambahKonseling(k: Omit<KonselingDoc, "id">) {
  const localItem: KonselingDoc = { ...k, id: `local-kons-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
  const cur = readLocalJson<KonselingDoc[]>(LOCAL_KONSELING_KEY, []);
  writeLocalJson(LOCAL_KONSELING_KEY, [localItem, ...cur]);
  notifyChannel("konseling");

  const db = dbOrNull();
  if (!db) return localItem;
  return addDoc(collection(db, KOLEKSI.konseling), k);
}

export async function ubahStatusKonseling(id: string, status: StatusKonseling, tindakLanjut?: string) {
  const cur = readLocalJson<KonselingDoc[]>(LOCAL_KONSELING_KEY, []);
  writeLocalJson(
    LOCAL_KONSELING_KEY,
    cur.map((x) => (x.id === id ? { ...x, status, ...(tindakLanjut !== undefined ? { tindakLanjut } : {}) } : x)),
  );
  notifyChannel("konseling");

  const db = dbOrNull();
  if (!db || id.startsWith("local-")) return;
  return updateDoc(doc(db, KOLEKSI.konseling, id), {
    status,
    ...(tindakLanjut !== undefined ? { tindakLanjut } : {}),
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
      return onSnapshot(
        q,
        (s) => {
          if (s.docs.length === 0) return;
          const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as KonselingDoc) }));
          if (!hanyaUmum && !s.metadata.fromCache) writeLocalJson(LOCAL_KONSELING_KEY, list);
          publish(filterSort(list));
        },
        (err) => console.warn("[dengarKonseling]", err),
      );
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
  return addDoc(collection(db, KOLEKSI.ruang), r);
}

export async function hapusRuang(id: string) {
  const cur = readLocalJson<RuangTersimpanDoc[]>(LOCAL_RUANG_KEY, []);
  writeLocalJson(
    LOCAL_RUANG_KEY,
    cur.filter((r) => r.id !== id),
  );
  notifyChannel("ruang");

  const db = dbOrNull();
  if (!db || id.startsWith("local-")) return;
  return deleteDoc(doc(db, KOLEKSI.ruang, id));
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
  const ambil = (q: ReturnType<typeof query>, simpan: (r: RuangTersimpanDoc[]) => void) =>
    onSnapshot(
      q,
      (s) => simpan(s.docs.map((d) => ({ id: d.id, ...(d.data() as RuangTersimpanDoc) }))),
      (err) => {
        console.warn("[dengarRuang]", err);
        emitLocal();
      },
    );
  let milik: RuangTersimpanDoc[] = [];
  let dibagi: RuangTersimpanDoc[] = [];
  const emit = () => {
    const merged = [...milik, ...dibagi.filter((d) => !milik.some((m) => m.id === d.id))];
    if (merged.length > 0) cb(merged);
    else emitLocal();
  };
  return [
    unsubLocal,
    ambil(query(collection(db, KOLEKSI.ruang), where("pemilik", "==", uid)), (r) => {
      milik = r;
      emit();
    }),
    ambil(query(collection(db, KOLEKSI.ruang), where("dibagikanKe", "array-contains", uid)), (r) => {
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
  return setDoc(doc(db, KOLEKSI.persetujuan, siswaId), item);
}

export async function simpanPersetujuanMassal(
  siswaIds: string[],
  p: Omit<PersetujuanDoc, "tanggal">,
) {
  const now = Timestamp.now();
  const item: PersetujuanDoc = { ...p, tanggal: now };
  const rec = readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY);
  for (const id of siswaIds) rec[id] = item;
  writeLocalRecord(LOCAL_PERSETUJUAN_KEY, "persetujuan", rec);

  const db = dbOrNull();
  if (!db) return;
  for (let i = 0; i < siswaIds.length; i += 400) {
    const batch = writeBatch(db);
    for (const id of siswaIds.slice(i, i + 400)) {
      batch.set(doc(db, KOLEKSI.persetujuan, id), item);
    }
    await batch.commit();
  }
}

export async function ambilPersetujuan(siswaId: string) {
  const db = dbOrNull();
  if (!db) return readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY)[siswaId];
  return (await getDoc(doc(db, KOLEKSI.persetujuan, siswaId))).data() as PersetujuanDoc | undefined;
}

export function dengarPersetujuan(cb: (m: Map<string, PersetujuanDoc>) => void): Unsubscribe {
  const loadMap = () => new Map(Object.entries(readLocalRecord<PersetujuanDoc>(LOCAL_PERSETUJUAN_KEY)));
  return subscribeSharedStream(
    persetujuanStream,
    loadMap,
    "persetujuan",
    loadMap,
    (db, publish) =>
      onSnapshot(
        collection(db, KOLEKSI.persetujuan),
        (s) => {
          if (s.docs.length === 0) return;
          const next = new Map(persetujuanStream.value);
          s.docs.forEach((d) => next.set(d.id, d.data() as PersetujuanDoc));
          if (!s.metadata.fromCache) writeLocalJson(LOCAL_PERSETUJUAN_KEY, Object.fromEntries(next));
          publish(next);
        },
        (err) => console.warn("[dengarPersetujuan]", err),
      ),
    cb,
  );
}

export async function setKodeProdi(
  prodiId: string,
  kodeRiasec: string,
  sumber: "otomatis" | "manual",
) {
  const map = new Map(getCachedProdiOverrides());
  map.set(prodiId, { kodeRiasec, kodeRiasecSumber: sumber });
  saveCachedProdiOverrides(map);
  notifyChannel("prodi");

  const db = dbOrNull();
  if (!db) return;
  return setDoc(doc(db, KOLEKSI.prodi, prodiId), { kodeRiasec, kodeRiasecSumber: sumber }, { merge: true });
}

export async function setKodeProdiBatch(
  entries: { prodiId: string; kodeRiasec: string; sumber: "otomatis" | "manual" }[],
) {
  const map = new Map(getCachedProdiOverrides());
  for (const e of entries) {
    map.set(e.prodiId, { kodeRiasec: e.kodeRiasec, kodeRiasecSumber: e.sumber });
  }
  saveCachedProdiOverrides(map);
  notifyChannel("prodi");

  const db = dbOrNull();
  if (!db) return;
  for (let i = 0; i < entries.length; i += 400) {
    const batch = writeBatch(db);
    for (const e of entries.slice(i, i + 400)) {
      batch.set(
        doc(db, KOLEKSI.prodi, e.prodiId),
        { kodeRiasec: e.kodeRiasec, kodeRiasecSumber: e.sumber },
        { merge: true },
      );
    }
    await batch.commit();
  }
}

export function dengarKodeProdi(cb: (m: Map<string, KodeProdiOverride>) => void): Unsubscribe {
  return subscribeSharedStream(
    prodiKodeStream,
    getCachedProdiOverrides,
    "prodi",
    getCachedProdiOverrides,
    (db, publish) =>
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
        (err) => console.warn("[dengarKodeProdi]", err),
      ),
    cb,
  );
}
