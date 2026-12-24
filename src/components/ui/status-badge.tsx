import {
  PRIORITY_LABELS,
  ROUTE_STATUS_LABELS,
  type PriorityLevel,
  type RouteStatus,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

const PRIORITY_STYLES: Record<PriorityLevel, { badge: string; dot: string }> = {
  tinggi: {
    badge: "bg-rose-50 text-rose-700 ring-rose-600/15",
    dot: "bg-rose-500",
  },
  sedang: {
    badge: "bg-amber-50 text-amber-800 ring-amber-600/20",
    dot: "bg-amber-500",
  },
  rendah: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
    dot: "bg-emerald-500",
  },
};

const PRIORITY_SHORT_LABELS: Record<PriorityLevel, string> = {
  tinggi: "Tinggi",
  sedang: "Sedang",
  rendah: "Rendah",
};

/** Lencana tingkat prioritas restock. `short` menampilkan "Tinggi" alih-alih "Prioritas Tinggi". */
export function PriorityBadge({
  level,
  short = false,
  className,
}: {
  level: PriorityLevel;
  short?: boolean;
  className?: string;
}) {
  const style = PRIORITY_STYLES[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ring-1",
        style.badge,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", style.dot)} aria-hidden="true" />
      {short ? PRIORITY_SHORT_LABELS[level] : PRIORITY_LABELS[level]}
    </span>
  );
}

const ROUTE_STATUS_STYLES: Record<RouteStatus, { badge: string; dot: string }> = {
  planned: {
    badge: "bg-slate-100 text-slate-700 ring-slate-500/15",
    dot: "bg-slate-400",
  },
  in_progress: {
    badge: "bg-brand-50 text-brand-700 ring-brand-600/15",
    dot: "bg-brand-500",
  },
  completed: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
    dot: "bg-emerald-500",
  },
  replaced: {
    badge: "bg-slate-100 text-slate-500 ring-slate-400/15",
    dot: "bg-slate-300",
  },
};

/** Lencana status rute kunjungan. */
export function RouteStatusBadge({
  status,
  className,
}: {
  status: RouteStatus;
  className?: string;
}) {
  const style = ROUTE_STATUS_STYLES[status] ?? ROUTE_STATUS_STYLES.planned;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ring-1",
        style.badge,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", style.dot)} aria-hidden="true" />
      {ROUTE_STATUS_LABELS[status] ?? status}
    </span>
  );
}
