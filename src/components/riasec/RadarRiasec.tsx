import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Legend, Tooltip } from "recharts";
import { TIPE, NAMA_TIPE, type Skor } from "@/lib/riasec";

const WARNA = ["hsl(var(--primary))", "hsl(var(--destructive))", "#0f766e", "#a16207"];

export function RadarRiasec({ seri, tinggi = 280 }: { seri: { nama: string; skor: Skor }[]; tinggi?: number }) {
  const data = TIPE.map((t) => ({
    tipe: `${t} · ${NAMA_TIPE[t].nama}`,
    ...Object.fromEntries(seri.map((s) => [s.nama, Math.round(s.skor[t])])),
  }));
  return (
    <div style={{ width: "100%", height: tinggi }} role="img" aria-label="Grafik radar skor RIASEC">
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid />
          <PolarAngleAxis dataKey="tipe" tick={{ fontSize: 11 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} angle={90} />
          {seri.map((s, i) => (
            <Radar key={s.nama} name={s.nama} dataKey={s.nama} stroke={WARNA[i % WARNA.length]} fill={WARNA[i % WARNA.length]} fillOpacity={0.15} />
          ))}
          <Tooltip />
          {seri.length > 1 && <Legend />}
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
