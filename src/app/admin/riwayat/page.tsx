import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  Archive,
  CheckCircle2,
  Circle,
  Database,
  Download,
  History,
  Route as RouteIcon,
  Save,
  ShoppingBag,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import { AutoRefresh } from "@/components/admin/auto-refresh";
import { RouteStatusBadge } from "@/components/ui/status-badge";
import { ROUTE_STATUSES } from "@/lib/constants";
import { listPredictionRuns } from "@/lib/forecasting/service";
import {
  getActivityHistory,
  getRouteHistory,
  getVisitStopHistory,
} from "@/lib/reporting/history";
import {
  cn,
  formatDateOnly,
  formatDateTimeWita,
  formatNumber,
} from "@/lib/utils";

// Halaman riwayat membaca data live per request; boleh blocking.
export const instant = false;

export const metadata: Metadata = { title: "Riwayat & Aktivitas" };

type TabKey = "aktivitas" | "prediksi" | "rute" | "kunjungan";

const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: "aktivitas", label: "Aktivitas", icon: History },
  { key: "prediksi", label: "Riwayat Prediksi", icon: Sparkles },
  { key: "rute", label: "Riwayat Rute", icon: RouteIcon },
  { key: "kunjungan", label: "Riwayat Kunjungan", icon: Save },
];

const ACTION_META: Record<
  string,
  { label: string; icon: LucideIcon; className: string }
> = {
  "prediction.generate": {
    label: "Prediksi",
    icon: Sparkles,
    className: "bg-brand-50 text-brand-600 ring-brand-600/10",
  },
  "route.generate": {
    label: "Rute",
    icon: RouteIcon,
    className: "bg-emerald-50 text-emerald-600 ring-emerald-600/10",
  },
  "route.archive": {
    label: "Arsip rute",
    icon: Archive,
    className: "bg-amber-50 text-amber-700 ring-amber-500/15",
  },
  "visit.update": {
    label: "Kunjungan",
    icon: Save,
    className: "bg-violet-50 text-violet-600 ring-violet-600/10",
  },
  "master.create": {
    label: "Data master",
    icon: Database,
    className: "bg-sky-50 text-sky-600 ring-sky-600/10",
  },
  "master.update": {
    label: "Data master",
    icon: Database,
    className: "bg-sky-50 text-sky-600 ring-sky-600/10",
  },
  "master.delete": {
    label: "Data master",
    icon: Database,
    className: "bg-slate-100 text-slate-600 ring-slate-500/10",
  },
};

function actionMeta(action: string) {
  return (
    ACTION_META[action] ?? {
      label: action,
      icon: History,
      className: "bg-slate-100 text-slate-600 ring-slate-500/10",
    }
  );
}

type RiwayatPageProps = {
  searchParams: Promise<{ tab?: string | string[] }>;
};

/** Halaman Riwayat & Aktivitas Admin: semua pembaruan tersimpan permanen. */
export default async function RiwayatPage({ searchParams }: RiwayatPageProps) {
  await connection();

  const params = await searchParams;
  const rawTab = typeof params.tab === "string" ? params.tab : "";
  const tab: TabKey = (["aktivitas", "prediksi", "rute", "kunjungan"] as const).includes(
    rawTab as TabKey,
  )
    ? (rawTab as TabKey)
    : "aktivitas";

  const [activities, runs, routes, visits] = await Promise.all([
    getActivityHistory(100),
    listPredictionRuns(30),
    getRouteHistory(),
    getVisitStopHistory(60),
  ]);

  const counts: Record<TabKey, number> = {
    aktivitas: activities.length,
    prediksi: runs.length,
    rute: routes.length,
    kunjungan: visits.length,
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 2xl:max-w-[88rem]">
      {/* Banner judul */}
      <section className="animate-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-6 text-white shadow-xl shadow-brand-950/15 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-accent-400/20 blur-3xl" />
          <div className="absolute -bottom-32 left-1/4 size-80 rounded-full bg-brand-300/30 blur-3xl" />
        </div>

        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0 max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-brand-50 uppercase backdrop-blur">
              <span className="size-1.5 rounded-full bg-accent-400" aria-hidden="true" />
              Riwayat &amp; Aktivitas
            </span>
            <h1 className="mt-4 text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl xl:text-[2.35rem]">
              Setiap pembaruan tersimpan, riwayatnya tidak hilang
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-brand-50/90">
              Prediksi restock, rute kunjungan, dan pencatatan kunjungan Sales
              disimpan sebagai riwayat baru — data lama diarsipkan, bukan
              dihapus. Seluruh perubahan juga tercatat di jejak audit.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            <AutoRefresh intervalMs={20000} />
            <div className="flex flex-wrap gap-2">
            <a
              href="/api/reports/export?dataset=aktivitas"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white shadow-sm backdrop-blur transition hover:border-white/40 hover:bg-white/20"
            >
              <Download className="size-4" aria-hidden="true" />
              CSV Aktivitas
            </a>
            <a
              href="/api/reports/export?dataset=prediksi"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-brand-700 shadow-lg shadow-brand-950/20 transition hover:-translate-y-0.5 hover:bg-brand-50"
            >
              <Download className="size-4" aria-hidden="true" />
              CSV Prediksi Terbaru
            </a>
            </div>
          </div>
        </div>
      </section>

      {/* Tab */}
      <nav
        aria-label="Bagian riwayat"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm"
      >
        {TABS.map((item) => {
          const active = item.key === tab;
          return (
            <Link
              key={item.key}
              href={`/admin/riwayat?tab=${item.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition",
                active
                  ? "bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-md shadow-brand-600/25"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <item.icon className="size-4" aria-hidden="true" />
              {item.label}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-bold",
                  active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500",
                )}
              >
                {counts[item.key]}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* ============ TAB: AKTIVITAS ============ */}
      {tab === "aktivitas" ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-5 sm:px-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Jejak Audit Aktivitas
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Catatan permanen setiap pembaruan data — siapa, kapan, dan apa
                yang diubah. Menampilkan {activities.length} aktivitas terbaru.
              </p>
            </div>
          </div>

          {activities.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              Belum ada aktivitas tercatat. Jalankan prediksi atau buat rute
              untuk mulai mengisi riwayat.
            </p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {activities.map((log) => {
                const meta = actionMeta(log.action);
                return (
                  <li
                    key={log.id}
                    className="flex items-start gap-3.5 px-5 py-4 transition-colors hover:bg-brand-50/30 sm:px-6"
                  >
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl ring-1",
                        meta.className,
                      )}
                    >
                      <meta.icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-600 uppercase">
                          {meta.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTimeWita(log.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                        {log.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Oleh <span className="font-semibold text-slate-700">{log.actorName}</span>
                        {log.actorRole ? ` · ${log.actorRole}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ) : null}

      {/* ============ TAB: RIWAYAT PREDIKSI ============ */}
      {tab === "prediksi" ? (
        <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
            <h2 className="text-base font-bold text-slate-900">
              Riwayat Sesi Prediksi Restock
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Setiap kali prediksi dijalankan, tercipta sesi baru
              (<code className="font-mono">prediction_runs</code>) beserta seluruh
              baris prediksi toko × produk dan sampel evaluasi data ujinya. Sesi
              lama tetap dapat diunduh ulang sebagai CSV.
            </p>
          </div>

          {runs.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              Belum ada riwayat sesi prediksi. Jalankan prediksi dari Dashboard
              atau API.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-5 py-3 sm:px-6">Sesi</th>
                    <th scope="col" className="px-3 py-3">Waktu</th>
                    <th scope="col" className="px-3 py-3">Dipicu oleh</th>
                    <th scope="col" className="px-3 py-3 text-right">MAE / RMSE</th>
                    <th scope="col" className="px-3 py-3 text-right">MAPE</th>
                    <th scope="col" className="px-3 py-3 text-right">Kritis / Sedang / Aman</th>
                    <th scope="col" className="px-3 py-3 text-right">Rekomendasi</th>
                    <th scope="col" className="px-3 py-3 text-right">OOS</th>
                    <th scope="col" className="px-5 py-3 text-right sm:px-6">Unduh</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run, index) => (
                    <tr
                      key={run.id}
                      className="border-t border-slate-100 transition-colors hover:bg-brand-50/40"
                    >
                      <td className="px-5 py-3.5 sm:px-6">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-800">
                            #{run.id}
                          </span>
                          {index === 0 ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-600/15">
                              Terbaru
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-600">
                        {formatDateTimeWita(run.generatedAt)}
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-600">
                        {run.triggeredByName ?? "—"}
                        <span
                          className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            run.triggerSource === "auto"
                              ? "bg-violet-50 text-violet-700 ring-1 ring-violet-600/15"
                              : "text-slate-400"
                          }`}
                        >
                          {run.triggerSource === "auto"
                            ? "otomatis"
                            : run.triggerSource}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-800">
                        {run.mae !== null ? formatNumber(run.mae, 2) : "—"}
                        <span className="text-slate-400"> / </span>
                        {run.rmse !== null ? formatNumber(run.rmse, 2) : "—"}
                        <span className="block text-[10px] font-normal text-slate-400">
                          baseline MAE {run.baselineMae !== null ? formatNumber(run.baselineMae, 2) : "—"}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-800">
                        {run.mape !== null ? `${formatNumber(run.mape, 2)}%` : "—"}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs">
                        <span className="font-semibold text-rose-600">{run.priorityCounts.tinggi}</span>
                        {" / "}
                        <span className="text-amber-600">{run.priorityCounts.sedang}</span>
                        {" / "}
                        <span className="text-emerald-600">{run.priorityCounts.rendah}</span>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-slate-700">
                        {formatNumber(run.totalRecommendedRestock, 1)} unit
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-slate-700">
                        {run.outOfStockCount}
                      </td>
                      <td className="px-5 py-3.5 text-right sm:px-6">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={`/api/reports/export?dataset=prediksi&runId=${run.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                          >
                            <Download className="size-3" aria-hidden="true" />
                            CSV
                          </a>
                          <a
                            href={`/api/predictions?runId=${run.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                          >
                            JSON
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* ============ TAB: RIWAYAT RUTE ============ */}
      {tab === "rute" ? (
        <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
            <h2 className="text-base font-bold text-slate-900">
              Riwayat Rute Kunjungan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Rute aktif dan rute yang sudah diganti tetap tersimpan. Saat rute
              diregenerasi, rute lama diarsipkan dengan status{" "}
              <em>Diganti (arsip)</em> beserta seluruh stop dan hasil
              kunjungannya.
            </p>
          </div>

          {routes.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              Belum ada rute kunjungan.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-5 py-3 sm:px-6">Rute</th>
                    <th scope="col" className="px-3 py-3">Tanggal</th>
                    <th scope="col" className="px-3 py-3">Sales</th>
                    <th scope="col" className="px-3 py-3">Status</th>
                    <th scope="col" className="px-3 py-3 text-right">Stop</th>
                    <th scope="col" className="px-3 py-3 text-right">Jarak optimal</th>
                    <th scope="col" className="px-3 py-3 text-right">Penghematan</th>
                    <th scope="col" className="px-3 py-3 text-right">Order</th>
                    <th scope="col" className="px-5 py-3 text-right sm:px-6">CSV</th>
                  </tr>
                </thead>
                <tbody>
                  {routes.map((route) => {
                    const archived = route.status === ROUTE_STATUSES.REPLACED;
                    const orderUnits = route.stops.reduce(
                      (total, stop) =>
                        total +
                        stop.items.reduce((sum, item) => sum + item.orderQuantity, 0),
                      0,
                    );
                    return (
                      <tr
                        key={route.id}
                        className={cn(
                          "border-t border-slate-100 transition-colors hover:bg-brand-50/40",
                          archived && "bg-slate-50/50",
                        )}
                      >
                        <td className="px-5 py-3.5 font-mono font-bold text-slate-800 sm:px-6">
                          #{route.id}
                        </td>
                        <td className="px-3 py-3.5 text-xs text-slate-600">
                          {formatDateOnly(route.routeDate, {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-3 py-3.5 text-xs text-slate-600">
                          {route.salesName}
                        </td>
                        <td className="px-3 py-3.5">
                          <RouteStatusBadge status={route.status} />
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700">
                          {route.completedStops}/{route.totalStops}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-slate-700">
                          {formatNumber(route.optimizedDistanceKm, 2)} km
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-xs text-emerald-700">
                          {formatNumber(route.savingsPercent, 2)}%
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-slate-700">
                          {formatNumber(orderUnits)} unit
                        </td>
                        <td className="px-5 py-3.5 text-right sm:px-6">
                          <a
                            href={`/api/reports/export?dataset=rute&routeDate=${route.routeDate}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                          >
                            <Download className="size-3" aria-hidden="true" />
                            CSV
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* ============ TAB: RIWAYAT KUNJUNGAN ============ */}
      {tab === "kunjungan" ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
            <h2 className="text-base font-bold text-slate-900">
              Riwayat Pembaruan Kunjungan Sales
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Setiap penyimpanan stok aktual, order restock, catatan, atau
              penandaan selesai direkam sebagai entri baru di{" "}
              <code className="font-mono">visit_stop_logs</code> — termasuk nilai
              stok sebelumnya. Menampilkan {visits.length} pembaruan terbaru.
            </p>
          </div>

          {visits.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              Belum ada pembaruan kunjungan. Sales dapat memperbarui stok &
              order dari halaman Rute Kunjungan.
            </p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {visits.map((visit) => {
                const orderUnits = visit.items.reduce(
                  (total, item) => total + item.orderQuantity,
                  0,
                );
                const orderedItems = visit.items.filter((item) => item.orderQuantity > 0);
                return (
                  <li key={visit.id} className="px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {visit.storeName}{" "}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            {visit.storeCode}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Rute #{visit.routeId}
                          {visit.visitOrder ? ` · urutan ke-${visit.visitOrder}` : ""} ·{" "}
                          {formatDateTimeWita(visit.createdAt)} · oleh{" "}
                          <span className="font-semibold text-slate-700">
                            {visit.userName ?? "Sistem"}
                          </span>
                        </p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1",
                          visit.isVisited
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
                            : "bg-slate-100 text-slate-600 ring-slate-500/10",
                        )}
                      >
                        {visit.isVisited ? (
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                        ) : (
                          <Circle className="size-3" aria-hidden="true" />
                        )}
                        {visit.isVisited ? "Ditandai selesai" : "Belum selesai"}
                      </span>
                    </div>

                    <div className="mt-2.5 grid gap-2 text-[11px] text-slate-600 sm:grid-cols-2">
                      <p className="flex items-start gap-1.5">
                        <ShoppingBag className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>
                          <span className="font-semibold text-slate-700">
                            Order restock {formatNumber(orderUnits)} unit:
                          </span>{" "}
                          {orderedItems.length > 0
                            ? orderedItems
                                .map((item) => `${item.productName} ×${item.orderQuantity}`)
                                .join(", ")
                            : "tidak ada order"}
                        </span>
                      </p>
                      <p className="text-slate-500">
                        {visit.stockChanges.length > 0
                          ? `Stok aktual: ${visit.stockChanges
                              .map(
                                (change) =>
                                  `${change.skuCode} ${change.stockBefore ?? "—"} → ${change.stockAfter}`,
                              )
                              .join(" · ")}`
                          : "Tanpa perubahan item produk"}
                      </p>
                    </div>

                    {visit.notes ? (
                      <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-900 ring-1 ring-amber-500/10">
                        <span className="font-semibold">Catatan:</span> {visit.notes}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ) : null}
    </div>
  );
}
