// Kartu tambahan Dashboard BK (PRD 4.1): Eligible vs Tidak Eligible, sebaran RIASEC, risiko tinggi.
import { Link } from "@tanstack/react-router";
import { useDataV2 } from "@/lib/use-data-v2";
import { ringkasan, keURL } from "@/lib/pemantauan-filter";

export function KartuRingkasV2() {
  const { baris } = useDataV2();
  const xii = baris.filter((b) => b.tingkat === "XII");
  const s = ringkasan(xii);
  const tidak = (s.subKelompok["B1"] ?? 0) + (s.subKelompok["B2"] ?? 0) + (s.subKelompok["B3"] ?? 0);
  const link = (f: Record<string, string[]>) => `/pemantauan?${keURL(f).toString()}`;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Status Eligible kelas XII</p>
        <p className="mt-1 text-lg"><b>{s.subKelompok["A"] ?? 0}</b> eligible · <b>{tidak}</b> tidak eligible · {s.subKelompok["C"] ?? 0} belum</p>
        <Link to={link({ tingkat: ["XII"], subKelompok: ["B1", "B2", "B3"] })} className="text-sm underline">Pantau siswa tidak eligible</Link>
      </div>
      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Sebaran huruf pertama RIASEC</p>
        <p className="mt-1 text-lg">{["R", "I", "A", "S", "E", "C"].map((t) => `${t} ${s.huruf[t] ?? 0}`).join(" · ")}</p>
        <p className="text-sm text-muted-foreground">{s.huruf["Belum ada"] ?? 0} siswa belum tes</p>
      </div>
      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Perlu perhatian segera</p>
        <p className="mt-1 text-lg"><b>{s.risiko["Tinggi"] ?? 0}</b> siswa risiko tinggi</p>
        <Link to={link({ risiko: ["Tinggi"] })} className="text-sm underline">Lihat daftar</Link>
      </div>
    </div>
  );
}
