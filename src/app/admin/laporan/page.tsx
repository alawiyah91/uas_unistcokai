import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  Download,
  FileSpreadsheet,
  History,
  MapPin,
  Route as RouteIcon,
  TriangleAlert,
} from "lucide-react";

import { ModelEvaluation } from "@/components/admin/model-evaluation";
import { PrintButton } from "@/components/admin/print-button";
import {
  PriorityBadge,
  RouteStatusBadge,
  StopStatusBadge,
} from "@/components/ui/status-badge";
import {
  ALL_ROUTE_STATUSES,
  ROUTE_STATUS_LABELS,
  isRouteStatus,
  type RouteStatus,
} from "@/lib/constants";
import { parseDateOnly, toDateOnlyString } from "@/lib/dates";
import { getActivityHistory } from "@/lib/reporting/history";
import { getReportData } from "@/lib/reporting/service";
import {
  cn,
  formatDateOnly,
  formatDateTimeWita,
  formatDuration,
  formatNumber,
  formatRupiah,
} from "@/lib/utils";

// Laporan memakai searchParams + data live per request; boleh blocking.
export const instant = false;

export const metadata: Metadata = { title: "Laporan & Ekspor" };

type LaporanPageProps = {
  searchParams: Promise<{
    tanggal?: string | string[];
    status?: string | string[];
  }>;
};

const SELECT_CLASS =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none";

/** Halaman Laporan & Ekspor (F-07): ringkasan, tabel, unduh CSV, dan cetak. */
export default async function LaporanPage({ searchParams }: LaporanPageProps) {
  await connection();

  const params = await searchParams;
  const rawTanggal = typeof params.tanggal === "string" ? params.tanggal.trim() : "";
  const rawStatus = typeof params.status === "string" ? params.status.trim() : "";

  const parsedDate = rawTanggal ? parseDateOnly(rawTanggal) : null;
  const routeDateStr = parsedDate ? toDateOnlyString(parsedDate) : "";
  const status: RouteStatus | undefined =
    rawStatus && isRouteStatus(rawStatus) ? rawStatus : undefined;
  const invalidDate = rawTanggal !== "" && parsedDate === null;

  const [report, activityHistory] = await Promise.all([
    getReportData({
      routeDate: parsedDate ?? undefined,
      status,
    }),
    getActivityHistory(20),
  ]);

  const { snapshot, routes } = report;
  const hasPredictions =
    snapshot.generatedAt !== null && snapshot.predictions.length > 0;
  const summary = snapshot.summary;
  const evaluation = snapshot.evaluation;

  const filterParts: string[] = [];
  filterParts.push(
    routeDateStr ? formatDateOnly(routeDateStr) : "Semua tanggal",
  );
  if (status) filterParts.push(ROUTE_STATUS_LABELS[status]);
  const filterLabel = filterParts.join(" · ");

  const routeQuery = new URLSearchParams({ dataset: "rute" });
  if (routeDateStr) routeQuery.set("routeDate", routeDateStr);
  if (status) routeQuery.set("status", status);
  const predictionCsvHref = "/api/reports/export?dataset=prediksi";
  const evaluationCsvHref = "/api/reports/export?dataset=evaluasi";
  const routeCsvHref = `/api/reports/export?${routeQuery.toString()}`;

  const totalStops = routes.reduce((total, route) => total + route.totalStops, 0);
  const completedStops = routes.reduce(
    (total, route) => total + route.completedStops,
    0,
  );
  const totalOptimizedKm = routes.reduce(
    (total, route) => total + route.optimizedDistanceKm,
    0,
  );
  const totalOrderUnits = routes.reduce(
    (total, route) =>
      total +
      route.stops.reduce(
        (sum, stop) =>
          sum + stop.items.reduce((acc, item) => acc + item.orderQuantity, 0),
        0,
      ),
    0,
  );

  const summaryCells = [
    {
      label: "Total kombinasi",
      value: formatNumber(summary.totalPredictions),
      unit: "toko × produk",
      className: "text-slate-900",
    },
    {
      label: "Risiko Kritis",
      value: formatNumber(summary.priorityCounts.tinggi),
      unit: "kombinasi",
      className: "text-rose-700",
    },
    {
      label: "Risiko Sedang",
      value: formatNumber(summary.priorityCounts.sedang),
      unit: "kombinasi",
      className: "text-amber-700",
    },
    {
      label: "Aman",
      value: formatNumber(summary.priorityCounts.rendah),
      unit: "kombinasi",
      className: "text-emerald-700",
    },
    {
      label: "Total rekomendasi restock",
      value: formatNumber(summary.totalRecommendedRestock, 1),
      unit: "unit",
      className: "text-brand-700",
    },
    {
      label: "Estimasi lost sales dicegah",
      value: formatRupiah(summary.preventedLostSalesValue),
      unit: "",
      className: "text-slate-900",
    },
    {
      label: "Akurasi model (MAE / RMSE)",
      value: evaluation && evaluation.mae !== null ? `${formatNumber(evaluation.mae, 2)} / ${evaluation.rmse !== null ? formatNumber(evaluation.rmse, 2) : "—"}` : "—",
      unit: "unit",
      className: "text-slate-900",
    },
    {
      label: "Akurasi model (MAPE)",
      value: evaluation && evaluation.mape !== null ? formatNumber(evaluation.mape, 2) : "—",
      unit: evaluation ? `% · baseline ${evaluation.baselineMape !== null ? formatNumber(evaluation.baselineMape, 2) : "—"}%` : "",
      className: "text-slate-900",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 2xl:max-w-[88rem] print:max-w-none print:space-y-4">
      {/* Banner judul + tombol ekspor (tidak tercetak; kop cetak ada di bawah) */}
      <header className="animate-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-6 text-white shadow-xl shadow-brand-950/15 sm:p-8 print:hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-accent-400/20 blur-3xl" />
          <div className="absolute -bottom-32 left-1/4 size-80 rounded-full bg-brand-300/30 blur-3xl" />
        </div>

        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0 max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-brand-50 uppercase backdrop-blur">
              <span className="size-1.5 rounded-full bg-accent-400" aria-hidden="true" />
              Laporan &amp; Ekspor
            </span>
            <h1 className="mt-4 text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl xl:text-[2.35rem]">
              Laporan Operasional Distribusi
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-brand-50/90">
              Ringkasan prediksi restock dan rute kunjungan sales — siap diunduh
              sebagai CSV atau dicetak sebagai laporan.
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-brand-50/80">
              <span>Dibuat {formatDateTimeWita(report.generatedAt)}</span>
              <span aria-hidden="true">·</span>
              <span>Filter rute: {filterLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={predictionCsvHref}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white shadow-sm backdrop-blur transition hover:border-white/40 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Download className="size-4" aria-hidden="true" />
              CSV Prediksi
            </a>
            <a
              href={evaluationCsvHref}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white shadow-sm backdrop-blur transition hover:border-white/40 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Download className="size-4" aria-hidden="true" />
              CSV Evaluasi Model
            </a>
            <a
              href={routeCsvHref}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white shadow-sm backdrop-blur transition hover:border-white/40 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Download className="size-4" aria-hidden="true" />
              CSV Rute &amp; Kunjungan
            </a>
            <PrintButton variant="onDark" />
          </div>
        </div>
      </header>

      {/* Filter (GET form, tanpa JavaScript) */}
      <form
        method="get"
        className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:flex-wrap sm:items-end print:hidden"
      >
        <div className="w-full sm:w-52">
          <label htmlFor="tanggal" className="text-xs font-semibold text-slate-700">
            Tanggal rute
          </label>
          <input
            id="tanggal"
            name="tanggal"
            type="date"
            defaultValue={routeDateStr}
            className={SELECT_CLASS}
          />
        </div>
        <div className="w-full sm:w-52">
          <label htmlFor="status" className="text-xs font-semibold text-slate-700">
            Status rute
          </label>
          <select
            id="status"
            name="status"
            defaultValue={status ?? ""}
            className={SELECT_CLASS}
          >
            <option value="">Semua status</option>
            {ALL_ROUTE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {ROUTE_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:from-brand-700 hover:to-brand-600"
          >
            Terapkan Filter
          </button>
          {routeDateStr || status || rawTanggal ? (
            <Link
              href="/admin/laporan"
              className="inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Reset
            </Link>
          ) : null}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400 sm:ml-auto sm:max-w-xs sm:text-right">
          Filter hanya memengaruhi bagian rute kunjungan. Bagian prediksi selalu
          memakai snapshot terbaru.
        </p>
      </form>

      {invalidDate ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            Tanggal <span className="font-mono">{rawTanggal}</span> tidak dikenali,
            jadi semua tanggal rute ditampilkan.
          </p>
        </div>
      ) : null}

      {/* Kop khusus cetak */}
      <div className="hidden border-b border-slate-300 pb-2.5 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-slate-900">
              UniStock AI — Laporan Operasional Distribusi
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Unilever Indonesia · General Trade · Denpasar Selatan, Bali
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-600">
            <p>Dicetak: {formatDateTimeWita(report.generatedAt)}</p>
            <p>Filter rute: {filterLabel}</p>
          </div>
        </div>
      </div>

      {/* 1. Ringkasan prediksi */}
      <section
        aria-labelledby="ringkasan-prediksi"
        className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="ringkasan-prediksi"
            className="flex items-center gap-3 text-base font-bold text-slate-900"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-400 text-xs font-extrabold text-white shadow-sm shadow-brand-600/25 print:size-5 print:text-[10px]">
              1
            </span>
            1. Ringkasan Prediksi Restock
          </h2>
          <span className="text-[11px] text-slate-400">
            Snapshot: {formatDateTimeWita(snapshot.generatedAt)}
          </span>
        </div>

        {hasPredictions ? (
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {summaryCells.map((cell) => (
              <div
                key={cell.label}
                className="rounded-2xl bg-gradient-to-br from-slate-50 to-white px-4 py-3.5 ring-1 ring-slate-200/70 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-950/5 print:bg-white print:ring-slate-300"
              >
                <dt className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                  {cell.label}
                </dt>
                <dd
                  className={cn(
                    "mt-1 text-lg leading-tight font-extrabold tracking-tight break-words print:text-base",
                    cell.className,
                  )}
                >
                  {cell.value}
                  {cell.unit ? (
                    <span className="ml-1 text-[11px] font-semibold text-slate-400">
                      {cell.unit}
                    </span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Belum ada snapshot prediksi restock. Jalankan prediksi dari halaman
            Dashboard terlebih dahulu.
          </p>
        )}
      </section>

      {/* 1b. Evaluasi akurasi model AI (MAE/RMSE/MAPE + contoh tepat vs meleset) */}
      <div className="print:break-inside-avoid">
        <ModelEvaluation snapshot={snapshot} />
      </div>

      {/* 2. Tabel prediksi */}
      <section
        aria-labelledby="tabel-prediksi"
        className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-5 sm:px-6 print:border-0 print:px-0 print:pt-0 print:pb-2">
          <h2
            id="tabel-prediksi"
            className="flex items-center gap-3 text-base font-bold text-slate-900"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-400 text-xs font-extrabold text-white shadow-sm shadow-brand-600/25 print:size-5 print:text-[10px]">
              2
            </span>
            2. Prediksi Restock per Toko &amp; Produk
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 print:bg-white print:ring-1 print:ring-slate-300">
            <FileSpreadsheet className="size-3.5" aria-hidden="true" />
            {snapshot.predictions.length} baris
          </span>
        </div>

        {hasPredictions ? (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[880px] text-left text-xs print:min-w-0 print:text-[10px]">
              <thead className="bg-slate-50 text-[10px] font-semibold tracking-wide text-slate-500 uppercase print:bg-white">
                <tr>
                  <th scope="col" className="px-5 py-2.5 sm:px-6 print:px-1.5">Toko</th>
                  <th scope="col" className="px-3 py-2.5">Produk</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Stok</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Prediksi</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Safety</th>
                  <th scope="col" className="px-3 py-2.5 text-right">DoSS</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Rekomendasi</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Risiko OOS</th>
                  <th scope="col" className="px-5 py-2.5 text-right sm:px-6 print:px-1.5">MAE</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.predictions.map((item) => (
                  <tr
                    key={item.id}
                    className="border-t border-slate-100 align-top transition-colors hover:bg-brand-50/40 print:break-inside-avoid print:hover:bg-transparent"
                  >
                    <td className="px-5 py-2.5 sm:px-6 print:px-1.5 print:py-1">
                      <p className="font-mono text-[10px] text-slate-400">
                        {item.storeCode}
                      </p>
                      <p className="font-semibold text-slate-800">{item.storeName}</p>
                    </td>
                    <td className="px-3 py-2.5 print:px-1.5 print:py-1">
                      <p className="font-medium text-slate-800">{item.productName}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {item.skuCode} · {item.category}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700 print:px-1.5 print:py-1">
                      {formatNumber(item.currentStock)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700 print:px-1.5 print:py-1">
                      {formatNumber(item.predictedDemand, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-500 print:px-1.5 print:py-1">
                      {formatNumber(item.safetyStock)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600 print:px-1.5 print:py-1">
                      {item.daysOfSupply !== null ? `${formatNumber(item.daysOfSupply, 1)} h` : "∞"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-brand-700 print:px-1.5 print:py-1">
                      {formatNumber(item.recommendedRestock, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right print:px-1.5 print:py-1">
                      <PriorityBadge
                        level={item.priorityLevel}
                        short
                        className="print:px-1.5 print:py-0 print:text-[9px] print:ring-0"
                      />
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-slate-600 sm:px-6 print:px-1.5 print:py-1">
                      {item.maeError !== null ? formatNumber(item.maeError, 2) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-6 pb-8 text-center text-sm text-slate-500">
            Belum ada data prediksi untuk dilaporkan.
          </p>
        )}
      </section>

      {/* 3. Rute kunjungan */}
      <section
        aria-labelledby="tabel-rute"
        className="space-y-4 print:space-y-3"
      >
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="tabel-rute"
              className="flex items-center gap-3 text-base font-bold text-slate-900"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-400 text-xs font-extrabold text-white shadow-sm shadow-brand-600/25 print:size-5 print:text-[10px]">
                3
              </span>
              3. Rute Kunjungan Sales
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 print:bg-white print:ring-1 print:ring-slate-300">
              <RouteIcon className="size-3.5" aria-hidden="true" />
              {routes.length} rute · {filterLabel}
            </span>
          </div>

          {routes.length > 0 ? (
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Total rute", value: formatNumber(routes.length), unit: "rute" },
                {
                  label: "Stop selesai",
                  value: `${completedStops}/${totalStops}`,
                  unit: "stop",
                },
                {
                  label: "Total jarak optimal",
                  value: formatNumber(totalOptimizedKm, 2),
                  unit: "km",
                },
                {
                  label: "Total order restock",
                  value: formatNumber(totalOrderUnits),
                  unit: "unit",
                },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className="rounded-2xl bg-gradient-to-br from-slate-50 to-white px-4 py-3.5 ring-1 ring-slate-200/70 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-950/5 print:bg-white print:ring-slate-300"
                >
                  <dt className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                    {cell.label}
                  </dt>
                  <dd className="mt-1 text-lg leading-tight font-extrabold tracking-tight break-words text-slate-900 print:text-base">
                    {cell.value}
                    <span className="ml-1 text-[11px] font-semibold text-slate-400">
                      {cell.unit}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Tidak ada rute kunjungan yang cocok dengan filter{" "}
              <span className="font-semibold text-slate-700">{filterLabel}</span>.
              Buat rute dari Dashboard atau ubah filter di atas.
            </p>
          )}
        </div>

        {routes.map((route) => {
          const orderUnits = route.stops.reduce(
            (total, stop) =>
              total + stop.items.reduce((sum, item) => sum + item.orderQuantity, 0),
            0,
          );

          return (
            <article
              key={route.id}
              className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm print:rounded-none print:break-inside-avoid print:shadow-none"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-50/80 via-white to-white px-5 py-4 sm:px-6 print:bg-white print:px-3 print:py-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Rute #{route.id} · {formatDateOnly(route.routeDate)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Sales: {route.salesName} ({route.salesEmail}) · {route.completedStops}/
                    {route.totalStops} stop selesai
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-brand-700 ring-1 ring-slate-200 print:bg-white">
                    <MapPin className="size-3" aria-hidden="true" />
                    {formatNumber(route.optimizedDistanceKm, 2)} km
                  </span>
                  <RouteStatusBadge
                    status={route.status}
                    className="print:px-1.5 print:py-0 print:text-[9px] print:ring-0"
                  />
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 px-5 py-4 sm:grid-cols-4 sm:px-6 print:px-3 print:py-2.5">
                {[
                  { label: "Rute awal", value: `${formatNumber(route.initialDistanceKm, 2)} km` },
                  { label: "Rute optimal (Weighted NN + Haversine)", value: `${formatNumber(route.optimizedDistanceKm, 2)} km` },
                  {
                    label: "Penghematan",
                    value: `${formatNumber(route.savingsKm, 2)} km (${formatNumber(route.savingsPercent, 2)}%)`,
                  },
                  {
                    label: "Estimasi durasi",
                    value: formatDuration(route.estimatedDurationMinutes),
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <dt className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                      {item.label}
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-800">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="overflow-x-auto border-t border-slate-100 print:overflow-visible">
                <table className="w-full min-w-[760px] text-left text-xs print:min-w-0 print:text-[10px]">
                  <thead className="bg-slate-50 text-[10px] font-semibold tracking-wide text-slate-500 uppercase print:bg-white">
                    <tr>
                      <th scope="col" className="px-5 py-2.5 sm:px-6 print:px-2 print:py-1">Urutan</th>
                      <th scope="col" className="px-3 py-2.5 print:px-2 print:py-1">Toko</th>
                      <th scope="col" className="px-3 py-2.5 text-right print:px-2 print:py-1">Jarak</th>
                      <th scope="col" className="px-3 py-2.5 print:px-2 print:py-1">Prioritas</th>
                      <th scope="col" className="px-3 py-2.5 print:px-2 print:py-1">Kunjungan</th>
                      <th scope="col" className="px-5 py-2.5 sm:px-6 print:px-2 print:py-1">Catatan &amp; Order Restock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {route.stops.map((stop) => (
                      <tr
                        key={stop.id}
                        className="border-t border-slate-100 align-top print:break-inside-avoid"
                      >
                        <td className="px-5 py-3 sm:px-6 print:px-2 print:py-1.5">
                          <span
                            className={cn(
                              "inline-grid size-6 place-items-center rounded-full text-[11px] font-bold text-white print:size-4 print:text-[9px]",
                              stop.isVisited ? "bg-emerald-500" : "bg-brand-600",
                            )}
                          >
                            {stop.visitOrder}
                          </span>
                        </td>
                        <td className="px-3 py-3 print:px-2 print:py-1.5">
                          <p className="font-semibold text-slate-800">
                            {stop.storeName}
                          </p>
                          <p className="font-mono text-[10px] text-slate-400">
                            {stop.storeCode}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right font-mono whitespace-nowrap text-slate-700 print:px-2 print:py-1.5">
                          {formatNumber(stop.distanceFromPrevKm, 2)} km
                        </td>
                        <td className="px-3 py-3 print:px-2 print:py-1.5">
                          {stop.storePriority ? (
                            <PriorityBadge
                              level={stop.storePriority}
                              short
                              className="print:px-1.5 print:py-0 print:text-[9px] print:ring-0"
                            />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 print:px-2 print:py-1.5">
                          <StopStatusBadge
                            status={stop.status}
                            className="print:px-1.5 print:py-0 print:text-[9px] print:ring-0"
                          />
                        </td>
                        <td className="px-5 py-3 sm:px-6 print:px-2 print:py-1.5">
                          {stop.items.length > 0 ? (
                            <ul className="space-y-1">
                              {stop.items.map((item) => (
                                <li key={item.id} className="leading-snug">
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {item.skuCode}
                                  </span>{" "}
                                  <span className="font-medium text-slate-700">
                                    {item.productName}
                                  </span>
                                  <span className="text-slate-500">
                                    {" "}
                                    — stok {item.actualStock}, terjual {item.soldQuantity}, order{" "}
                                    <span className="font-semibold text-brand-700">
                                      {item.orderQuantity}
                                    </span>{" "}
                                    unit
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-slate-400">Belum ada pencatatan</span>
                          )}
                          {stop.notes ? (
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 italic">
                              “{stop.notes}”
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500 sm:px-6 print:px-3 print:py-1.5">
                <p>
                  Titik awal &amp; akhir: {route.depot.name} ({route.depot.latitude},{" "}
                  {route.depot.longitude}) · leg terakhir ke depot{" "}
                  {formatNumber(route.returnToDepotKm, 2)} km
                </p>
                <p className="font-semibold text-slate-700">
                  Total order restock: {formatNumber(orderUnits)} unit
                </p>
              </div>
            </article>
          );
        })}
      </section>

      {/* 4. Riwayat aktivitas */}
      <section
        aria-labelledby="tabel-aktivitas"
        className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-5 sm:px-6 print:border-0 print:px-0 print:pt-0 print:pb-2">
          <div>
            <h2
              id="tabel-aktivitas"
              className="flex items-center gap-3 text-base font-bold text-slate-900"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-400 text-xs font-extrabold text-white shadow-sm shadow-brand-600/25 print:size-5 print:text-[10px]">
                4
              </span>
              4. Riwayat Aktivitas Terbaru
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 print:hidden">
              Jejak audit pembaruan data (prediksi, rute, kunjungan) — tersimpan
              permanen di tabel <code className="font-mono">activity_logs</code>.
            </p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              <History className="size-3.5" aria-hidden="true" />
              {activityHistory.length} aktivitas terbaru
            </span>
            <a
              href="/api/reports/export?dataset=aktivitas"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              <Download className="size-3" aria-hidden="true" />
              CSV Aktivitas
            </a>
          </div>
        </div>

        {activityHistory.length > 0 ? (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[760px] text-left text-xs print:min-w-0 print:text-[10px]">
              <thead className="bg-slate-50 text-[10px] font-semibold tracking-wide text-slate-500 uppercase print:bg-white">
                <tr>
                  <th scope="col" className="px-5 py-2.5 sm:px-6 print:px-1.5">Waktu</th>
                  <th scope="col" className="px-3 py-2.5 print:px-1.5">Pelaku</th>
                  <th scope="col" className="px-3 py-2.5 print:px-1.5">Aksi</th>
                  <th scope="col" className="px-5 py-2.5 sm:px-6 print:px-1.5">Ringkasan</th>
                </tr>
              </thead>
              <tbody>
                {activityHistory.map((log) => (
                  <tr
                    key={log.id}
                    className="border-t border-slate-100 align-top transition-colors hover:bg-brand-50/40 print:break-inside-avoid print:hover:bg-transparent"
                  >
                    <td className="px-5 py-2.5 whitespace-nowrap text-slate-500 sm:px-6 print:px-1.5 print:py-1">
                      {formatDateTimeWita(log.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-700 print:px-1.5 print:py-1">
                      {log.actorName}
                    </td>
                    <td className="px-3 py-2.5 print:px-1.5 print:py-1">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 leading-relaxed text-slate-700 sm:px-6 print:px-1.5 print:py-1">
                      {log.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-6 pb-8 text-center text-sm text-slate-500">
            Belum ada aktivitas tercatat.
          </p>
        )}
      </section>

      <p className="hidden text-center text-[10px] text-slate-500 print:block">
        Dokumen dihasilkan otomatis oleh UniStock AI — {formatDateTimeWita(report.generatedAt)}.
      </p>
    </div>
  );
}
