// ============================================================================
// ADAPTER ke kode v1.0 — Menghubungkan modul v2.0 dengan store & auth v1.0.
// ============================================================================
import { useEffect, useMemo, useState } from "react";
import { getRekap, prediksi, rataMapel } from "./analysis";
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
import type { SiswaSumber } from "./pemantauan-data";
import { tebakKodeProdi } from "./prodi-riasec";
import { dengarKodeProdi, getCachedProdiOverrides, type KodeProdiOverride } from "./riasec-firestore";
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

export function savePilihanTargetSiswa(siswaId: string, patch: PilihanTargetSiswa): void {
  if (typeof window === "undefined" || !siswaId) return;
  try {
    const map = getPilihanTargetMap();
    map[siswaId] = { ...(map[siswaId] ?? {}), ...patch };
    window.localStorage.setItem(TARGET_STORAGE_KEY, JSON.stringify(map));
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
  data: (SiswaSumber & { nilaiMapel?: Record<string, number> })[];
  loading: boolean;
} {
  const [ver, setVer] = useState(
    () => getSiswaVersion() + getNilaiVersion() + getTOVersion(),
  );
  const [prodiOverrides, setProdiOverrides] = useState<Map<string, KodeProdiOverride>>(
    () => getCachedProdiOverrides(),
  );

  useEffect(() => {
    loadNilaiRapor();
    loadTO();
    const bump = () =>
      setVer(getSiswaVersion() + getNilaiVersion() + getTOVersion());
    const u1 = subscribeSiswa(bump);
    const u2 = subscribeNilai(bump);
    const u3 = subscribeTO(bump);
    const u4 = subscribeProfil(bump);
    const u5 = dengarKodeProdi((m) => setProdiOverrides(new Map(m)));
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  const data = useMemo(() => {
    void ver;
    const profil = getProfilSekolah();
    const angkatan = profil.tahunPelajaran.split("/")[1] || "2027";
    const rekapAll = getRekap(profil.kuotaSnbpPersen || 40);
    const targetMap = getPilihanTargetMap();

    // Hitung peringkat paralel per jurusan sesuai nilai rata-rata rapor
    const perJurusanRank = new Map<string, number>();
    (["IPA", "IPS"] as const).forEach((jur) => {
      rekapAll
        .filter((r) => r.siswa.jurusan === jur)
        .sort((a, b) => b.skor - a.skor)
        .forEach((r, idx) => perJurusanRank.set(r.siswa.id, idx + 1));
    });

    const prodiById = new Map(PRODI_LIST.map((p) => [p.id, p]));

    return rekapAll.map((r) => {
      const s = r.siswa;
      const adaNilai = SEMESTERS.some((sem) => Object.keys(s.nilai[sem] ?? {}).length > 0);
      const rataRapor = adaNilai ? r.skor : null;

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
      const targetProdi = target?.p1ProdiId ? prodiById.get(target.p1ProdiId) : undefined;
      const rawKategori = targetProdi
        ? prediksi(r, targetProdi, undefined, undefined, "1").kategori
        : null;
      const peluangSnbp: SiswaSumber["peluangSnbp"] =
        rawKategori === "Sangat Tinggi"
          ? "Tinggi"
          : rawKategori === "Sangat Rendah"
            ? "Rendah"
            : rawKategori;
      const kodeRiasecPilihan1 = targetProdi
        ? (prodiOverrides.get(targetProdi.id)?.kodeRiasec ?? tebakKodeProdi(targetProdi.nama))
        : null;

      const nilaiMapel: Record<string, number> = {};
      for (const mp of mapelOf(s.jurusan)) {
        const val = rataMapel(s, mp);
        if (val > 0) nilaiMapel[mp] = Math.round(val * 10) / 10;
      }

      const kipHint = `${s.catatanBK} ${s.organisasi.join(" ")}`.toLowerCase();
      const pembiayaan = (
        kipHint.includes("kip") || kipHint.includes("pip") ? "KIP/PIP" : "Tidak ada data"
      ) as SiswaSumber["pembiayaan"];

      return {
        siswaId: s.id,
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
        rataRapor,
        peringkatParalel: adaNilai ? (perJurusanRank.get(s.id) ?? r.rankJurusan) : null,
        skorTO,
        peluangSnbp,
        kodeRiasecPilihan1,
        nilaiMapel,
        pembiayaan,
        waOrtu: s.waOrtu || null,
        hpSiswa: s.hp || null,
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
