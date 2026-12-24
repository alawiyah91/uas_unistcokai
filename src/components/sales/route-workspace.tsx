"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  LoaderCircle,
  MapPin,
  Navigation,
  Pencil,
  Route as RouteIcon,
  Save,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TriangleAlert,
  Warehouse,
  X,
} from "lucide-react";

import { RouteMap } from "@/components/sales/route-map";
import {
  PriorityBadge,
  RouteStatusBadge,
  StopStatusBadge,
} from "@/components/ui/status-badge";
import {
  STOP_STATUSES,
  STOP_STATUS_LABELS,
  type PriorityLevel,
  type StopStatus,
} from "@/lib/constants";
import { buildGoogleMapsUrl } from "@/lib/maps";
import type { VisitRouteItem, VisitRouteStopItem } from "@/lib/routing/types";
import {
  cn,
  formatDateOnly,
  formatDateTimeWita,
  formatDuration,
  formatNumber,
  formatRupiah,
} from "@/lib/utils";

/** Opsi produk untuk form kunjungan: stok & rekomendasi dari snapshot prediksi. */
export type StopProductOption = {
  productId: number;
  skuCode: string;
  productName: string;
  category: string;
  unitPrice: number;
  currentStock: number;
  predictedDemand: number | null;
  recommendedRestock: number | null;
  priorityLevel: PriorityLevel | null;
  /** Saran jumlah order default (dibulatkan ke atas untuk prioritas tinggi/sedang). */
  defaultOrder: number;
};

/** Ringkasan forecast otomatis yang dikembalikan PATCH kunjungan (meta.autoForecast). */
type AutoForecastInfo = {
  runId: number;
  generatedAt: string;
  mae: number | null;
  rmse?: number | null;
  mape?: number | null;
  holdoutWeekNumber: number | null;
  totalPredictions: number;
  priorityCounts: { tinggi: number; sedang: number; rendah: number };
  totalRecommendedRestock: number;
  outOfStockCount: number;
  criticalStoreCount?: number;
  stockChangesCount: number;
};

type RouteWorkspaceProps = {
  route: VisitRouteItem;
  /** Peta produk per storeId untuk form kunjungan. */
  stopProducts: Record<number, StopProductOption[]>;
};

/**
 * Area kerja Sales (F-05 & F-06): banner ringkasan rute, peta Leaflet,
 * daftar perhentian, dan form pencatatan stok aktual + order restock + tanda selesai.
 */
export function RouteWorkspace({ route, stopProducts }: RouteWorkspaceProps) {
  const router = useRouter();
  // State lokal diinisialisasi dari props server; komponen di-remount lewat
  // `key={route.id}` saat berpindah rute, dan hasil PATCH memperbarui state ini.
  const [currentRoute, setCurrentRoute] = useState(route);
  const [activeStopId, setActiveStopId] = useState<number | null>(null);
  // Pemberitahuan forecast otomatis setelah stok aktual berubah.
  const [autoForecast, setAutoForecast] = useState<AutoForecastInfo | null>(null);

  const activeStop = useMemo(
    () => currentRoute.stops.find((stop) => stop.id === activeStopId) ?? null,
    [currentRoute, activeStopId],
  );

  const isCompleted = currentRoute.status === "completed";
  const progressPercent =
    currentRoute.totalStops > 0
      ? Math.round((currentRoute.completedStops / currentRoute.totalStops) * 100)
      : 0;
  const totalOrderUnits = currentRoute.stops.reduce(
    (total, stop) =>
      total + stop.items.reduce((sum, item) => sum + item.orderQuantity, 0),
    0,
  );

  function handleSaved(
    updatedRoute: VisitRouteItem,
    forecast: AutoForecastInfo | null,
  ) {
    setCurrentRoute(updatedRoute);
    setAutoForecast(forecast);
    setActiveStopId(null);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* Banner ringkasan rute */}
      <section className="animate-rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-6 text-white shadow-xl shadow-brand-950/15 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-accent-400/20 blur-3xl" />
          <div className="absolute -bottom-32 left-1/4 size-80 rounded-full bg-brand-300/30 blur-3xl" />
        </div>

        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 xl:max-w-md">
            <div className="flex flex-wrap items-center gap-2">
              <RouteStatusBadge status={currentRoute.status} />
              <span className="font-mono text-[11px] text-brand-50/80">
                Rute #{currentRoute.id} · {currentRoute.salesName}
              </span>
            </div>
            <h2 className="mt-3 text-2xl leading-tight font-extrabold tracking-tight sm:text-[1.9rem]">
              {formatDateOnly(currentRoute.routeDate)}
            </h2>

            <div className="mt-5">
              <div className="flex items-center justify-between text-xs font-semibold text-brand-50/90">
                <span>Kemajuan kunjungan</span>
                <span>
                  {currentRoute.completedStops}/{currentRoute.totalStops} stop ·{" "}
                  {progressPercent}%
                </span>
              </div>
              <div
                className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/15 ring-1 ring-white/10"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={currentRoute.totalStops}
                aria-valuenow={currentRoute.completedStops}
                aria-label="Kemajuan kunjungan"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent-300 to-accent-400 shadow-[0_0_12px_rgba(255,212,59,0.55)] transition-all duration-700"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:min-w-[580px]">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur">
              <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-brand-50/80 uppercase">
                <RouteIcon className="size-4 text-accent-300" aria-hidden="true" />
                Jarak optimal
              </dt>
              <dd className="text-figure mt-2 text-[1.7rem] leading-none font-bold">
                {formatNumber(currentRoute.optimizedDistanceKm, 2)}
                <span className="ml-1 text-xs font-semibold text-brand-50/70">km</span>
              </dd>
              <p className="mt-2 text-[11px] leading-relaxed text-brand-50/70">
                Rute statis {formatNumber(currentRoute.initialDistanceKm, 2)} km
                (urutan alfabetis nama toko)
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-300/25 bg-emerald-400/15 p-4 backdrop-blur">
              <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-emerald-50 uppercase">
                <TrendingDown className="size-4 text-emerald-200" aria-hidden="true" />
                Penghematan
              </dt>
              <dd className="text-figure mt-2 text-[1.7rem] leading-none font-bold">
                {formatNumber(currentRoute.savingsPercent, 2)}
                <span className="ml-1 text-xs font-semibold text-emerald-50/80">%</span>
              </dd>
              <p className="mt-2 text-[11px] leading-relaxed text-emerald-50/80">
                Hemat {formatNumber(currentRoute.savingsKm, 2)} km · Weighted
                Nearest Neighbor + Haversine
              </p>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur">
              <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-brand-50/80 uppercase">
                <Clock className="size-4 text-accent-300" aria-hidden="true" />
                Estimasi durasi
              </dt>
              <dd className="text-figure mt-2 text-[1.7rem] leading-none font-bold">
                {formatDuration(currentRoute.estimatedDurationMinutes)}
              </dd>
              <p className="mt-2 text-[11px] leading-relaxed text-brand-50/70">
                Termasuk layanan 15 menit per toko
              </p>
            </div>
          </dl>
        </div>

        {isCompleted ? (
          <div className="relative mt-5 flex items-start gap-2.5 rounded-2xl border border-emerald-300/30 bg-emerald-400/15 px-4 py-3 text-sm text-emerald-50 backdrop-blur">
            <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-emerald-200" aria-hidden="true" />
            <p>
              <span className="font-semibold">Rute selesai.</span> Semua kunjungan
              telah dicatat. Data stok aktual dan order restock sudah tersimpan
              untuk laporan Admin.
            </p>
          </div>
        ) : null}
      </section>

      {autoForecast ? (
        <div
          role="status"
          className="animate-rise flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-brand-50/70 px-4 py-3.5 text-sm text-emerald-900 shadow-sm sm:items-center"
        >
          <p className="flex items-start gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500 text-white shadow-sm shadow-emerald-500/30">
              <Sparkles className="size-4" aria-hidden="true" />
            </span>
            <span className="leading-relaxed">
              <span className="font-bold">
                Forecast otomatis diperbarui (run #{autoForecast.runId}).
              </span>{" "}
              {autoForecast.stockChangesCount} stok/penjualan berubah →{" "}
              {autoForecast.totalPredictions} kombinasi toko × produk dilatih ulang
              dengan Random Forest Regressor, termasuk toko yang belum dikunjungi:
              risiko {autoForecast.priorityCounts.tinggi} Kritis /{" "}
              {autoForecast.priorityCounts.sedang} Sedang /{" "}
              {autoForecast.priorityCounts.rendah} Aman · MAE{" "}
              {autoForecast.mae !== null ? formatNumber(autoForecast.mae, 2) : "—"} ·
              MAPE {autoForecast.mape != null ? `${formatNumber(autoForecast.mape, 2)}%` : "—"}{" "}
              · total rekomendasi{" "}
              {formatNumber(autoForecast.totalRecommendedRestock, 1)} unit.
              Dashboard Admin langsung mengikuti data terbaru ini.
            </span>
          </p>
          <button
            type="button"
            onClick={() => setAutoForecast(null)}
            aria-label="Tutup pemberitahuan forecast otomatis"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-emerald-700 transition hover:bg-emerald-100"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.12fr_1fr]">
        {/* Peta */}
        <section className="min-w-0 self-start overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25">
                <MapPin className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Peta Rute Optimal</h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Depot → {currentRoute.totalStops} toko → depot · Leaflet +
                  OpenStreetMap
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1">
                <span className="size-2.5 rounded-sm bg-slate-900" aria-hidden="true" />
                Depot
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1">
                <span className="size-2.5 rounded-full bg-brand-600" aria-hidden="true" />
                Belum
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1">
                <span className="size-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Selesai
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1">
                <span className="size-2.5 rounded-full bg-amber-400" aria-hidden="true" />
                Tertunda
              </span>
            </div>
          </div>
          <RouteMap route={currentRoute} />
        </section>

        {/* Daftar perhentian */}
        <section className="min-w-0 self-start overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-400 text-white shadow-md shadow-emerald-500/25">
                <ShoppingBag className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Urutan Kunjungan</h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Ikuti nomor dari depot hingga kembali ke depot.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold text-brand-700 ring-1 ring-brand-600/10">
              Order {formatNumber(totalOrderUnits)} unit
            </span>
          </div>

          {/* Daftar perhentian: di HP/tablet mengalir bersama halaman (tanpa
              kotak gulir ganda); di layar lebar dibatasi tinggi agar peta tetap terlihat. */}
          <ol className="scrollbar-slim max-h-none space-y-3 p-4 sm:p-5 xl:max-h-[680px] xl:overflow-y-auto">
            {/* Depot: mulai */}
            <li className="relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-4 py-3.5 text-white shadow-md shadow-slate-950/15">
              <div
                aria-hidden="true"
                className="bg-grid-white pointer-events-none absolute inset-0 opacity-60"
              />
              <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <Warehouse className="size-4.5 text-accent-400" aria-hidden="true" />
              </span>
              <div className="relative min-w-0">
                <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Mulai · 0 km
                </p>
                <p className="text-sm leading-snug font-semibold break-words">
                  {currentRoute.depot.name}
                </p>
              </div>
            </li>

            {currentRoute.stops.map((stop) => {
              const orderUnits = stop.items.reduce(
                (total, item) => total + item.orderQuantity,
                0,
              );
              const previousLabel =
                stop.visitOrder === 1 ? "depot" : `stop ${stop.visitOrder - 1}`;
              // Navigasi Google Maps: pakai koordinat toko bila ada, fallback ke alamat.
              const mapsUrl = buildGoogleMapsUrl({
                latitude: stop.latitude,
                longitude: stop.longitude,
                address: stop.address,
              });

              return (
                <li
                  key={stop.id}
                  className={cn(
                    "group relative rounded-2xl border p-4 transition-all duration-200",
                    stop.status === "done"
                      ? "border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-white"
                      : stop.status === "postponed"
                        ? "border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-white"
                        : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lg hover:shadow-brand-950/5",
                  )}
                >
                  {/* Konektor garis antar perhentian (efek timeline) */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-12 -bottom-4 left-[31px] w-px",
                      stop.isVisited
                        ? "bg-gradient-to-b from-emerald-300 to-emerald-100"
                        : "bg-gradient-to-b from-brand-200 to-brand-100",
                    )}
                  />

                  <div className="relative flex items-start gap-3">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-white ring-4 ring-white transition-transform duration-200 group-hover:scale-105",
                        stop.isVisited
                          ? "bg-gradient-to-br from-emerald-500 to-emerald-400 shadow-md shadow-emerald-500/30"
                          : "bg-gradient-to-br from-brand-600 to-brand-500 shadow-md shadow-brand-600/30",
                      )}
                      aria-label={`Urutan ke-${stop.visitOrder}`}
                    >
                      {stop.isVisited ? (
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                      ) : (
                        stop.visitOrder
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-sm font-bold text-slate-900">
                          {stop.storeName}
                        </p>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                          {stop.storeCode}
                        </span>
                      </div>
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Buka lokasi toko di Google Maps (tab baru)"
                        className="mt-1 block rounded text-xs leading-relaxed text-slate-500 underline-offset-2 transition-colors hover:text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                      >
                        {stop.address}
                        <span className="sr-only"> (buka di Google Maps, tab baru)</span>
                      </a>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          <MapPin className="size-3" aria-hidden="true" />
                          {formatNumber(stop.distanceFromPrevKm, 2)} km dari{" "}
                          {previousLabel}
                        </span>
                        {stop.storePriority ? (
                          <PriorityBadge level={stop.storePriority} short />
                        ) : null}
                        <StopStatusBadge status={stop.status} />
                        {stop.urgencyScore !== null ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-600/10">
                            Skor urgensi {formatNumber(stop.urgencyScore, 0)}
                          </span>
                        ) : null}
                      </div>

                      {stop.items.length > 0 ? (
                        <div className="mt-3 rounded-xl bg-white/90 p-3 ring-1 ring-slate-200/80">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                            <ShoppingBag className="size-3.5" aria-hidden="true" />
                            Order restock: {formatNumber(orderUnits)} unit
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {stop.items.map((item) => (
                              <li
                                key={item.id}
                                className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5 text-[11px]"
                              >
                                <span className="min-w-0 leading-snug break-words text-slate-600">
                                  {item.productName}
                                </span>
                                <span className="shrink-0 font-mono text-slate-500">
                                  stok {item.actualStock} · jual {item.soldQuantity} · order{" "}
                                  <span className="font-bold text-brand-700">
                                    {item.orderQuantity}
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {stop.notes ? (
                        <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-900 ring-1 ring-amber-500/10">
                          <span className="font-semibold">Catatan:</span> {stop.notes}
                        </p>
                      ) : null}

                      {stop.logs.length > 0 ? (
                        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                          <History className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                          <span>
                            {stop.logs.length} pembaruan tercatat · terakhir{" "}
                            {formatDateTimeWita(stop.logs[0].createdAt)}
                            {stop.logs[0].userName ? ` oleh ${stop.logs[0].userName}` : ""}
                            {" "}— riwayat lengkap tersimpan.
                          </span>
                        </p>
                      ) : null}

                      {/* Aksi: tombol utama (biru) + tombol sekunder Google Maps (outlined netral).
                          Sejajar horizontal di layar >= sm, bertumpuk di bawahnya pada mobile. */}
                      <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        {!isCompleted ? (
                          <button
                            type="button"
                            onClick={() => setActiveStopId(stop.id)}
                            className={cn(
                              "inline-flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:w-auto",
                              stop.isVisited
                                ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                                : "bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-brand-600 hover:shadow-lg hover:shadow-brand-600/30 active:translate-y-px",
                            )}
                          >
                            {stop.isVisited ? (
                              <Pencil className="size-3.5" aria-hidden="true" />
                            ) : (
                              <ClipboardCheck className="size-3.5" aria-hidden="true" />
                            )}
                            {stop.isVisited
                              ? "Ubah Data Kunjungan"
                              : "Perbarui Stok & Order"}
                          </button>
                        ) : null}

                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Buka rute ke lokasi ini di Google Maps (tab baru)"
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-white hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:w-auto"
                        >
                          <Navigation className="size-3.5" aria-hidden="true" />
                          Buka di Maps
                          <span className="sr-only"> (tab baru)</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}

            {/* Depot: kembali */}
            <li className="relative flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-900 text-white">
                <Warehouse className="size-4.5 text-accent-400" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Kembali · {formatNumber(currentRoute.returnToDepotKm, 2)} km dari
                  stop terakhir
                </p>
                <p className="text-sm leading-snug font-semibold break-words text-slate-700">
                  {currentRoute.depot.name}
                </p>
              </div>
            </li>
          </ol>
        </section>
      </div>

      {activeStop ? (
        <VisitModal
          key={activeStop.id}
          routeId={currentRoute.id}
          stop={activeStop}
          products={stopProducts[activeStop.storeId] ?? []}
          onClose={() => setActiveStopId(null)}
          onSaved={handleSaved}
        />
      ) : null}
    </div>
  );
}

type DraftItem = { actualStock: string; soldQuantity: string; orderQuantity: string };

type VisitModalProps = {
  routeId: number;
  stop: VisitRouteStopItem;
  products: StopProductOption[];
  onClose: () => void;
  onSaved: (route: VisitRouteItem, autoForecast: AutoForecastInfo | null) => void;
};

/** Modal pencatatan kunjungan: stok aktual, order restock, catatan, tandai selesai. */
function VisitModal({ routeId, stop, products, onClose, onSaved }: VisitModalProps) {
  const [draft, setDraft] = useState<Record<number, DraftItem>>(() => {
    const initial: Record<number, DraftItem> = {};
    for (const product of products) {
      const existing = stop.items.find((item) => item.productId === product.productId);
      initial[product.productId] = existing
        ? {
            actualStock: String(existing.actualStock),
            soldQuantity: String(existing.soldQuantity ?? 0),
            orderQuantity: String(existing.orderQuantity),
          }
        : {
            actualStock: String(product.currentStock),
            soldQuantity: "0",
            orderQuantity: String(product.defaultOrder),
          };
    }
    return initial;
  });
  const [notes, setNotes] = useState(stop.notes ?? "");
  // Status kunjungan per perhentian: Belum Dikunjungi / Selesai / Tertunda.
  const [status, setStatus] = useState<StopStatus>(stop.status);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<"save" | "complete" | null>(null);
  // Maksud tombol submit: "save" = simpan tanpa mengubah status kunjungan,
  // "complete" = simpan sekaligus tandai perhentian selesai (isVisited=true).
  const intentRef = useRef<"save" | "complete">("save");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && submitting === null) onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  function updateDraft(productId: number, field: keyof DraftItem, value: string) {
    setDraft((previous) => ({
      ...previous,
      [productId]: {
        actualStock: previous[productId]?.actualStock ?? "",
        soldQuantity: previous[productId]?.soldQuantity ?? "0",
        orderQuantity: previous[productId]?.orderQuantity ?? "",
        [field]: value,
      },
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const items: {
      productId: number;
      actualStock: number;
      soldQuantity: number;
      orderQuantity: number;
    }[] = [];
    for (const product of products) {
      const entry = draft[product.productId];
      const actualText = entry?.actualStock.trim() ?? "";
      const soldText = entry?.soldQuantity.trim() ?? "";
      const orderText = entry?.orderQuantity.trim() ?? "";
      const actual = Number(actualText);
      const sold = Number(soldText === "" ? "0" : soldText);
      const order = Number(orderText);

      if (
        actualText === "" ||
        orderText === "" ||
        !Number.isInteger(actual) ||
        actual < 0 ||
        !Number.isInteger(sold) ||
        sold < 0 ||
        !Number.isInteger(order) ||
        order < 0
      ) {
        setError(
          `Stok aktual, jumlah terjual, dan order restock untuk ${product.productName} harus berupa bilangan bulat 0 atau lebih.`,
        );
        return;
      }
      items.push({
        productId: product.productId,
        actualStock: actual,
        soldQuantity: sold,
        orderQuantity: order,
      });
    }

    if (notes.trim().length > 500) {
      setError("Catatan kunjungan maksimal 500 karakter.");
      return;
    }

    // Tombol "Simpan & Tandai Selesai" memaksa status done; tombol simpan memakai status pilihan.
    const markVisited = intentRef.current === "complete";
    const nextStatus: StopStatus = markVisited ? STOP_STATUSES.DONE : status;
    setSubmitting(markVisited ? "complete" : "save");

    try {
      const body: Record<string, unknown> = {
        items,
        notes: notes.trim() === "" ? null : notes.trim(),
        status: nextStatus,
      };

      const response = await fetch(`/api/routes/${routeId}/stops/${stop.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setError(payload?.error?.message ?? "Gagal menyimpan kunjungan. Coba lagi.");
        return;
      }

      onSaved(
        payload.data as VisitRouteItem,
        (payload?.meta?.autoForecast as AutoForecastInfo | null | undefined) ?? null,
      );
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(null);
    }
  }

  const busy = submitting !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="visit-modal-title"
        className="animate-rise relative flex max-h-[93dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl shadow-slate-950/30 ring-1 ring-white/40 sm:max-w-2xl sm:rounded-3xl"
      >
        <header className="relative flex shrink-0 items-start justify-between gap-4 overflow-hidden border-b border-slate-100 bg-gradient-to-r from-brand-50 via-white to-white px-5 py-4 sm:px-6 sm:py-5">
          <div aria-hidden="true" className="pointer-events-none absolute -top-10 -right-8 size-32 rounded-full bg-brand-100/70 blur-2xl" />
          <div className="relative flex items-start gap-3">
            <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-md shadow-brand-600/25">
              <ClipboardCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-slate-400">
                {stop.storeCode} · urutan ke-{stop.visitOrder}
              </p>
              <h2
                id="visit-modal-title"
                className="mt-0.5 text-lg leading-snug font-extrabold tracking-tight break-words text-slate-950"
              >
                {stop.storeName}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{stop.address}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup form kunjungan"
            className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="scrollbar-slim min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              {stop.storePriority ? (
                <PriorityBadge level={stop.storePriority} short />
              ) : null}
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium">
                Stok awal formulir = stok terakhir tercatat · Human-in-the-Loop: sesuaikan order dengan kondisi lapangan
              </span>
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="space-y-3">
              {products.map((product) => (
                <div
                  key={product.productId}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 transition-colors focus-within:border-brand-300 focus-within:bg-white hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {product.productName}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                        {product.skuCode} · {formatRupiah(product.unitPrice)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {product.priorityLevel ? (
                        <PriorityBadge level={product.priorityLevel} short />
                      ) : null}
                      {product.recommendedRestock !== null ? (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-slate-200">
                          Saran +{formatNumber(Math.ceil(product.recommendedRestock))}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={`actual-${product.productId}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Sisa stok fisik (unit)
                      </label>
                      <input
                        id={`actual-${product.productId}`}
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        value={draft[product.productId]?.actualStock ?? ""}
                        onChange={(event) =>
                          updateDraft(product.productId, "actualStock", event.target.value)
                        }
                        disabled={busy}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-sm transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`sold-${product.productId}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Terjual sejak kunjungan lalu (unit)
                      </label>
                      <input
                        id={`sold-${product.productId}`}
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        value={draft[product.productId]?.soldQuantity ?? "0"}
                        onChange={(event) =>
                          updateDraft(product.productId, "soldQuantity", event.target.value)
                        }
                        disabled={busy}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-sm transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`order-${product.productId}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Order restock (unit)
                      </label>
                      <input
                        id={`order-${product.productId}`}
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        value={draft[product.productId]?.orderQuantity ?? ""}
                        onChange={(event) =>
                          updateDraft(product.productId, "orderQuantity", event.target.value)
                        }
                        disabled={busy}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-brand-700 shadow-sm transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {product.predictedDemand !== null ? (
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                      Prediksi permintaan 7 hari (Random Forest){" "}
                      {formatNumber(product.predictedDemand, 1)} unit · stok saat ini{" "}
                      {formatNumber(product.currentStock)} unit
                      {product.priorityLevel === "rendah"
                        ? " · stok masih mencukupi (Aman)"
                        : ""}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="visit-status" className="text-xs font-semibold text-slate-700">
                Status kunjungan
              </label>
              <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Status kunjungan">
                {(Object.keys(STOP_STATUS_LABELS) as StopStatus[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setStatus(option)}
                    aria-pressed={status === option}
                    disabled={busy}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-60",
                      status === option
                        ? option === "done"
                          ? "border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20"
                          : option === "postponed"
                            ? "border-amber-500 bg-amber-50 text-amber-800 ring-2 ring-amber-500/20"
                            : "border-brand-500 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {STOP_STATUS_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="visit-notes"
                className="text-xs font-semibold text-slate-700"
              >
                Catatan kunjungan (opsional)
              </label>
              <textarea
                id="visit-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                disabled={busy}
                placeholder="Mis. pemilik minta dikirim pagi, titip ke penjaga warung, dsb."
                className="mt-1.5 w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none disabled:opacity-60"
              />
              <p className="mt-1 text-right text-[10px] text-slate-400">
                {notes.length}/500
              </p>
            </div>
          </div>

          <footer className="flex shrink-0 flex-col gap-2 border-t border-slate-100 bg-white/90 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:pb-4">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-200/70 disabled:opacity-50"
            >
              Batal
            </button>

            <button
              type="submit"
              onClick={() => {
                intentRef.current = "save";
              }}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting === "save" ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              {submitting === "save"
                ? "Menyimpan..."
                : `Simpan (${STOP_STATUS_LABELS[status]})`}
            </button>

            <button
              type="submit"
              onClick={() => {
                intentRef.current = "complete";
              }}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:from-brand-700 hover:to-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting === "complete" ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              )}
              {submitting === "complete"
                ? "Menyimpan..."
                : stop.isVisited
                  ? "Simpan Perubahan"
                  : "Simpan & Tandai Selesai"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
