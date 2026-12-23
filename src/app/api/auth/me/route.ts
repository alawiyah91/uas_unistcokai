import { connection } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";

/**
 * GET /api/auth/me
 * Mengembalikan data pengguna dari sesi login saat ini (atau 401).
 */
export async function GET() {
  await connection();

  const user = await getSessionUser();
  if (!user) {
    return apiError("UNAUTHORIZED", "Belum masuk. Silakan login terlebih dahulu.", 401);
  }

  return apiSuccess({ user });
}
