import { connection, type NextRequest } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { readJsonObjectBody } from "@/lib/api/request";
import { masterErrorResponse, resolveAdminActor } from "@/lib/master/http";
import { createProduct, getMasterData } from "@/lib/master/service";

/**
 * GET /api/products — daftar produk/SKU (termasuk nonaktif) untuk Admin.
 * POST /api/products — tambah produk baru (FR-02). Body: { skuCode, name, brand?,
 *   category, unitPrice, safetyStock }
 */
export async function GET(request: NextRequest) {
  await connection();
  const auth = await resolveAdminActor(request);
  if (!auth.ok) return auth.response;

  try {
    const data = await getMasterData();
    return apiSuccess(data.products, { total: data.products.length });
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
    const product = await createProduct(parsed.body, auth.actor);
    return apiSuccess(product, undefined, { status: 201 });
  } catch (error) {
    return masterErrorResponse(error);
  }
}
