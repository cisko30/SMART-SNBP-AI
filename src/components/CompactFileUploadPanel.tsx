import { useId, useRef, type ReactNode } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";

export interface ImportFeedback {
  nilaiTerupdate: number;
  siswaTerupdate: number;
  peringatan: string[];
  barisTidakDikenal: string[];
}

export interface TemplateAction {
  label: string;
  onClick: () => void;
}

/** Panel unggah file Excel/CSV ringkas dengan input Choose File standar. */
export function CompactFileUploadPanel({
  title,
  description,
  headerIcon,
  inputLabel,
  inputName,
  accept = ".xlsx,.xls,.csv",
  loading,
  fileName,
  hasil,
  successSummary,
  error,
  statusPill,
  templates,
  resetLabel,
  onReset,
  onSelectFile,
  className = "mb-5",
}: {
  title: string;
  description: string;
  headerIcon?: ReactNode;
  inputLabel: string;
  inputName: string;
  accept?: string;
  loading: boolean;
  fileName: string | null;
  hasil: ImportFeedback | null;
  successSummary?: string;
  error: string | null;
  statusPill?: ReactNode;
  templates?: TemplateAction[];
  resetLabel?: string;
  onReset?: () => void;
  onSelectFile: (file: File) => void | Promise<void>;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const helpId = useId();
  const hasActions = Boolean((templates && templates.length > 0) || onReset || statusPill);

  return (
    <Panel
      compact
      title={title}
      description={description}
      descriptionId={helpId}
      headerIcon={headerIcon}
      className={className}
      actions={
        hasActions ? (
          <div className="flex flex-wrap items-center gap-2">
            {statusPill}
            {templates?.map((tpl) => (
              <Button key={tpl.label} type="button" size="sm" variant="outline" onClick={tpl.onClick}>
                <Download className="size-3.5" /> {tpl.label}
              </Button>
            ))}
            {onReset && (
              <Button type="button" size="sm" variant="outline" onClick={onReset}>
                <RotateCcw className="size-3.5" /> {resetLabel ?? "Kosongkan"}
              </Button>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        <label htmlFor={inputId} className="shrink-0 text-xs font-medium text-foreground">
          {inputLabel}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          name={inputName}
          type="file"
          accept={accept}
          aria-describedby={helpId}
          aria-invalid={Boolean(error)}
          disabled={loading}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              await onSelectFile(f);
            } finally {
              if (inputRef.current) inputRef.current.value = "";
            }
          }}
          className="block h-10 w-full sm:w-auto sm:min-w-[230px] sm:max-w-xs cursor-pointer rounded-lg border border-input bg-background p-1 text-xs sm:text-sm text-muted-foreground transition-colors hover:border-border file:mr-3 file:h-full file:cursor-pointer file:rounded-md file:border-0 file:bg-muted file:px-3 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
        />
        {loading && (
          <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin text-primary" /> Memproses berkas...
          </span>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-2.5 flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <TriangleAlert className="size-4 shrink-0" /> {error}
        </p>
      )}

      {hasil && (
        <div role="status" aria-live="polite" className="mt-2.5 space-y-1 text-xs">
          <p className="flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-success">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>
              {fileName ? <b>{fileName}: </b> : null}
              {successSummary ??
                `${hasil.nilaiTerupdate} nilai diperbarui untuk ${hasil.siswaTerupdate} siswa.`}
            </span>
          </p>
          {hasil.peringatan.map((p) => (
            <p key={p} className="text-xs text-muted-foreground">
              • {p}
            </p>
          ))}
          {hasil.barisTidakDikenal.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Tidak cocok dengan data siswa: {hasil.barisTidakDikenal.join(", ")}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
