import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, ClipboardList, TriangleAlert } from "lucide-react";
import { Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import type { Jurusan } from "@/lib/data";
import {
  TKA_MAPEL_WAJIB,
  evaluasiKelengkapanTKASnbp,
  getSubtesSiswaTKA,
  getTKA,
  getTKAVersion,
  getTkaPredikat,
  loadTKA,
  rataTKA,
  subscribeTKA,
} from "@/lib/tka";
import { cn } from "@/lib/utils";

export function TkaStudentCard({
  siswaId,
  jurusan,
  showLinkTka = true,
  className,
}: {
  siswaId: string;
  jurusan: Jurusan;
  showLinkTka?: boolean;
  className?: string;
}) {
  const [ver, setVer] = useState(() => getTKAVersion());

  useEffect(() => {
    loadTKA();
    return subscribeTKA(() => setVer(getTKAVersion()));
  }, []);

  const subtesList = useMemo(
    () => (ver >= 0 ? getSubtesSiswaTKA(siswaId, jurusan) : []),
    [siswaId, jurusan, ver],
  );
  const rowNilai = useMemo(() => (ver >= 0 ? getTKA(siswaId) : {}), [siswaId, ver]);
  const rata = useMemo(() => (ver >= 0 ? rataTKA(siswaId, jurusan) : null), [siswaId, jurusan, ver]);
  const evalTka = useMemo(
    () => (ver >= 0 ? evaluasiKelengkapanTKASnbp(siswaId, jurusan) : null),
    [siswaId, jurusan, ver],
  );

  const terisiCount = subtesList.filter((m) => typeof rowNilai[m] === "number").length;
  const predikatRata = rata !== null ? getTkaPredikat(rata) : null;

  return (
    <Panel
      className={className}
      title="Nilai Tes Kemampuan Akademik (TKA — DKHTKA 2026)"
      description={
        rata !== null
          ? `Rata-rata skor resmi: ${rata.toFixed(2)} (${predikatRata}) · ${terisiCount} mata uji terdata (skala 0-1000)`
          : "Menunggu input nilai resmi DKHTKA (3 Mapel Wajib + 2 Mapel Pilihan)"
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {evalTka?.siapValidatorSnbp ? (
            <Pill tone="success">
              <CheckCircle2 className="size-3 mr-1 inline" /> Siap Validator SNBP ({terisiCount}/{subtesList.length})
            </Pill>
          ) : (
            <Pill tone="warning">
              <TriangleAlert className="size-3 mr-1 inline" /> Belum Lengkap
            </Pill>
          )}
          {showLinkTka && (
            <Button asChild variant="outline" size="sm">
              <Link to="/tka">
                <ClipboardList className="size-3.5 mr-1" /> Detail &amp; Unduh TKA <ArrowRight className="size-3 ml-1" />
              </Link>
            </Button>
          )}
        </div>
      }
    >
      {terisiCount === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-4 text-xs text-muted-foreground">
          Nilai TKA resmi untuk peserta ini belum tersedia pada daftar DKHTKA 2026.
        </p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {subtesList.map((mapel) => {
            const val = rowNilai[mapel];
            const hasVal = typeof val === "number";
            const pred = hasVal ? getTkaPredikat(val) : null;
            const isWajib = TKA_MAPEL_WAJIB.some((w) => w.toLowerCase() === mapel.toLowerCase());
            return (
              <div
                key={mapel}
                className="flex flex-col justify-between rounded-xl border border-border/80 bg-muted/20 p-3"
              >
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {isWajib ? "Wajib Nasional" : `Pilihan ${jurusan}`}
                  </span>
                  <p className="mt-0.5 text-xs font-semibold text-foreground leading-snug">{mapel}</p>
                </div>
                <div className="mt-2.5 flex items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      "text-lg font-bold tabular-nums",
                      pred?.startsWith("Baik")
                        ? "text-emerald-700 dark:text-emerald-400"
                        : pred === "Kurang"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-foreground",
                    )}
                  >
                    {hasVal ? val.toFixed(2) : "—"}
                  </span>
                  {pred && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        pred.startsWith("Baik")
                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                          : pred === "Memadai"
                            ? "bg-blue-500/15 text-blue-800 dark:text-blue-300"
                            : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                      )}
                    >
                      {pred}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
