import { Gauge, Layers } from "lucide-react";

import {
  PRIORITY_LABELS,
  PRIORITY_LEVELS,
  type PriorityLevel,
} from "@/lib/constants";
import type {
  PredictionEvaluation,
  PredictionSummary,
} from "@/lib/forecasting/types";
import { cn, formatNumber } from "@/lib/utils";

const ROWS: { level: PriorityLevel; bar: string; dot: string; soft: string }[] = [
  {
    level: PRIORITY_LEVELS.HIGH,
    bar: "from-rose-500 to-rose-400",
    dot: "bg-rose-500",
    soft: "bg-rose-50 text-rose-700",
  },
  {
    level: PRIORITY_LEVELS.MEDIUM,
    bar: "from-amber-400 to-accent-300",
    dot: "bg-amber-400",
    soft: "bg-amber-50 text-amber-800",
  },
  {
    level: PRIORITY_LEVELS.LOW,
    bar: "from-emerald-500 to-emerald-400",
    dot: "bg-emerald-500",
    soft: "bg-emerald-50 text-emerald-700",
  },
];

const RULES: Record<PriorityLevel, string> = {
  tinggi: "Stok saat ini ≤ 20% dari prediksi permintaan",
  sedang: "Stok saat ini 21% – 50% dari prediksi permintaan",
  rendah: "Stok saat ini > 50% dari prediksi permintaan",
};

type PrioritySummaryCardProps = {
  summary: PredictionSummary;
  evaluation: PredictionEvaluation | null;
};

/** Kartu sebaran prioritas restock + ringkasan akurasi model (MAE). */
export function PrioritySummaryCard({
  summary,
  evaluation,
}: PrioritySummaryCardProps) {
  const total = summary.totalPredictions;

  return (
    <section className="flex min-w-0 flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25">
          <Layers className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Sebaran Prioritas Restock
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Jumlah kombinasi toko × produk menurut rasio stok terhadap prediksi
            permintaan.
          </p>
        </div>
      </div>

      <ul className="mt-6 space-y-4">
        {ROWS.map((row) => {
          const count = summary.priorityCounts[row.level] ?? 0;
          const percent = total > 0 ? Math.round((count / total) * 100) : 0;

          return (
            <li key={row.level}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                  <span
                    className={cn(
                      "size-2.5 rounded-full ring-4 ring-white",
                      row.dot,
                    )}
                    aria-hidden="true"
                  />
                  {PRIORITY_LABELS[row.level]}
                </span>
                <span className="font-mono text-xs text-slate-500">
                  <span
                    className={cn(
                      "mr-1.5 inline-block rounded-md px-1.5 py-0.5 text-xs font-bold",
                      row.soft,
                    )}
                  >
                    {count}
                  </span>
                  / {total} · {percent}%
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={cn(
                    "h-full rounded-full bg-gradient-to-r transition-all duration-700",
                    row.bar,
                  )}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">{RULES[row.level]}</p>
            </li>
          );
        })}
      </ul>

      <div className="relative mt-6 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-brand-950 p-4 text-white shadow-lg shadow-slate-950/20 sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 size-36 rounded-full bg-brand-500/30 blur-2xl"
        />
        <div className="relative flex items-center justify-between gap-3">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-wider text-slate-300 uppercase">
            <Gauge className="size-4 text-accent-400" aria-hidden="true" />
            Akurasi Model (MAE)
          </p>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-slate-200 ring-1 ring-white/10">
            Backtest 1 minggu
          </span>
        </div>

        {evaluation && evaluation.mae !== null ? (
          <>
            <p className="relative mt-3 text-[2.1rem] leading-none font-extrabold tracking-tight">
              {formatNumber(evaluation.mae, 2)}
              <span className="ml-1.5 text-xs font-semibold text-slate-400">
                unit/minggu
              </span>
            </p>
            <p className="relative mt-2.5 text-[11px] leading-relaxed text-slate-300">
              Mean Absolute Error antara prediksi Weighted Moving Average untuk
              minggu{" "}
              {evaluation.holdoutWeekNumber
                ? `ISO ${evaluation.holdoutWeekNumber}`
                : "terakhir"}{" "}
              dan penjualan aktualnya ({evaluation.samples} sampel). Semakin
              kecil nilainya, semakin akurat prediksi.
            </p>
          </>
        ) : (
          <p className="relative mt-3 text-sm text-slate-300">
            Belum ada evaluasi. Jalankan prediksi restock terlebih dahulu.
          </p>
        )}
      </div>
    </section>
  );
}
