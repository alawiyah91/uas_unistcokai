import { revalidatePath } from "next/cache";
import { connection, type NextRequest } from "next/server";

import { readJsonObjectBody } from "@/lib/api/request";
import { apiError, apiSuccess } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { ROLES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { VisitRecordingError, recordStopVisit } from "@/lib/routing/visits";

/**
 * PATCH /api/routes/[id]/stops/[stopId]  (FR-03 — Pencatatan Penjualan & Stok)
 *
 * Dipanggil oleh Sales pemilik rute (atau Admin). Body JSON:
 *   {
 *     "items"?: [{ "productId": number, "actualStock": number, "soldQuantity"?: number, "orderQuantity": number }],
 *     "notes"?: string | null,
 *     "status"?: "pending" | "done" | "postponed",
 *     "isVisited"?: boolean
 *   }
 *
 * Efek:
 *   - items     -> simpan stok aktual, jumlah terjual (soldQuantity) & order
 *                  restock per produk; perbarui sales_history.current_stock &
 *                  units_sold catatan terbaru toko-produk,
 *   - status    -> Belum Dikunjungi / Selesai / Tertunda (isVisited=true = done),
 *   - notes     -> catatan kunjungan,
 *   - status rute dihitung ulang (planned -> in_progress -> completed),
 *   - FORECAST OTOMATIS: bila stok/penjualan berubah, sistem langsung membuat
 *     run prediksi baru (Random Forest Regressor + evaluasi MAE/RMSE/MAPE) untuk
 *     SEMUA toko-produk, termasuk toko lain yang belum dikunjungi.
 *
 * Respons 200: { data: VisitRouteItem, meta: { autoForecast: AutoForecastInfo | null } }
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; stopId: string }> },
) {
  await connection();

  // 1) Harus login (cookie sesi).
  const user = await getSessionUser();
  if (!user) {
    return apiError(
      "UNAUTHORIZED",
      "Silakan masuk terlebih dahulu untuk mencatat kunjungan.",
      401,
    );
  }

  // 2) Validasi parameter path.
  const { id: rawId, stopId: rawStopId } = await context.params;
  if (!/^\d+$/.test(rawId) || !/^\d+$/.test(rawStopId)) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "id" rute dan "stopId" harus berupa bilangan bulat positif.',
      400,
    );
  }
  const routeId = Number.parseInt(rawId, 10);
  const stopId = Number.parseInt(rawStopId, 10);
  if (routeId <= 0 || stopId <= 0) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "id" rute dan "stopId" harus berupa bilangan bulat positif.',
      400,
    );
  }

  // 3) Otorisasi: Sales hanya boleh mengubah rute miliknya sendiri; Admin boleh semua.
  const route = await prisma.visitRoute.findUnique({
    where: { id: routeId },
    select: { id: true, salesId: true },
  });
  if (!route) {
    return apiError(
      "ROUTE_NOT_FOUND",
      `Rute dengan id ${routeId} tidak ditemukan.`,
      404,
    );
  }
  if (user.role !== ROLES.ADMIN && route.salesId !== user.id) {
    return apiError(
      "FORBIDDEN",
      "Anda hanya dapat mencatat kunjungan pada rute yang ditugaskan kepada Anda.",
      403,
    );
  }

  // 4) Validasi body.
  const parsedBody = await readJsonObjectBody(request);
  if (!parsedBody.ok) {
    return apiError(
      "BAD_REQUEST",
      "Body permintaan harus berupa objek JSON yang valid.",
      400,
    );
  }
  const { body } = parsedBody;

  let items:
    | {
        productId: number;
        actualStock: number;
        soldQuantity?: number;
        orderQuantity: number;
      }[]
    | undefined;
  if (body.items !== undefined) {
    if (!Array.isArray(body.items)) {
      return apiError("BAD_REQUEST", 'Field "items" harus berupa array.', 400);
    }
    items = [];
    for (const rawItem of body.items) {
      if (rawItem === null || typeof rawItem !== "object" || Array.isArray(rawItem)) {
        return apiError(
          "BAD_REQUEST",
          'Setiap item harus berupa objek { "productId", "actualStock", "soldQuantity"?, "orderQuantity" }.',
          400,
        );
      }
      const item = rawItem as Record<string, unknown>;
      if (
        typeof item.productId !== "number" ||
        !Number.isInteger(item.productId) ||
        item.productId <= 0 ||
        typeof item.actualStock !== "number" ||
        !Number.isInteger(item.actualStock) ||
        item.actualStock < 0 ||
        typeof item.orderQuantity !== "number" ||
        !Number.isInteger(item.orderQuantity) ||
        item.orderQuantity < 0 ||
        (item.soldQuantity !== undefined &&
          (typeof item.soldQuantity !== "number" ||
            !Number.isInteger(item.soldQuantity) ||
            item.soldQuantity < 0))
      ) {
        return apiError(
          "BAD_REQUEST",
          "Setiap item wajib memiliki productId (integer positif), actualStock, dan orderQuantity berupa bilangan bulat 0 atau lebih; soldQuantity opsional (bilangan bulat 0 atau lebih).",
          400,
        );
      }
      items.push({
        productId: item.productId,
        actualStock: item.actualStock,
        orderQuantity: item.orderQuantity,
        ...(item.soldQuantity !== undefined
          ? { soldQuantity: item.soldQuantity as number }
          : {}),
      });
    }
  }

  let notes: string | null | undefined;
  if (body.notes !== undefined) {
    if (body.notes !== null && typeof body.notes !== "string") {
      return apiError("BAD_REQUEST", 'Field "notes" harus berupa teks atau null.', 400);
    }
    notes = body.notes;
  }

  let status: string | undefined;
  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !["pending", "done", "postponed"].includes(body.status)
    ) {
      return apiError(
        "BAD_REQUEST",
        'Field "status" harus salah satu dari: "pending", "done", "postponed".',
        400,
      );
    }
    status = body.status;
  }

  let isVisited: boolean | undefined;
  if (body.isVisited !== undefined) {
    if (typeof body.isVisited !== "boolean") {
      return apiError("BAD_REQUEST", 'Field "isVisited" harus berupa boolean.', 400);
    }
    isVisited = body.isVisited;
  }

  try {
    const { route: updatedRoute, autoForecast } = await recordStopVisit({
      routeId,
      stopId,
      items,
      notes,
      status,
      isVisited,
      // Pelaku untuk riwayat kunjungan (visit_stop_logs) & jejak audit.
      actor: { userId: user.id, userName: user.name, userRole: user.role },
    });

    // Segarkan cache halaman agar dashboard Admin/Supervisor, laporan, dan
    // riwayat langsung mengikuti pembaruan terbaru dari Sales.
    revalidatePath("/admin");
    revalidatePath("/admin/laporan");
    revalidatePath("/admin/riwayat");
    revalidatePath("/sales");

    return apiSuccess(updatedRoute, { autoForecast });
  } catch (error) {
    if (error instanceof VisitRecordingError) {
      return apiError(error.code, error.message, error.status, error.details);
    }
    console.error("[UniStock AI] Gagal mencatat kunjungan:", error);
    return apiError("INTERNAL_ERROR", "Gagal mencatat kunjungan. Coba lagi.", 500);
  }
}
