// Hook gabungan untuk halaman v2.0.
import { useEffect, useMemo, useState } from "react";
import {
  dengarSemuaHasil, dengarSeleksi, dengarKonseling, dengarPersetujuan,
  type RiasecHasilDoc, type SeleksiStatusDoc, type KonselingDoc, type PersetujuanDoc,
} from "./riasec-firestore";
import { bangunBaris } from "./pemantauan-data";
import { useSiswaSumber, usePenggunaAktif } from "./adapter-v1";

export function useDataV2() {
  const user = usePenggunaAktif();
  const { data: siswa, loading } = useSiswaSumber();
  const [hasil, setHasil] = useState<RiasecHasilDoc[]>([]);
  const [seleksi, setSeleksi] = useState<Map<string, SeleksiStatusDoc>>(new Map());
  const [konseling, setKonseling] = useState<KonselingDoc[]>([]);
  const [persetujuan, setPersetujuan] = useState<Map<string, PersetujuanDoc>>(new Map());
  const isBK = user?.peran === "admin_bk";

  useEffect(() => {
    if (!user || user.peran === "siswa") return;
    const subs = [dengarSemuaHasil(setHasil), dengarSeleksi(setSeleksi), dengarKonseling(setKonseling, !isBK)];
    if (isBK) subs.push(dengarPersetujuan(setPersetujuan));
    return () => subs.forEach((u) => u());
  }, [user?.uid, user?.peran, isBK]);

  const baris = useMemo(() => bangunBaris(siswa, hasil, seleksi, konseling), [siswa, hasil, seleksi, konseling]);
  return { user, siswa, hasil, seleksi, konseling, persetujuan, baris, loading };
}
