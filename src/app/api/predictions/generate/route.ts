import { connection, type NextRequest } from "next/server";

import { API_ADMIN_ACTOR } from "@/lib/activity/logger";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireAdmin } from "@/lib/auth/admin";
import { getSessionUser } from "@/lib/auth/session";
import { FORECAST } from "@/lib/constants";
import {
  InsufficientHistoryError,
  generateRestockPredictions,
} from "@/lib/forecasting/service";

/**
 * POST /api/predictions/generate
 * Menjalankan model Random Forest Regressor (lag + fitur musiman) atas seluruh
 * sales_history, mengevaluasi MAE/RMSE/MAPE pada data uji 20% (vs baseline
 * Linear Regression), lalu menyimpan hasilnya sebagai RUN prediksi baru
 * (prediction_runs + restock_predictions + prediction_eval_samples) — khusus Admin.
 *
 * Body tidak diperlukan. Respons 201:
 *   { data: PredictionSnapshot, meta: { skipped: SkippedCombination[] } }
 */
export async function POST(request: NextRequest) {
  // Pastikan selalu dievaluasi saat request (tidak di-cache).
  await connection();

  const unauthorized = await requireAdmin(request);
  if (unauthorized) return unauthorized;

  try {
    // Pelaku: user sesi Admin, atau API key Admin. Setiap run disimpan sebagai
    // riwayat baru (prediction_runs) tanpa menghapus prediksi sebelumnya.
    const user = await getSessionUser();
    const actor = user
      ? { userId: user.id, userName: user.name, userRole: user.role }
      : API_ADMIN_ACTOR;

    const { snapshot, runId, skipped } = await generateRestockPredictions({ actor });

    return apiSuccess(snapshot, { runId, skipped }, { status: 201 });
  } catch (error) {
    if (error instanceof InsufficientHistoryError) {
      return apiError("INSUFFICIENT_HISTORY", error.message, 422, {
        minHistoryWeeks: FORECAST.MIN_HISTORY_WEEKS,
      });
    }

    console.error("[UniStock AI] Gagal menghasilkan prediksi restock:", error);
    return apiError(
      "INTERNAL_ERROR",
      "Gagal menghasilkan prediksi restock.",
      500,
    );
  }
}
