import { logActivity, type ActivityActor } from "../activity/logger";
import { ROUTE_STATUSES, type RouteStatus } from "../constants";
import { generateRestockPredictions } from "../forecasting/service";
import type { PriorityCounts } from "../forecasting/types";
import { prisma } from "../prisma";
import { getVisitRouteById } from "./service";
import type { VisitRouteItem } from "./types";

/**
 * Layanan F-06 — Pencatatan Kunjungan Sales.
 *
 * Sales memperbarui sisa stok aktual di warung (stock opname), mencatat jumlah
 * barang yang dipesan untuk restock, memberi catatan, dan menandai kunjungan
 * selesai. Dampaknya:
 *   - `visit_stop_items` menyimpan stok aktual & order per produk (kondisi terkini),
 *   - `visit_stop_logs` menyimpan RIWAYAT setiap pembaruan (snapshot item,
 *     catatan, status kunjungan, serta stok sales_history sebelum → sesudah),
 *   - `activity_logs` mencatat aksi "visit.update" untuk jejak audit Admin,
 *   - `sales_history.current_stock` catatan terbaru toko-produk ikut diperbarui
 *     sehingga prediksi restock berikutnya memakai stok aktual,
 *   - `visit_route_stops.is_visited` / `notes` diperbarui,
 *   - status rute dihitung ulang: planned -> in_progress -> completed,
 *   - FORECAST OTOMATIS: bila stok aktual berubah, prediksi restock (WMA + MAE)
 *     dihitung ulang untuk SELURUH kombinasi toko-produk sebagai run baru —
 *     termasuk toko lain yang belum dikunjungi — sehingga dashboard Admin
 *     langsung mengikuti data terbaru Sales.
 */

/** Ringkasan forecast otomatis yang dipicu oleh pembaruan stok dari kunjungan Sales. */
export type AutoForecastInfo = {
  runId: number;
  generatedAt: string;
  mae: number | null;
  holdoutWeekNumber: number | null;
  totalPredictions: number;
  priorityCounts: PriorityCounts;
  totalRecommendedRestock: number;
  outOfStockCount: number;
  /** Jumlah produk yang stok aktualnya benar-benar berubah pada pembaruan ini. */
  stockChangesCount: number;
};

export type RecordStopVisitResult = {
  route: VisitRouteItem;
  /** Terisi bila forecast otomatis dijalankan (ada perubahan stok aktual); null bila tidak. */
  autoForecast: AutoForecastInfo | null;
};

export type StopVisitItemInput = {
  productId: number;
  actualStock: number;
  orderQuantity: number;
};

export type RecordStopVisitInput = {
  routeId: number;
  stopId: number;
  items?: StopVisitItemInput[];
  notes?: string | null;
  isVisited?: boolean;
  /** Pelaku pencatatan (user sesi) untuk riwayat & jejak audit. */
  actor?: ActivityActor;
};

export type VisitRecordingErrorCode =
  | "BAD_REQUEST"
  | "ROUTE_NOT_FOUND"
  | "STOP_NOT_FOUND"
  | "ROUTE_COMPLETED";

/** Galat domain pencatatan kunjungan; dipetakan langsung ke respons API. */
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

/**
 * Menyimpan hasil kunjungan pada satu perhentian rute, mencatat riwayatnya
 * (visit_stop_logs + activity_logs), lalu mengembalikan rute lengkap terbaru.
 */
export async function recordStopVisit(
  input: RecordStopVisitInput,
): Promise<RecordStopVisitResult> {
  const { routeId, stopId, items, notes, isVisited, actor } = input;

  // Diisi selama transaksi; dipakai setelah commit untuk memicu forecast otomatis.
  const stockChanges: Array<{
    productId: number;
    skuCode: string;
    productName: string;
    stockBefore: number | null;
    stockAfter: number;
  }> = [];
  let stockChanged = false;

  if (items !== undefined) {
    if (!Array.isArray(items)) {
      throw new VisitRecordingError(
        "BAD_REQUEST",
        'Field "items" harus berupa array.',
        400,
      );
    }

    const seenProductIds = new Set<number>();
    for (const item of items) {
      if (
        typeof item.productId !== "number" ||
        !Number.isInteger(item.productId) ||
        item.productId <= 0 ||
        !isValidUnit(item.actualStock) ||
        !isValidUnit(item.orderQuantity)
      ) {
        throw new VisitRecordingError(
          "BAD_REQUEST",
          "Setiap item wajib memiliki productId (integer positif), actualStock, dan orderQuantity berupa bilangan bulat 0 atau lebih.",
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
      throw new VisitRecordingError(
        "BAD_REQUEST",
        'Field "notes" harus berupa teks atau null.',
        400,
      );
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

  if (isVisited !== undefined && typeof isVisited !== "boolean") {
    throw new VisitRecordingError(
      "BAD_REQUEST",
      'Field "isVisited" harus berupa boolean.',
      400,
    );
  }

  const hasItems = items !== undefined && items.length > 0;
  if (!hasItems && notes === undefined && isVisited === undefined) {
    throw new VisitRecordingError(
      "BAD_REQUEST",
      "Tidak ada perubahan. Sertakan minimal salah satu dari items (tidak kosong), notes, atau isVisited.",
      400,
    );
  }

  await prisma.$transaction(async (tx) => {
    const route = await tx.visitRoute.findUnique({
      where: { id: routeId },
      select: { id: true, status: true },
    });
    if (!route) {
      throw new VisitRecordingError(
        "ROUTE_NOT_FOUND",
        `Rute dengan id ${routeId} tidak ditemukan.`,
        404,
      );
    }

    const stop = await tx.visitRouteStop.findUnique({
      where: { id: stopId },
      select: {
        id: true,
        routeId: true,
        storeId: true,
        isVisited: true,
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

        // 1) Simpan / perbarui kondisi terkini stok opname & order di perhentian ini.
        await tx.visitStopItem.upsert({
          where: {
            stopId_productId: { stopId, productId: item.productId },
          },
          create: {
            stopId,
            productId: item.productId,
            actualStock: item.actualStock,
            orderQuantity: item.orderQuantity,
          },
          update: {
            actualStock: item.actualStock,
            orderQuantity: item.orderQuantity,
            recordedAt: new Date(),
          },
        });

        // 2) Perbarui stok aktual pada catatan sales_history terbaru toko-produk ini,
        //    sambil mencatat nilai sebelumnya untuk riwayat.
        const latestHistory = await tx.salesHistory.findFirst({
          where: { storeId: stop.storeId, productId: item.productId },
          orderBy: { recordedAt: "desc" },
          select: { id: true, currentStock: true },
        });

        stockChanges.push({
          productId: item.productId,
          skuCode: product.skuCode,
          productName: product.name,
          stockBefore: latestHistory?.currentStock ?? null,
          stockAfter: item.actualStock,
        });

        if (latestHistory) {
          if (latestHistory.currentStock !== item.actualStock) {
            stockChanged = true;
          }
          await tx.salesHistory.update({
            where: { id: latestHistory.id },
            data: { currentStock: item.actualStock },
          });
        }
      }
    }

    // 3) Perbarui catatan & status kunjungan perhentian.
    const stopData: { notes?: string | null; isVisited?: boolean } = {};
    if (normalizedNotes !== undefined) stopData.notes = normalizedNotes;
    if (isVisited !== undefined) stopData.isVisited = isVisited;

    if (Object.keys(stopData).length > 0) {
      await tx.visitRouteStop.update({ where: { id: stopId }, data: stopData });
    }

    const finalIsVisited = stopData.isVisited ?? stop.isVisited;
    const finalNotes = stopData.notes !== undefined ? stopData.notes : stop.notes;

    // 4) Hitung ulang status rute berdasarkan progres seluruh perhentian.
    const stops = await tx.visitRouteStop.findMany({
      where: { routeId },
      select: { isVisited: true, _count: { select: { items: true } } },
    });
    const totalStops = stops.length;
    const visitedStops = stops.filter((item) => item.isVisited).length;
    const stopsWithItems = stops.filter((item) => item._count.items > 0).length;

    let nextStatus: RouteStatus;
    if (totalStops > 0 && visitedStops === totalStops) {
      nextStatus = ROUTE_STATUSES.COMPLETED;
    } else if (visitedStops > 0 || stopsWithItems > 0) {
      nextStatus = ROUTE_STATUSES.IN_PROGRESS;
    } else {
      nextStatus = ROUTE_STATUSES.PLANNED;
    }

    if (nextStatus !== route.status) {
      await tx.visitRoute.update({
        where: { id: routeId },
        data: { status: nextStatus },
      });
    }

    // 5) Simpan RIWAYAT pembaruan kunjungan (append-only) + jejak audit.
    const finalItems = await tx.visitStopItem.findMany({
      where: { stopId },
      orderBy: { id: "asc" },
      include: {
        product: { select: { skuCode: true, name: true } },
      },
    });
    const itemsSnapshot = finalItems.map((item) => ({
      productId: item.productId,
      skuCode: item.product.skuCode,
      productName: item.product.name,
      actualStock: item.actualStock,
      orderQuantity: item.orderQuantity,
    }));
    const totalOrderUnits = itemsSnapshot.reduce(
      (total, item) => total + item.orderQuantity,
      0,
    );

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
        stockChanges:
          stockChanges.length > 0 ? JSON.stringify(stockChanges) : null,
      },
    });

    await logActivity(tx, {
      actor,
      action: "visit.update",
      entityType: "visit_route_stop",
      entityId: stopId,
      summary: `Kunjungan ${stop.store.storeCode} ${stop.store.name} (rute #${routeId}) diperbarui: ${itemsSnapshot.length} produk · order ${totalOrderUnits} unit · ${finalIsVisited ? "ditandai selesai" : "belum selesai"}${nextStatus !== route.status ? ` · status rute → ${nextStatus}` : ""}`,
      metadata: {
        routeId,
        stopId,
        storeId: stop.storeId,
        storeCode: stop.store.storeCode,
        storeName: stop.store.name,
        isVisitedBefore: stop.isVisited,
        isVisitedAfter: finalIsVisited,
        statusBefore: route.status,
        statusAfter: nextStatus,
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
  // Bila stok aktual berubah, jalankan ulang WMA + MAE untuk SEMUA kombinasi
  // toko-produk (termasuk toko lain yang belum dikunjungi Sales) sebagai run
  // prediksi baru. Kegagalan forecast tidak membatalkan penyimpanan kunjungan.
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
        holdoutWeekNumber: snapshot.evaluation?.holdoutWeekNumber ?? null,
        totalPredictions: snapshot.summary.totalPredictions,
        priorityCounts: snapshot.summary.priorityCounts,
        totalRecommendedRestock: snapshot.summary.totalRecommendedRestock,
        outOfStockCount: snapshot.summary.outOfStockCount,
        stockChangesCount: stockChanges.filter(
          (change) => change.stockBefore !== change.stockAfter,
        ).length,
      };
    } catch (error) {
      console.error(
        "[UniStock AI] Gagal menjalankan forecast otomatis setelah kunjungan:",
        error,
      );
    }
  }

  return { route: updatedRoute, autoForecast };
}
