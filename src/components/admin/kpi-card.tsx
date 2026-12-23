import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type KpiTone = "brand" | "rose" | "amber" | "emerald";

const TONE_STYLES: Record<
  KpiTone,
  { icon: string; accent: string; glow: string }
> = {
  brand: {
    icon: "bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25",
    accent: "from-brand-600 via-brand-400 to-brand-200",
    glow: "bg-brand-100/60",
  },
  rose: {
    icon: "bg-gradient-to-br from-rose-500 to-rose-400 text-white shadow-md shadow-rose-500/25",
    accent: "from-rose-500 via-rose-300 to-rose-100",
    glow: "bg-rose-100/60",
  },
  amber: {
    icon: "bg-gradient-to-br from-amber-400 to-accent-300 text-amber-950 shadow-md shadow-amber-400/30",
    accent: "from-amber-400 via-accent-300 to-amber-100",
    glow: "bg-amber-100/60",
  },
  emerald: {
    icon: "bg-gradient-to-br from-emerald-500 to-emerald-400 text-white shadow-md shadow-emerald-500/25",
    accent: "from-emerald-500 via-emerald-300 to-emerald-100",
    glow: "bg-emerald-100/60",
  },
};

type KpiCardProps = {
  label: string;
  value: string;
  unit?: string;
  hint: string;
  icon: LucideIcon;
  tone?: KpiTone;
};

/** Kartu KPI dashboard Admin dengan aksen gradien & hover lift. */
export function KpiCard({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  tone = "brand",
}: KpiCardProps) {
  const styles = TONE_STYLES[tone];

  return (
    <div className="group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-brand-200/80 hover:shadow-xl hover:shadow-brand-950/10">
      {/* Garis aksen atas + pendaran lembut di sudut */}
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-0 h-1 bg-gradient-to-r",
          styles.accent,
        )}
      />
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-10 -right-10 size-28 rounded-full blur-2xl transition-opacity duration-300 group-hover:opacity-100",
          styles.glow,
          "opacity-60",
        )}
      />

      <div className="relative flex items-start justify-between gap-3">
        <p className="pt-1 text-[11px] font-bold tracking-[0.12em] text-slate-500 uppercase">
          {label}
        </p>
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3",
            styles.icon,
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>

      <p className="relative mt-3 text-[2rem] leading-none font-extrabold tracking-tight text-slate-950">
        {value}
        {unit ? (
          <span className="ml-1.5 text-sm font-semibold text-slate-400">{unit}</span>
        ) : null}
      </p>
      <p className="relative mt-3 text-xs leading-relaxed text-slate-500">{hint}</p>
    </div>
  );
}
