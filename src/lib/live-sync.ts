// Engine Auto-Update & Sinkronisasi Real-Time UKT Kampus serta Beasiswa Resmi (v3.3)
// Memanfaatkan Cloudflare Edge Live Probe (/api/live-updates/check), Cloud Firestore
// (master_data/live_probe_cache & master_data/beasiswa_updates), serta ekstraktor SK Rektor / Pengumuman.
import { doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore";
import type { BeasiswaResmi } from "@/data/beasiswa-resmi";
import { getFirebaseClient, stripUndefined } from "@/lib/firebase";
import type {
  BeasiswaDynamicOverride,
  LivePortalProbeResult,
  LiveProbeCacheDoc,
} from "@/types/v3";

const LS_PROBE_CACHE = "smartsnbp.v3.live_probe_cache.v1";
const LS_BEASISWA_UPDATES = "smartsnbp.v3.beasiswa_updates.v1";

export interface BeasiswaUpdateBundle {
  overrides: Record<string, BeasiswaDynamicOverride>;
  customItems: BeasiswaResmi[];
  updatedAt: string;
}

const DEFAULT_PROBE_CACHE: LiveProbeCacheDoc = {
  uktResults: {},
  beasiswaResults: {},
  autoIntervalHours: 24,
  updatedAt: "",
};

const DEFAULT_BEASISWA_BUNDLE: BeasiswaUpdateBundle = {
  overrides: {},
  customItems: [],
  updatedAt: "",
};

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, val: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota
  }
}

const probeSubs = new Set<(doc: LiveProbeCacheDoc) => void>();
let probeCacheMem: LiveProbeCacheDoc | null = null;
let probeUnsubSnap: Unsubscribe | null = null;
let autoProbeInFlight = false;

const beasiswaSubs = new Set<(b: BeasiswaUpdateBundle) => void>();
let beasiswaMem: BeasiswaUpdateBundle | null = null;
let beasiswaUnsubSnap: Unsubscribe | null = null;

function publishProbeCache(next: LiveProbeCacheDoc) {
  probeCacheMem = next;
  writeLocalJson(LS_PROBE_CACHE, next);
  probeSubs.forEach((fn) => fn(next));
}

function publishBeasiswaBundle(next: BeasiswaUpdateBundle) {
  beasiswaMem = next;
  writeLocalJson(LS_BEASISWA_UPDATES, next);
  beasiswaSubs.forEach((fn) => fn(next));
}

/** Mendengarkan cache hasil probe portal UKT & Beasiswa secara real-time (Local + Firestore). */
export function dengarLiveProbeCache(cb: (doc: LiveProbeCacheDoc) => void): Unsubscribe {
  if (!probeCacheMem) {
    probeCacheMem = {
      ...DEFAULT_PROBE_CACHE,
      ...readLocalJson<Partial<LiveProbeCacheDoc>>(LS_PROBE_CACHE, {}),
    };
  }
  probeSubs.add(cb);
  cb(probeCacheMem);

  const { db } = getFirebaseClient();
  if (db && !probeUnsubSnap) {
    probeUnsubSnap = onSnapshot(
      doc(db, "master_data", "live_probe_cache"),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data() as Partial<LiveProbeCacheDoc>;
        const next: LiveProbeCacheDoc = {
          uktResults: d.uktResults ?? {},
          beasiswaResults: d.beasiswaResults ?? {},
          lastAutoUktCheckAt: d.lastAutoUktCheckAt,
          lastAutoBeasiswaCheckAt: d.lastAutoBeasiswaCheckAt,
          autoIntervalHours:
            d.autoIntervalHours === 0 || d.autoIntervalHours === 12 || d.autoIntervalHours === 72
              ? d.autoIntervalHours
              : 24,
          updatedAt: d.updatedAt ?? new Date().toISOString(),
        };
        if (!snap.metadata.fromCache || !probeCacheMem?.updatedAt) {
          publishProbeCache(next);
        }
      },
      (err) => console.warn("[live-sync:probe_cache]", err),
    );
  }

  return () => {
    probeSubs.delete(cb);
  };
}

/** Mendengarkan pembaruan jadwal/nominal Beasiswa & daftar beasiswa tambahan real-time. */
export function dengarBeasiswaUpdates(cb: (b: BeasiswaUpdateBundle) => void): Unsubscribe {
  if (!beasiswaMem) {
    const raw = readLocalJson<Partial<BeasiswaUpdateBundle>>(LS_BEASISWA_UPDATES, {});
    beasiswaMem = {
      overrides: raw.overrides ?? {},
      customItems: Array.isArray(raw.customItems) ? raw.customItems : [],
      updatedAt: raw.updatedAt ?? "",
    };
  }
  beasiswaSubs.add(cb);
  cb(beasiswaMem);

  const { db } = getFirebaseClient();
  if (db && !beasiswaUnsubSnap) {
    beasiswaUnsubSnap = onSnapshot(
      doc(db, "master_data", "beasiswa_updates"),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data() as Partial<BeasiswaUpdateBundle>;
        const next: BeasiswaUpdateBundle = {
          overrides: d.overrides ?? {},
          customItems: Array.isArray(d.customItems) ? d.customItems : [],
          updatedAt: d.updatedAt ?? new Date().toISOString(),
        };
        if (!snap.metadata.fromCache || !beasiswaMem?.updatedAt) {
          publishBeasiswaBundle(next);
        }
      },
      (err) => console.warn("[live-sync:beasiswa_updates]", err),
    );
  }

  return () => {
    beasiswaSubs.delete(cb);
  };
}

async function persistProbeCacheToCloud(next: LiveProbeCacheDoc) {
  publishProbeCache(next);
  const { db } = getFirebaseClient();
  if (!db) return;
  try {
    await setDoc(doc(db, "master_data", "live_probe_cache"), stripUndefined(next), { merge: true });
  } catch (err) {
    console.warn("[live-sync] Gagal simpan probe cache ke Firestore:", err);
  }
}

async function persistBeasiswaBundleToCloud(next: BeasiswaUpdateBundle) {
  publishBeasiswaBundle(next);
  const { db } = getFirebaseClient();
  if (!db) return;
  try {
    await setDoc(doc(db, "master_data", "beasiswa_updates"), stripUndefined(next), { merge: true });
  } catch (err) {
    console.warn("[live-sync] Gagal simpan beasiswa_updates ke Firestore:", err);
  }
}

/** Menyimpan pembaruan jadwal/manfaat/status satu program beasiswa ke Firestore secara real-time. */
export async function simpanBeasiswaOverride(override: BeasiswaDynamicOverride): Promise<void> {
  const base = beasiswaMem ?? {
    ...DEFAULT_BEASISWA_BUNDLE,
    ...readLocalJson<Partial<BeasiswaUpdateBundle>>(LS_BEASISWA_UPDATES, {}),
  };
  const next: BeasiswaUpdateBundle = {
    overrides: {
      ...base.overrides,
      [override.id]: stripUndefined({ ...override, updatedAt: new Date().toISOString() }),
    },
    customItems: base.customItems,
    updatedAt: new Date().toISOString(),
  };
  await persistBeasiswaBundleToCloud(next);
}

/** Menghapus override manual beasiswa sehingga kembali mengikuti siklus standar otomatis. */
export async function hapusBeasiswaOverride(id: string): Promise<void> {
  const base = beasiswaMem ?? DEFAULT_BEASISWA_BUNDLE;
  const overrides = { ...base.overrides };
  delete overrides[id];
  await persistBeasiswaBundleToCloud({
    overrides,
    customItems: base.customItems,
    updatedAt: new Date().toISOString(),
  });
}

/** Menambahkan program beasiswa resmi baru (custom verified) dan langsung menyinkronkan ke semua perangkat. */
export async function simpanBeasiswaCustom(item: BeasiswaResmi): Promise<void> {
  const base = beasiswaMem ?? DEFAULT_BEASISWA_BUNDLE;
  const filtered = base.customItems.filter((x) => x.id !== item.id);
  await persistBeasiswaBundleToCloud({
    overrides: base.overrides,
    customItems: [stripUndefined(item), ...filtered],
    updatedAt: new Date().toISOString(),
  });
}

export async function setAutoCheckIntervalHours(hours: 0 | 12 | 24 | 72): Promise<void> {
  const cur = probeCacheMem ?? DEFAULT_PROBE_CACHE;
  await persistProbeCacheToCloud({
    ...cur,
    autoIntervalHours: hours,
    updatedAt: new Date().toISOString(),
  });
}

export function isCacheStale(lastIso: string | undefined, intervalHours: number, now = new Date()): boolean {
  if (intervalHours <= 0) return false;
  if (!lastIso) return true;
  const t = Date.parse(lastIso);
  if (!Number.isFinite(t)) return true;
  return now.getTime() - t >= intervalHours * 3_600_000;
}

/** Menjalankan pengecekan live ke portal resmi UKT & Beasiswa melalui endpoint Cloudflare Edge. */
export async function jalankanProbePortalResmi(params: {
  kind: "ukt" | "beasiswa" | "all";
  targetIds?: string[];
  batchSize?: number;
}): Promise<{ ok: boolean; results: LivePortalProbeResult[]; changedCount: number; message: string }> {
  try {
    const res = await fetch("/api/live-updates/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(params),
    });

    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.includes("application/json")) {
      return {
        ok: false,
        results: [],
        changedCount: 0,
        message: "Endpoint probe live aktif pada deployment Cloudflare Pages (`npm run build` / production).",
      };
    }

    const data = (await res.json()) as {
      ok?: boolean;
      checkedAt?: string;
      results?: LivePortalProbeResult[];
      error?: string;
    };
    const results = Array.isArray(data.results) ? data.results : [];
    const cur = probeCacheMem ?? DEFAULT_PROBE_CACHE;
    const nextUkt = { ...cur.uktResults };
    const nextBea = { ...cur.beasiswaResults };
    let changedCount = 0;

    for (const r of results) {
      if (r.kind === "ukt") {
        const prev = nextUkt[r.id];
        if (!prev || prev.signature !== r.signature || r.statusHint === "dibuka") changedCount += 1;
        nextUkt[r.id] = r;
      } else {
        const prev = nextBea[r.id];
        if (!prev || prev.signature !== r.signature || r.statusHint === "dibuka") changedCount += 1;
        nextBea[r.id] = r;
      }
    }

    const nowIso = data.checkedAt ?? new Date().toISOString();
    await persistProbeCacheToCloud({
      ...cur,
      uktResults: nextUkt,
      beasiswaResults: nextBea,
      lastAutoUktCheckAt: params.kind === "ukt" || params.kind === "all" ? nowIso : cur.lastAutoUktCheckAt,
      lastAutoBeasiswaCheckAt:
        params.kind === "beasiswa" || params.kind === "all" ? nowIso : cur.lastAutoBeasiswaCheckAt,
      updatedAt: nowIso,
    });

    const reachableCount = results.filter((r) => r.reachable).length;
    return {
      ok: true,
      results,
      changedCount,
      message: `${reachableCount}/${results.length} portal resmi terverifikasi online (${changedCount} pembaruan/sinyal terdeteksi).`,
    };
  } catch {
    return {
      ok: false,
      results: [],
      changedCount: 0,
      message: "Tidak dapat menghubungi endpoint cek portal saat offline atau di mode lokal murni.",
    };
  }
}

/** Menjalankan auto-refresh latar belakang secara aman jika cache melewati interval yang ditentukan (default 24 jam). */
export async function maybeAutoRefreshLiveUpdates(kind: "ukt" | "beasiswa"): Promise<boolean> {
  if (typeof window === "undefined" || !navigator.onLine || autoProbeInFlight) return false;
  const cur = probeCacheMem ?? {
    ...DEFAULT_PROBE_CACHE,
    ...readLocalJson<Partial<LiveProbeCacheDoc>>(LS_PROBE_CACHE, {}),
  };
  const lastAt = kind === "ukt" ? cur.lastAutoUktCheckAt : cur.lastAutoBeasiswaCheckAt;
  if (!isCacheStale(lastAt, cur.autoIntervalHours)) return false;

  autoProbeInFlight = true;
  try {
    const res = await jalankanProbePortalResmi({ kind, batchSize: 8 });
    return res.ok;
  } finally {
    autoProbeInFlight = false;
  }
}

export interface ParsedFeeAnnouncement {
  uktMin?: number;
  uktMax?: number;
  ipiMin?: number;
  ipiMax?: number;
  acceptsKipk?: boolean;
  skRektorRef?: string;
}

export interface ParsedScholarshipAnnouncement {
  estimasiJadwalBaru?: string;
  mulaiISO?: string;
  selesaiISO?: string;
  statusPendaftaran?: "dibuka" | "segera" | "tutup" | "pantau";
  ringkasanManfaatBaru?: string;
  portalUrl?: string;
}

function parseIndonesianNominalToRupiah(rawNum: string, unit?: string): number | null {
  const cleaned = rawNum.replace(/[.,]+$/, "");
  const normalized = cleaned.replace(/\./g, "").replace(",", ".");
  const val = Number(normalized);
  if (!Number.isFinite(val) || val <= 0) return null;
  const u = (unit ?? "").toLowerCase();
  if (u.startsWith("jt") || u.startsWith("juta")) return Math.round(val * 1_000_000);
  if (u.startsWith("rb") || u.startsWith("ribu")) return Math.round(val * 1_000);
  if (val < 1_000) return Math.round(val * 1_000_000);
  return Math.round(val);
}

/**
 * Mengurai teks pengumuman resmi UKT / SK Rektor (mis. tempelan dari laman admisi PTN)
 * secara deterministik tanpa halusinasi angka.
 */
export function parseFeeAnnouncementLocally(rawText: string): ParsedFeeAnnouncement {
  const out: ParsedFeeAnnouncement = {};
  const text = rawText.replace(/\s+/g, " ").trim();
  if (!text) return out;

  const skMatch = text.match(
    /\b((?:SK\s+Rektor|Kepmendikbudristek|Peraturan\s+Rektor|KMA)[^,;\n]{3,65})/i,
  );
  if (skMatch) out.skRektorRef = skMatch[1].replace(/[.]+$/, "").trim();

  if (/(tidak\s+(?:me)?nerima\s+kip|non[-\s]?kip[-\s]?kuliah)/i.test(text)) {
    out.acceptsKipk = false;
  } else if (
    /(bebas\s+ukt.*kip|(?:me)?nerima\s+kip[-\s]?kuliah|terima\s+kip[-\s]?kuliah|mengakomodasi\s+kip|bisa\s+kip[-\s]?kuliah)/i.test(
      text,
    )
  ) {
    out.acceptsKipk = true;
  }

  const extractRpValues = (segment: string): number[] => {
    const matches = [...segment.matchAll(/Rp\.?\s*(\d[\d.,]*)\s*(juta|jt|ribu|rb)?/gi)];
    return matches
      .map((m) => parseIndonesianNominalToRupiah(m[1], m[2]))
      .filter((v): v is number => v !== null);
  };

  // Normalisasi singkatan rentang agar tidak memotong kalimat di "s.d. Rp ..." atau "Rp. 500"
  const norm = text.replace(/\bs\.d\./gi, " hingga ").replace(/\bRp\./gi, "Rp");
  const clauses = norm
    .split(/(?<=\.)\s+(?=[A-Z])|[\n;]+/)
    .flatMap((c) => c.split(/(?=\b(?:IPI|SPI|Uang\s+Pangkal)\b)/i))
    .map((c) => c.trim())
    .filter(Boolean);

  const uktSeg = clauses.filter((c) => /\bUKT\b/i.test(c) && !/^(?:IPI|SPI|Uang\s+Pangkal)\b/i.test(c)).join(" ");
  const uktNums = extractRpValues(uktSeg || text);
  if (uktNums.length >= 2) {
    const sorted = [...uktNums].sort((a, b) => a - b);
    out.uktMin = sorted[0];
    out.uktMax = sorted[sorted.length - 1];
  } else if (uktNums.length === 1 && uktSeg) {
    out.uktMax = uktNums[0];
  }

  const ipiSeg = clauses.filter((c) => /\b(?:IPI|SPI|Uang\s+Pangkal)\b/i.test(c)).join(" ");
  if (ipiSeg) {
    if (/(tanpa\s+(?:IPI|uang\s+pangkal)|(?:IPI|SPI|Uang\s+Pangkal)[^0-9]*Rp\.?\s*0\b)/i.test(ipiSeg)) {
      out.ipiMin = 0;
      out.ipiMax = 0;
    } else {
      const ipiNums = extractRpValues(ipiSeg);
      if (ipiNums.length >= 2) {
        const sortedIpi = [...ipiNums].sort((a, b) => a - b);
        out.ipiMin = sortedIpi[0];
        out.ipiMax = sortedIpi[sortedIpi.length - 1];
      } else if (ipiNums.length === 1) {
        out.ipiMin = ipiNums[0];
        out.ipiMax = ipiNums[0];
      }
    }
  }

  return out;
}

const BULAN_MAP: Record<string, number> = {
  januari: 1,
  februari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  desember: 12,
};

/**
 * Mengurai pengumuman pembukaan/nominal beasiswa resmi menjadi jadwal ISO & status terstruktur.
 */
export function parseScholarshipAnnouncementLocally(rawText: string): ParsedScholarshipAnnouncement {
  const out: ParsedScholarshipAnnouncement = {};
  const text = rawText.replace(/\s+/g, " ").trim();
  if (!text) return out;

  const lower = text.toLowerCase();
  if (/(resmi\s+dibuka|pendaftaran\s+dibuka|sudah\s+dibuka)/i.test(lower)) {
    out.statusPendaftaran = "dibuka";
  } else if (/(segera\s+dibuka|akan\s+dibuka)/i.test(lower)) {
    out.statusPendaftaran = "segera";
  } else if (/(ditutup|berakhir|tutup)/i.test(lower)) {
    out.statusPendaftaran = "tutup";
  }

  const urlMatch = text.match(/https:\/\/[^\s)\]]+/i);
  if (urlMatch) out.portalUrl = urlMatch[0];

  const isoDates = text.match(/\b20\d{2}-\d{2}-\d{2}\b/g);
  if (isoDates && isoDates.length >= 2) {
    out.mulaiISO = isoDates[0];
    out.selesaiISO = isoDates[1];
    out.estimasiJadwalBaru = `${isoDates[0]} s.d. ${isoDates[1]}`;
  } else {
    // Contoh: "20 - 24 Agustus 2027" atau "1 Juni - 15 Juli 2027"
    const rangeMatch = text.match(
      /(\d{1,2})\s*(?:(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+)?[-–s/d.]+\s*(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(20\d{2})/i,
    );
    if (rangeMatch) {
      const y = Number(rangeMatch[5]);
      const d1 = String(Number(rangeMatch[1])).padStart(2, "0");
      const m2Num = BULAN_MAP[rangeMatch[4].toLowerCase()];
      const m1Num = rangeMatch[2] ? BULAN_MAP[rangeMatch[2].toLowerCase()] : m2Num;
      const d2 = String(Number(rangeMatch[3])).padStart(2, "0");
      if (m1Num && m2Num) {
        out.mulaiISO = `${y}-${String(m1Num).padStart(2, "0")}-${d1}`;
        out.selesaiISO = `${y}-${String(m2Num).padStart(2, "0")}-${d2}`;
        out.estimasiJadwalBaru = rangeMatch[0];
      }
    }
  }

  const rpSnippet = text.match(/(?:Rp\.?\s*\d[\d.,]*(?:\s*(?:jt|juta|rb|ribu))?[^.\n]{0,80})/i);
  if (rpSnippet) {
    out.ringkasanManfaatBaru = text.slice(0, 260);
  }
  return out;
}
