// Pemetaan pendaftaran: guru BK memilih (ceklis) mapel dan peserta
// yang ikut diinput ke berkas pendaftaran SNBP / SPAN.
import { getProfilSekolah, SISWA, type Jurusan } from "./data";
import { getRekap, subscribeRekap } from "./analysis";

export type Jalur = "SNBP" | "SPAN";

const KEY = "smartsnbp.pemetaan.v1";

type MapelState = Record<Jalur, Partial<Record<Jurusan, string[]>>>;
type PesertaState = Record<Jalur, string[] | null>; // null = otomatis

let mapel: MapelState = { SNBP: {}, SPAN: {} };
let peserta: PesertaState = { SNBP: null, SPAN: null };
let version = 0;
let loaded = false;
const listeners = new Set<() => void>();

export function subscribePemetaan(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function getPemetaanVersion() {
  return version;
}
function notify() {
  version += 1;
  listeners.forEach((fn) => fn());
}

export function loadPemetaan() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as { mapel?: MapelState; peserta?: PesertaState };
      mapel = { SNBP: p.mapel?.SNBP ?? {}, SPAN: p.mapel?.SPAN ?? {} };
      peserta = { SNBP: p.peserta?.SNBP ?? null, SPAN: p.peserta?.SPAN ?? null };
    }
  } catch {
    mapel = { SNBP: {}, SPAN: {} };
    peserta = { SNBP: null, SPAN: null };
  }
  notify();
}

function persist() {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify({ mapel, peserta }));
    import("./firebase-sync")
      .then((m) => m.pushCloudSync("pemetaan", { mapel, peserta }))
      .catch(() => {});
  }
}

export function getPemetaanSnapshot(): { mapel: MapelState; peserta: PesertaState } {
  return {
    mapel: { SNBP: { ...mapel.SNBP }, SPAN: { ...mapel.SPAN } },
    peserta: {
      SNBP: peserta.SNBP ? [...peserta.SNBP] : null,
      SPAN: peserta.SPAN ? [...peserta.SPAN] : null,
    },
  };
}

export function applyCloudPemetaan(data: { mapel?: MapelState; peserta?: PesertaState }) {
  if (!data) return;
  mapel = { SNBP: data.mapel?.SNBP ?? {}, SPAN: data.mapel?.SPAN ?? {} };
  peserta = { SNBP: data.peserta?.SNBP ?? null, SPAN: data.peserta?.SPAN ?? null };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify({ mapel, peserta }));
  }
  notify();
}

// ---------- Mapel ----------
/** Kunci mapel yang diceklis. Belum diatur = semua mapel tersedia ikut. */
export function mapelDipilih(jalur: Jalur, jurusan: Jurusan, semua: string[]): string[] {
  const dipilih = mapel[jalur][jurusan];
  if (!dipilih) return [...semua];
  return semua.filter((k) => dipilih.includes(k));
}

export function isMapelDipilih(jalur: Jalur, jurusan: Jurusan, kunci: string) {
  const dipilih = mapel[jalur][jurusan];
  return dipilih ? dipilih.includes(kunci) : true;
}

export function isMapelDiatur(jalur: Jalur, jurusan: Jurusan) {
  return Boolean(mapel[jalur][jurusan]);
}

export function toggleMapel(jalur: Jalur, jurusan: Jurusan, kunci: string, semua: string[]) {
  const kini = mapel[jalur][jurusan] ?? [...semua];
  mapel[jalur][jurusan] = kini.includes(kunci)
    ? kini.filter((k) => k !== kunci)
    : [...kini, kunci];
  persist();
  notify();
}

export function setSemuaMapel(jalur: Jalur, jurusan: Jurusan, semua: string[], pilih: boolean) {
  mapel[jalur][jurusan] = pilih ? [...semua] : [];
  persist();
  notify();
}

export function resetMapel(jalur: Jalur, jurusan: Jurusan) {
  delete mapel[jalur][jurusan];
  persist();
  notify();
}

// ---------- Peserta ----------
/** Kandidat peserta: SNBP = per jurusan, SPAN = semua siswa aktif. */
export function kandidatPeserta(jalur: Jalur, jurusan?: Jurusan) {
  return SISWA.filter((s) => s.aktif && (jalur === "SNBP" ? s.jurusan === jurusan : true));
}

/** Default otomatis: SNBP hanya siswa Eligible, SPAN semua siswa (umum). */
export function pesertaOtomatis(jalur: Jalur): string[] {
  if (jalur === "SPAN") return SISWA.filter((s) => s.aktif).map((s) => s.id);
  const persen = getProfilSekolah().kuotaSnbpPersen || 40;
  return getRekap(persen)
    .filter((r) => r.siswa.aktif && r.eligible === "Eligible")
    .map((r) => r.siswa.id);
}

/**
 * Menyelaraskan daftar peserta Pemetaan SNBP terhadap status Eligible terkini
 * (dipanggil setelah koreksi manual atau penetapan massal di Ruang Pemantauan).
 */
export function syncPemetaanSnbpDenganEligible(explicitIds?: string[]): void {
  const target = [...new Set(explicitIds ?? pesertaOtomatis("SNBP"))];
  if (peserta.SNBP !== null) {
    peserta.SNBP = target;
    persist();
  }
  notify();
}

subscribeRekap(() => {
  notify();
});

export function isPesertaOtomatis(jalur: Jalur) {
  return peserta[jalur] === null;
}

export function pesertaIds(jalur: Jalur): string[] {
  return peserta[jalur] ?? pesertaOtomatis(jalur);
}

export function isPeserta(jalur: Jalur, siswaId: string) {
  return pesertaIds(jalur).includes(siswaId);
}

export function togglePeserta(jalur: Jalur, siswaId: string) {
  const kini = pesertaIds(jalur);
  peserta[jalur] = kini.includes(siswaId)
    ? kini.filter((id) => id !== siswaId)
    : [...kini, siswaId];
  persist();
  notify();
}

export function setPeserta(jalur: Jalur, ids: string[]) {
  peserta[jalur] = [...new Set(ids)];
  persist();
  notify();
}

export function resetPeserta(jalur: Jalur) {
  peserta[jalur] = null;
  persist();
  notify();
}

/** Daftar siswa peserta (terurut sesuai dataset). */
export function siswaPeserta(jalur: Jalur, jurusan?: Jurusan) {
  const ids = new Set(pesertaIds(jalur));
  return kandidatPeserta(jalur, jurusan).filter((s) => ids.has(s.id));
}
