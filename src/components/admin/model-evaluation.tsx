import { BrainCircuit, CheckCircle2, FlaskConical, TriangleAlert } from "lucide-react";

import type { EvalSampleItem, PredictionSnapshot } from "@/lib/forecasting/types";
import { cn, formatDateOnly, formatNumber } from "@/lib/utils";

/**
 * Tabel evaluasi akurasi model AI (PRD 6.1 & FR-06):
 *  - ringkasan MAE, RMSE, MAPE model Random Forest Regressor vs baseline Linear Regression
 *    pada data uji 20%, dan
 *  - contoh prediksi TEPAT (galat <= 15%) vs MELESET (> 15%) dari prediction_eval_samples.
 */
export function ModelEvaluation({ snapshot }: { snapshot: PredictionSnapshot }) {
  const evaluation = snapshot.evaluation;
  const samples = snapshot.evalSamples;

  if (!evaluation || evaluation.mae === null) {
    return (
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25">
            <BrainCircuit className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Evaluasi Akurasi Model AI</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Belum ada evaluasi. Jalankan prediksi restock untuk melatih Random Forest
              Regressor dan menghitung MAE, RMSE, serta MAPE pada data uji.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const mapeTargetMet = evaluation.mape !== null && evaluation.mape <= 15;
  const betterThanBaseline =
    evaluation.mae !== null &&
    evaluation.baselineMae !== null &&
    evaluation.mae <= evaluation.baselineMae;

  const tepat = samples.filter((sample) => sample.verdict === "tepat").slice(0, 5);
  const meleset = [...samples]
    .filter((sample) => sample.verdict === "meleset")
    .sort((a, b) => b.absError - a.absError)
    .slice(0, 5);

  const metrics = [
    {
      label: "MAE",
      full: "Mean Absolute Error",
      value: evaluation.mae,
      baseline: evaluation.baselineMae,
      unit: "unit",
      hint: "Rata-rata |prediksi − aktual| pada data uji (semakin kecil semakin baik).",
    },
    {
      label: "RMSE",
      full: "Root Mean Squared Error",
      value: evaluation.rmse,
      baseline: evaluation.baselineRmse,
      unit: "unit",
      hint: "Akar rata-rata galat kuadrat — menghukum galat besar lebih berat.",
    },
    {
      label: "MAPE",
      full: "Mean Absolute Percentage Error",
      value: evaluation.mape,
      baseline: evaluation.baselineMape,
      unit: "%",
      hint: "Target PRD: MAPE ≤ 15% untuk akurasi order restock.",
    },
  ];

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25">
            <BrainCircuit className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Evaluasi Akurasi Model AI</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              {evaluation.description}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1",
            mapeTargetMet
              ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
              : "bg-amber-50 text-amber-800 ring-amber-600/20",
          )}
        >
          {mapeTargetMet ? (
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
          ) : (
            <TriangleAlert className="size-3.5" aria-hidden="true" />
          )}
          {mapeTargetMet ? "Target MAPE ≤ 15% tercapai" : "MAPE di atas target 15%"}
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {metrics.map((metric) => {
          const delta =
            metric.value !== null && metric.baseline !== null
              ? metric.baseline - metric.value
              : null;
          return (
            <div
              key={metric.label}
              className="rounded-2xl bg-gradient-to-br from-slate-50 to-white px-4 py-3.5 ring-1 ring-slate-200/70"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  {metric.label}
                  <span className="ml-1.5 font-medium normal-case text-slate-400">{metric.full}</span>
                </p>
              </div>
              <p className="text-figure mt-1.5 text-2xl leading-none font-bold text-slate-950">
                {metric.value !== null ? formatNumber(metric.value, 2) : "—"}
                <span className="ml-1 text-xs font-semibold text-slate-400">
                  {metric.unit === "%" ? "%" : "unit"}
                </span>
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                Baseline Linear Regression:{" "}
                <span className="font-semibold text-slate-700">
                  {metric.baseline !== null
                    ? `${formatNumber(metric.baseline, 2)}${metric.unit === "%" ? "%" : " unit"}`
                    : "—"}
                </span>
                {delta !== null ? (
                  <span className={cn("ml-1 font-semibold", delta >= 0 ? "text-emerald-700" : "text-rose-700")}>
                    ({delta >= 0 ? "lebih baik" : "lebih buruk"} {formatNumber(Math.abs(delta), 2)})
                  </span>
                ) : null}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{metric.hint}</p>
            </div>
          );
        })}
      </div>

      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
        <FlaskConical className="size-3.5 text-brand-600" aria-hidden="true" />
        Model: <span className="font-semibold text-slate-700">{evaluation.modelName}</span> ·
        data latih <span className="font-mono font-semibold text-slate-700">{formatNumber(evaluation.trainSamples)}</span> sampel ·
        data uji <span className="font-mono font-semibold text-slate-700">{formatNumber(evaluation.testSamples)}</span> sampel (20%) ·
        {betterThanBaseline ? " mengungguli baseline Linear Regression" : " belum mengungguli baseline Linear Regression"}
      </p>

      {samples.length > 0 ? (
        /* Ditumpuk vertikal (bukan berdampingan) agar setiap kolom tabel —
           termasuk Tanggal, Aktual, Prediksi, dan Galat — terbaca utuh tanpa
           perlu menggeser tabel ke samping. */
        <div className="mt-5 grid gap-4">
          <SampleTable
            title="Contoh Prediksi Tepat (galat ≤ 15%)"
            tone="tepat"
            samples={tepat}
          />
          <SampleTable
            title="Contoh Prediksi Meleset (galat > 15%)"
            tone="meleset"
            samples={meleset}
          />
        </div>
      ) : null}
    </section>
  );
}

function SampleTable({
  title,
  tone,
  samples,
}: {
  title: string;
  tone: EvalSampleItem["verdict"];
  samples: EvalSampleItem[];
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80">
      <div
        className={cn(
          "flex items-center gap-2 px-4 py-2.5 text-xs font-bold",
          tone === "tepat" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800",
        )}
      >
        {tone === "tepat" ? (
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
        ) : (
          <TriangleAlert className="size-3.5" aria-hidden="true" />
        )}
        {title}
      </div>
      {samples.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-slate-500">
          Tidak ada contoh pada kategori ini untuk data uji saat ini.
        </p>
      ) : (
        /* Tanpa lebar minimum paksa: di layar HP kolom tanggal disembunyikan
           sehingga seluruh teks lain tetap tampil utuh tanpa geser horizontal. */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-3 py-2">Toko &amp; Produk</th>
                <th scope="col" className="hidden px-2 py-2 sm:table-cell">Tanggal</th>
                <th scope="col" className="px-2 py-2 text-right whitespace-nowrap">Aktual</th>
                <th scope="col" className="px-2 py-2 text-right whitespace-nowrap">Prediksi</th>
                <th scope="col" className="px-3 py-2 text-right">Galat</th>
              </tr>
            </thead>
            <tbody>
              {samples.map((sample) => (
                <tr key={sample.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">
                    <p className="leading-snug font-semibold break-words text-slate-800">{sample.storeName}</p>
                    <p className="text-[10px] leading-snug break-words text-slate-400">
                      {sample.storeCode} · {sample.productName}
                    </p>
                  </td>
                  <td className="hidden px-2 py-2 whitespace-nowrap text-slate-500 sm:table-cell">
                    {formatDateOnly(sample.targetDate, { day: "numeric", month: "short" })}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-slate-700">{formatNumber(sample.actualDemand)}</td>
                  <td className="px-2 py-2 text-right font-mono font-semibold text-slate-900">{formatNumber(sample.predictedDemand, 2)}</td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                    <span className={tone === "tepat" ? "text-emerald-700" : "font-semibold text-rose-700"}>
                      {sample.percentageError !== null ? `${formatNumber(sample.percentageError, 1)}%` : `${formatNumber(sample.absError, 1)} u`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
