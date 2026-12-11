// Hook gabungan v2.0 + v3.0 dengan shared store & batched emissions (menghindari 11x re-render beruntun).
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
import { bangunBaris, type SiswaSumber } from "./pemantauan-data";
import type { BarisPemantauan } from "./pemantauan-filter";
import { BOBOT_DEFAULT } from "./risiko";
import { useSiswaSumber, usePenggunaAktif } from "./adapter-v1";

interface SharedV2Snapshot {
  hasil: RiasecHasilDoc[];
  seleksi: Map<string, SeleksiStatusDoc>;
  konseling: KonselingDoc[];
  persetujuan: Map<string, PersetujuanDoc>;
  psikotes: Map<string, PsikotesDoc>;
  psikotesRecords: Map<string, PsikotesRecord>;
  parentAlignments: Map<string, ParentAlignment>;
  snbtPlans: Map<string, SnbtStrategyPlan>;
  altPathways: Map<string, AlternativePathway>;
  prodiFinance: Map<string, PtnProdiFinance>;
  wellbeingBk: WellbeingCheckin[];
}

const EMPTY_SNAPSHOT: SharedV2Snapshot = {
  hasil: [],
  seleksi: new Map(),
  konseling: [],
  persetujuan: new Map(),
  psikotes: new Map(),
  psikotesRecords: new Map(),
  parentAlignments: new Map(),
  snbtPlans: new Map(),
  altPathways: new Map(),
  prodiFinance: new Map(),
  wellbeingBk: [],
};

let currentPoolKey: "none" | "bk" | "walas" = "none";
let sharedSnap: SharedV2Snapshot = { ...EMPTY_SNAPSHOT };
let poolUnsubs: (() => void)[] = [];
const poolListeners = new Set<(snap: SharedV2Snapshot) => void>();
let pendingFlush = false;

function schedulePoolEmit() {
  if (pendingFlush) return;
  pendingFlush = true;
  queueMicrotask(() => {
    pendingFlush = false;
    const snap = { ...sharedSnap };
    sharedSnap = snap;
    poolListeners.forEach((fn) => fn(snap));
  });
}

function ensureSharedPool(mode: "none" | "bk" | "walas") {
  if (mode === "none" || currentPoolKey === mode) return;
  poolUnsubs.forEach((u) => u());
  poolUnsubs = [];
  currentPoolKey = mode;
  const isBK = mode === "bk";

  poolUnsubs = [
    dengarSemuaHasil((v) => { sharedSnap.hasil = v; schedulePoolEmit(); }),
    dengarSeleksi((v) => { sharedSnap.seleksi = v; schedulePoolEmit(); }),
    dengarKonseling((v) => { sharedSnap.konseling = v; schedulePoolEmit(); }, !isBK),
    dengarSemuaPsikotesRecords((v) => { sharedSnap.psikotesRecords = v; schedulePoolEmit(); }),
    dengarSemuaParentAlignment((v) => { sharedSnap.parentAlignments = v; schedulePoolEmit(); }),
    dengarSemuaSnbtPlans((v) => { sharedSnap.snbtPlans = v; schedulePoolEmit(); }),
    dengarSemuaAlternativePathways((v) => { sharedSnap.altPathways = v; schedulePoolEmit(); }),
    dengarSemuaProdiFinance((v) => { sharedSnap.prodiFinance = v; schedulePoolEmit(); }),
  ];

  if (isBK) {
    poolUnsubs.push(
      dengarPersetujuan((v) => { sharedSnap.persetujuan = v; schedulePoolEmit(); }),
      dengarPsikotes((v) => { sharedSnap.psikotes = v; schedulePoolEmit(); }),
      dengarWellbeingBK((v) => { sharedSnap.wellbeingBk = v; schedulePoolEmit(); }),
    );
  } else {
    sharedSnap.persetujuan = new Map();
    sharedSnap.psikotes = new Map();
    sharedSnap.wellbeingBk = [];
    schedulePoolEmit();
  }
}

let lastBarisDeps: {
  siswa?: SiswaSumber[];
  snap?: SharedV2Snapshot;
  isBK?: boolean;
  result: BarisPemantauan[];
} = { result: [] };

export function useDataV2() {
  const user = usePenggunaAktif();
  const { data: siswa, loading } = useSiswaSumber();
  const isBK = user?.peran === "admin_bk";
  const mode: "none" | "bk" | "walas" =
    !user || user.peran === "siswa" ? "none" : isBK ? "bk" : "walas";

  const [snap, setSnap] = useState<SharedV2Snapshot>(() => {
    if (mode !== "none" && currentPoolKey !== mode) ensureSharedPool(mode);
    return sharedSnap;
  });

  useEffect(() => {
    if (mode === "none") return;
    ensureSharedPool(mode);
    setSnap(sharedSnap);
    poolListeners.add(setSnap);
    return () => {
      poolListeners.delete(setSnap);
    };
  }, [mode]);

  const baris = useMemo(() => {
    if (
      lastBarisDeps.siswa === siswa &&
      lastBarisDeps.snap === snap &&
      lastBarisDeps.isBK === isBK
    ) {
      return lastBarisDeps.result;
    }
    const result = bangunBaris(
      siswa,
      snap.hasil,
      snap.seleksi,
      snap.konseling,
      BOBOT_DEFAULT,
      new Date(),
      isBK ? snap.persetujuan : undefined,
      {
        psikotesRecords: snap.psikotesRecords,
        parentAlignments: snap.parentAlignments,
        snbtPlans: snap.snbtPlans,
        altPathways: snap.altPathways,
        prodiFinance: snap.prodiFinance,
        wellbeingBk: isBK ? snap.wellbeingBk : undefined,
      },
    );
    lastBarisDeps = { siswa, snap, isBK, result };
    return result;
  }, [siswa, snap, isBK]);

  return {
    user,
    siswa,
    hasil: snap.hasil,
    seleksi: snap.seleksi,
    konseling: snap.konseling,
    persetujuan: snap.persetujuan,
    psikotes: snap.psikotes,
    psikotesRecords: snap.psikotesRecords,
    parentAlignments: snap.parentAlignments,
    snbtPlans: snap.snbtPlans,
    altPathways: snap.altPathways,
    prodiFinance: snap.prodiFinance,
    wellbeingBk: snap.wellbeingBk,
    baris,
    loading,
  };
}
