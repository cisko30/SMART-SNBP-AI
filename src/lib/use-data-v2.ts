// Hook gabungan untuk halaman v2.0 (Ruang Pemantauan, Profil Minat, Riset, Dashboard).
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
  const isBK = user?.peran === "admin_bk";

  useEffect(() => {
    if (!user || user.peran === "siswa") return;
    const subs = [
      dengarSemuaHasil(setHasil),
      dengarSeleksi(setSeleksi),
      dengarKonseling(setKonseling, !isBK),
    ];
    if (isBK) {
      subs.push(dengarPersetujuan(setPersetujuan));
      subs.push(dengarPsikotes(setPsikotes));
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
      ),
    [siswa, hasil, seleksi, konseling, isBK, persetujuan],
  );

  return { user, siswa, hasil, seleksi, konseling, persetujuan, psikotes, baris, loading };
}
