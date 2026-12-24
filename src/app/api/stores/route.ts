import { connection, type NextRequest } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { readJsonObjectBody } from "@/lib/api/request";
import { masterErrorResponse, resolveAdminActor } from "@/lib/master/http";
import { createStore, getMasterData } from "@/lib/master/service";

/**
 * GET /api/stores — daftar toko/warung (termasuk nonaktif) untuk Admin.
 * POST /api/stores — tambah toko baru (FR-02). Body: { storeCode, name, ownerName?,
 *   address, latitude, longitude, tier, assignedSalesId? }
 */
export async function GET(request: NextRequest) {
  await connection();
  const auth = await resolveAdminActor(request);
  if (!auth.ok) return auth.response;

  try {
    const data = await getMasterData();
    return apiSuccess(data.stores, { total: data.stores.length });
  } catch (error) {
    return masterErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  await connection();
  const auth = await resolveAdminActor(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonObjectBody(request);
  if (!parsed.ok) {
    return apiError("BAD_REQUEST", "Body permintaan harus berupa objek JSON yang valid.", 400);
  }

  try {
    const store = await createStore(parsed.body, auth.actor);
    return apiSuccess(store, undefined, { status: 201 });
  } catch (error) {
    return masterErrorResponse(error);
  }
}
