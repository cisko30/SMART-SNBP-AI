// Nilai TKA (Tes Kemampuan Akademik — Permendikdasmen No. 9/2025 & Kepmendikdasmen No. 102/M/2025).
// Syarat wajib validator SNBP 2026/2027: 3 Mapel Wajib (Bahasa Indonesia, Matematika, Bahasa Inggris)
// + minimal 2 Mapel Pilihan yang selaras dengan program studi target.
import * as XLSX from "xlsx";
import { SISWA, type Jurusan } from "./data";
import { downloadFile, toCSV } from "./export";
import {
  DEFAULT_MAPEL_TKA_2026,
  DKHTKA_2026_NILAI,
  TKA_DKHTKA_SEED_VERSION,
} from "@/data/tka-dkhtka-2026";

export { TKA_DKHTKA_SEED_VERSION };

const KEY = "smartsnbp.nilai-tka.v2";
const LEGACY_KEY = "smartsnbp.nilai-tka.v1";
const KEY_MAPEL = "smartsnbp.mapel-tka.v1";
const SEED_VERSION_KEY = "smartsnbp.tka.seed_version.v1";

/** 3 Mata Uji Wajib TKA SMA/MA/Sederajat (Permendikdasmen No. 9/2025). */
export const TKA_MAPEL_WAJIB = ["Bahasa Indonesia", "Matematika", "Bahasa Inggris"] as const;

/** Daftar mapel TKA per jurusan — default mencakup 3 mapel wajib & seluruh mapel pilihan DKHTKA 2026. */
export type MapelTKA = Record<Jurusan, string[]>;

export const DEFAULT_MAPEL_TKA: MapelTKA = {
  IPA: [...DEFAULT_MAPEL_TKA_2026.IPA],
  IPS: [...DEFAULT_MAPEL_TKA_2026.IPS],
};

function cloneDefaultNilaiTKA(): NilaiTKA {
  const out: NilaiTKA = {};
  for (const [id, scores] of Object.entries(DKHTKA_2026_NILAI)) {
    out[id] = { ...scores };
  }
  return out;
}

let mapel: MapelTKA = { IPA: [...DEFAULT_MAPEL_TKA.IPA], IPS: [...DEFAULT_MAPEL_TKA.IPS] };

export function tkaMapelOf(jurusan: Jurusan) {
  return mapel[jurusan] ?? [];
}

export function getMapelTKA(): MapelTKA {
  return { IPA: [...mapel.IPA], IPS: [...mapel.IPS] };
}

/** nilai[siswaId][mapel] = skor DKHTKA resmi 0-1000 (atau 0-100 manual) */
export type NilaiTKA = Record<string, Record<string, number>>;

let data: NilaiTKA = cloneDefaultNilaiTKA();
let version = 0;
let loaded = false;
const listeners = new Set<() => void>();

export function subscribeTKA(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function getTKAVersion() {
  return version;
}
function notify() {
  version += 1;
  listeners.forEach((fn) => fn());
}

function storageOrNull(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return typeof localStorage !== "undefined" ? localStorage : window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadTKA() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const ls = storageOrNull();
  let seedUpToDate = false;
  try {
    seedUpToDate = ls?.getItem(SEED_VERSION_KEY) === TKA_DKHTKA_SEED_VERSION;
  } catch {
    seedUpToDate = false;
  }

  try {
    ls?.removeItem(LEGACY_KEY);
    const rawM = ls?.getItem(KEY_MAPEL);
    if (rawM) {
      const parsed = JSON.parse(rawM) as Partial<MapelTKA>;
      if (seedUpToDate) {
        mapel = {
          IPA: parsed.IPA && parsed.IPA.length ? parsed.IPA : [...DEFAULT_MAPEL_TKA.IPA],
          IPS: parsed.IPS && parsed.IPS.length ? parsed.IPS : [...DEFAULT_MAPEL_TKA.IPS],
        };
      } else {
        mapel = {
          IPA: [...new Set([...DEFAULT_MAPEL_TKA.IPA, ...(parsed.IPA ?? [])])],
          IPS: [...new Set([...DEFAULT_MAPEL_TKA.IPS, ...(parsed.IPS ?? [])])],
        };
      }
    }
  } catch {
    mapel = { IPA: [...DEFAULT_MAPEL_TKA.IPA], IPS: [...DEFAULT_MAPEL_TKA.IPS] };
  }

  try {
    const raw = ls?.getItem(KEY);
    if (seedUpToDate) {
      if (raw) data = JSON.parse(raw) as NilaiTKA;
      else data = {};
    } else {
      const existing = raw ? (JSON.parse(raw) as NilaiTKA) : {};
      const merged = cloneDefaultNilaiTKA();
      for (const [id, row] of Object.entries(existing)) {
        if (row && Object.keys(row).length > 0) {
          merged[id] = { ...(merged[id] ?? {}), ...row };
        }
      }
      data = merged;
      ls?.setItem(KEY_MAPEL, JSON.stringify(mapel));
      ls?.setItem(KEY, JSON.stringify(data));
      ls?.setItem(SEED_VERSION_KEY, TKA_DKHTKA_SEED_VERSION);
    }
  } catch {
    data = cloneDefaultNilaiTKA();
  }
  notify();
}

function persist(changedSiswaId?: string) {
  if (typeof window !== "undefined") {
    const ls = storageOrNull();
    try {
      ls?.setItem(KEY, JSON.stringify(data));
      ls?.setItem(SEED_VERSION_KEY, TKA_DKHTKA_SEED_VERSION);
    } catch {
      // ignore storage quota errors
    }
    import("./firebase-sync")
      .then((m) => {
        if (changedSiswaId) {
          m.pushSingleTkaSiswa(changedSiswaId, data[changedSiswaId] ?? {});
        } else {
          m.pushCloudSync("tka", getTKASnapshot());
        }
      })
      .catch(() => {});
  }
}
function persistMapel() {
  if (typeof window !== "undefined") {
    const ls = storageOrNull();
    try {
      ls?.setItem(KEY_MAPEL, JSON.stringify(mapel));
      ls?.setItem(SEED_VERSION_KEY, TKA_DKHTKA_SEED_VERSION);
    } catch {
      // ignore storage quota errors
    }
    import("./firebase-sync")
      .then((m) => m.pushTkaMapelConfig(mapel))
      .catch(() => {});
  }
}

export function getTKASnapshot(): { mapel: MapelTKA; nilai: NilaiTKA; seedVersion: string } {
  return {
    mapel: { IPA: [...mapel.IPA], IPS: [...mapel.IPS] },
    nilai: JSON.parse(JSON.stringify(data)) as NilaiTKA,
    seedVersion: TKA_DKHTKA_SEED_VERSION,
  };
}

export function applyCloudTKA(payload: {
  mapel?: Partial<MapelTKA>;
  nilai?: NilaiTKA;
  seedVersion?: string;
  updatedAt?: string;
}): boolean {
  if (!payload || typeof payload !== "object") return false;
  const remoteCount =
    payload.nilai && typeof payload.nilai === "object" ? Object.keys(payload.nilai).length : 0;
  // Tolak dokumen cloud kosong lama sebelum hasil resmi DKHTKA 2026 terbit (wajib cocok seedVersion bila kosong)
  if (remoteCount === 0 && payload.seedVersion !== TKA_DKHTKA_SEED_VERSION) {
    return false;
  }

  const ls = storageOrNull();
  if (payload.mapel) {
    mapel = {
      IPA:
        Array.isArray(payload.mapel.IPA) && payload.mapel.IPA.length
          ? [...payload.mapel.IPA]
          : [...DEFAULT_MAPEL_TKA.IPA],
      IPS:
        Array.isArray(payload.mapel.IPS) && payload.mapel.IPS.length
          ? [...payload.mapel.IPS]
          : [...DEFAULT_MAPEL_TKA.IPS],
    };
    try {
      ls?.setItem(KEY_MAPEL, JSON.stringify(mapel));
    } catch {
      // ignore storage errors
    }
  }
  if (payload.nilai && typeof payload.nilai === "object") {
    data = payload.nilai;
    loaded = true;
    try {
      ls?.setItem(KEY, JSON.stringify(data));
      ls?.setItem(SEED_VERSION_KEY, TKA_DKHTKA_SEED_VERSION);
    } catch {
      // ignore storage errors
    }
  }
  notify();
  return true;
}

export function tambahMapelTKA(jurusan: Jurusan, nama: string) {
  const clean = nama.replace(/\s+/g, " ").trim();
  if (!clean) return false;
  const ada = mapel[jurusan].some((m) => m.toLowerCase() === clean.toLowerCase());
  if (ada) return false;
  mapel[jurusan] = [...mapel[jurusan], clean];
  persistMapel();
  notify();
  return true;
}

export function hapusMapelTKA(jurusan: Jurusan, nama: string) {
  mapel[jurusan] = mapel[jurusan].filter((m) => m !== nama);
  // hapus nilai yang tidak lagi punya mapel di manapun
  const dipakai = new Set([...mapel.IPA, ...mapel.IPS]);
  for (const id of Object.keys(data)) {
    for (const m of Object.keys(data[id])) if (!dipakai.has(m)) delete data[id][m];
    if (!Object.keys(data[id]).length) delete data[id];
  }
  persistMapel();
  persist();
  notify();
}

export function getTKA(siswaId: string) {
  return data[siswaId] ?? {};
}

export function getTkaPredikat(skor: number): string {
  if (skor > 100) {
    if (skor >= 730) return "Baik - Istimewa";
    if (skor >= 600) return "Baik";
    if (skor >= 400) return "Memadai";
    return "Kurang";
  }
  if (skor >= 80) return "Baik - Istimewa";
  if (skor >= 65) return "Memadai";
  return "Kurang";
}

function getActiveConfiguredMapels(jurusan: Jurusan, row: Record<string, number>): string[] {
  const configuredSet = new Set([...mapel.IPA, ...mapel.IPS]);
  const primary = tkaMapelOf(jurusan);
  const extra = Object.keys(row).filter((m) => configuredSet.has(m) && !primary.includes(m));
  return [...primary, ...extra];
}

/** Mengembalikan urutan mata uji TKA seorang siswa: 3 Mapel Wajib + Mapel Pilihan yang diisi (atau default jurusan bila kosong). */
export function getSubtesSiswaTKA(siswaId: string, jurusan: Jurusan): string[] {
  const row = getTKA(siswaId);
  const wajibSet = new Set(TKA_MAPEL_WAJIB.map((w) => w.toLowerCase()));
  const diisi = Object.keys(row).filter((k) => typeof row[k] === "number");
  const jurusanMapels = tkaMapelOf(jurusan);
  if (diisi.length === 0) return jurusanMapels;
  const hasil: string[] = [...TKA_MAPEL_WAJIB];
  for (const m of [...jurusanMapels, ...diisi]) {
    if (!wajibSet.has(m.toLowerCase()) && typeof row[m] === "number" && !hasil.includes(m)) {
      hasil.push(m);
    }
  }
  return hasil;
}

export function rataTKA(siswaId: string, jurusan: Jurusan) {
  const row = getTKA(siswaId);
  const subtes = getActiveConfiguredMapels(jurusan, row);
  const vals = subtes
    .map((m) => row[m])
    .filter((v): v is number => typeof v === "number");
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export function setTKA(siswaId: string, mapelNama: string, nilai: number | null) {
  data[siswaId] ??= {};
  if (nilai === null || Number.isNaN(nilai)) delete data[siswaId][mapelNama];
  else data[siswaId][mapelNama] = Math.round(Math.max(0, Math.min(1000, nilai)) * 100) / 100;
  if (!Object.keys(data[siswaId]).length) delete data[siswaId];
  persist(siswaId);
  notify();
}

/** Validasi teks input nilai TKA: mendukung skala DKHTKA 0-1000 (maks 2 desimal). */
export function validasiNilaiTKA(raw: string): {
  valid: boolean;
  nilai: number | null;
  pesan: string | null;
} {
  const t = raw.replace(",", ".").trim();
  if (!t) return { valid: true, nilai: null, pesan: null };
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(t))
    return { valid: false, nilai: null, pesan: "Hanya angka, maks 2 desimal" };
  const n = Number(t);
  if (!Number.isFinite(n)) return { valid: false, nilai: null, pesan: "Nilai tidak valid" };
  if (n < 0 || n > 1000) return { valid: false, nilai: null, pesan: "Nilai harus 0-1000" };
  return { valid: true, nilai: Math.round(n * 100) / 100, pesan: null };
}

/**
 * Menambahkan 3 mata uji wajib TKA (Bahasa Indonesia, Matematika, Bahasa Inggris)
 * ke daftar mapel TKA tanpa menghapus mapel pilihan yang sudah diatur.
 */
export function tambahMapelWajibTKA(targetJurusan?: Jurusan): number {
  const jurusans: Jurusan[] = targetJurusan ? [targetJurusan] : ["IPA", "IPS"];
  let added = 0;
  for (const j of jurusans) {
    for (const wajib of TKA_MAPEL_WAJIB) {
      const exists = mapel[j].some((m) => m.toLowerCase() === wajib.toLowerCase());
      if (!exists) {
        mapel[j] = [...mapel[j], wajib];
        added += 1;
      }
    }
  }
  if (added > 0) {
    persistMapel();
    notify();
  }
  return added;
}

export interface EvaluasiTKASnbp {
  totalMapel: number;
  terisiCount: number;
  wajibTerkonfigurasi: string[];
  wajibTerisi: string[];
  pilihanTerisi: string[];
  siapValidatorSnbp: boolean;
  catatan: string;
}

/**
 * Mengevaluasi kelengkapan TKA seorang siswa terhadap syarat SNBP (Permendikdasmen No. 9/2025):
 * wajib memiliki nilai lengkap mencakup 3 mapel wajib & min. 2 mapel pilihan.
 */
export function evaluasiKelengkapanTKASnbp(siswaId: string, jurusan: Jurusan): EvaluasiTKASnbp {
  const row = getTKA(siswaId);
  const aktif = getActiveConfiguredMapels(jurusan, row);
  const wajibSet = new Set(TKA_MAPEL_WAJIB.map((m) => m.toLowerCase()));
  const wajibTerkonfigurasi = aktif.filter((m) => wajibSet.has(m.toLowerCase()));
  const wajibTerisi = wajibTerkonfigurasi.filter((m) => typeof row[m] === "number");
  const pilihanAktif = aktif.filter((m) => !wajibSet.has(m.toLowerCase()));
  const pilihanTerisi = pilihanAktif.filter((m) => typeof row[m] === "number");
  const terisiCount = aktif.filter((m) => typeof row[m] === "number").length;
  // Permendikdasmen No. 9/2025: peserta TKA menempuh 3 Mapel Wajib + 2 Mapel Pilihan individual
  const lengkapStandarResmi = wajibTerisi.length >= 3 && pilihanTerisi.length >= 2;

  let catatan = "";
  if (terisiCount === 0) {
    catatan = "Nilai TKA belum diisi. Lengkapi 3 mapel wajib + min. 2 mapel pilihan untuk syarat validator SNBP.";
  } else if (wajibTerkonfigurasi.length < 3) {
    catatan = `${terisiCount} mapel terisi. Tambahkan 3 mapel wajib TKA (B. Indonesia, Matematika, B. Inggris) agar sesuai standar Permendikdasmen 9/2025.`;
  } else if (!lengkapStandarResmi) {
    catatan = `Wajib TKA terisi ${wajibTerisi.length}/3 & Pilihan terisi ${pilihanTerisi.length}/2. Wajib lengkap 3 wajib + 2 pilihan untuk mendaftar SNBP.`;
  } else {
    catatan = `Memenuhi syarat kelengkapan TKA validator SNBP (${wajibTerisi.length} wajib + ${pilihanTerisi.length} pilihan).`;
  }

  return {
    totalMapel: Math.max(5, Math.min(aktif.length, wajibTerkonfigurasi.length + Math.max(2, pilihanTerisi.length))),
    terisiCount,
    wajibTerkonfigurasi,
    wajibTerisi,
    pilihanTerisi,
    siapValidatorSnbp: lengkapStandarResmi,
    catatan,
  };
}

/** Mapel wajib/pilihan minimum yang belum terisi untuk memenuhi 3 Wajib + 2 Pilihan TKA seorang siswa. */
export function mapelBelumTerisi(siswaId: string, jurusan: Jurusan) {
  const row = getTKA(siswaId);
  const wajibSet = new Set(TKA_MAPEL_WAJIB.map((m) => m.toLowerCase()));
  const aktif = getActiveConfiguredMapels(jurusan, row);
  const wajibKosong = TKA_MAPEL_WAJIB.filter(
    (w) => aktif.some((a) => a.toLowerCase() === w.toLowerCase()) && typeof row[w] !== "number",
  );
  const pilihanTerisiCount = aktif.filter(
    (m) => !wajibSet.has(m.toLowerCase()) && typeof row[m] === "number",
  ).length;
  if (wajibKosong.length === 0 && pilihanTerisiCount >= 2) return [];
  if (pilihanTerisiCount >= 2) return wajibKosong;
  return [
    ...wajibKosong,
    ...tkaMapelOf(jurusan).filter(
      (m) => !wajibSet.has(m.toLowerCase()) && typeof row[m] !== "number",
    ),
  ];
}

export function jumlahSiswaTKA() {
  return Object.keys(data).length;
}

export function resetTKA() {
  data = {};
  persist();
  notify();
}

// ---------- Import ----------
export interface HasilImportTKA {
  siswaTerupdate: number;
  nilaiTerupdate: number;
  barisTidakDikenal: string[];
  peringatan: string[];
}

const norm = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
const key = (v: unknown) => norm(v).toLowerCase().replace(/[^a-z0-9]/g, "");

function cocokkanMapel(header: string) {
  const k = key(header);
  if (!k) return null;
  if (k === "pendidikanpancasiladankewarganegaraan") return "PPKn";
  return [...mapel.IPA, ...mapel.IPS].find((m) => key(m) === k) ?? null;
}

export async function importTKAFile(file: File): Promise<HasilImportTKA> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const hasil: HasilImportTKA = {
    siswaTerupdate: 0,
    nilaiTerupdate: 0,
    barisTidakDikenal: [],
    peringatan: [],
  };
  const tersentuh = new Set<string>();
  const nilaiTidakValid: string[] = [];


  if (!mapel.IPA.length && !mapel.IPS.length) {
    hasil.peringatan.push("Tambahkan dulu daftar mapel pilihan TKA sebelum mengunggah file.");
    return hasil;
  }

  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
      defval: "",
    });
    if (!rows.length) continue;
    const headers = Object.keys(rows[0]);
    const kolom: Record<string, string> = {};
    const mapelKolom: { header: string; mapel: string }[] = [];
    for (const h of headers) {
      const k = key(h);
      if (k === "nisn") kolom.nisn = h;
      else if (k === "nis") kolom.nis = h;
      else if (k === "nama" || k === "namasiswa" || k === "namalengkap") kolom.nama = h;
      else {
        const m = cocokkanMapel(h);
        if (m) mapelKolom.push({ header: h, mapel: m });
      }
    }
    if (!kolom.nisn && !kolom.nis && !kolom.nama) {
      hasil.peringatan.push(`Sheet "${sheetName}" dilewati: kolom NISN/NIS/Nama tidak ditemukan.`);
      continue;
    }
    if (!mapelKolom.length) {
      hasil.peringatan.push(
        `Sheet "${sheetName}" dilewati: tidak ada kolom yang cocok dengan mapel pilihan TKA.`,
      );
      continue;
    }
    const adaKolom = new Set(mapelKolom.map((c) => c.mapel));
    for (const j of ["IPA", "IPS"] as Jurusan[]) {
      const kurang = mapel[j].filter((m) => !adaKolom.has(m));
      if (kurang.length && mapel[j].length)
        hasil.peringatan.push(
          `Sheet "${sheetName}": kolom mapel ${j} belum lengkap — ${kurang.join(", ")} tidak ditemukan.`,
        );
    }


    for (const row of rows) {
      const nisn = norm(row[kolom.nisn]);
      const nis = norm(row[kolom.nis]);
      const nama = key(row[kolom.nama]);
      const siswa =
        (nisn && SISWA.find((s) => s.nisn === nisn)) ||
        (nis && SISWA.find((s) => s.nis === nis)) ||
        (nama && SISWA.find((s) => key(s.nama) === nama)) ||
        null;
      if (!siswa) {
        const label = norm(row[kolom.nama]) || nisn || nis;
        if (label) hasil.barisTidakDikenal.push(label);
        continue;
      }
      const valid = tkaMapelOf(siswa.jurusan);
      for (const { header, mapel: m } of mapelKolom) {
        if (!valid.includes(m)) continue;
        const raw = norm(row[header]);
        if (!raw) continue;
        const cek = validasiNilaiTKA(raw);
        if (!cek.valid || cek.nilai === null) {
          nilaiTidakValid.push(`${siswa.nama} · ${m}: "${raw}" (${cek.pesan ?? "tidak valid"})`);
          continue;
        }
        data[siswa.id] ??= {};
        data[siswa.id][m] = cek.nilai;
        hasil.nilaiTerupdate += 1;
        tersentuh.add(siswa.id);
      }

    }
  }

  hasil.siswaTerupdate = tersentuh.size;
  if (nilaiTidakValid.length) {
    hasil.peringatan.push(
      `${nilaiTidakValid.length} nilai dilewati karena di luar rentang 0-100 atau bukan angka: ${nilaiTidakValid.slice(0, 10).join("; ")}${nilaiTidakValid.length > 10 ? "; …" : ""}`,
    );
  }
  if (hasil.nilaiTerupdate) {
    persist();
    notify();
  }
  hasil.barisTidakDikenal = [...new Set(hasil.barisTidakDikenal)].slice(0, 20);
  return hasil;
}

export function unduhTemplateTKA(jurusan: Jurusan) {
  const mapels = tkaMapelOf(jurusan);
  const rows = SISWA.filter((s) => s.jurusan === jurusan).map((s) => ({
    NISN: s.nisn,
    NIS: s.nis,
    Nama: s.nama,
    Kelas: s.kelas,
    ...Object.fromEntries(mapels.map((m) => [m, ""])),
  }));
  downloadFile(
    `template-nilai-tka-${jurusan}.csv`,
    toCSV(rows as Record<string, string | number>[]),
    "text/csv;charset=utf-8",
  );
}
