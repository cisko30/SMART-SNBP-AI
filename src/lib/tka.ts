// Nilai TKA (Tes Kemampuan Akademik) — hanya mata pelajaran pilihan.
// Daftar mapel diinput manual oleh pengguna, disimpan di localStorage.
import * as XLSX from "xlsx";
import { SISWA, type Jurusan } from "./data";
import { downloadFile, toCSV } from "./export";

const KEY = "smartsnbp.nilai-tka.v1";
const KEY_MAPEL = "smartsnbp.mapel-tka.v1";

/** Daftar mapel pilihan TKA per jurusan — diisi manual oleh pengguna atau default. */
export type MapelTKA = Record<Jurusan, string[]>;

export const DEFAULT_MAPEL_TKA: MapelTKA = {
  IPA: ["Matematika Tingkat Lanjut", "Fisika", "Kimia", "Biologi"],
  IPS: ["Sosiologi", "Ekonomi", "Geografi", "Sejarah Tingkat Lanjut"],
};

let mapel: MapelTKA = { IPA: [...DEFAULT_MAPEL_TKA.IPA], IPS: [...DEFAULT_MAPEL_TKA.IPS] };

export function tkaMapelOf(jurusan: Jurusan) {
  return mapel[jurusan] ?? [];
}

export function getMapelTKA(): MapelTKA {
  return { IPA: [...mapel.IPA], IPS: [...mapel.IPS] };
}

/** nilai[siswaId][mapel] = skor 0-100 */
export type NilaiTKA = Record<string, Record<string, number>>;

let data: NilaiTKA = {};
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

function seedDemoTKA(m: MapelTKA): NilaiTKA {
  const result: NilaiTKA = {};
  SISWA.forEach((s) => {
    const mapels = m[s.jurusan] ?? [];
    if (!mapels.length) return;
    const skor: Record<string, number> = {};
    mapels.forEach((mpl) => {
      const dasar = s.nilai[4]?.[mpl] ?? s.nilai[3]?.[mpl] ?? 83;
      skor[mpl] = Math.min(100, Math.max(68, Math.round(dasar * 10) / 10));
    });
    result[s.id] = skor;
  });
  return result;
}

export function loadTKA() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const rawM = window.localStorage.getItem(KEY_MAPEL);
    if (rawM) {
      const parsed = JSON.parse(rawM) as Partial<MapelTKA>;
      mapel = {
        IPA: parsed.IPA && parsed.IPA.length ? parsed.IPA : [...DEFAULT_MAPEL_TKA.IPA],
        IPS: parsed.IPS && parsed.IPS.length ? parsed.IPS : [...DEFAULT_MAPEL_TKA.IPS],
      };
    }
  } catch {
    mapel = { IPA: [...DEFAULT_MAPEL_TKA.IPA], IPS: [...DEFAULT_MAPEL_TKA.IPS] };
  }

  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) data = JSON.parse(raw) as NilaiTKA;
  } catch {
    data = {};
  }
  if (Object.keys(data).length === 0) {
    data = seedDemoTKA(mapel);
  }
  notify();
}

function persist() {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify(data));
    import("./firebase-sync")
      .then((m) => m.pushCloudSync("tka", { mapel, nilai: data }))
      .catch(() => {});
  }
}
function persistMapel() {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY_MAPEL, JSON.stringify(mapel));
    import("./firebase-sync")
      .then((m) => m.pushCloudSync("tka", { mapel, nilai: data }))
      .catch(() => {});
  }
}

export function getTKASnapshot(): { mapel: MapelTKA; nilai: NilaiTKA } {
  return {
    mapel: { IPA: [...mapel.IPA], IPS: [...mapel.IPS] },
    nilai: JSON.parse(JSON.stringify(data)) as NilaiTKA,
  };
}

export function applyCloudTKA(payload: { mapel?: Partial<MapelTKA>; nilai?: NilaiTKA }) {
  if (!payload || typeof payload !== "object") return;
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
    if (typeof window !== "undefined") {
      window.localStorage.setItem(KEY_MAPEL, JSON.stringify(mapel));
    }
  }
  if (payload.nilai && typeof payload.nilai === "object") {
    data = payload.nilai;
    loaded = true;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(KEY, JSON.stringify(data));
    }
  }
  notify();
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

export function rataTKA(siswaId: string, jurusan: Jurusan) {
  const row = getTKA(siswaId);
  const vals = tkaMapelOf(jurusan)
    .map((m) => row[m])
    .filter((v): v is number => typeof v === "number");
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export function setTKA(siswaId: string, mapelNama: string, nilai: number | null) {
  data[siswaId] ??= {};
  if (nilai === null || Number.isNaN(nilai)) delete data[siswaId][mapelNama];
  else data[siswaId][mapelNama] = Math.round(Math.max(0, Math.min(100, nilai)) * 10) / 10;
  if (!Object.keys(data[siswaId]).length) delete data[siswaId];
  persist();
  notify();
}

/** Validasi teks input nilai TKA: hanya angka 0-100 (maks 1 desimal). */
export function validasiNilaiTKA(raw: string): {
  valid: boolean;
  nilai: number | null;
  pesan: string | null;
} {
  const t = raw.replace(",", ".").trim();
  if (!t) return { valid: true, nilai: null, pesan: null };
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t))
    return { valid: false, nilai: null, pesan: "Hanya angka, maks 2 desimal" };
  const n = Number(t);
  if (!Number.isFinite(n)) return { valid: false, nilai: null, pesan: "Nilai tidak valid" };
  if (n < 0 || n > 100) return { valid: false, nilai: null, pesan: "Nilai harus 0-100" };
  return { valid: true, nilai: Math.round(n * 10) / 10, pesan: null };
}

/** Mapel jurusan yang belum diisi nilainya untuk seorang siswa. */
export function mapelBelumTerisi(siswaId: string, jurusan: Jurusan) {
  const row = getTKA(siswaId);
  return tkaMapelOf(jurusan).filter((m) => typeof row[m] !== "number");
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
