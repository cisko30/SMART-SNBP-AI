// Hook gabungan v2.0 + v3.0 (Ruang Pemantauan, Profil Minat, Psikotes, Student Care, SNBT, Riset, Dashboard).
import { useEffect, useMemo, useState } from "react";
import {
  dengarSemuaHasil,
  dengarSeleksi,
  dengarKonseling,
  dengarPersetujuan,
  dengarPsikotes,
  type RiasecHasilDoc,
  type SeleksiStatusDoc,
  type KonselingDoc,
  type PersetujuanDoc,
  type PsikotesDoc,
} from "./riasec-firestore";
import {
  dengarSemuaAlternativePathways,
  dengarSemuaParentAlignment,
  dengarSemuaProdiFinance,
  dengarSemuaPsikotesRecords,
  dengarSemuaSnbtPlans,
  dengarWellbeingBK,
} from "./v3-store";
import type {
  AlternativePathway,
  ParentAlignment,
  PsikotesRecord,
  PtnProdiFinance,
  SnbtStrategyPlan,
  WellbeingCheckin,
} from "@/types/v3";
import { bangunBaris } from "./pemantauan-data";
import { BOBOT_DEFAULT } from "./risiko";
import { useSiswaSumber, usePenggunaAktif } from "./adapter-v1";

export function useDataV2() {
  const user = usePenggunaAktif();
  const { data: siswa, loading } = useSiswaSumber();
  const [hasil, setHasil] = useState<RiasecHasilDoc[]>([]);
  const [seleksi, setSeleksi] = useState<Map<string, SeleksiStatusDoc>>(new Map());
  const [konseling, setKonseling] = useState<KonselingDoc[]>([]);
  const [persetujuan, setPersetujuan] = useState<Map<string, PersetujuanDoc>>(new Map());
  const [psikotes, setPsikotes] = useState<Map<string, PsikotesDoc>>(new Map());

  // State ekosistem v3.0
  const [psikotesRecords, setPsikotesRecords] = useState<Map<string, PsikotesRecord>>(new Map());
  const [parentAlignments, setParentAlignments] = useState<Map<string, ParentAlignment>>(new Map());
  const [snbtPlans, setSnbtPlans] = useState<Map<string, SnbtStrategyPlan>>(new Map());
  const [altPathways, setAltPathways] = useState<Map<string, AlternativePathway>>(new Map());
  const [prodiFinance, setProdiFinance] = useState<Map<string, PtnProdiFinance>>(new Map());
  const [wellbeingBk, setWellbeingBk] = useState<WellbeingCheckin[]>([]);

  const isBK = user?.peran === "admin_bk";

  useEffect(() => {
    if (!user || user.peran === "siswa") return;
    const subs = [
      dengarSemuaHasil(setHasil),
      dengarSeleksi(setSeleksi),
      dengarKonseling(setKonseling, !isBK),
      dengarSemuaPsikotesRecords(setPsikotesRecords),
      dengarSemuaParentAlignment(setParentAlignments),
      dengarSemuaSnbtPlans(setSnbtPlans),
      dengarSemuaAlternativePathways(setAltPathways),
      dengarSemuaProdiFinance(setProdiFinance),
    ];
    if (isBK) {
      subs.push(dengarPersetujuan(setPersetujuan));
      subs.push(dengarPsikotes(setPsikotes));
      subs.push(dengarWellbeingBK(setWellbeingBk));
    }
    return () => subs.forEach((u) => u());
  }, [user?.uid, user?.peran, isBK]);

  const baris = useMemo(
    () =>
      bangunBaris(
        siswa,
        hasil,
        seleksi,
        konseling,
        BOBOT_DEFAULT,
        new Date(),
        isBK ? persetujuan : undefined,
        {
          psikotesRecords,
          parentAlignments,
          snbtPlans,
          altPathways,
          prodiFinance,
          wellbeingBk: isBK ? wellbeingBk : undefined,
        },
      ),
    [
      siswa,
      hasil,
      seleksi,
      konseling,
      isBK,
      persetujuan,
      psikotesRecords,
      parentAlignments,
      snbtPlans,
      altPathways,
      prodiFinance,
      wellbeingBk,
    ],
  );

  return {
    user,
    siswa,
    hasil,
    seleksi,
    konseling,
    persetujuan,
    psikotes,
    psikotesRecords,
    parentAlignments,
    snbtPlans,
    altPathways,
    prodiFinance,
    wellbeingBk,
    baris,
    loading,
  };
}
