import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  actionsPlacement = "inline",
  badge,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  actionsPlacement?: "inline" | "below";
  badge?: string;
  className?: string;
}) {
  const stacked = actionsPlacement === "below";
  return (
    <div
      className={cn(
        "relative mb-5 sm:mb-6 flex flex-col border-b border-border/70 pb-4",
        stacked ? "gap-3.5" : "gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6",
        className,
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-display text-balance">
            {title}
          </h1>
          {badge && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
              {badge}
            </span>
          )}
        </div>
        {description ? (
          <p className="text-xs sm:text-[13px] text-muted-foreground leading-relaxed max-w-3xl text-pretty">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2",
            stacked ? "w-full pt-0.5" : "lg:shrink-0 lg:justify-end",
          )}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: "default" | "success" | "warning" | "info";
}) {
  const toneConfig = {
    default: {
      accent: "bg-primary",
      iconBg: "bg-primary/10 text-primary border-primary/20",
      glow: "hover:shadow-primary/5",
    },
    success: {
      accent: "bg-emerald-500",
      iconBg: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
      glow: "hover:shadow-emerald-500/5",
    },
    warning: {
      accent: "bg-amber-500",
      iconBg: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
      glow: "hover:shadow-amber-500/5",
    },
    info: {
      accent: "bg-sky-500",
      iconBg: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
      glow: "hover:shadow-sky-500/5",
    },
  }[tone];

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border/80 bg-card/95 p-5 shadow-2xs transition-colors duration-150 hover:border-border",
      )}
    >
      {/* Top accent line */}
      <div
        className={cn(
          "absolute top-0 left-0 right-0 h-1 opacity-75",
          toneConfig.accent,
        )}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="font-display mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
          {hint ? (
            <p className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
              {hint}
            </p>
          ) : null}
        </div>
        {icon ? (
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl border shadow-2xs",
              toneConfig.iconBg,
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function Panel({
  title,
  description,
  descriptionId,
  actions,
  children,
  className,
  headerIcon,
  compact = false,
}: {
  title?: string;
  description?: string;
  descriptionId?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  headerIcon?: ReactNode;
  compact?: boolean;
}) {
  return (
    <section
      className={cn(
        "relative rounded-2xl border border-border/80 bg-card/95 shadow-2xs transition-colors duration-150",
        compact ? "p-4" : "p-5 sm:p-6",
        className,
      )}
    >
      {(title || actions) && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 border-b border-border/50",
            compact ? "mb-3 pb-2.5" : "mb-4 sm:mb-5 pb-3.5",
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {headerIcon && (
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                {headerIcon}
              </span>
            )}
            <div className="min-w-0">
              {title ? (
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-foreground">
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p id={descriptionId} className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2 max-w-full shrink-0">{actions}</div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

export function Pill({
  children,
  tone = "muted",
  dot = false,
}: {
  children: ReactNode;
  tone?: "muted" | "success" | "warning" | "danger" | "primary" | "info";
  dot?: boolean;
}) {
  const tones = {
    muted: {
      bg: "bg-muted/80 text-muted-foreground border-border/60",
      dot: "bg-muted-foreground",
    },
    success: {
      bg: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25",
      dot: "bg-emerald-500",
    },
    warning: {
      bg: "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25",
      dot: "bg-amber-500",
    },
    danger: {
      bg: "bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/25",
      dot: "bg-rose-500",
    },
    primary: {
      bg: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
      dot: "bg-emerald-600",
    },
    info: {
      bg: "bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/25",
      dot: "bg-sky-500",
    },
  }[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight shadow-2xs",
        tones.bg,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", tones.dot)} />}
      {children}
    </span>
  );
}

export function EligibleBadge({ status }: { status: string }) {
  const tone =
    status === "Eligible"
      ? "success"
      : status === "Cadangan"
        ? "warning"
        : status.includes("Diskualifikasi") || status.includes("SP") || status.includes("Pelanggaran")
          ? "danger"
          : ("muted" as const);
  return (
    <Pill tone={tone as "success" | "warning" | "muted" | "danger"} dot>
      {status}
    </Pill>
  );
}

export function KategoriBadge({ kategori }: { kategori: string }) {
  const tone =
    kategori === "Sangat Tinggi" || kategori === "Tinggi"
      ? "success"
      : kategori === "Sedang"
        ? "warning"
        : "danger";
  return (
    <Pill tone={tone} dot>
      {kategori}
    </Pill>
  );
}
