import { logActivity, type ActivityActor } from "../activity/logger";
import {
  ROUTE_STATUSES,
  STOP_STATUSES,
  STOP_STATUS_LABELS,
  isStopStatus,
  type RouteStatus,
  type StopStatus,
} from "../constants";
import { generateRestockPredictions } from "../forecasting/service";
import type { PriorityCounts } from "../forecasting/types";
import { prisma } from "../prisma";
import { getVisitRouteById } from "./service";
import type { VisitRouteItem } from "./types";

/**
 * Layanan FR-03 — Pencatatan Penjualan & Stok di Kunjungan Sales.
 *
 * Sales memperbarui sisa stok aktual (stock opname), jumlah barang terjual
 * sejak kunjungan/minggu terakhir, order restock, catatan, dan status
 * kunjungan (Belum Dikunjungi / Selesai / Tertunda). Dampaknya:
 *   - `visit_stop_items` menyimpan stok aktual, penjualan, & order per produk,
 *   - `visit_stop_logs` menyimpan RIWAYAT setiap pembaruan (append-only),
 *   - `activity_logs` mencatat aksi "visit.update" untuk jejak audit Admin,
 *   - `sales_history.current_stock` & `units_sold` catatan terbaru toko-produk
 *     ikut diperbarui sehingga prediksi berikutnya memakai data aktual,
 *   - `visit_route_stops.status` / `is_visited` / `notes` diperbarui,
 *   - status rute dihitung ulang: planned -> in_progress -> completed,
 *   - FORECAST OTOMATIS: bila stok atau penjualan aktual berubah, model Random
 *     Forest Regressor dihitung ulang untuk SELURUH kombinasi toko-produk
 *     sebagai run baru — termasuk toko lain yang belum dikunjungi — sehingga
 *     dashboard Admin/Supervisor langsung mengikuti data terbaru Sales.
 */

/** Ringkasan forecast otomatis yang dipicu oleh pembaruan stok/penjualan dari kunjungan Sales. */
export type AutoForecastInfo = {
  runId: number;
  generatedAt: string;
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  holdoutWeekNumber: number | null;
  totalPredictions: number;
  priorityCounts: PriorityCounts;
  totalRecommendedRestock: number;
  outOfStockCount: number;
  criticalStoreCount: number;
  /** Jumlah item produk yang stok dan/atau penjualannya benar-benar berubah. */
  stockChangesCount: number;
};

export type RecordStopVisitResult = {
  route: VisitRouteItem;
  /** Terisi bila forecast otomatis dijalankan (ada perubahan stok/penjualan); null bila tidak. */
  autoForecast: AutoForecastInfo | null;
};

export type StopVisitItemInput = {
  productId: number;
  actualStock: number;
  /** Jumlah barang terjual sejak kunjungan/minggu terakhir (opsional). */
  soldQuantity?: number;
  orderQuantity: number;
};

export type RecordStopVisitInput = {
  routeId: number;
  stopId: number;
  items?: StopVisitItemInput[];
  notes?: string | null;
  /** Status kunjungan: pending | done | postponed. */
  status?: string;
  /** Alias lama: true = done, false = pending (diabaikan bila `status` diisi). */
  isVisited?: boolean;
  actor?: ActivityActor;
};

export type VisitRecordingErrorCode =
  | "BAD_REQUEST"
  | "ROUTE_NOT_FOUND"
  | "STOP_NOT_FOUND"
  | "ROUTE_COMPLETED";

export class VisitRecordingError extends Error {
  constructor(
    readonly code: VisitRecordingErrorCode,
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "VisitRecordingError";
  }
}

const MAX_NOTES_LENGTH = 500;
const MAX_UNITS = 1_000_000;

function isValidUnit(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_UNITS
  );
}

function resolveStopStatus(status: string | null, isVisited: boolean): StopStatus {
  if (status && isStopStatus(status)) return status;
  return isVisited ? STOP_STATUSES.DONE : STOP_STATUSES.PENDING;
}

export async function recordStopVisit(
  input: RecordStopVisitInput,
): Promise<RecordStopVisitResult> {
  const { routeId, stopId, items, notes, status, isVisited, actor } = input;

  // Diisi selama transaksi; dipakai setelah commit untuk memicu forecast otomatis.
  const stockChanges: Array<{
    productId: number;
    skuCode: string;
    productName: string;
    stockBefore: number | null;
    stockAfter: number;
    soldBefore: number | null;
    soldAfter: number | null;
  }> = [];
  let stockChanged = false;

  if (items !== undefined) {
    if (!Array.isArray(items)) {
      throw new VisitRecordingError("BAD_REQUEST", 'Field "items" harus berupa array.', 400);
    }

    const seenProductIds = new Set<number>();
    for (const item of items) {
      if (
        typeof item.productId !== "number" ||
        !Number.isInteger(item.productId) ||
        item.productId <= 0 ||
        !isValidUnit(item.actualStock) ||
        !isValidUnit(item.orderQuantity) ||
        (item.soldQuantity !== undefined && !isValidUnit(item.soldQuantity))
      ) {
        throw new VisitRecordingError(
          "BAD_REQUEST",
          "Setiap item wajib memiliki productId (integer positif), actualStock, orderQuantity, dan soldQuantity (opsional) berupa bilangan bulat 0 atau lebih.",
          400,
        );
      }
      if (seenProductIds.has(item.productId)) {
        throw new VisitRecordingError(
          "BAD_REQUEST",
          `Produk dengan id ${item.productId} tercantum lebih dari sekali.`,
          400,
        );
      }
      seenProductIds.add(item.productId);
    }
  }

  let normalizedNotes: string | null | undefined;
  if (notes !== undefined) {
    if (notes !== null && typeof notes !== "string") {
      throw new VisitRecordingError("BAD_REQUEST", 'Field "notes" harus berupa teks atau null.', 400);
    }
    const trimmed = notes === null ? "" : notes.trim();
    if (trimmed.length > MAX_NOTES_LENGTH) {
      throw new VisitRecordingError(
        "BAD_REQUEST",
        `Catatan kunjungan maksimal ${MAX_NOTES_LENGTH} karakter.`,
        400,
      );
    }
    normalizedNotes = trimmed === "" ? null : trimmed;
  }

  if (status !== undefined && !isStopStatus(status)) {
    throw new VisitRecordingError(
      "BAD_REQUEST",
      'Field "status" harus salah satu dari: pending, done, postponed.',
      400,
    );
  }
  if (isVisited !== undefined && typeof isVisited !== "boolean") {
    throw new VisitRecordingError("BAD_REQUEST", 'Field "isVisited" harus berupa boolean.', 400);
  }

  const hasItems = items !== undefined && items.length > 0;
  if (!hasItems && notes === undefined && status === undefined && isVisited === undefined) {
    throw new VisitRecordingError(
      "BAD_REQUEST",
      "Tidak ada perubahan. Sertakan minimal salah satu dari items (tidak kosong), notes, status, atau isVisited.",
      400,
    );
  }

  await prisma.$transaction(async (tx) => {
    const route = await tx.visitRoute.findUnique({
      where: { id: routeId },
      select: { id: true, status: true },
    });
    if (!route) {
      throw new VisitRecordingError("ROUTE_NOT_FOUND", `Rute dengan id ${routeId} tidak ditemukan.`, 404);
    }

    const stop = await tx.visitRouteStop.findUnique({
      where: { id: stopId },
      select: {
        id: true,
        routeId: true,
        storeId: true,
        isVisited: true,
        status: true,
        notes: true,
        store: { select: { storeCode: true, name: true } },
      },
    });
    if (!stop || stop.routeId !== routeId) {
      throw new VisitRecordingError(
        "STOP_NOT_FOUND",
        `Perhentian dengan id ${stopId} tidak ditemukan pada rute ${routeId}.`,
        404,
      );
    }

    if (route.status === ROUTE_STATUSES.COMPLETED) {
      throw new VisitRecordingError(
        "ROUTE_COMPLETED",
        "Rute ini sudah selesai. Data kunjungan tidak dapat diubah lagi.",
        409,
      );
    }

    const currentStatus = resolveStopStatus(stop.status, stop.isVisited);

    if (items && items.length > 0) {
      const productIds = items.map((item) => item.productId);
      const knownProducts = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, skuCode: true, name: true },
      });
      const productById = new Map(knownProducts.map((product) => [product.id, product]));
      const unknownProductIds = productIds.filter((id) => !productById.has(id));
      if (unknownProductIds.length > 0) {
        throw new VisitRecordingError(
          "BAD_REQUEST",
          `Produk dengan id ${unknownProductIds.join(", ")} tidak ditemukan.`,
          400,
        );
      }

      for (const item of items) {
        const product = productById.get(item.productId)!;
        const existingItem = await tx.visitStopItem.findUnique({
          where: { stopId_productId: { stopId, productId: item.productId } },
          select: { soldQuantity: true },
        });
        const soldQuantity = item.soldQuantity ?? existingItem?.soldQuantity ?? 0;

        // 1) Simpan / perbarui kondisi terkini stok opname, penjualan & order.
        await tx.visitStopItem.upsert({
          where: { stopId_productId: { stopId, productId: item.productId } },
          create: {
            stopId,
            productId: item.productId,
            actualStock: item.actualStock,
            soldQuantity,
            orderQuantity: item.orderQuantity,
          },
          update: {
            actualStock: item.actualStock,
            soldQuantity,
            orderQuantity: item.orderQuantity,
            recordedAt: new Date(),
          },
        });

        // 2) Perbarui stok & penjualan pada catatan sales_history terbaru
        //    toko-produk ini, sambil mencatat nilai sebelumnya untuk riwayat.
        const latestHistory = await tx.salesHistory.findFirst({
          where: { storeId: stop.storeId, productId: item.productId },
          orderBy: { recordedAt: "desc" },
          select: { id: true, currentStock: true, unitsSold: true },
        });

        stockChanges.push({
          productId: item.productId,
          skuCode: product.skuCode,
          productName: product.name,
          stockBefore: latestHistory?.currentStock ?? null,
          stockAfter: item.actualStock,
          soldBefore: latestHistory?.unitsSold ?? null,
          soldAfter: item.soldQuantity !== undefined ? soldQuantity : (latestHistory?.unitsSold ?? null),
        });

        if (latestHistory) {
          const nextSold = item.soldQuantity !== undefined ? soldQuantity : latestHistory.unitsSold;
          if (latestHistory.currentStock !== item.actualStock || latestHistory.unitsSold !== nextSold) {
            stockChanged = true;
          }
          await tx.salesHistory.update({
            where: { id: latestHistory.id },
            data: { currentStock: item.actualStock, unitsSold: nextSold },
          });
        }
      }
    }

    // 3) Perbarui catatan & status kunjungan perhentian.
    const computedStatus: StopStatus | undefined =
      status !== undefined
        ? (status as StopStatus)
        : isVisited !== undefined
          ? isVisited
            ? STOP_STATUSES.DONE
            : STOP_STATUSES.PENDING
          : undefined;

    const stopData: { notes?: string | null; status?: string; isVisited?: boolean } = {};
    if (normalizedNotes !== undefined) stopData.notes = normalizedNotes;
    if (computedStatus !== undefined) {
      stopData.status = computedStatus;
      stopData.isVisited = computedStatus === STOP_STATUSES.DONE;
    }

    if (Object.keys(stopData).length > 0) {
      await tx.visitRouteStop.update({ where: { id: stopId }, data: stopData });
    }

    const finalStatus =
      computedStatus ?? currentStatus;
    const finalIsVisited = finalStatus === STOP_STATUSES.DONE;
    const finalNotes = stopData.notes !== undefined ? stopData.notes : stop.notes;

    // 4) Hitung ulang status rute berdasarkan progres seluruh perhentian.
    const stops = await tx.visitRouteStop.findMany({
      where: { routeId },
      select: {
        isVisited: true,
        status: true,
        _count: { select: { items: true } },
      },
    });
    const totalStops = stops.length;
    const doneStops = stops.filter(
      (item) => resolveStopStatus(item.status, item.isVisited) === STOP_STATUSES.DONE,
    ).length;
    const startedStops = stops.filter(
      (item) =>
        resolveStopStatus(item.status, item.isVisited) !== STOP_STATUSES.PENDING ||
        item._count.items > 0,
    ).length;

    let nextStatus: RouteStatus;
    if (totalStops > 0 && doneStops === totalStops) {
      nextStatus = ROUTE_STATUSES.COMPLETED;
    } else if (startedStops > 0) {
      nextStatus = ROUTE_STATUSES.IN_PROGRESS;
    } else {
      nextStatus = ROUTE_STATUSES.PLANNED;
    }

    if (nextStatus !== route.status) {
      await tx.visitRoute.update({ where: { id: routeId }, data: { status: nextStatus } });
    }

    // 5) Simpan RIWAYAT pembaruan kunjungan (append-only) + jejak audit.
    const finalItems = await tx.visitStopItem.findMany({
      where: { stopId },
      orderBy: { id: "asc" },
      include: { product: { select: { skuCode: true, name: true } } },
    });
    const itemsSnapshot = finalItems.map((item) => ({
      productId: item.productId,
      skuCode: item.product.skuCode,
      productName: item.product.name,
      actualStock: item.actualStock,
      soldQuantity: item.soldQuantity,
      orderQuantity: item.orderQuantity,
    }));
    const totalOrderUnits = itemsSnapshot.reduce((total, item) => total + item.orderQuantity, 0);

    await tx.visitStopLog.create({
      data: {
        stopId,
        routeId,
        storeId: stop.storeId,
        userId: actor?.userId ?? null,
        userName: actor?.userName ?? null,
        isVisited: finalIsVisited,
        notes: finalNotes,
        itemsJson: JSON.stringify(itemsSnapshot),
        stockChanges: stockChanges.length > 0 ? JSON.stringify(stockChanges) : null,
      },
    });

    await logActivity(tx, {
      actor,
      action: "visit.update",
      entityType: "visit_route_stop",
      entityId: stopId,
      summary: `Kunjungan ${stop.store.storeCode} ${stop.store.name} (rute #${routeId}) diperbarui: ${itemsSnapshot.length} produk · order ${totalOrderUnits} unit · status ${STOP_STATUS_LABELS[finalStatus]}${nextStatus !== route.status ? ` · status rute → ${nextStatus}` : ""}`,
      metadata: {
        routeId,
        stopId,
        storeId: stop.storeId,
        storeCode: stop.store.storeCode,
        storeName: stop.store.name,
        statusBefore: currentStatus,
        statusAfter: finalStatus,
        isVisitedBefore: stop.isVisited,
        isVisitedAfter: finalIsVisited,
        routeStatusBefore: route.status,
        routeStatusAfter: nextStatus,
        items: itemsSnapshot,
        stockChanges,
        notes: finalNotes,
      },
    });
  });

  const updatedRoute = await getVisitRouteById(routeId);
  if (!updatedRoute) {
    throw new Error(`Rute dengan id ${routeId} gagal dimuat setelah diperbarui.`);
  }

  // -------------------------------------------------------------------------
  // FORECAST OTOMATIS
  // Bila stok atau penjualan aktual berubah, latih ulang Random Forest Regressor
  // untuk SEMUA kombinasi toko-produk (termasuk toko lain yang belum dikunjungi)
  // sebagai run prediksi baru. Kegagalan forecast tidak membatalkan kunjungan.
  // -------------------------------------------------------------------------
  let autoForecast: AutoForecastInfo | null = null;

  if (stockChanged) {
    try {
      const forecastActor: ActivityActor = {
        userId: actor?.userId ?? null,
        userName: actor?.userName
          ? `${actor.userName} (otomatis dari kunjungan)`
          : "Sistem (otomatis dari kunjungan)",
        userRole: actor?.userRole ?? "sales",
      };

      const result = await generateRestockPredictions({
        actor: forecastActor,
        source: "auto",
      });
      const snapshot = result.snapshot;

      autoForecast = {
        runId: result.runId,
        generatedAt: snapshot.generatedAt ?? new Date().toISOString(),
        mae: snapshot.evaluation?.mae ?? null,
        rmse: snapshot.evaluation?.rmse ?? null,
        mape: snapshot.evaluation?.mape ?? null,
        holdoutWeekNumber: snapshot.evaluation?.holdoutWeekNumber ?? null,
        totalPredictions: snapshot.summary.totalPredictions,
        priorityCounts: snapshot.summary.priorityCounts,
        totalRecommendedRestock: snapshot.summary.totalRecommendedRestock,
        outOfStockCount: snapshot.summary.outOfStockCount,
        criticalStoreCount: snapshot.summary.criticalStoreCount,
        stockChangesCount: stockChanges.filter(
          (change) =>
            change.stockBefore !== change.stockAfter ||
            (change.soldAfter !== null && change.soldBefore !== change.soldAfter),
        ).length,
      };
    } catch (error) {
      console.error("[UniStock AI] Gagal menjalankan forecast otomatis setelah kunjungan:", error);
    }
  }

  return { route: updatedRoute, autoForecast };
}
