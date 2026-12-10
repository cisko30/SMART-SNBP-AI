// Tabel F untuk LembarCetakPrediksi (PRD 4.6). Tidak dirender bila siswa belum tes.
import { NAMA_TIPE, TIPE, skorKongruensi, kategoriKongruensi, type HasilRiasec, type Tipe } from "@/lib/riasec";

export function TabelFRiasec({ profil, pilihan }: {
  profil: HasilRiasec | null;
  pilihan: { label: string; prodi: string; kodeRiasec?: string | null }[];
}) {
  if (!profil) return null;
  return (
    <section className="break-inside-avoid">
      <h3 className="mb-1 text-sm font-bold">F. Profil Minat RIASEC & Kesesuaian Prodi</h3>
      <table className="w-full border-collapse text-xs [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1">
        <tbody>
          <tr><th className="w-1/3 text-left">Kode Holland</th><td><b>{profil.kode}</b> ({profil.kode.split("").map((t) => NAMA_TIPE[t as Tipe].nama).join(" – ")})</td></tr>
          <tr><th className="text-left">Skor (0–100)</th><td>{TIPE.map((t) => `${t} ${profil.skor[t]}`).join(" · ")}</td></tr>
          <tr><th className="text-left">Kejelasan minat</th><td>{profil.profilDatar ? "Profil datar — minat belum terarah, perlu eksplorasi lanjutan" : "Terarah"} (diferensiasi {profil.diferensiasi}; konsistensi {profil.konsistensi})</td></tr>
          {pilihan.map((p) => {
            const s = p.kodeRiasec ? skorKongruensi(profil.kode, p.kodeRiasec) : null;
            return (
              <tr key={p.label}><th className="text-left">Kesesuaian {p.label}</th>
                <td>{p.prodi} {p.kodeRiasec ? `(${p.kodeRiasec}) — ${kategoriKongruensi(s!)}` : "— kode prodi belum dipetakan"}
                  {s != null && kategoriKongruensi(s) === "Rendah" && " · perlu dibicarakan dalam konseling"}</td></tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[10px] text-muted-foreground">Profil minat adalah gambaran saat ini, bukan penentu kelulusan, dan tidak memengaruhi estimasi peluang lolos.</p>
    </section>
  );
}
