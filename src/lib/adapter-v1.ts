// ============================================================================
// ADAPTER ke kode v1.0 — Menghubungkan modul v2.0 dengan seluruh store & auth v1.0 secara real-time.
// ============================================================================
import { useEffect, useMemo, useState } from "react";
import {
  evaluasiPortofolioSNBP,
  getRekap,
  getRekapVersion,
  klusterOf,
  prediksi,
  rataMapel,
  subscribeRekap,
  type Kategori,
} from "./analysis";
import { useAuth } from "./auth";
import {
  PRODI_LIST,
  SEMESTERS,
  SISWA,
  getDaftarWaliKelas,
  getProfilSekolah,
  getSiswaVersion,
  mapelOf,
  ptnById,
  subscribeProfil,
  subscribeSiswa,
} from "./data";
import { getNilaiVersion, loadNilaiRapor, subscribeNilai } from "./import-nilai";
import type { SiswaSumber, TargetProdiInfo } from "./pemantauan-data";
import { getPemetaanVersion, isPeserta, loadPemetaan, subscribePemetaan } from "./pemetaan";
import { tebakKodeProdi } from "./prodi-riasec";
import { dengarKodeProdi, getCachedProdiOverrides, type KodeProdiOverride } from "./riasec-firestore";
import { hitungTargetSemesterAktif, type SubKelompok } from "./seleksi";
import { getTKA, getTKAVersion, loadTKA, rataTKA, subscribeTKA } from "./tka";
import { getTO, getTOVersion, loadTO, subscribeTO } from "./tryout";

export interface PenggunaAktif {
  uid: string;
  nama: string;
  peran: "admin_bk" | "wali_kelas" | "siswa";
  rombelBinaan?: string[];
  siswaId?: string;
  tingkat?: "X" | "XI" | "XII";
  rombel?: string;
}

const TARGET_STORAGE_KEY = "smartsnbp.pilihan_target.v1";

export interface PilihanTargetSiswa {
  p1PtnId?: string;
  p1ProdiId?: string;
  p2PtnId?: string;
  p2ProdiId?: string;
  updatedAt?: string;
}

let targetVersion = 0;
const targetListeners = new Set<() => void>();
function notifyTargetListeners() {
  targetVersion += 1;
  targetListeners.forEach((fn) => fn());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (ev) => {
    if (ev.key === TARGET_STORAGE_KEY) notifyTargetListeners();
  });
}

export function subscribeTargetPilihan(fn: () => void): () => void {
  targetListeners.add(fn);
  return () => {
    targetListeners.delete(fn);
  };
}

export function getTargetPilihanVersion(): number {
  return targetVersion;
}

export function getPilihanTargetMap(): Record<string, PilihanTargetSiswa> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(TARGET_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, PilihanTargetSiswa>) : {};
  } catch {
    return {};
  }
}

export function getPilihanTargetSiswa(siswaId: string): PilihanTargetSiswa | undefined {
  return getPilihanTargetMap()[siswaId];
}

export function applyCloudPilihanTarget(cloudMap: Record<string, PilihanTargetSiswa>): void {
  if (typeof window === "undefined" || !cloudMap || typeof cloudMap !== "object") return;
  try {
    const localMap = getPilihanTargetMap();
    const merged: Record<string, PilihanTargetSiswa> = { ...localMap };
    for (const [id, remote] of Object.entries(cloudMap)) {
      const loc = localMap[id];
      if (!loc || (remote.updatedAt && (!loc.updatedAt || remote.updatedAt >= loc.updatedAt))) {
        merged[id] = remote;
      }
    }
    window.localStorage.setItem(TARGET_STORAGE_KEY, JSON.stringify(merged));
    notifyTargetListeners();
  } catch {
    // ignore storage errors
  }
}

export function savePilihanTargetSiswa(siswaId: string, patch: PilihanTargetSiswa): void {
  if (typeof window === "undefined" || !siswaId) return;
  try {
    const map = getPilihanTargetMap();
    const prev = map[siswaId];
    const nextEntry: PilihanTargetSiswa = {
      ...(prev ?? {}),
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (
      prev &&
      prev.p1PtnId === nextEntry.p1PtnId &&
      prev.p1ProdiId === nextEntry.p1ProdiId &&
      prev.p2PtnId === nextEntry.p2PtnId &&
      prev.p2ProdiId === nextEntry.p2ProdiId
    ) {
      return;
    }
    map[siswaId] = nextEntry;
    window.localStorage.setItem(TARGET_STORAGE_KEY, JSON.stringify(map));
    notifyTargetListeners();
    import("./firebase-sync")
      .then((m) => m.pushSinglePilihanTarget(siswaId, nextEntry))
      .catch(() => {});
  } catch {
    // ignore storage errors
  }
}

function tingkatDariKelas(kelas?: string): "X" | "XI" | "XII" {
  const k = (kelas ?? "").trim().toUpperCase();
  if (k.startsWith("XII")) return "XII";
  if (k.startsWith("XI ")) return "XI";
  if (k.startsWith("X ")) return "X";
  return "XII";
}

function mapKategoriPeluang(k: Kategori): "Tinggi" | "Sedang" | "Rendah" {
  if (k === "Sangat Tinggi" || k === "Tinggi") return "Tinggi";
  if (k === "Sangat Rendah" || k === "Rendah") return "Rendah";
  return "Sedang";
}

export function usePenggunaAktif(): PenggunaAktif | null {
  const { session } = useAuth();
  const [ver, setVer] = useState(0);

  useEffect(() => {
    const bump = () => setVer((v) => v + 1);
    const u1 = subscribeProfil(bump);
    const u2 = subscribeSiswa(bump);
    return () => {
      u1();
      u2();
    };
  }, []);

  return useMemo(() => {
    void ver;
    if (!session) return null;
    if (session.role === "admin_bk") {
      return {
        uid: session.username || "admin_bk",
        nama: session.nama,
        peran: "admin_bk",
      };
    }
    if (session.role === "wali_kelas") {
      const daftarRombel = getDaftarWaliKelas().map((w) => w.kelas);
      return {
        uid: session.username || "wali_kelas",
        nama: session.nama,
        peran: "wali_kelas",
        rombelBinaan: daftarRombel.length
          ? daftarRombel
          : ["XII IPA 1", "XII IPA 3", "XII IPS 2", "XII IPS 4"],
      };
    }
    const siswaObj = SISWA.find((s) => s.id === session.siswaId || s.nis === session.nis);
    const rombel = siswaObj?.kelas ?? session.kelas ?? "XII IPA 1";
    return {
      uid: siswaObj?.id ?? session.siswaId ?? session.nis ?? session.username,
      nama: siswaObj?.nama ?? session.nama,
      peran: "siswa",
      siswaId: siswaObj?.id ?? session.siswaId,
      tingkat: tingkatDariKelas(rombel),
      rombel,
    };
  }, [session, ver]);
}

export function useSiswaSumber(): {
  data: SiswaSumber[];
  loading: boolean;
} {
  const [ver, setVer] = useState(
    () =>
      getSiswaVersion() +
      getNilaiVersion() +
      getTOVersion() +
      getTKAVersion() +
      getPemetaanVersion() +
      getTargetPilihanVersion() +
      getRekapVersion(),
  );
  const [prodiOverrides, setProdiOverrides] = useState<Map<string, KodeProdiOverride>>(
    () => getCachedProdiOverrides(),
  );

  useEffect(() => {
    loadNilaiRapor();
    loadTO();
    loadTKA();
    loadPemetaan();
    const bump = () =>
      setVer(
        getSiswaVersion() +
          getNilaiVersion() +
          getTOVersion() +
          getTKAVersion() +
          getPemetaanVersion() +
          getTargetPilihanVersion() +
          getRekapVersion(),
      );
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    const u3 = subscribeTO(bump);
    const u4 = subscribeTKA(bump);
    const u5 = subscribePemetaan(bump);
    const u6 = subscribeProfil(bump);
    const u7 = subscribeTargetPilihan(bump);
    const u8 = dengarKodeProdi((m) => setProdiOverrides(new Map(m)));
    const u9 = subscribeRekap(bump);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
      u9();
    };
  }, []);

  const data = useMemo(() => {
    void ver;
    const profil = getProfilSekolah();
    const angkatan = profil.tahunPelajaran.split("/")[1] || "2027";
    const rekapAll = getRekap(profil.kuotaSnbpPersen || 40);
    const targetMap = getPilihanTargetMap();

    const perJurusanRank = new Map<string, number>();
    (["IPA", "IPS"] as const).forEach((jur) => {
      rekapAll
        .filter((r) => r.siswa.jurusan === jur)
        .sort((a, b) => b.skor - a.skor)
        .forEach((r, idx) => perJurusanRank.set(r.siswa.id, idx + 1));
    });

    const prodiById = new Map(PRODI_LIST.map((p) => [p.id, p]));
    const kodeOfProdi = (prodiId: string, nama: string) =>
      prodiOverrides.get(prodiId)?.kodeRiasec ?? tebakKodeProdi(nama);

    const targetSemSekolah = hitungTargetSemesterAktif(
      rekapAll
        .filter((x) => x.siswa.aktif !== false)
        .map((x) => SEMESTERS.filter((sem) => Object.keys(x.siswa.nilai[sem] ?? {}).length > 0).length),
    );

    return rekapAll.map((r) => {
      const s = r.siswa;
      const semTerisiList = SEMESTERS.filter((sem) => Object.keys(s.nilai[sem] ?? {}).length > 0);
      const adaNilai = semTerisiList.length > 0;
      const rataRapor = adaNilai ? r.skor : null;
      const biodataOk = Boolean(s.nisn.trim() && s.nama.trim() && s.kelas.trim());
      const dataLengkap =
        s.aktif !== false && adaNilai && biodataOk && semTerisiList.length >= targetSemSekolah;

      const perSemester: Record<number, number> = {};
      for (const ps of r.perSemester) {
        if (ps.nilai > 0) perSemester[ps.semester] = ps.nilai;
      }

      const skorTO = [...getTO(s.id)]
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
        .map((t) => ({
          tanggal: t.tanggal,
          PU: Number(t.skor.PU ?? 0),
          PPU: Number(t.skor.PPU ?? 0),
          PBM: Number(t.skor.PBM ?? 0),
          PK: Number(t.skor.PK ?? 0),
          LBI: Number(t.skor.LBI ?? 0),
          LBE: Number(t.skor.LBE ?? 0),
          PM: Number(t.skor.PM ?? 0),
        }));

      const target = targetMap[s.id];
      const p1Prodi = target?.p1ProdiId ? prodiById.get(target.p1ProdiId) : undefined;
      const p2Prodi = target?.p2ProdiId ? prodiById.get(target.p2ProdiId) : undefined;
      const p1Ptn = p1Prodi ? ptnById(p1Prodi.ptnId) : undefined;
      const p2Ptn = p2Prodi ? ptnById(p2Prodi.ptnId) : undefined;

      const portofolio =
        p1Prodi && p2Prodi ? evaluasiPortofolioSNBP(r, p1Prodi, p2Prodi) : null;
      const p1Pred = portofolio
        ? portofolio.pilihan1.hasil
        : p1Prodi
          ? prediksi(r, p1Prodi, undefined, undefined, "1")
          : null;
      const p2Pred = portofolio
        ? portofolio.pilihan2.hasil
        : p2Prodi
          ? prediksi(r, p2Prodi, undefined, undefined, "2")
          : null;

      const pilihan1: TargetProdiInfo | null =
        p1Prodi && p1Ptn && p1Pred
          ? {
              ptnId: p1Ptn.id,
              ptnNama: p1Ptn.nama,
              ptnSingkatan: p1Ptn.singkatan,
              provinsi: p1Ptn.provinsi,
              prodiId: p1Prodi.id,
              prodiNama: p1Prodi.nama,
              rumpun: p1Prodi.rumpun,
              kodeRiasec: kodeOfProdi(p1Prodi.id, p1Prodi.nama),
              peluang: p1Pred.peluang,
              kategori: mapKategoriPeluang(p1Pred.kategori),
              rasioKeketatan: p1Pred.rasioKeketatan,
              jumlahAlumniSnbp: p1Pred.jumlahAlumniSnbp,
              totalAlumni: p1Pred.jumlahAlumni,
              lintasJurusan: p1Pred.lintasJurusan,
              kluster: klusterOf(p1Prodi.nama),
            }
          : null;

      const pilihan2: TargetProdiInfo | null =
        p2Prodi && p2Ptn && p2Pred
          ? {
              ptnId: p2Ptn.id,
              ptnNama: p2Ptn.nama,
              ptnSingkatan: p2Ptn.singkatan,
              provinsi: p2Ptn.provinsi,
              prodiId: p2Prodi.id,
              prodiNama: p2Prodi.nama,
              rumpun: p2Prodi.rumpun,
              kodeRiasec: kodeOfProdi(p2Prodi.id, p2Prodi.nama),
              peluang: p2Pred.peluang,
              kategori: mapKategoriPeluang(p2Pred.kategori),
              rasioKeketatan: p2Pred.rasioKeketatan,
              jumlahAlumniSnbp: p2Pred.jumlahAlumniSnbp,
              totalAlumni: p2Pred.jumlahAlumni,
              lintasJurusan: p2Pred.lintasJurusan,
              kluster: klusterOf(p2Prodi.nama),
            }
          : null;

      const peluangSnbp: SiswaSumber["peluangSnbp"] = pilihan1?.kategori ?? null;
      const kodeRiasecPilihan1 = pilihan1?.kodeRiasec ?? null;

      const nilaiMapel: Record<string, number> = {};
      for (const mp of mapelOf(s.jurusan)) {
        const val = rataMapel(s, mp);
        if (val > 0) nilaiMapel[mp] = Math.round(val * 10) / 10;
      }

      const tkaRow = getTKA(s.id);
      const tkaRataVal = rataTKA(s.id, s.jurusan);

      let usulanSubKelompok: SubKelompok = "B1";
      if (!dataLengkap || !adaNilai || s.aktif === false) usulanSubKelompok = "B3";
      else if (r.eligible === "Diskualifikasi (Ada SP)") usulanSubKelompok = "B2";
      else if (r.eligible === "Eligible") usulanSubKelompok = "A";
      else usulanSubKelompok = "B1";

      const kipHint = `${s.catatanBK} ${s.organisasi.join(" ")} ${s.prestasi.join(" ")}`.toLowerCase();
      const pembiayaan = (
        kipHint.includes("kip-k") || kipHint.includes("kipk")
          ? "Minat KIP-K"
          : kipHint.includes("kip") || kipHint.includes("pip")
            ? "KIP/PIP"
            : "Tidak ada data"
      ) as SiswaSumber["pembiayaan"];

      return {
        siswaId: s.id,
        nis: s.nis,
        nama: s.nama,
        nisn: s.nisn,
        jenisKelamin: s.jenisKelamin,
        angkatan,
        tingkat: tingkatDariKelas(s.kelas),
        rombel: s.kelas,
        jurusan: s.jurusan,
        waliKelas: s.waliKelas,
        ruangTO: null,
        statusSP: s.statusSP ?? "Tidak Ada",
        jumlahPelanggaran: s.jumlahPelanggaran ?? 0,
        catatanPelanggaran: s.catatanPelanggaran ?? "",
        catatanBK: s.catatanBK,
        catatanWali: s.catatanWali,
        rataRapor,
        skorAkademik: adaNilai ? r.skor : null,
        perSemester,
        semesterTerisi: semTerisiList.length,
        dataLengkap,
        trendRapor: adaNilai ? r.trend : null,
        trendLabel: adaNilai ? r.trendLabel : null,
        konsistensiRapor: adaNilai ? r.konsistensi : null,
        peringkatParalel: adaNilai ? (perJurusanRank.get(s.id) ?? r.rankJurusan) : null,
        peringkatSekolah: adaNilai ? r.rankSekolah : null,
        peringkatKelas: adaNilai ? r.rankKelas : null,
        mapelTerkuat: adaNilai ? r.terkuat : null,
        mapelTerlemah: adaNilai ? r.terlemah : null,
        skorTO,
        peluangSnbp,
        kodeRiasecPilihan1,
        nilaiMapel,
        prestasi: s.prestasi,
        jumlahPrestasi: s.prestasi.length,
        poinPrestasi: r.poinPrestasi,
        organisasi: s.organisasi,
        nilaiTKA: Object.keys(tkaRow).length ? tkaRow : undefined,
        rataTKA: tkaRataVal !== null ? Math.round(tkaRataVal * 10) / 10 : null,
        jumlahMapelTKA: Object.keys(tkaRow).length,
        pemetaanSnbp: isPeserta("SNBP", s.id),
        pemetaanSpan: isPeserta("SPAN", s.id),
        usulanSubKelompok,
        tampilkanEligible: Boolean(profil.tampilkanEligible),
        pilihan1,
        pilihan2,
        peluangKumulatif: portofolio?.peluangKumulatif ?? pilihan1?.peluang ?? null,
        regulasiWilayahValid: portofolio
          ? portofolio.statusRegulasiWilayah.valid
          : pilihan1
            ? pilihan1.provinsi === "Jawa Barat"
            : null,
        auditHierarkiStatus: portofolio?.auditHierarki.status ?? null,
        pembiayaan,
        namaOrtu: s.namaOrtu ?? "",
        alamat: s.alamat ?? "",
        waOrtu: s.waOrtu || null,
        hpSiswa: s.hp || null,
        aktif: s.aktif,
      };
    });
  }, [ver, prodiOverrides]);

  return { data, loading: false };
}

export function useDaftarProdi(): {
  id: string;
  nama: string;
  ptn: string;
  kodeRiasec?: string | null;
  kodeRiasecSumber?: "otomatis" | "manual" | null;
}[] {
  const [ver, setVer] = useState(() => getSiswaVersion());
  const [overrides, setOverrides] = useState<Map<string, KodeProdiOverride>>(
    () => getCachedProdiOverrides(),
  );

  useEffect(() => {
    const u1 = subscribeSiswa(() => setVer(getSiswaVersion()));
    const u2 = dengarKodeProdi((m) => setOverrides(new Map(m)));
    return () => {
      u1();
      u2();
    };
  }, []);

  return useMemo(() => {
    void ver;
    return PRODI_LIST.map((p) => {
      const ov = overrides.get(p.id);
      const auto = tebakKodeProdi(p.nama);
      return {
        id: p.id,
        nama: p.nama,
        ptn: ptnById(p.ptnId)?.singkatan ?? p.ptnId.toUpperCase(),
        kodeRiasec: ov?.kodeRiasec ?? auto,
        kodeRiasecSumber: ov?.kodeRiasecSumber ?? (auto ? "otomatis" : null),
      };
    });
  }, [ver, overrides]);
}
