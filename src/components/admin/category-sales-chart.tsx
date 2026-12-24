"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { CategorySalesTrend } from "@/lib/reporting/service";
import { formatNumber } from "@/lib/utils";

const CATEGORY_COLORS: Record<string, string> = {
  "Personal Care": "#2249eb",
  "Home Care": "#f59e0b",
  Foods: "#10b981",
  Beverages: "#8b5cf6",
  "Baby Care": "#ec4899",
};

const FALLBACK_COLORS = ["#2249eb", "#f59e0b", "#10b981", "#8b5cf6", "#ec4899", "#0ea5e9"];

type TooltipPayloadItem = {
  dataKey?: string | number;
  name?: string | number;
  value?: number | string;
  color?: string;
};

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="min-w-48 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl shadow-slate-950/10">
      <p className="text-xs font-bold text-slate-900">Minggu {label}</p>
      <ul className="mt-2 space-y-1.5">
        {payload.map((entry) => (
          <li key={String(entry.dataKey)} className="flex items-center justify-between gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="size-2 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden="true" />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-slate-900">
              {formatNumber(Number(entry.value ?? 0))} unit
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Grafik tren penjualan mingguan per kategori produk (FR-06, sumber: sales_history). */
export function CategorySalesChart({ trend }: { trend: CategorySalesTrend }) {
  if (trend.rows.length === 0 || trend.categories.length === 0) {
    return (
      <div className="mt-4 grid h-72 place-items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
        Belum ada histori penjualan.
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {/* margin kanan cukup agar label minggu terakhir ("20 Des") tidak terpotong tepi SVG */}
          <LineChart data={trend.rows} margin={{ top: 8, right: 26, left: -8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            {/* 12 minggu pada kartu setengah lebar: Recharts menampilkan label
                secukupnya (tanpa saling menimpa); semua minggu tetap ada di tooltip. */}
            <XAxis
              dataKey="week"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
              tick={{ fontSize: 10, fill: "#64748b" }}
              tickMargin={8}
            />
            <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} width={48} />
            <Tooltip content={<TrendTooltip />} />
            <Legend verticalAlign="bottom" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
            {trend.categories.map((category, index) => (
              <Line
                key={category}
                type="monotone"
                dataKey={category}
                name={category}
                stroke={CATEGORY_COLORS[category] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]}
                strokeWidth={2.5}
                dot={{ r: 2.5, strokeWidth: 0 }}
                activeDot={{ r: 4 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {trend.totals.map((total, index) => (
          <li
            key={total.category}
            className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200"
          >
            <span
              className="size-2 rounded-full"
              style={{
                backgroundColor:
                  CATEGORY_COLORS[total.category] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length],
              }}
              aria-hidden="true"
            />
            {total.category}
            <span className="font-mono text-slate-500">{formatNumber(total.units)} unit</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
