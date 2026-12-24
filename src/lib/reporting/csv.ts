import type { PredictionSnapshot } from "../forecasting/types";
import type { VisitRouteItem } from "../routing/types";
import {
  ROUTE_STATUS_LABELS,
  PRIORITY_LABELS,
  STOP_STATUS_LABELS,
  type RouteStatus,
  type PriorityLevel,
  type StopStatus,
} from "../constants";
import type { ActivityLogItem } from "./history";

/**
 * Pembentuk CSV (RFC 4180) untuk Fitur F-07 — Ekspor Laporan.
 * Output memakai UTF-8 BOM agar karakter Indonesia tampil benar di Excel.
 */

/** Escape satu nilai sel CSV + cegah formula injection di spreadsheet. */
export function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return "";

  let text = String(value);

  // Nilai yang diawali karakter formula (mis. "-", "=", "@") diberi apostrof.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Menggabungkan header + baris menjadi teks CSV (dipisah koma, akhir baris CRLF). */
export function toCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const lines = [headers, ...rows].map((row) =>
    row.map((value) => escapeCsvValue(value)).join(","),
  );
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** Format tanggal-jam ISO ke "DD/MM/YYYY HH.mm WITA" untuk kolom laporan. */
export function formatDateTimeWita(isoDate: string | Date | null): string {
  if (!isoDate) return "";
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  if (Number.isNaN(date.getTime())) return "";

  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Makassar",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

  return `${formatted} WITA`;
}

export const PREDICTION_CSV_HEADERS = [
  "Kode Toko",
  "Nama Toko",
  "SKU",
  "Nama Produk",
  "Merek",
  "Kategori",
  "Harga Satuan (Rp)",
  "Safety Stock",
  "Stok Saat Ini",
  "Prediksi Permintaan 7 Hari",
  "Tanggal Prediksi",
  "Rekomendasi Restock",
  "Risiko OOS",
  "Days of Supply",
  "Rasio Stok/Prediksi",
  "Aktual (Data Uji)",
  "Galat Absolut (MAE)",
  "Estimasi Nilai Restock (Rp)",
  "Dibuat Pada",
] as const;

/** CSV laporan prediksi restock (semua baris snapshot terbaru). */
export function buildPredictionCsv(snapshot: PredictionSnapshot): string {
  const rows = snapshot.predictions.map((item) => [
    item.storeCode,
    item.storeName,
    item.skuCode,
    item.productName,
    item.brand ?? "",
    item.category,
    item.unitPrice,
    item.safetyStock,
    item.currentStock,
    item.predictedDemand,
    item.predictedDate ?? "",
    item.recommendedRestock,
    PRIORITY_LABELS[item.priorityLevel] ?? item.priorityLevel,
    item.daysOfSupply ?? "",
    item.stockToPredictedRatio ?? "",
    item.actualDemand ?? "",
    item.maeError ?? "",
    Math.round(item.recommendedRestock * item.unitPrice),
    formatDateTimeWita(item.generatedAt),
  ]);

  return toCsv(PREDICTION_CSV_HEADERS, rows);
}

export const EVALUATION_CSV_HEADERS = [
  "Kode Toko",
  "Nama Toko",
  "SKU",
  "Nama Produk",
  "Kategori",
  "Tanggal Target",
  "Aktual (unit)",
  "Prediksi Random Forest (unit)",
  "Galat Absolut (unit)",
  "Galat Relatif (%)",
  "Kategori Prediksi",
] as const;

/** CSV sampel data uji 20% (prediksi Random Forest vs aktual) untuk laporan evaluasi model. */
export function buildEvaluationCsv(snapshot: PredictionSnapshot): string {
  const rows = snapshot.evalSamples.map((sample) => [
    sample.storeCode,
    sample.storeName,
    sample.skuCode,
    sample.productName,
    sample.category,
    sample.targetDate,
    sample.actualDemand,
    sample.predictedDemand,
    sample.absError,
    sample.percentageError ?? "",
    sample.verdict === "tepat" ? "Tepat (<=15%)" : "Meleset (>15%)",
  ]);

  return toCsv(EVALUATION_CSV_HEADERS, rows);
}

export const ROUTE_CSV_HEADERS = [
  "ID Rute",
  "Tanggal Rute",
  "Sales",
  "Email Sales",
  "Status Rute",
  "Urutan",
  "Kode Toko",
  "Nama Toko",
  "Alamat Toko",
  "Jarak dari Sebelumnya (km)",
  "Prioritas Toko",
  "Skor Urgensi",
  "Status Kunjungan",
  "Kunjungan Selesai",
  "Catatan",
  "Total Stok Aktual (unit)",
  "Total Penjualan (unit)",
  "Total Order Restock (unit)",
  "Rincian Stok, Penjualan & Order",
  "Jarak Rute Awal (km)",
  "Jarak Rute Optimal (km)",
  "Penghematan (km)",
  "Penghematan (%)",
  "Estimasi Durasi (menit)",
] as const;

/** CSV laporan rute kunjungan + hasil pencatatan kunjungan (satu baris per perhentian). */
export function buildRouteCsv(routes: readonly VisitRouteItem[]): string {
  const rows: unknown[][] = [];

  for (const route of routes) {
    if (route.stops.length === 0) {
      rows.push([
        route.id,
        route.routeDate,
        route.salesName,
        route.salesEmail,
        ROUTE_STATUS_LABELS[route.status as RouteStatus] ?? route.status,
        "", "", "", "", "", "", "", "", "", "", "", "", "", "",
        route.initialDistanceKm,
        route.optimizedDistanceKm,
        route.savingsKm,
        route.savingsPercent,
        route.estimatedDurationMinutes,
      ]);
      continue;
    }

    for (const stop of route.stops) {
      const totalActualStock = stop.items.reduce(
        (total, item) => total + item.actualStock,
        0,
      );
      const totalSold = stop.items.reduce(
        (total, item) => total + item.soldQuantity,
        0,
      );
      const totalOrder = stop.items.reduce(
        (total, item) => total + item.orderQuantity,
        0,
      );
      const orderDetail = stop.items
        .map(
          (item) =>
            `${item.skuCode} ${item.productName}: stok ${item.actualStock}, terjual ${item.soldQuantity}, order ${item.orderQuantity}`,
        )
        .join(" | ");

      rows.push([
        route.id,
        route.routeDate,
        route.salesName,
        route.salesEmail,
        ROUTE_STATUS_LABELS[route.status as RouteStatus] ?? route.status,
        stop.visitOrder,
        stop.storeCode,
        stop.storeName,
        stop.address,
        stop.distanceFromPrevKm,
        stop.storePriority ? (PRIORITY_LABELS[stop.storePriority as PriorityLevel] ?? stop.storePriority) : "",
        stop.urgencyScore ?? "",
        STOP_STATUS_LABELS[stop.status as StopStatus] ?? stop.status,
        stop.isVisited ? "Ya" : "Belum",
        stop.notes ?? "",
        totalActualStock,
        totalSold,
        totalOrder,
        orderDetail,
        route.initialDistanceKm,
        route.optimizedDistanceKm,
        route.savingsKm,
        route.savingsPercent,
        route.estimatedDurationMinutes,
      ]);
    }
  }

  return toCsv(ROUTE_CSV_HEADERS, rows);
}

export const ACTIVITY_CSV_HEADERS = [
  "Waktu",
  "Pelaku",
  "Peran",
  "Aksi",
  "Tipe Entitas",
  "ID Entitas",
  "Ringkasan",
] as const;

/** CSV jejak audit (activity_logs) — setiap pembaruan data tercatat permanen. */
export function buildActivityCsv(logs: readonly ActivityLogItem[]): string {
  const rows = logs.map((log) => [
    formatDateTimeWita(log.createdAt),
    log.actorName,
    log.actorRole ?? "",
    log.action,
    log.entityType ?? "",
    log.entityId ?? "",
    log.summary,
  ]);

  return toCsv(ACTIVITY_CSV_HEADERS, rows);
}
