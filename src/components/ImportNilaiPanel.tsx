import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  UploadCloud,
} from "lucide-react";
import { Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";
import {
  hasNilaiRapor,
  importNilaiFile,
  jumlahSiswaTerimport,
  loadNilaiRapor,
  resetNilaiRapor,
  unduhTemplateNilai,
  type HasilImport,
} from "@/lib/import-nilai";
import { cn } from "@/lib/utils";

export function ImportNilaiPanel({
  semester,
  jurusan,
}: {
  semester: number;
  jurusan: "IPA" | "IPS";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [hasil, setHasil] = useState<HasilImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tersimpan, setTersimpan] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    loadNilaiRapor();
    setTersimpan(hasNilaiRapor() ? jumlahSiswaTerimport() : 0);
  }, []);

  async function handleFile(file: File) {
    setLoading(true);
    setError(null);
    setHasil(null);
    try {
      const res = await importNilaiFile(file, semester);
      setHasil(res);
      setTersimpan(jumlahSiswaTerimport());
    } catch {
      setError("File tidak bisa dibaca. Gunakan format .xlsx, .xls, atau .csv.");
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Panel
      title="Upload & Sinkronisasi Nilai Rapor"
      description="Unggah file Excel/CSV nilai rapor asli per mapel. Nilai murni akan otomatis mengkalkulasi ulang ranking eligible, grafik tren, dan prediksi AI."
      headerIcon={<FileSpreadsheet className="size-4" />}
      className="mb-6 border-emerald-500/20 bg-gradient-to-b from-card via-card to-emerald-500/[0.02]"
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        className={cn(
          "group relative flex flex-col items-center justify-center gap-3.5 rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-all duration-200",
          isDragOver
            ? "border-emerald-500 bg-emerald-500/10 shadow-lg shadow-emerald-500/10 scale-[1.005]"
            : "border-border/80 bg-muted/20 hover:border-emerald-500/40 hover:bg-emerald-500/[0.03]",
        )}
      >
        {/* Subtle background glow */}
        <div className="absolute inset-0 -z-10 rounded-2xl bg-gradient-to-b from-transparent via-emerald-500/[0.02] to-transparent pointer-events-none" />

        <div className="relative">
          <span
            className={cn(
              "flex size-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 text-emerald-700 dark:text-emerald-300 shadow-xs transition-transform duration-200 group-hover:scale-105",
              loading && "animate-pulse",
            )}
          >
            {loading ? (
              <Loader2 className="size-6 animate-spin" />
            ) : (
              <UploadCloud className="size-6" />
            )}
          </span>
          <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
            <Sparkles className="size-2.5" />
          </span>
        </div>

        <div className="max-w-md">
          <p className="text-sm font-bold text-foreground sm:text-base">
            Tarik file rapor ke sini atau pilih dari perangkat
          </p>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Mendukung format <strong className="text-foreground">.xlsx</strong>,{" "}
            <strong className="text-foreground">.xls</strong>, atau{" "}
            <strong className="text-foreground">.csv</strong> · Nilai akan otomatis masuk ke{" "}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              Semester {semester}
            </span>
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            onClick={() => inputRef.current?.click()}
            disabled={loading}
            className="bg-gradient-to-r from-emerald-600 to-emerald-700 text-white shadow-xs shadow-emerald-700/20 hover:from-emerald-700 hover:to-emerald-800"
          >
            <FileUp className="size-4" />
            <span>Pilih File Rapor</span>
          </Button>

          <Button
            variant="outline"
            onClick={() => unduhTemplateNilai(jurusan, semester)}
            className="border-border/80 hover:bg-muted/80"
          >
            <Download className="size-4 text-emerald-600" />
            <span>Unduh Template {jurusan}</span>
          </Button>

          {tersimpan > 0 && (
            <Button
              variant="outline"
              onClick={() => resetNilaiRapor()}
              className="border-border/80 text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors"
            >
              <RotateCcw className="size-4" />
              <span>Reset Data</span>
            </Button>
          )}
        </div>

        {tersimpan > 0 && (
          <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Nilai aktif tersinkronisasi untuk {tersimpan} siswa</span>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-3.5 flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs sm:text-sm text-destructive shadow-2xs">
          <TriangleAlert className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {hasil && (
        <div className="mt-3.5 space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs sm:text-sm text-foreground shadow-2xs">
          <p className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="size-4.5 text-emerald-600" />
            Berhasil memperbarui {hasil.nilaiTerupdate} nilai untuk {hasil.siswaTerupdate} siswa!
          </p>
          {hasil.peringatan.map((p) => (
            <p key={p} className="text-xs text-muted-foreground pl-6">
              • {p}
            </p>
          ))}
          {hasil.barisTidakDikenal.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400 pl-6">
              Baris tidak cocok dengan database: {hasil.barisTidakDikenal.join(", ")}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
