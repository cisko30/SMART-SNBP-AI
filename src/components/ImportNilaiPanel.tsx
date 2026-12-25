import { useEffect, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { CompactFileUploadPanel, type TemplateAction } from "@/components/CompactFileUploadPanel";
import {
  hasNilaiRapor,
  importNilaiFile,
  jumlahSiswaTerimport,
  loadNilaiRapor,
  resetNilaiRapor,
  unduhTemplateNilai,
  type HasilImport,
} from "@/lib/import-nilai";

/** Panel unggah file Excel/CSV nilai rapor murni per semester dengan kontrol Choose File ringkas. */
export function ImportNilaiPanel({
  semester,
  jurusan,
}: {
  semester: number;
  jurusan: "Semua" | "IPA" | "IPS";
}) {
  const [loading, setLoading] = useState(false);
  const [hasil, setHasil] = useState<HasilImport | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tersimpan, setTersimpan] = useState(0);

  useEffect(() => {
    loadNilaiRapor();
    setTersimpan(hasNilaiRapor() ? jumlahSiswaTerimport() : 0);
  }, []);

  async function handleFile(file: File) {
    setLoading(true);
    setError(null);
    setHasil(null);
    setFileName(file.name);
    try {
      const res = await importNilaiFile(file, semester);
      setHasil(res);
      setTersimpan(jumlahSiswaTerimport());
    } catch {
      setError("File tidak bisa dibaca. Gunakan format .xlsx, .xls, atau .csv.");
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    resetNilaiRapor();
    setTersimpan(jumlahSiswaTerimport());
    setHasil(null);
    setError(null);
    setFileName(null);
  }

  const templates: TemplateAction[] =
    jurusan === "Semua"
      ? [
          { label: "Template IPA", onClick: () => unduhTemplateNilai("IPA", semester) },
          { label: "Template IPS", onClick: () => unduhTemplateNilai("IPS", semester) },
        ]
      : [{ label: `Template ${jurusan}`, onClick: () => unduhTemplateNilai(jurusan, semester) }];

  return (
    <CompactFileUploadPanel
      title="Upload & Sinkronisasi Nilai Rapor"
      description={`Unggah file .xlsx, .xls, atau .csv nilai murni untuk otomatis masuk ke Semester ${semester}.`}
      headerIcon={<FileSpreadsheet className="size-4" />}
      inputLabel={`File Rapor (Sem ${semester}):`}
      inputName="raporFile"
      loading={loading}
      fileName={fileName}
      hasil={hasil}
      successSummary={
        hasil ? `Berhasil memperbarui ${hasil.nilaiTerupdate} nilai untuk ${hasil.siswaTerupdate} siswa.` : undefined
      }
      error={error}
      statusPill={
        tersimpan > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            {tersimpan} siswa tersinkron
          </span>
        ) : undefined
      }
      templates={templates}
      resetLabel="Reset Data"
      onReset={tersimpan > 0 ? handleReset : undefined}
      onSelectFile={handleFile}
    />
  );
}
