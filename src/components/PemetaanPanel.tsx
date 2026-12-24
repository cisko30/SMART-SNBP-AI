import { useEffect, useMemo, useState } from "react";
import { CheckSquare, ListChecks, RotateCcw, Search, Square, Users } from "lucide-react";
import { Panel, Pill } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getRekap, getRekapVersion, subscribeRekap } from "@/lib/analysis";
import { subscribeSiswa, useProfilSekolah, type Jurusan } from "@/lib/data";
import {
  isMapelDiatur,
  isMapelDipilih,
  isPeserta,
  isPesertaOtomatis,
  kandidatPeserta,
  pesertaOtomatis,
  resetMapel,
  resetPeserta,
  setPeserta,
  setSemuaMapel,
  toggleMapel,
  togglePeserta,
  type Jalur,
} from "@/lib/pemetaan";

export interface MapelOption {
  kunci: string;
  label: string;
  hint?: string;
}

function Check({ on }: { on: boolean }) {
  return on ? (
    <CheckSquare className="size-4 text-primary" />
  ) : (
    <Square className="size-4 text-muted-foreground" />
  );
}

export function PemetaanPanel({
  jalur,
  jurusan,
  mapelOptions,
  onChange,
  className,
}: {
  jalur: Jalur;
  jurusan: Jurusan;
  mapelOptions: MapelOption[];
  onChange: () => void;
  className?: string;
}) {
  const [q, setQ] = useState("");
  const profil = useProfilSekolah();
  const [rekapVer, setRekapVer] = useState(() => getRekapVersion());
  useEffect(() => {
    const bump = () => setRekapVer(getRekapVersion());
    const u1 = subscribeRekap(bump);
    const u2 = subscribeSiswa(bump);
    return () => {
      u1();
      u2();
    };
  }, []);
  const semua = mapelOptions.map((m) => m.kunci);
  const rekap = useMemo(() => {
    void rekapVer;
    return new Map(getRekap(profil.kuotaSnbpPersen || 40).map((r) => [r.siswa.id, r]));
  }, [rekapVer, profil.kuotaSnbpPersen]);
  const kandidat = kandidatPeserta(jalur, jurusan);
  const cari = q.trim().toLowerCase();
  const tampil = cari
    ? kandidat.filter(
        (s) =>
          s.nama.toLowerCase().includes(cari) ||
          s.nisn.includes(cari) ||
          s.kelas.toLowerCase().includes(cari),
      )
    : kandidat;
  const terpilih = kandidat.filter((s) => isPeserta(jalur, s.id));
  const mapelAktif = mapelOptions.filter((m) => isMapelDipilih(jalur, jurusan, m.kunci));

  const act = (fn: () => void) => () => {
    fn();
    onChange();
  };

  return (
    <Panel
      className={className}
      title={`Pemetaan Pendaftaran ${jalur}`}
      description={
        jalur === "SNBP"
          ? "Ceklis mapel yang ikut diinput dan pilih siswa peserta. Default otomatis: siswa berstatus Eligible."
          : "Ceklis mapel yang ikut diinput dan pilih siswa peserta. SPAN bersifat umum: default semua siswa aktif."
      }
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <ListChecks className="size-4" /> Mapel {jurusan}
              <Pill tone={mapelAktif.length ? "info" : "warning"}>
                {mapelAktif.length}/{mapelOptions.length}
              </Pill>
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" variant="outline" onClick={act(() => setSemuaMapel(jalur, jurusan, semua, true))}>
                Pilih semua
              </Button>
              <Button size="sm" variant="outline" onClick={act(() => setSemuaMapel(jalur, jurusan, semua, false))}>
                Kosongkan
              </Button>
              {isMapelDiatur(jalur, jurusan) && (
                <Button size="sm" variant="ghost" onClick={act(() => resetMapel(jalur, jurusan))}>
                  <RotateCcw className="size-3.5" />
                </Button>
              )}
            </div>
          </div>
          <div className="mt-3 grid max-h-[320px] gap-1 overflow-auto rounded-xl border border-border p-2 sm:grid-cols-2">
            {mapelOptions.map((m) => {
              const on = isMapelDipilih(jalur, jurusan, m.kunci);
              return (
                <button
                  key={m.kunci}
                  type="button"
                  onClick={act(() => toggleMapel(jalur, jurusan, m.kunci, semua))}
                  className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted/60"
                >
                  <span className="mt-0.5">
                    <Check on={on} />
                  </span>
                  <span className={on ? "" : "text-muted-foreground"}>
                    {m.label}
                    {m.hint && <span className="ml-1 text-xs text-muted-foreground">{m.hint}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Users className="size-4" /> Peserta
              <Pill tone={terpilih.length ? "success" : "warning"}>
                {terpilih.length}/{kandidat.length}
              </Pill>
              {isPesertaOtomatis(jalur) && <Pill tone="info">otomatis</Pill>}
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={act(() => setPeserta(jalur, kandidat.map((s) => s.id)))}
              >
                Semua
              </Button>
              {jalur === "SNBP" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={act(() => setPeserta(jalur, pesertaOtomatis(jalur)))}
                >
                  Eligible saja
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={act(() => resetPeserta(jalur))}>
                <RotateCcw className="size-3.5" />
              </Button>
            </div>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Cari nama / NISN / kelas"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="mt-2 max-h-[320px] overflow-auto rounded-xl border border-border">
            {tampil.map((s) => {
              const on = isPeserta(jalur, s.id);
              const st = rekap.get(s.id)?.eligible;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={act(() => togglePeserta(jalur, s.id))}
                  className="flex w-full items-center gap-2 border-b border-border/60 px-3 py-2 text-left text-sm last:border-0 hover:bg-muted/60"
                >
                  <Check on={on} />
                  <span className={`flex-1 ${on ? "font-medium" : "text-muted-foreground"}`}>
                    {s.nama}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">{s.kelas}</span>
                  <Pill
                    tone={
                      st === "Eligible"
                        ? "success"
                        : st === "Cadangan"
                        ? "warning"
                        : st?.includes("Diskualifikasi")
                        ? "danger"
                        : "muted"
                    }
                  >
                    {st ?? "-"}
                  </Pill>
                </button>
              );
            })}
            {!tampil.length && (
              <p className="px-3 py-4 text-sm text-muted-foreground">Tidak ada siswa cocok.</p>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}
