import type { Prisma } from "@prisma/client";

import { logActivity } from "../activity/logger";
import {
  DEPOT,
  PRIORITY_LEVELS,
  ROLES,
  ROUTE_STATUSES,
  ROUTE_URGENCY,
  STOP_STATUSES,
  isStopStatus,
  type PriorityLevel,
  type RouteStatus,
  type StopStatus,
} from "../constants";
import { getTodayDateInTimeZone, toDateOnlyString } from "../dates";
import { roundTo } from "../math";
import { prisma } from "../prisma";
import { haversineDistanceKm } from "./geo";
import {
  calculateRouteSavings,
  estimateRouteDurationMinutes,
  evaluateRoute,
  weightedNearestNeighborOrder,
  type WeightedRouteStopPoint,
} from "./nearest-neighbor";
import type {
  GenerateRouteInput,
  GeneratedRouteResult,
  RouteDepot,
  RouteFilters,
  StorePriorityCounts,
  VisitRouteItem,
  VisitRouteStopItem,
} from "./types";

/**
 * Layanan Fitur AI 2 — Optimasi Rute Kunjungan Sales.
 *
 * Alur (`generateVisitRoute`) — PRD 6.2:
 *   1. Input: titik depot (DEPOT), toko yang memiliki produk berisiko "tinggi"
 *      (Kritis) atau "sedang" pada snapshot restock_predictions TERBARU, dan
 *      skor urgensi OOS tiap toko (bobot level risiko + bonus stok habis).
 *   2. Rute awal/statis (baseline) = toko-toko tersebut dalam urutan alfabetis
 *      nama toko, dihitung jaraknya depot -> ... -> depot.
 *   3. Rute optimal = Weighted Nearest Neighbor Heuristic (Weighted VRP
 *      sederhana) memakai jarak Haversine (km) dan bobot urgensi OOS.
 *   4. Bandingkan jarak rute statis vs optimal (selisih km & % penghematan).
 *   5. Simpan ke visit_routes + visit_route_stops dalam satu transaksi.
 */

export type RouteErrorCode =
  | "BAD_REQUEST"
  | "SALES_NOT_FOUND"
  | "PREDICTIONS_NOT_FOUND"
  | "NO_PRIORITY_STORES"
  | "ROUTE_LOCKED";

/** Galat domain pembuatan rute; `code` & `status` dipetakan langsung ke respons API. */
export class RouteGenerationError extends Error {
  constructor(
    readonly code: RouteErrorCode,
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "RouteGenerationError";
  }
}

/** Toko yang masuk daftar kunjungan: berprioritas tinggi atau sedang. */
const ROUTE_PRIORITY_LEVELS: readonly PriorityLevel[] = [
  PRIORITY_LEVELS.HIGH,
  PRIORITY_LEVELS.MEDIUM,
];

const DEFAULT_TIME_ZONE = "Asia/Makassar";

const DEPOT_INFO: RouteDepot = {
  name: DEPOT.name,
  address: DEPOT.address,
  latitude: DEPOT.latitude,
  longitude: DEPOT.longitude,
};

/** Include standar untuk memuat rute beserta sales dan perhentiannya. */
const routeDetailInclude = {
  sales: { select: { id: true, name: true, email: true } },
  stops: {
    orderBy: { visitOrder: "asc" },
    include: {
      store: {
        select: {
          id: true,
          storeCode: true,
          name: true,
          tier: true,
          address: true,
          latitude: true,
          longitude: true,
        },
      },
      items: {
        orderBy: { id: "asc" },
        include: {
          product: { select: { skuCode: true, name: true, category: true } },
        },
      },
      logs: {
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          createdAt: true,
          userName: true,
          isVisited: true,
          notes: true,
        },
      },
    },
  },
} satisfies Prisma.VisitRouteInclude;

type RouteWithDetails = Prisma.VisitRouteGetPayload<{
  include: typeof routeDetailInclude;
}>;

type SalesUser = {
  id: number;
  name: string;
  email: string;
};

type CandidateStore = {
  id: number;
  storeCode: string;
  name: string;
  latitude: number;
  longitude: number;
  assignedSalesId: number | null;
  /** Skor urgensi OOS toko dari snapshot prediksi terbaru. */
  urgencyScore: number;
};

type ActivePrediction = {
  storeId: number;
  productId: number;
  priorityLevel: string;
  /** Hanya diisi oleh pemanggil yang menyertakan stok; dipakai untuk bonus OOS. */
  currentStock?: number;
};

/**
 * Ambil baris prediksi dari RUN TERBARU saja (bukan seluruh riwayat run),
 * agar rute & prioritas toko selalu mengikuti hasil prediksi terkini.
 */
async function getActivePredictions(
  includeStock = false,
): Promise<ActivePrediction[]> {
  const latestRun = await prisma.predictionRun.findFirst({
    orderBy: { id: "desc" },
    select: { id: true },
  });

  const rows = await prisma.restockPrediction.findMany({
    where: latestRun ? { runId: latestRun.id } : { runId: null },
    select: { storeId: true, productId: true, priorityLevel: true },
    orderBy: [{ storeId: "asc" }, { productId: "asc" }],
  });

  if (!includeStock || rows.length === 0) return rows;

  // Stok saat ini = current_stock catatan sales_history terbaru tiap toko-produk.
  const history = await prisma.salesHistory.findMany({
    select: { storeId: true, productId: true, currentStock: true },
    orderBy: [{ storeId: "asc" }, { productId: "asc" }, { recordedAt: "asc" }],
  });
  const latestStock = new Map<string, number>();
  for (const row of history) {
    latestStock.set(`${row.storeId}:${row.productId}`, row.currentStock);
  }

  return rows.map((row) => ({
    ...row,
    currentStock: latestStock.get(`${row.storeId}:${row.productId}`) ?? 0,
  }));
}

/** Skor urgensi OOS toko: bobot level risiko produk + bonus bila stok habis. */
function buildUrgencyScoreByStore(
  predictions: ReadonlyArray<ActivePrediction>,
): Map<number, number> {
  const scoreByStore = new Map<number, number>();

  for (const prediction of predictions) {
    const levelWeight =
      prediction.priorityLevel === PRIORITY_LEVELS.HIGH ||
      prediction.priorityLevel === PRIORITY_LEVELS.MEDIUM ||
      prediction.priorityLevel === PRIORITY_LEVELS.LOW
        ? ROUTE_URGENCY.LEVEL_WEIGHT[prediction.priorityLevel as PriorityLevel]
        : 0;
    const oosBonus =
      prediction.currentStock !== undefined && prediction.currentStock <= 0
        ? ROUTE_URGENCY.OUT_OF_STOCK_BONUS
        : 0;

    scoreByStore.set(
      prediction.storeId,
      (scoreByStore.get(prediction.storeId) ?? 0) + levelWeight + oosBonus,
    );
  }

  return scoreByStore;
}

function emptyPriorityCounts(): StorePriorityCounts {
  return {
    [PRIORITY_LEVELS.HIGH]: 0,
    [PRIORITY_LEVELS.MEDIUM]: 0,
    [PRIORITY_LEVELS.LOW]: 0,
  };
}

/** Peta storeId -> sebaran prioritas produk dari snapshot restock_predictions. */
function buildPriorityCountsByStore(
  predictions: ReadonlyArray<{ storeId: number; priorityLevel: string }>,
): Map<number, StorePriorityCounts> {
  const countsByStore = new Map<number, StorePriorityCounts>();

  for (const prediction of predictions) {
    let counts = countsByStore.get(prediction.storeId);
    if (!counts) {
      counts = emptyPriorityCounts();
      countsByStore.set(prediction.storeId, counts);
    }

    if (
      prediction.priorityLevel === PRIORITY_LEVELS.HIGH ||
      prediction.priorityLevel === PRIORITY_LEVELS.MEDIUM ||
      prediction.priorityLevel === PRIORITY_LEVELS.LOW
    ) {
      counts[prediction.priorityLevel] += 1;
    }
  }

  return countsByStore;
}

/** Prioritas toko = prioritas tertinggi di antara produk-produknya. */
function highestPriority(counts: StorePriorityCounts): PriorityLevel | null {
  if (counts.tinggi > 0) return PRIORITY_LEVELS.HIGH;
  if (counts.sedang > 0) return PRIORITY_LEVELS.MEDIUM;
  if (counts.rendah > 0) return PRIORITY_LEVELS.LOW;
  return null;
}

/** Status perhentian: pakai kolom `status`; fallback isVisited untuk data lama. */
function resolveStopStatus(status: string | null, isVisited: boolean): StopStatus {
  if (status && isStopStatus(status)) return status;
  return isVisited ? STOP_STATUSES.DONE : STOP_STATUSES.PENDING;
}

function toRouteItem(
  route: RouteWithDetails,
  countsByStore: Map<number, StorePriorityCounts>,
): VisitRouteItem {
  const stops: VisitRouteStopItem[] = route.stops.map((stop) => {
    const counts = countsByStore.get(stop.storeId) ?? emptyPriorityCounts();

    return {
      id: stop.id,
      visitOrder: stop.visitOrder,
      storeId: stop.storeId,
      storeCode: stop.store.storeCode,
      storeName: stop.store.name,
      address: stop.store.address,
      latitude: stop.store.latitude,
      longitude: stop.store.longitude,
      distanceFromPrevKm: stop.distanceFromPrevKm,
      urgencyScore: stop.urgencyScore,
      status: resolveStopStatus(stop.status, stop.isVisited),
      isVisited: stop.isVisited,
      notes: stop.notes,
      storeTier: stop.store.tier,
      storePriority: highestPriority(counts),
      priorityCounts: counts,
      items: stop.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        skuCode: item.product.skuCode,
        productName: item.product.name,
        category: item.product.category,
        actualStock: item.actualStock,
        soldQuantity: item.soldQuantity,
        orderQuantity: item.orderQuantity,
        recordedAt: item.recordedAt.toISOString(),
      })),
      logs: stop.logs.map((log) => ({
        id: log.id,
        createdAt: log.createdAt.toISOString(),
        userName: log.userName,
        isVisited: log.isVisited,
        notes: log.notes,
      })),
    };
  });

  // Leg penutup rute: toko terakhir -> depot.
  const lastStop = route.stops[route.stops.length - 1];
  const returnToDepotKm = lastStop
    ? roundTo(
        haversineDistanceKm(
          { latitude: lastStop.store.latitude, longitude: lastStop.store.longitude },
          DEPOT,
        ),
        2,
      )
    : 0;

  const savings = calculateRouteSavings(
    route.initialDistanceKm,
    route.optimizedDistanceKm,
  );
  const totalStops = route.stops.length;
  const completedStops = route.stops.filter((stop) => stop.isVisited).length;

  return {
    id: route.id,
    salesId: route.salesId,
    salesName: route.sales.name,
    salesEmail: route.sales.email,
    routeDate: toDateOnlyString(route.routeDate),
    status: route.status as RouteStatus,
    initialDistanceKm: route.initialDistanceKm,
    optimizedDistanceKm: route.optimizedDistanceKm,
    savingsKm: savings.savingsKm,
    savingsPercent: savings.savingsPercent,
    returnToDepotKm,
    estimatedDurationMinutes: estimateRouteDurationMinutes(
      route.optimizedDistanceKm,
      totalStops,
    ),
    totalStops,
    completedStops,
    depot: { ...DEPOT_INFO },
    stops,
  };
}

/**
 * Menentukan akun sales pemilik rute.
 * - `salesId` diberikan: harus akun dengan role "sales".
 * - Tidak diberikan: dipakai bila hanya ada satu akun sales.
 */
async function resolveSalesUser(salesId: number | undefined): Promise<SalesUser> {
  if (salesId !== undefined) {
    const sales = await prisma.user.findFirst({
      where: { id: salesId, role: ROLES.SALES, isActive: true },
      select: { id: true, name: true, email: true },
    });

    if (!sales) {
      throw new RouteGenerationError(
        "SALES_NOT_FOUND",
        `Akun sales dengan id ${salesId} tidak ditemukan.`,
        404,
      );
    }
    return sales;
  }

  const salesUsers = await prisma.user.findMany({
    where: { role: ROLES.SALES, isActive: true },
    orderBy: { id: "asc" },
    select: { id: true, name: true, email: true },
  });

  if (salesUsers.length === 1) return salesUsers[0];

  if (salesUsers.length === 0) {
    throw new RouteGenerationError(
      "SALES_NOT_FOUND",
      "Belum ada akun sales lapangan di database.",
      404,
    );
  }

  throw new RouteGenerationError(
    "BAD_REQUEST",
    "Terdapat lebih dari satu akun sales. Sertakan salesId pada body permintaan.",
    400,
    { availableSalesIds: salesUsers.map((user) => user.id) },
  );
}

/**
 * Menghasilkan rute kunjungan optimal untuk seorang sales pada tanggal tertentu,
 * lalu menyimpannya ke visit_routes + visit_route_stops.
 *
 * Aturan rute per (sales, tanggal):
 * - Rute berstatus "planned" yang sudah ada akan diarsipkan (status "replaced")
 *   lalu dibuat rute baru — riwayat rute lama tetap tersimpan.
 * - Bila sudah ada rute "in_progress"/"completed", pembuatan rute ditolak (409).
 */
export async function generateVisitRoute(
  input: GenerateRouteInput = {},
): Promise<GeneratedRouteResult> {
  const now = input.now ?? new Date();
  const routeDate =
    input.routeDate ?? getTodayDateInTimeZone(DEFAULT_TIME_ZONE, now);
  const sales = await resolveSalesUser(input.salesId);

  const [predictions, storeRows] = await Promise.all([
    getActivePredictions(true),
    prisma.store.findMany({
      where: { isActive: true },
      select: {
        id: true,
        storeCode: true,
        name: true,
        latitude: true,
        longitude: true,
        assignedSalesId: true,
      },
    }),
  ]);

  if (predictions.length === 0) {
    throw new RouteGenerationError(
      "PREDICTIONS_NOT_FOUND",
      "Belum ada hasil prediksi restock. Jalankan POST /api/predictions/generate terlebih dahulu.",
      422,
    );
  }

  const storeById = new Map(storeRows.map((store) => [store.id, store]));
  const urgencyScoreByStore = buildUrgencyScoreByStore(predictions);

  // Kumpulkan toko unik yang memiliki minimal satu produk berisiko Kritis/Sedang.
  const candidateByStore = new Map<number, CandidateStore>();
  for (const prediction of predictions) {
    if (
      !ROUTE_PRIORITY_LEVELS.includes(prediction.priorityLevel as PriorityLevel)
    ) {
      continue;
    }
    if (candidateByStore.has(prediction.storeId)) continue;

    const store = storeById.get(prediction.storeId);
    if (!store) continue;

    candidateByStore.set(prediction.storeId, {
      id: store.id,
      storeCode: store.storeCode,
      name: store.name,
      latitude: store.latitude,
      longitude: store.longitude,
      assignedSalesId: store.assignedSalesId,
      urgencyScore: urgencyScoreByStore.get(store.id) ?? 0,
    });
  }

  if (candidateByStore.size === 0) {
    throw new RouteGenerationError(
      "NO_PRIORITY_STORES",
      "Tidak ada produk berprioritas tinggi atau sedang pada snapshot prediksi saat ini. Jalankan ulang prediksi restock.",
      422,
      { totalPredictions: predictions.length },
    );
  }

  // Toko yang ditugaskan ke sales ini (atau belum ditugaskan ke sales mana pun).
  // Urutan alfabetis nama toko menjadi baseline "rute statis" (PRD bagian 8).
  const baselineStops: WeightedRouteStopPoint[] = [...candidateByStore.values()]
    .filter(
      (store) =>
        store.assignedSalesId === sales.id || store.assignedSalesId === null,
    )
    .sort((a, b) => a.name.localeCompare(b.name) || a.storeCode.localeCompare(b.storeCode))
    .map((store) => ({
      id: store.id,
      latitude: store.latitude,
      longitude: store.longitude,
      urgencyScore: store.urgencyScore,
    }));

  if (baselineStops.length === 0) {
    throw new RouteGenerationError(
      "NO_PRIORITY_STORES",
      `Tidak ada toko berprioritas tinggi atau sedang yang ditugaskan ke ${sales.name}.`,
      422,
      { salesId: sales.id, totalPriorityStores: candidateByStore.size },
    );
  }

  // 1) Rute statis/awal: urutan alfabetis nama toko.
  const initialEvaluation = evaluateRoute(DEPOT, baselineStops);

  // 2) Rute optimal: Weighted Nearest Neighbor Heuristic + Haversine.
  const optimizedStops = weightedNearestNeighborOrder(
    DEPOT,
    baselineStops,
    ROUTE_URGENCY.WEIGHT,
  );
  const optimizedEvaluation = evaluateRoute(DEPOT, optimizedStops);

  const initialDistanceKm = roundTo(initialEvaluation.totalDistanceKm, 2);
  const optimizedDistanceKm = roundTo(optimizedEvaluation.totalDistanceKm, 2);
  const routeDateLabel = toDateOnlyString(routeDate);

  const { routeId, replacedRouteIds } = await prisma.$transaction(async (tx) => {
    const existingRoutes = await tx.visitRoute.findMany({
      where: { salesId: sales.id, routeDate },
      select: { id: true, status: true },
      orderBy: { id: "asc" },
    });

    const lockedRoutes = existingRoutes.filter(
      (route) => route.status !== ROUTE_STATUSES.PLANNED,
    );
    if (lockedRoutes.length > 0) {
      throw new RouteGenerationError(
        "ROUTE_LOCKED",
        `Rute untuk ${sales.name} pada tanggal ${routeDateLabel} sudah berjalan atau selesai sehingga tidak dapat diganti.`,
        409,
        { routes: lockedRoutes },
      );
    }

    // Rute planned lama TIDAK dihapus: diarsipkan dengan status "replaced" agar
    // seluruh stop, item stok/order, dan riwayat kunjungannya tetap tersimpan.
    const replacedIds = existingRoutes.map((route) => route.id);
    if (replacedIds.length > 0) {
      await tx.visitRoute.updateMany({
        where: { id: { in: replacedIds } },
        data: { status: ROUTE_STATUSES.REPLACED },
      });

      for (const archivedId of replacedIds) {
        await logActivity(tx, {
          actor: input.actor,
          action: "route.archive",
          entityType: "visit_route",
          entityId: archivedId,
          summary: `Rute #${archivedId} (${routeDateLabel}, ${sales.name}) diarsipkan dan diganti rute baru`,
          metadata: {
            routeId: archivedId,
            salesId: sales.id,
            routeDate: routeDateLabel,
          },
        });
      }
    }

    const created = await tx.visitRoute.create({
      data: {
        salesId: sales.id,
        routeDate,
        initialDistanceKm,
        optimizedDistanceKm,
        status: ROUTE_STATUSES.PLANNED,
        stops: {
          create: optimizedStops.map((stop, index) => ({
            storeId: stop.id,
            visitOrder: index + 1,
            distanceFromPrevKm: roundTo(
              optimizedEvaluation.legs[index].distanceFromPrevKm,
              2,
            ),
            urgencyScore: roundTo(stop.urgencyScore, 2),
            isVisited: false,
            status: STOP_STATUSES.PENDING,
            notes: null,
          })),
        },
      },
      select: { id: true },
    });

    const savings = calculateRouteSavings(initialDistanceKm, optimizedDistanceKm);

    await logActivity(tx, {
      actor: input.actor,
      action: "route.generate",
      entityType: "visit_route",
      entityId: created.id,
      summary: `Rute #${created.id} untuk ${sales.name} tanggal ${routeDateLabel} dibuat (Weighted Nearest Neighbor + Haversine): ${optimizedStops.length} stop · ${optimizedDistanceKm} km (hemat ${savings.savingsPercent}% dari rute statis ${initialDistanceKm} km)${replacedIds.length > 0 ? ` · menggantikan rute #${replacedIds.join(", #")}` : ""}`,
      metadata: {
        routeId: created.id,
        salesId: sales.id,
        routeDate: routeDateLabel,
        stops: optimizedStops.length,
        initialDistanceKm,
        optimizedDistanceKm,
        savingsKm: savings.savingsKm,
        savingsPercent: savings.savingsPercent,
        archivedRouteIds: replacedIds,
      },
    });

    return { routeId: created.id, replacedRouteIds: replacedIds };
  });

  const route = await getVisitRouteById(routeId);
  if (!route) {
    throw new Error(`Rute dengan id ${routeId} gagal dimuat setelah dibuat.`);
  }

  return { route, replacedRouteIds, candidateStoreCount: baselineStops.length };
}

/** Membaca satu rute lengkap beserta perhentiannya; `null` bila tidak ditemukan. */
export async function getVisitRouteById(
  id: number,
): Promise<VisitRouteItem | null> {
  const route = await prisma.visitRoute.findUnique({
    where: { id },
    include: routeDetailInclude,
  });
  if (!route) return null;

  const predictions = await getActivePredictions();

  return toRouteItem(route, buildPriorityCountsByStore(predictions));
}

/**
 * Daftar rute kunjungan (terbaru lebih dulu), dengan filter opsional
 * salesId / status / routeDate.
 */
export async function listVisitRoutes(
  filters: RouteFilters = {},
): Promise<VisitRouteItem[]> {
  const where: Prisma.VisitRouteWhereInput = {};

  if (filters.salesId !== undefined) where.salesId = filters.salesId;
  // Default: rute aktif saja. Rute arsip ("replaced") hanya muncul bila diminta
  // lewat filter status=replaced (riwayat lengkap).
  where.status = filters.status ?? { not: ROUTE_STATUSES.REPLACED };
  if (filters.routeDate !== undefined) where.routeDate = filters.routeDate;

  const [routes, predictions] = await Promise.all([
    prisma.visitRoute.findMany({
      where,
      include: routeDetailInclude,
      orderBy: [{ routeDate: "desc" }, { id: "desc" }],
    }),
    getActivePredictions(),
  ]);

  const countsByStore = buildPriorityCountsByStore(predictions);

  return routes.map((route) => toRouteItem(route, countsByStore));
}
