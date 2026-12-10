// Kartu ringkasan v2.0 di Dashboard BK/Wali Kelas: status Eligible tersinkron, sebaran RIASEC, dan risiko tinggi.
import { Link } from "@tanstack/react-router";
import { useDataV2 } from "@/lib/use-data-v2";
import { ringkasan, keURL } from "@/lib/pemantauan-filter";

export function KartuRingkasV2() {
  const { user, baris } = useDataV2();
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
  const proyeksiCount = xii.filter((b) => b.sumberStatus === "proyeksi").length;
  const link = (f: Record<string, string[]>) => `/pemantauan?${keURL(f).toString()}`;

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">
          Status Eligible kelas XII {proyeksiCount === xii.length && xii.length > 0 ? "(Proyeksi Kuota)" : ""}
        </p>
        <p className="mt-1 text-lg">
          <b>{s.subKelompok["A"] ?? 0}</b> eligible · <b>{tidak}</b> tidak eligible ·{" "}
          {s.subKelompok["C"] ?? 0} belum
        </p>
        <div className="mt-1 flex flex-wrap gap-3 text-sm">
          <Link to={link({ tingkat: ["XII"], subKelompok: ["B1", "B2", "B3"] })} className="underline">
            Pantau tidak eligible
          </Link>
          <span className="text-muted-foreground">
            Target PTN: {s.sudahTarget}/{s.total}
          </span>
        </div>
      </div>

      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Sebaran huruf pertama RIASEC</p>
        <p className="mt-1 text-lg">
          {["R", "I", "A", "S", "E", "C"].map((t) => `${t} ${s.huruf[t] ?? 0}`).join(" · ")}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {s.huruf["Belum ada"] ?? 0} belum tes · Kongruensi rendah: {s.kongruensi["Rendah"] ?? 0}
        </p>
      </div>

      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">Perlu perhatian segera</p>
        <p className="mt-1 text-lg">
          <b>{s.risiko["Tinggi"] ?? 0}</b> risiko tinggi ·{" "}
          <b>{s.risiko["Sedang"] ?? 0}</b> risiko sedang
        </p>
        <div className="mt-1 flex flex-wrap gap-3 text-sm">
          <Link to={link({ risiko: ["Tinggi"] })} className="underline">
            Lihat risiko tinggi
          </Link>
          {isBK && (
            <Link to="/riasec/riset" className="underline text-primary">
              Buka Riset RIASEC
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
