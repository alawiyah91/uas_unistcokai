import { ROUTE_STATUSES, type RouteStatus } from "../constants";
import { prisma } from "../prisma";
import { getVisitRouteById } from "./service";
import type { VisitRouteItem } from "./types";

/**
 * Layanan F-06 — Pencatatan Kunjungan Sales.
 *
 * Sales memperbarui sisa stok aktual di warung (stock opname), mencatat jumlah
 * barang yang dipesan untuk restock, memberi catatan, dan menandai kunjungan
 * selesai. Dampaknya:
 *   - `visit_stop_items` menyimpan stok aktual & order per produk,
 *   - `sales_history.current_stock` catatan terbaru toko-produk ikut diperbarui
 *     sehingga prediksi restock berikutnya memakai stok aktual,
 *   - `visit_route_stops.is_visited` / `notes` diperbarui,
 *   - status rute dihitung ulang: planned -> in_progress -> completed.
 */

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
 * Menyimpan hasil kunjungan pada satu perhentian rute, lalu mengembalikan
 * rute lengkap yang sudah diperbarui.
 */
export async function recordStopVisit(
  input: RecordStopVisitInput,
): Promise<VisitRouteItem> {
  const { routeId, stopId, items, notes, isVisited } = input;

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
      select: { id: true, routeId: true, storeId: true },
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
        select: { id: true },
      });
      const knownProductIds = new Set(knownProducts.map((product) => product.id));
      const unknownProductIds = productIds.filter((id) => !knownProductIds.has(id));
      if (unknownProductIds.length > 0) {
        throw new VisitRecordingError(
          "BAD_REQUEST",
          `Produk dengan id ${unknownProductIds.join(", ")} tidak ditemukan.`,
          400,
        );
      }

      for (const item of items) {
        // 1) Simpan / perbarui hasil stock opname & order produk di perhentian ini.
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

        // 2) Perbarui stok aktual pada catatan sales_history terbaru toko-produk ini.
        const latestHistory = await tx.salesHistory.findFirst({
          where: { storeId: stop.storeId, productId: item.productId },
          orderBy: { recordedAt: "desc" },
          select: { id: true },
        });
        if (latestHistory) {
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
  });

  const updatedRoute = await getVisitRouteById(routeId);
  if (!updatedRoute) {
    throw new Error(`Rute dengan id ${routeId} gagal dimuat setelah diperbarui.`);
  }
  return updatedRoute;
}
