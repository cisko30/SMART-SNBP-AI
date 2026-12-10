// Kartu ringkasan v3.0 di Dashboard BK/Wali Kelas: Eligible/Non-Eligible, RIASEC & Psikotes, serta Silent Struggle Radar.
import { Link } from "@tanstack/react-router";
import { useDataV2 } from "@/lib/use-data-v2";
import { ringkasan, keURL } from "@/lib/pemantauan-filter";

export function KartuRingkasV2() {
  const { user, baris, psikotesRecords, snbtPlans, altPathways, parentAlignments } = useDataV2();
  const isBK = user?.peran === "admin_bk";
  const basis = isBK
    ? baris
    : baris.filter((b) => user?.rombelBinaan?.includes(b.rombel));
  const xii = basis.filter((b) => b.tingkat === "XII");
  const s = ringkasan(xii);
  const tidak =
    (s.subKelompok["B1"] ?? 0) +
    (s.subKelompok["B2"] ?? 0) +
    (s.subKelompok["B3"] ?? 0);
  const nonEligSnbt = xii.filter(
    (b) => ["B1", "B2", "B3"].includes(b.subKelompok) && b.jalurRencana.includes("SNBT"),
  ).length;
  const silentCount = isBK
    ? xii.filter((b) => b.careFlags?.includes("silent_struggle") || b.careFlags?.includes("high_stress")).length
    : 0;
  const psiCount = basis.filter((b) => psikotesRecords.has(b.siswaId)).length;
  const snbtPlanCount = xii.filter((b) => snbtPlans.has(b.siswaId)).length;
  const altCount = xii.filter((b) => altPathways.has(b.siswaId)).length;
  const parentCount = xii.filter((b) => parentAlignments.has(b.siswaId)).length;
  const link = (f: Record<string, string[]>) => `/pemantauan?${keURL(f).toString()}`;

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Status Eligible &amp; Non-Eligible XII</p>
        <p className="mt-1 text-lg">
          <b>{s.subKelompok["A"] ?? 0}</b> eligible · <b>{tidak}</b> tidak eligible ·{" "}
          {s.subKelompok["C"] ?? 0} belum
        </p>
        <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
          <Link to={link({ tingkat: ["XII"], subKelompok: ["B1", "B2", "B3"] })} className="underline text-foreground">
            Pantau non-eligible ({nonEligSnbt} SNBT)
          </Link>
          <Link to="/persiapan-snbt" className="underline">
            Strategi SNBT: {snbtPlanCount}
          </Link>
          <Link to="/jalur-alternatif" className="underline">
            Alternatif: {altCount}
          </Link>
        </div>
      </div>

      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Cakupan RIASEC, Psikotes &amp; Ortu</p>
        <p className="mt-1 text-lg">
          {["R", "I", "A", "S", "E", "C"].map((t) => `${t} ${s.huruf[t] ?? 0}`).join(" · ")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {s.huruf["Belum ada"] ?? 0} belum RIASEC · Psikotes:{" "}
          <Link to="/psikotes" className="underline text-foreground font-medium">
            {psiCount}/{basis.length}
          </Link>{" "}
          · Ortu: <b>{parentCount}</b>
        </p>
      </div>

      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">
          {isBK ? "Early Warning & Silent Struggle Radar" : "Perlu Perhatian Segera"}
        </p>
        <p className="mt-1 text-lg">
          <b>{s.risiko["Tinggi"] ?? 0}</b> risiko tinggi ·{" "}
          {isBK ? (
            <>
              <b>{silentCount}</b> care alert
            </>
          ) : (
            <>
              <b>{s.risiko["Sedang"] ?? 0}</b> risiko sedang
            </>
          )}
        </p>
        <div className="mt-1 flex flex-wrap gap-3 text-xs">
          <Link to={link({ risiko: ["Tinggi"] })} className="underline">
            Lihat risiko
          </Link>
          {isBK && (
            <>
              <Link to="/student-care" className="underline text-rose-700 dark:text-rose-300 font-medium">
                Care &amp; Booking
              </Link>
              <Link to="/riasec/riset" className="underline text-primary font-medium">
                Riset RIASEC
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
