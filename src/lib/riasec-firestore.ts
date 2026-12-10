// Lapisan data Firestore untuk modul v2.0 (PRD bagian 10) dengan cache lokal fallback.
import { getFirebaseClient } from "@/lib/firebase";
import {
  addDoc,
  arrayUnion,
  collection,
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

function toMillisSafe(t: Timestamp | { seconds?: number; toMillis?: () => number } | undefined | null): number {
  if (!t) return 0;
  if (typeof (t as Timestamp).toMillis === "function") return (t as Timestamp).toMillis();
  if (typeof (t as { seconds?: number }).seconds === "number") return ((t as { seconds: number }).seconds ?? 0) * 1000;
  return 0;
}

// Local fallback store agar perubahan langsung terasa & tetap bekerja saat offline
const LOCAL_HASIL_KEY = "smartsnbp.v2.riasec_hasil.v1";
const LOCAL_PRODI_KEY = "smartsnbp.v2.prodi_riasec.v1";
const localListeners = new Set<() => void>();
function notifyLocal() {
  localListeners.forEach((fn) => fn());
}

function readLocalHasil(): RiasecHasilDoc[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_HASIL_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as (Omit<RiasecHasilDoc, "tanggal"> & { tanggalMs?: number })[];
    return arr.map((x) => ({
      ...x,
      tanggal: Timestamp.fromMillis(x.tanggalMs ?? Date.now()),
    }));
  } catch {
    return [];
  }
}

function writeLocalHasil(items: RiasecHasilDoc[]) {
  if (typeof window === "undefined") return;
  try {
    const serializable = items.map(({ tanggal, ...rest }) => ({
      ...rest,
      tanggalMs: toMillisSafe(tanggal),
    }));
    window.localStorage.setItem(LOCAL_HASIL_KEY, JSON.stringify(serializable));
    notifyLocal();
  } catch {
    // ignore storage errors
  }
}

export function getCachedProdiOverrides(): Map<string, KodeProdiOverride> {
  if (typeof window === "undefined") return new Map();
  try {
    const raw = window.localStorage.getItem(LOCAL_PRODI_KEY);
    if (!raw) return new Map();
    const obj = JSON.parse(raw) as Record<string, KodeProdiOverride>;
    return new Map(Object.entries(obj));
  } catch {
    return new Map();
  }
}

function saveCachedProdiOverrides(m: Map<string, KodeProdiOverride>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_PRODI_KEY, JSON.stringify(Object.fromEntries(m)));
  } catch {
    // ignore
  }
}

// ---------- RIASEC ----------
export async function simpanHasilRiasec(h: Omit<RiasecHasilDoc, "id" | "tanggal">) {
  const localItem: RiasecHasilDoc = {
    ...h,
    id: `local-${Date.now()}`,
    tanggal: Timestamp.now(),
  };
  writeLocalHasil([...readLocalHasil(), localItem]);

  const db = dbOrNull();
  if (!db) return localItem;
  const ref = await addDoc(collection(db, KOLEKSI.hasil), { ...h, tanggal: Timestamp.now() });
  return ref;
}

export function dengarHasilSiswa(siswaId: string, cb: (h: RiasecHasilDoc[]) => void): Unsubscribe {
  const emitLocal = () => {
    const filtered = readLocalHasil()
      .filter((x) => x.siswaId === siswaId)
      .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
    cb(filtered);
  };

  const db = dbOrNull();
  if (!db) {
    emitLocal();
    localListeners.add(emitLocal);
    return () => {
      localListeners.delete(emitLocal);
    };
  }

  // Query tanpa orderBy komposit agar tidak membutuhkan composite index Firestore; urutkan di klien
  const q = query(collection(db, KOLEKSI.hasil), where("siswaId", "==", siswaId));
  return onSnapshot(
    q,
    (s) => {
      const docs = s.docs
        .map((d) => ({ id: d.id, ...(d.data() as RiasecHasilDoc) }))
        .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
      if (docs.length > 0) {
        cb(docs);
      } else {
        emitLocal();
      }
    },
    (err) => {
      console.warn("[dengarHasilSiswa]", err);
      emitLocal();
    },
  );
}

/** Khusus admin_bk / wali_kelas (dibatasi rules & UI). */
export function dengarSemuaHasil(cb: (h: RiasecHasilDoc[]) => void): Unsubscribe {
  const db = dbOrNull();
  if (!db) {
    cb(readLocalHasil().sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal)));
    return () => {};
  }
  return onSnapshot(
    collection(db, KOLEKSI.hasil),
    (s) => {
      const docs = s.docs
        .map((d) => ({ id: d.id, ...(d.data() as RiasecHasilDoc) }))
        .sort((a, b) => toMillisSafe(a.tanggal) - toMillisSafe(b.tanggal));
      cb(docs.length ? docs : readLocalHasil());
    },
    (err) => {
      console.warn("[dengarSemuaHasil]", err);
      cb(readLocalHasil());
    },
  );
}

export async function buatSesi(s: Omit<RiasecSesi, "id">) {
  const db = dbOrNull();
  if (!db) return null;
  return addDoc(collection(db, KOLEKSI.sesi), s);
}

export async function tutupSesi(id: string) {
  const db = dbOrNull();
  if (!db) return;
  return updateDoc(doc(db, KOLEKSI.sesi, id), { aktif: false, ditutup: Timestamp.now() });
}

export function dengarSesi(cb: (s: RiasecSesi[]) => void): Unsubscribe {
  const db = dbOrNull();
  if (!db) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, KOLEKSI.sesi),
    (s) => {
      const list = s.docs
        .map((d) => ({ id: d.id, ...(d.data() as RiasecSesi) }))
        .sort((a, b) => toMillisSafe(b.dibuka) - toMillisSafe(a.dibuka));
      cb(list);
    },
    (err) => {
      console.warn("[dengarSesi]", err);
      cb([]);
    },
  );
}

/** Impor hasil psikotes/RIASEC lembaga secara batch (maks. 450 tulis per batch). */
export async function imporBatch(
  items: { psikotes?: [string, PsikotesDoc]; hasil?: Omit<RiasecHasilDoc, "id"> }[],
) {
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

// ---------- Seleksi ----------
export function dengarSeleksi(cb: (m: Map<string, SeleksiStatusDoc>) => void): Unsubscribe {
  const db = dbOrNull();
  if (!db) {
    cb(new Map());
    return () => {};
  }
  return onSnapshot(
    collection(db, KOLEKSI.seleksi),
    (s) => cb(new Map(s.docs.map((d) => [d.id, d.data() as SeleksiStatusDoc]))),
    (err) => console.warn("[dengarSeleksi]", err),
  );
}

export async function ubahTahap(siswaId: string, ke: TahapSeleksi, oleh: string, catatan?: string) {
  const db = dbOrNull();
  if (!db) return;
  const ref = doc(db, KOLEKSI.seleksi, siswaId);
  const lama = (await getDoc(ref)).data() as SeleksiStatusDoc | undefined;
  await setDoc(
    ref,
    {
      siswaId,
      tahapSeleksi: ke,
      riwayat: arrayUnion({
        waktu: Timestamp.now(),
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
  const db = dbOrNull();
  if (!db) return;
  return setDoc(doc(db, KOLEKSI.seleksi, siswaId), { siswaId, jalurRencana }, { merge: true });
}

/** Menyimpan hasil hitungEligible() untuk seluruh angkatan dalam batch aman; koreksi manual tidak ditimpa. */
export async function simpanEligibleMassal(
  data: { siswaId: string; subKelompok: SubKelompok; status: StatusEligible }[],
  oleh: string,
  existing: Map<string, SeleksiStatusDoc>,
) {
  const db = dbOrNull();
  if (!db) return;
  for (let i = 0; i < data.length; i += 400) {
    const batch = writeBatch(db);
    for (const d of data.slice(i, i + 400)) {
      const lama = existing.get(d.siswaId);
      if (lama?.dikoreksiManual) continue;
      const tahap: TahapSeleksi =
        d.status === "Eligible"
          ? "Eligible"
          : d.status === "Tidak Eligible"
            ? "Tidak Eligible"
            : "Belum Ditentukan";
      batch.set(
        doc(db, KOLEKSI.seleksi, d.siswaId),
        {
          siswaId: d.siswaId,
          statusEligible: d.status,
          subKelompok: d.subKelompok,
          tahapSeleksi: lama && lama.tahapSeleksi !== "Belum Ditentukan" ? lama.tahapSeleksi : tahap,
          jalurRencana: lama?.jalurRencana ?? [],
          tanggalPengumuman: lama?.tanggalPengumuman ?? null,
          riwayat: arrayUnion({
            waktu: Timestamp.now(),
            oleh,
            dari: lama?.subKelompok ?? "-",
            ke: d.subKelompok,
            catatan: "Hitung otomatis kuota",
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
  const db = dbOrNull();
  if (!db) return null;
  return addDoc(collection(db, KOLEKSI.konseling), k);
}

export function dengarKonseling(cb: (k: KonselingDoc[]) => void, hanyaUmum = false): Unsubscribe {
  const db = dbOrNull();
  if (!db) {
    cb([]);
    return () => {};
  }
  const base = collection(db, KOLEKSI.konseling);
  const q = hanyaUmum ? query(base, where("kerahasiaan", "==", "umum")) : base;
  return onSnapshot(
    q,
    (s) => {
      const list = s.docs
        .map((d) => ({ id: d.id, ...(d.data() as KonselingDoc) }))
        .sort((a, b) => toMillisSafe(b.tanggal) - toMillisSafe(a.tanggal));
      cb(list);
    },
    (err) => {
      console.warn("[dengarKonseling]", err);
      cb([]);
    },
  );
}

export async function simpanRuang(r: Omit<RuangTersimpanDoc, "id">) {
  const db = dbOrNull();
  if (!db) return null;
  return addDoc(collection(db, KOLEKSI.ruang), r);
}

export function dengarRuang(uid: string, cb: (r: RuangTersimpanDoc[]) => void): Unsubscribe[] {
  const db = dbOrNull();
  if (!db) {
    cb([]);
    return [];
  }
  const ambil = (q: ReturnType<typeof query>, simpan: (r: RuangTersimpanDoc[]) => void) =>
    onSnapshot(
      q,
      (s) => simpan(s.docs.map((d) => ({ id: d.id, ...(d.data() as RuangTersimpanDoc) }))),
      (err) => console.warn("[dengarRuang]", err),
    );
  let milik: RuangTersimpanDoc[] = [];
  let dibagi: RuangTersimpanDoc[] = [];
  const emit = () => cb([...milik, ...dibagi.filter((d) => !milik.some((m) => m.id === d.id))]);
  return [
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
  const db = dbOrNull();
  if (!db) return;
  return setDoc(doc(db, KOLEKSI.persetujuan, siswaId), { ...p, tanggal: Timestamp.now() });
}

export async function ambilPersetujuan(siswaId: string) {
  const db = dbOrNull();
  if (!db) return undefined;
  return (await getDoc(doc(db, KOLEKSI.persetujuan, siswaId))).data() as PersetujuanDoc | undefined;
}

export function dengarPersetujuan(cb: (m: Map<string, PersetujuanDoc>) => void): Unsubscribe {
  const db = dbOrNull();
  if (!db) {
    cb(new Map());
    return () => {};
  }
  return onSnapshot(
    collection(db, KOLEKSI.persetujuan),
    (s) => cb(new Map(s.docs.map((d) => [d.id, d.data() as PersetujuanDoc]))),
    (err) => console.warn("[dengarPersetujuan]", err),
  );
}

export async function setKodeProdi(
  prodiId: string,
  kodeRiasec: string,
  sumber: "otomatis" | "manual",
) {
  const map = getCachedProdiOverrides();
  map.set(prodiId, { kodeRiasec, kodeRiasecSumber: sumber });
  saveCachedProdiOverrides(map);
  notifyLocal();

  const db = dbOrNull();
  if (!db) return;
  return setDoc(doc(db, KOLEKSI.prodi, prodiId), { kodeRiasec, kodeRiasecSumber: sumber }, { merge: true });
}

export async function setKodeProdiBatch(
  entries: { prodiId: string; kodeRiasec: string; sumber: "otomatis" | "manual" }[],
) {
  const map = getCachedProdiOverrides();
  for (const e of entries) {
    map.set(e.prodiId, { kodeRiasec: e.kodeRiasec, kodeRiasecSumber: e.sumber });
  }
  saveCachedProdiOverrides(map);
  notifyLocal();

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
  const emitLocal = () => cb(getCachedProdiOverrides());
  const db = dbOrNull();
  if (!db) {
    emitLocal();
    localListeners.add(emitLocal);
    return () => {
      localListeners.delete(emitLocal);
    };
  }
  localListeners.add(emitLocal);
  const unsub = onSnapshot(
    collection(db, KOLEKSI.prodi),
    (s) => {
      const merged = getCachedProdiOverrides();
      s.docs.forEach((d) => {
        const data = d.data() as Partial<KodeProdiOverride>;
        if (data.kodeRiasec) {
          merged.set(d.id, {
            kodeRiasec: data.kodeRiasec,
            kodeRiasecSumber: data.kodeRiasecSumber ?? "otomatis",
          });
        }
      });
      saveCachedProdiOverrides(merged);
      cb(merged);
    },
    (err) => {
      console.warn("[dengarKodeProdi]", err);
      emitLocal();
    },
  );
  return () => {
    localListeners.delete(emitLocal);
    unsub();
  };
}
