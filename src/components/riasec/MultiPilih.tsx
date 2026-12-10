// Pilihan banyak berbentuk chip (dipakai panel filter).
export function MultiPilih<T extends string>({ label, opsi, nilai, onChange, labelOpsi }: {
  label: string; opsi: readonly T[]; nilai: T[] | undefined; onChange: (v: T[]) => void; labelOpsi?: (o: T) => string;
}) {
  const pilih = nilai ?? [];
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-medium text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {opsi.map((o) => {
          const aktif = pilih.includes(o);
          return (
            <button key={o} type="button" aria-pressed={aktif}
              onClick={() => onChange(aktif ? pilih.filter((x) => x !== o) : [...pilih, o])}
              className={`rounded-md border px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                aktif ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}>
              {labelOpsi ? labelOpsi(o) : o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
