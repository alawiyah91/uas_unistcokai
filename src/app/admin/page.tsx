import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  ChartColumn,
  Gauge,
  LineChart,
  ListFilter,
  PackageCheck,
  Route,
  ShieldCheck,
  Sparkles,
  Store,
  TriangleAlert,
} from "lucide-react";

import { AdminActions } from "@/components/admin/admin-actions";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { CategorySalesChart } from "@/components/admin/category-sales-chart";
import { KpiCard } from "@/components/admin/kpi-card";
import { ModelEvaluation } from "@/components/admin/model-evaluation";
import { PrioritySummaryCard } from "@/components/admin/priority-summary-card";
import { StockDemandChart } from "@/components/admin/stock-demand-chart";
import { PriorityBadge, RouteStatusBadge } from "@/components/ui/status-badge";
import { getTodayDateInTimeZone, toDateOnlyString } from "@/lib/dates";
import { FORECAST } from "@/lib/constants";
import { getDashboardData, shortProductName } from "@/lib/reporting/service";
import {
  cn,
  formatDateOnly,
  formatDateTimeWita,
  formatNumber,
  formatRupiah,
} from "@/lib/utils";

// Data KPI dibaca langsung dari database per request; boleh blocking.
export const instant = false;

export const metadata: Metadata = { title: "Dashboard Analitik" };

/**
 * Format rupiah ringkas untuk kartu KPI agar nilai panjang tetap utuh di dalam
 * kartu (mis. "Rp 42,27 jt"); nilai lengkap tetap ditampilkan di keterangan.
 */
function compactRupiah(value: number): string {
  if (value >= 1_000_000_000) return `Rp ${formatNumber(value / 1_000_000_000, 2)} miliar`;
  if (value >= 1_000_000) return `Rp ${formatNumber(value / 1_000_000, 2)} jt`;
  if (value >= 1_000) return `Rp ${formatNumber(value / 1_000, 1)} rb`;
  return formatRupiah(value);
}

/** Inisial singkat nama toko untuk avatar, mis. "Warung Bu Made" -> "WB". */
function storeInitials(name: string): string {
  const words = name.replace(/^(Warung|Toko)\s+/i, "").split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/** Dashboard Analitik Admin (F-02). */
export default async function AdminDashboardPage() {
  await connection();

  const data = await getDashboardData();
  const { snapshot, chart, routeSummary } = data;
  const hasPredictions = data.hasPredictions;

  const todayStr = toDateOnlyString(getTodayDateInTimeZone("Asia/Makassar"));
  const routeToday =
    data.routes.find((route) => route.routeDate === todayStr) ?? null;

  const evaluation = snapshot.evaluation;
  const summary = snapshot.summary;
  const mapeValue =
    evaluation && evaluation.mape !== null ? formatNumber(evaluation.mape, 2) : "—";
  const recentRoutes = data.routes.slice(0, 4);
  const outOfStockItems = data.outOfStockItems;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 2xl:max-w-[88rem]">
      {/* Banner judul + aksi cepat */}
      <section className="animate-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-6 text-white shadow-xl shadow-brand-950/15 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-accent-400/20 blur-3xl" />
          <div className="absolute -bottom-32 left-1/4 size-80 rounded-full bg-brand-300/30 blur-3xl" />
        </div>

        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0 max-w-2xl xl:max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-brand-50 uppercase backdrop-blur">
              <span className="size-1.5 rounded-full bg-accent-400" aria-hidden="true" />
              Dashboard Analitik
            </span>
            <h1 className="mt-4 text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl xl:text-[2.35rem]">
              Ringkasan Distribusi General Trade
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-brand-50/90">
              {hasPredictions ? (
                <>
                  Snapshot prediksi dibuat{" "}
                  <span className="font-semibold text-white">
                    {formatDateTimeWita(snapshot.generatedAt)}
                  </span>{" "}
                  oleh <span className="font-semibold text-white">{snapshot.model.name}</span>{" "}
                  untuk {data.storeCount} toko × {data.productCount} SKU di Denpasar Selatan
                  {snapshot.forecastDate ? (
                    <>
                      {" "}· target prediksi{" "}
                      <span className="font-semibold text-white">{formatDateOnly(snapshot.forecastDate)}</span>
                    </>
                  ) : null}
                  . Hari ini: {formatDateOnly(todayStr)}.
                </>
              ) : (
                <>
                  Belum ada snapshot prediksi restock. Jalankan prediksi untuk
                  mengisi KPI, grafik, dan rekomendasi restock.
                </>
              )}
            </p>
          </div>

          <div className="flex w-full min-w-0 flex-col gap-2.5 sm:items-end xl:w-auto xl:max-w-md xl:shrink-0">
            {/* Sinkron otomatis: pembaruan dari Sales (kunjungan + forecast otomatis)
                langsung tercermin tanpa reload manual. */}
            <AutoRefresh intervalMs={15000} />
            <AdminActions
              hasPredictions={hasPredictions}
              routeTodayStatus={routeToday?.status ?? null}
            />
          </div>
        </div>
      </section>

      {!hasPredictions ? (
        <div className="animate-rise flex items-start gap-3.5 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white px-4 py-4 text-sm text-amber-900 shadow-sm">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
            <Sparkles className="size-4.5" aria-hidden="true" />
          </span>
          <p className="leading-relaxed">
            <span className="font-semibold">Mulai dari sini:</span> klik{" "}
            <span className="font-semibold">&ldquo;Jalankan Prediksi&rdquo;</span>{" "}
            di atas. Sistem akan melatih {FORECAST.MODEL_NAME} dari histori{" "}
            {FORECAST.MAX_HISTORY_WEEKS} minggu terakhir (lag {FORECAST.LAG_WEEKS} minggu +
            musiman awal/akhir bulan &amp; hari raya), mengevaluasi MAE/RMSE/MAPE
            pada 20% data uji, lalu mengisi dashboard ini.
          </p>
        </div>
      ) : null}

      {/* KPI utama (PRD bagian 9) — 1 kolom (HP kecil) → 2 (ponsel besar/tablet
          potret) → 3 (tablet lanskap/laptop) → 5 (desktop lebar) */}
      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <KpiCard
          label="Toko Berisiko Kritis"
          value={hasPredictions ? formatNumber(summary.criticalStoreCount) : "—"}
          unit={hasPredictions ? "toko" : undefined}
          hint={
            hasPredictions
              ? `${summary.priorityCounts.tinggi} kombinasi Kritis (stok < 2 hari penjualan) dari ${summary.totalPredictions} kombinasi`
              : `${data.storeCount} toko · ${data.salesUserCount} sales · ${data.productCount} SKU`
          }
          icon={TriangleAlert}
          tone="rose"
        />
        <KpiCard
          label="Estimasi Lost Sales Dicegah"
          value={hasPredictions ? compactRupiah(summary.preventedLostSalesValue) : "—"}
          hint={
            hasPredictions
              ? `Nilai restock produk Kritis & Sedang: ${formatRupiah(summary.preventedLostSalesValue)} (rekomendasi × harga satuan)`
              : "Nilai restock produk Kritis & Sedang yang dicegah kehabisan stok"
          }
          icon={ShieldCheck}
          tone="emerald"
        />
        <KpiCard
          label="Tingkat OOS"
          value={hasPredictions && summary.oosRatePercent !== null ? formatNumber(summary.oosRatePercent, 2) : "—"}
          unit={hasPredictions ? "%" : undefined}
          hint={
            hasPredictions
              ? `${summary.outOfStockCount} dari ${summary.totalPredictions} kombinasi stok 0 unit · target PRD ≤ 5%`
              : "Persentase kombinasi toko × produk yang stoknya habis"
          }
          icon={Store}
          tone="brand"
        />
        <KpiCard
          label="Total Rekomendasi Restock"
          value={hasPredictions ? formatNumber(summary.totalRecommendedRestock, 1) : "—"}
          unit={hasPredictions ? "unit" : undefined}
          hint={
            hasPredictions
              ? `Estimasi nilai restock ${formatRupiah(data.estimatedRestockValue)} · ${data.salesUserCount} sales lapangan`
              : "Menunggu prediksi restock dijalankan"
          }
          icon={PackageCheck}
          tone="amber"
        />
        <KpiCard
          label="Akurasi Model (MAPE)"
          value={mapeValue}
          unit={hasPredictions && evaluation?.mape !== null ? "%" : undefined}
          hint={
            evaluation
              ? `${evaluation.modelName} · MAE ${evaluation.mae !== null ? formatNumber(evaluation.mae, 2) : "—"} · RMSE ${evaluation.rmse !== null ? formatNumber(evaluation.rmse, 2) : "—"} · ${evaluation.samples} sampel uji`
              : "Belum ada evaluasi model"
          }
          icon={Gauge}
          tone="emerald"
        />
      </div>

      {/* Grafik stok vs permintaan + sebaran prioritas & MAE */}
      <div className="grid gap-4 xl:grid-cols-3">
        <section className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25">
              <ChartColumn className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Perbandingan Stok vs Permintaan
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Stok saat ini dibandingkan prediksi permintaan dan rekomendasi
                restock dari snapshot prediksi terbaru.
              </p>
            </div>
          </div>
          <StockDemandChart chart={chart} />
        </section>

        <PrioritySummaryCard
          summary={snapshot.summary}
          evaluation={evaluation}
        />
      </div>

      {/* Tren penjualan per kategori + evaluasi model AI (FR-06 & PRD 6.1) */}
      <div className="grid gap-4 xl:grid-cols-5">
        <section className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-400 text-white shadow-md shadow-emerald-500/25">
              <LineChart className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tren Penjualan per Kategori
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Total unit terjual (qty_sold) tiap minggu dari histori penjualan
                per kategori produk Unilever.
              </p>
            </div>
          </div>
          <CategorySalesChart trend={data.categoryTrend} />
        </section>

        <div className="min-w-0 xl:col-span-3">
          <ModelEvaluation snapshot={snapshot} />
        </div>
      </div>

      {/* Tabel aksi restock + produk kritis + rute */}
      <div className="grid gap-4 xl:grid-cols-3">
        <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-accent-300 text-amber-950 shadow-md shadow-amber-400/30">
                <ListFilter className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Rekomendasi Restock Prioritas
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Prioritas tinggi &amp; sedang, diurutkan dari rekomendasi
                  terbesar. Safety stock sudah diperhitungkan.
                </p>
              </div>
            </div>
            <Link
              href="/admin/laporan"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              Laporan lengkap
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.topActions.length > 0 ? (
            <>
            <p className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50/60 px-5 py-2 text-[11px] text-slate-500 xl:hidden sm:px-6">
              <ArrowRight className="size-3.5 shrink-0 text-brand-500" aria-hidden="true" />
              Geser tabel ke samping untuk melihat semua kolom (Toko, Produk, Stok, Prediksi, Rekomendasi, Prioritas).
            </p>
            <div className="scrollbar-slim overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3 sm:px-5">Toko</th>
                    <th scope="col" className="px-3 py-3">Produk</th>
                    <th scope="col" className="px-3 py-3 text-right">Stok</th>
                    <th scope="col" className="px-3 py-3 text-right">Prediksi</th>
                    <th scope="col" className="px-3 py-3 text-right">Rekomendasi</th>
                    <th scope="col" className="px-4 py-3 text-right sm:px-5">Prioritas</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topActions.map((item) => (
                    <tr
                      key={item.id}
                      className="border-t border-slate-100 transition-colors hover:bg-brand-50/40"
                    >
                      <td className="px-4 py-3.5 sm:px-5">
                        <div className="flex items-start gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100 text-[11px] font-bold text-brand-700 ring-1 ring-brand-600/10">
                            {storeInitials(item.storeName)}
                          </span>
                          <div className="min-w-0">
                            <p className="leading-snug font-semibold break-words text-slate-900">
                              {item.storeName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-400">
                              {item.storeCode}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="leading-snug font-medium break-words text-slate-800">
                          {item.productName}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {item.skuCode}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-slate-600">
                        {formatNumber(item.currentStock)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-slate-600">
                        {formatNumber(item.predictedDemand, 1)}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <span className="inline-block rounded-lg bg-brand-50 px-2 py-1 font-mono font-bold text-brand-700 ring-1 ring-brand-600/10">
                          {formatNumber(item.recommendedRestock, 1)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right sm:px-5">
                        <PriorityBadge level={item.priorityLevel} short />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              Belum ada rekomendasi prioritas tinggi atau sedang. Jalankan
              prediksi restock terlebih dahulu.
            </p>
          )}
        </section>

        <div className="min-w-0 space-y-4">
          {/* Produk kritis / OOS */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-3 text-base font-bold text-slate-900">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-rose-400 text-white shadow-md shadow-rose-500/25">
                  <TriangleAlert className="size-5" aria-hidden="true" />
                </span>
                Produk Kritis (OOS)
              </h2>
              <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 ring-1 ring-rose-600/10">
                {outOfStockItems.length}
              </span>
            </div>

            {outOfStockItems.length > 0 ? (
              <>
                <ul className="mt-4 divide-y divide-slate-100">
                  {outOfStockItems.slice(0, 5).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm leading-snug font-semibold break-words text-slate-800">
                          {shortProductName(item.productName)}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug break-words text-slate-500">
                          {item.storeCode} · {item.storeName}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-rose-50 px-2 py-1 font-mono text-[11px] font-semibold text-rose-700 ring-1 ring-rose-600/10">
                        +{formatNumber(item.recommendedRestock, 1)} unit
                      </span>
                    </li>
                  ))}
                </ul>
                {outOfStockItems.length > 5 ? (
                  <p className="mt-3 text-[11px] text-slate-400">
                    dan {outOfStockItems.length - 5} kombinasi lainnya — lihat
                    laporan lengkap.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                {hasPredictions
                  ? "Tidak ada kombinasi dengan stok habis. Bagus!"
                  : "Menunggu prediksi restock dijalankan."}
              </p>
            )}
          </section>

          {/* Ringkasan rute & kunjungan */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-3 text-base font-bold text-slate-900">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25">
                  <Route className="size-5" aria-hidden="true" />
                </span>
                Rute &amp; Kunjungan
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                {routeSummary.total} rute
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-3 gap-2">
              {[
                {
                  label: "Direncanakan",
                  value: routeSummary.planned,
                  className: "bg-slate-50 text-slate-800 ring-slate-200/80",
                },
                {
                  label: "Berjalan",
                  value: routeSummary.inProgress,
                  className: "bg-brand-50 text-brand-700 ring-brand-600/10",
                },
                {
                  label: "Selesai",
                  value: routeSummary.completed,
                  className: "bg-emerald-50 text-emerald-700 ring-emerald-600/10",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={cn("rounded-xl px-3 py-2.5 ring-1", stat.className)}
                >
                  <dt className="text-[10px] font-semibold tracking-wide uppercase opacity-70">
                    {stat.label}
                  </dt>
                  <dd className="mt-0.5 text-xl font-extrabold">{stat.value}</dd>
                </div>
              ))}
            </dl>

            {recentRoutes.length > 0 ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {recentRoutes.map((route) => {
                  const percent =
                    route.totalStops > 0
                      ? Math.round((route.completedStops / route.totalStops) * 100)
                      : 0;
                  return (
                    <li key={route.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {formatDateOnly(route.routeDate, {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                        <RouteStatusBadge status={route.status} />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        {route.salesName} · {route.completedStops}/
                        {route.totalStops} stop ·{" "}
                        {formatNumber(route.optimizedDistanceKm, 1)} km (hemat{" "}
                        {formatNumber(route.savingsPercent, 1)}%)
                      </p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-slate-500">
                Belum ada rute kunjungan.{" "}
                {hasPredictions && !routeToday
                  ? "Klik “Buat Rute Hari Ini” di atas untuk mengoptimalkan rute Nearest Neighbor."
                  : "Rute yang dibuat Admin akan tampil di sini dan di halaman Sales."}
              </p>
            )}

            {routeSummary.totalStops > 0 ? (
              <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
                Total {routeSummary.completedStops}/{routeSummary.totalStops} stop
                selesai · {formatNumber(routeSummary.totalOptimizedKm, 1)} km
                optimal · {formatNumber(routeSummary.totalOrderUnits)} unit order
                tercatat.
              </p>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
