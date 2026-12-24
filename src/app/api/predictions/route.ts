import { connection, type NextRequest } from "next/server";

import { parsePositiveIntParam } from "@/lib/api/request";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireAdmin } from "@/lib/auth/admin";
import {
  ALL_PRIORITY_LEVELS,
  isPriorityLevel,
  type PriorityLevel,
} from "@/lib/constants";
import { getLatestPredictionSnapshot } from "@/lib/forecasting/service";

/**
 * GET /api/predictions
 * Mengembalikan snapshot prediksi restock terbaru (khusus Admin).
 *
 * Query parameter opsional:
 *   - priority : tinggi | sedang | rendah
 *   - storeId  : bilangan bulat positif
 *   - productId: bilangan bulat positif
 *
 * `summary` dan `evaluation` selalu mencerminkan seluruh snapshot; parameter
 * filter hanya menyaring daftar `predictions`.
 */

export async function GET(request: NextRequest) {
  // Pastikan selalu dievaluasi saat request (tidak di-cache).
  await connection();

  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { searchParams } = request.nextUrl;

  let priority: PriorityLevel | undefined;
  const priorityParam = searchParams.get("priority")?.trim() ?? "";
  if (priorityParam !== "") {
    if (!isPriorityLevel(priorityParam)) {
      return apiError(
        "BAD_REQUEST",
        `Parameter "priority" harus salah satu dari: ${ALL_PRIORITY_LEVELS.join(", ")}.`,
        400,
      );
    }
    priority = priorityParam;
  }

  const storeId = parsePositiveIntParam(searchParams.get("storeId"));
  if (storeId === null) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "storeId" harus berupa bilangan bulat positif.',
      400,
    );
  }

  const productId = parsePositiveIntParam(searchParams.get("productId"));
  if (productId === null) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "productId" harus berupa bilangan bulat positif.',
      400,
    );
  }

  // Opsional: ambil snapshot dari run riwayat tertentu (prediction_runs.id).
  const runId = parsePositiveIntParam(searchParams.get("runId"));
  if (runId === null) {
    return apiError(
      "BAD_REQUEST",
      'Parameter "runId" harus berupa bilangan bulat positif.',
      400,
    );
  }

  try {
    const snapshot = await getLatestPredictionSnapshot({
      priority,
      storeId,
      productId,
      runId,
    });

    return apiSuccess(snapshot, {
      total: snapshot.predictions.length,
      totalInSnapshot: snapshot.summary.totalPredictions,
      runId: snapshot.runId,
      filters: {
        priority: priority ?? null,
        storeId: storeId ?? null,
        productId: productId ?? null,
        runId: runId ?? null,
      },
    });
  } catch (error) {
    console.error("[UniStock AI] Gagal memuat prediksi restock:", error);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal memuat hasil prediksi restock.",
      500,
    );
  }
}
