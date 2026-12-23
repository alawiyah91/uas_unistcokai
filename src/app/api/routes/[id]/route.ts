import { connection, type NextRequest } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { requireAdmin } from "@/lib/auth/admin";
import { getVisitRouteById } from "@/lib/routing/service";

/**
 * GET /api/routes/[id]
 * Detail satu rute kunjungan: urutan optimal (depot -> toko 1 -> ... -> depot),
 * jarak tiap leg, perbandingan jarak rute awal vs optimal, dan persentase
 * penghematan (khusus Admin).
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  // Pastikan selalu dievaluasi saat request (tidak di-cache).
  await connection();

  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { id: rawId } = await context.params;
  if (!/^\d+$/.test(rawId)) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "id" rute harus berupa bilangan bulat positif.',
      400,
    );
  }

  const id = Number.parseInt(rawId, 10);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "id" rute harus berupa bilangan bulat positif.',
      400,
    );
  }

  try {
    const route = await getVisitRouteById(id);

    if (!route) {
      return apiError(
        "ROUTE_NOT_FOUND",
        `Rute dengan id ${id} tidak ditemukan.`,
        404,
      );
    }

    return apiSuccess(route);
  } catch (error) {
    console.error("[UniStock AI] Gagal memuat detail rute kunjungan:", error);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal memuat detail rute kunjungan.",
      500,
    );
  }
}
