"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DemandChartData, DemandChartDatum } from "@/lib/reporting/service";
import { cn, formatNumber } from "@/lib/utils";

type ChartMode = "product" | "store";

const SERIES = [
  { key: "currentStock", name: "Stok Saat Ini", color: "#93b4ff" },
  { key: "predictedDemand", name: "Prediksi Permintaan", color: "#2249eb" },
  { key: "recommendedRestock", name: "Rekomendasi Restock", color: "#ffd43b" },
] as const;

type TooltipPayloadItem = {
  dataKey?: string | number;
  name?: string | number;
  value?: number | string;
  color?: string;
  payload?: DemandChartDatum;
};

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;

  const datum = payload[0]?.payload;
  if (!datum) return null;

  return (
    <div className="min-w-52 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl shadow-slate-950/10">
      <p className="text-xs font-bold text-slate-900">{datum.fullName}</p>
      <ul className="mt-2 space-y-1.5">
        {SERIES.map((series) => {
          const value = datum[series.key];
          return (
            <li
              key={series.key}
              className="flex items-center justify-between gap-4 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: series.color }}
                  aria-hidden="true"
                />
                {series.name}
              </span>
              <span className="font-mono font-semibold text-slate-900">
                {formatNumber(value, 1)} unit
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Hook media query tanpa efek samping (SSR-safe): `false` saat server,
 * lalu mengikuti lebar layar di browser.
 */
function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Grafik batang perbandingan stok saat ini vs prediksi permintaan (Recharts). */
export function StockDemandChart({ chart }: { chart: DemandChartData }) {
  const [mode, setMode] = useState<ChartMode>("product");
  // Di layar sempit (HP), 15 label produk tidak muat berjajar → tampilkan tiap ke-3.
  const isNarrow = useMediaQuery("(max-width: 640px)");
  const data = mode === "product" ? chart.byProduct : chart.byStore;
  const hasData = data.length > 0;

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Cakupan grafik">
          {(
            [
              { value: "product", label: "Per Produk" },
              { value: "store", label: "Per Toko" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={mode === option.value}
              onClick={() => setMode(option.value)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                mode === option.value
                  ? "bg-white text-brand-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-400">
          Satuan: unit · {mode === "product" ? "agregat seluruh toko" : "agregat seluruh produk"}
        </p>
      </div>

      {hasData ? (
        <div className={cn("mt-4 w-full", mode === "product" ? "h-[23rem]" : "h-80")}>
          <ResponsiveContainer width="100%" height="100%">
            {/* margin kiri/kanan cukup agar label sumbu-X (termasuk yang
                dimiringkan pada mode per produk) tidak terpotong tepi SVG */}
            <BarChart
              data={data}
              margin={{ top: 8, right: 18, left: mode === "product" ? 4 : -8, bottom: 4 }}
              barGap={3}
              barCategoryGap="22%"
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              {/* 15 produk: label sumbu-X dimiringkan agar semua nama produk terbaca
                  dan tidak saling menimpa; mode per toko (kode 3 digit) tetap datar. */}
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                interval={mode === "product" && isNarrow ? 2 : 0}
                angle={mode === "product" ? -35 : 0}
                textAnchor={mode === "product" ? "end" : "middle"}
                height={mode === "product" ? 72 : 30}
                tick={{ fontSize: mode === "product" ? 10 : 11, fill: "#64748b" }}
                tickMargin={mode === "product" ? 12 : 8}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#64748b" }}
                width={44}
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148, 163, 184, 0.12)" }} />
              <Legend
                verticalAlign="bottom"
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
              />
              {SERIES.map((series) => (
                <Bar
                  key={series.key}
                  dataKey={series.key}
                  name={series.name}
                  fill={series.color}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={mode === "store" ? 14 : 26}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 grid h-80 place-items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
          Grafik akan tampil setelah prediksi restock dijalankan.
        </div>
      )}
    </div>
  );
}
