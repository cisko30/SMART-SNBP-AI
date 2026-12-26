// Import nilai rapor (Excel/CSV) ke SMART SNBP AI.
// Nilai hasil upload disimpan di Firebase Cloud Firestore & cache lokal lalu di-overlay ke dataset siswa.
import * as XLSX from "xlsx";
import {
  MAPEL_SEMUA,
  SEMESTERS,
  SISWA,
  mapelOf,
  restoreBaselineNilaiForAllSiswa,
  subscribeSiswa,
} from "./data";
import { resetRekapCache } from "./analysis";
import { downloadFile, toCSV } from "./export";

const KEY = "smartsnbp.nilai-rapor.v1";

/** override[siswaId][semester][mapel] = nilai */
export type NilaiOverride = Record<string, Record<string, Record<string, number>>>;

let override: NilaiOverride = {};
let version = 0;
const listeners = new Set<() => void>();

export function subscribeNilai(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function getNilaiVersion() {
  return version;
}

function notify() {
  version += 1;
  resetRekapCache();
  listeners.forEach((fn) => fn());
}

function applyOverride() {
  for (const s of SISWA) {
    const per = override[s.id];
    if (!per) continue;
    for (const sem of SEMESTERS) {
      const row = per[String(sem)];
      if (!row) continue;
      s.nilai[sem] = { ...s.nilai[sem], ...row };
    }
  }
}

subscribeSiswa(() => {
  applyOverride();
});

let loaded = false;
export function loadNilaiRapor() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      override = JSON.parse(raw) as NilaiOverride;
      applyOverride();
      notify();
    }
  } catch {
    override = {};
  }
}

function persist(affectedSiswaIds?: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(override));
  import("./firebase-sync")
    .then((m) => m.pushNilaiSync(override, affectedSiswaIds))
    .catch(() => {});
}

export function getNilaiOverride(): NilaiOverride {
  return JSON.parse(JSON.stringify(override)) as NilaiOverride;
}

export function applyCloudNilaiOverride(nextOverride: NilaiOverride) {
  const next = nextOverride && typeof nextOverride === "object" ? nextOverride : {};
  const wasNonEmpty = Object.keys(override).length > 0;
  override = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(override));
    } catch {
      // ignore
    }
  }
  if (wasNonEmpty && Object.keys(override).length === 0) {
    restoreBaselineNilaiForAllSiswa();
  } else {
    applyOverride();
  }
  notify();
}

export function hasNilaiRapor() {
  return Object.keys(override).length > 0;
}
export function jumlahSiswaTerimport() {
  return Object.keys(override).length;
}

/** Input/edit nilai manual satu sel. Kirim null untuk mengosongkan. */
export function setNilaiManual(
  siswaId: string,
  semester: number,
  mapel: string,
  nilai: number | null,
) {
  const siswa = SISWA.find((s) => s.id === siswaId);
  if (!siswa) return;
  override[siswaId] ??= {};
  override[siswaId][String(semester)] ??= {};
  if (nilai === null || !Number.isFinite(nilai)) {
    delete override[siswaId][String(semester)][mapel];
    delete siswa.nilai[semester]?.[mapel];
  } else {
    const v = Math.min(100, Math.max(0, Math.round(nilai * 100) / 100));
    override[siswaId][String(semester)][mapel] = v;
    siswa.nilai[semester] = { ...siswa.nilai[semester], [mapel]: v };
  }
  persist([siswaId]);
  notify();
}

export function resetNilaiRapor() {
  const affected = Object.keys(override);
  override = {};
  restoreBaselineNilaiForAllSiswa();
  persist(affected);
  notify();
}

// ---------- Parsing ----------
export interface HasilImport {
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

const ALIAS: Record<string, string> = {
  bindo: "Bahasa Indonesia",
  bhsindo: "Bahasa Indonesia",
  bhsindonesia: "Bahasa Indonesia",
  bahasaindo: "Bahasa Indonesia",
  bahasaindonesia: "Bahasa Indonesia",
  binggris: "Bahasa Inggris",
  bhsinggris: "Bahasa Inggris",
  bahasainggris: "Bahasa Inggris",
  bhsarab: "Bahasa Arab",
  bahasaarab: "Bahasa Arab",
  matematika: "Matematika",
  mtk: "Matematika",
  mtktlanjut: "Matematika Tingkat Lanjut",
  mtklanjut: "Matematika Tingkat Lanjut",
  matematikatl: "Matematika Tingkat Lanjut",
  matematikalanjut: "Matematika Tingkat Lanjut",
  matematikatklanjut: "Matematika Tingkat Lanjut",
  matematikatingkatlanjut: "Matematika Tingkat Lanjut",
  pai: "PAI",
  pendidikanagamaislam: "PAI",
  pendidikanagamaislamdanbudipekerti: "PAI",
  pendidikanaswaja: "Aswaja",
  ppkn: "PPKn",
  pkn: "PPKn",
  pendidikanpancasila: "PPKn",
  pendidikanpancasilapeminatan: "PPKn",
  pendidikanpancasiladankewarganegaraan: "PPKn",
  pjok: "PJOK",
  penjas: "PJOK",
  pendidikanjasmaniolahragadankesehatan: "PJOK",
  senibudaya: "Seni Budaya",
  senibudayadanprakarya: "Seni Budaya",
  informatika: "Informatika",
  tik: "Informatika",
  muatanlokal: "Muatan Lokal",
  mulok: "Muatan Lokal",
  sejarah: "Sejarah",
};

const SEMUA_MAPEL = [...new Set([...mapelOf("IPA"), ...mapelOf("IPS")])];

function cocokkanMapel(header: string): string | null {
  const k = key(header);
  if (!k) return null;
  const langsung = SEMUA_MAPEL.find((m) => key(m) === k);
  if (langsung) return langsung;
  if (ALIAS[k]) return ALIAS[k];
  return SEMUA_MAPEL.find((m) => key(m).startsWith(k) && k.length >= 4) ?? null;
}

const phoneticKey = (v: unknown) =>
  key(v)
    .replace(/[fv]/g, "p")
    .replace(/([a-z0-9])\1+/g, "$1");

const nameTokens = (v: unknown) =>
  norm(v)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

function cariSiswaByNama(rawNama: unknown) {
  const exact = key(rawNama);
  if (!exact) return null;

  // 1. Persis (tanpa spasi/tanda baca)
  const exactHits = SISWA.filter((s) => key(s.nama) === exact);
  if (exactHits.length === 1) return exactHits[0];

  // 2. Varian ejaan fonetik Indonesia (mis. f/p, huruf ganda ss/s, yy/y)
  const phon = phoneticKey(rawNama);
  const phonHits = SISWA.filter((s) => phoneticKey(s.nama) === phon);
  if (phonHits.length === 1) return phonHits[0];

  // 3. Token nama yang unik (mis. nama depan+tengah cocok tepat 1 siswa aktif)
  const qTokens = nameTokens(rawNama);
  if (qTokens.length >= 2) {
    const tokenHits = SISWA.filter((s) => {
      const sTokens = nameTokens(s.nama);
      return (
        (sTokens.length >= qTokens.length &&
          qTokens.every((t, i) => sTokens[i] === t || phoneticKey(sTokens[i]) === phoneticKey(t))) ||
        (qTokens.length >= sTokens.length &&
          sTokens.every((t, i) => qTokens[i] === t || phoneticKey(qTokens[i]) === phoneticKey(t)))
      );
    });
    if (tokenHits.length === 1) return tokenHits[0];
  }

  return null;
}

function cariSiswa(row: Record<string, unknown>, kolom: Record<string, string>) {
  // Prioritaskan pencocokan berdasarkan Nama jika kolom nama tersedia, sambil tetap dukung NISN/NIS
  const namaRaw = kolom.nama ? row[kolom.nama] : "";
  if (key(namaRaw)) {
    const byName = cariSiswaByNama(namaRaw);
    if (byName) return byName;
  }
  const nisn = norm(row[kolom.nisn]);
  const nis = norm(row[kolom.nis]);
  return (
    (nisn && SISWA.find((s) => s.nisn === nisn)) ||
    (nis && SISWA.find((s) => s.nis === nis)) ||
    null
  );
}

function deteksiSemesterDariNamaFile(filename: string): number | null {
  const m = filename.match(/(?:semester|smt)[-_\s]*([1-5])\b/i);
  return m ? Number(m[1]) : null;
}

export async function importNilaiFile(file: File, semesterDefault: number): Promise<HasilImport> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const semDariFile = deteksiSemesterDariNamaFile(file.name);
  const effectiveDefaultSem = semDariFile ?? semesterDefault;
  const hasil: HasilImport = {
    siswaTerupdate: 0,
    nilaiTerupdate: 0,
    barisTidakDikenal: [],
    peringatan: [],
  };
  const tersentuh = new Set<string>();

  for (const sheetName of wb.SheetNames) {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], {
      header: 1,
      defval: "",
    });
    if (!matrix.length) continue;

    // Deteksi baris header otomatis (mendukung format standar baris ke-1 maupun leger baris ke-3)
    let headerRowIdx = -1;
    for (let r = 0; r < Math.min(8, matrix.length); r++) {
      const cells = (matrix[r] ?? []).map((c) => key(c));
      const hasIdentity = cells.some(
        (k) => k === "nisn" || k === "nis" || k === "nama" || k === "namamurid" || k === "namasiswa" || k === "namalengkap",
      );
      const hasMapel = (matrix[r] ?? []).some((c) => cocokkanMapel(String(c ?? "")) !== null);
      if (hasIdentity && hasMapel) {
        headerRowIdx = r;
        break;
      }
    }
    const rawHeaders = headerRowIdx >= 0 ? matrix[headerRowIdx] : matrix[0];
    const headers = rawHeaders.map((h) => String(h ?? "").trim());
    const startIdx = headerRowIdx >= 0 ? headerRowIdx + 1 : 1;
    const rows: Record<string, unknown>[] = [];
    for (let r = startIdx; r < matrix.length; r++) {
      const line = matrix[r] ?? [];
      if (line.every((v) => String(v ?? "").trim() === "")) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((h, colIdx) => {
        if (h) obj[h] = line[colIdx] ?? "";
      });
      rows.push(obj);
    }
    if (!rows.length) continue;

    const kolom: Record<string, string> = {};
    const mapelKolom: { header: string; mapel: string }[] = [];
    for (const h of headers) {
      const k = key(h);
      if (k === "nisn") kolom.nisn = h;
      else if (k === "nis") kolom.nis = h;
      else if (k === "nama" || k === "namamurid" || k === "namasiswa" || k === "namalengkap") kolom.nama = h;
      else if (k === "semester" || k === "smt") kolom.semester = h;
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
      hasil.peringatan.push(`Sheet "${sheetName}" dilewati: tidak ada kolom mata pelajaran dikenali.`);
      continue;
    }

    for (const row of rows) {
      // Lewati baris header berulang di tengah sheet (misal blok kedua berisi "NAMA")
      // serta baris penomoran kolom leger (misal 1, 2, 3, 4, ...)
      const rawNamaVal = kolom.nama ? norm(row[kolom.nama]) : "";
      const rawNisnVal = kolom.nisn ? norm(row[kolom.nisn]) : "";
      if (key(rawNamaVal) === "nama") {
        continue;
      }
      if (
        rawNamaVal &&
        /^\d{1,3}$/.test(rawNamaVal) &&
        (!rawNisnVal || /^\d{1,3}$/.test(rawNisnVal))
      ) {
        continue;
      }

      const siswa = cariSiswa(row, kolom);
      if (!siswa) {
        const label = rawNamaVal || rawNisnVal || norm(row[kolom.nis]);
        if (label) hasil.barisTidakDikenal.push(label);
        continue;
      }
      const semRaw = kolom.semester ? Number(norm(row[kolom.semester])) : effectiveDefaultSem;
      const sem = SEMESTERS.includes(semRaw as (typeof SEMESTERS)[number])
        ? semRaw
        : effectiveDefaultSem;
      // Semester 1 & 2 memakai struktur Fase E (semua 17 mapel umum lintas IPA/IPS)
      const mapelValid = sem <= 2 ? MAPEL_SEMUA : mapelOf(siswa.jurusan);

      for (const { header, mapel } of mapelKolom) {
        if (!mapelValid.includes(mapel)) continue;
        const raw = norm(row[header]).replace(",", ".");
        if (!raw) continue;
        const nilai = Number(raw);
        if (!Number.isFinite(nilai) || nilai <= 0 || nilai > 100) continue;
        const rounded = Math.round(nilai * 100) / 100;
        override[siswa.id] ??= {};
        override[siswa.id][String(sem)] ??= {};
        override[siswa.id][String(sem)][mapel] = rounded;
        hasil.nilaiTerupdate += 1;
        tersentuh.add(siswa.id);
      }
    }
  }

  hasil.siswaTerupdate = tersentuh.size;
  if (hasil.nilaiTerupdate) {
    persist([...tersentuh]);
    applyOverride();
    notify();
  }
  hasil.barisTidakDikenal = [...new Set(hasil.barisTidakDikenal)].slice(0, 20);
  return hasil;
}

/** Template CSV berisi daftar siswa + kolom mapel siap diisi dari rapor. */
export function unduhTemplateNilai(jurusan: "IPA" | "IPS", semester: number) {
  const mapels = mapelOf(jurusan);
  const rows = SISWA.filter((s) => s.jurusan === jurusan).map((s) => ({
    NISN: s.nisn,
    NIS: s.nis,
    Nama: s.nama,
    Kelas: s.kelas,
    Semester: semester,
    ...Object.fromEntries(mapels.map((m) => [m, ""])),
  }));
  downloadFile(
    `template-nilai-rapor-${jurusan}-semester-${semester}.csv`,
    toCSV(rows as Record<string, string | number>[]),
    "text/csv;charset=utf-8",
  );
}
