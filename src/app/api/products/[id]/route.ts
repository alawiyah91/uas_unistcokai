import { connection, type NextRequest } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { readJsonObjectBody } from "@/lib/api/request";
import { masterErrorResponse, parseIdParam, resolveAdminActor } from "@/lib/master/http";
import { deleteProduct, updateProduct } from "@/lib/master/service";

/**
 * PATCH  /api/products/[id] — perbarui produk/SKU (FR-02).
 * DELETE /api/products/[id] — nonaktifkan produk (soft delete; riwayat tetap tersimpan).
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  const auth = await resolveAdminActor(request);
  if (!auth.ok) return auth.response;

  const id = parseIdParam((await context.params).id);
  if (id === null) return apiError("BAD_REQUEST", 'Parameter "id" harus bilangan bulat positif.', 400);

  const parsed = await readJsonObjectBody(request);
  if (!parsed.ok) {
    return apiError("BAD_REQUEST", "Body permintaan harus berupa objek JSON yang valid.", 400);
  }

  try {
    const product = await updateProduct(id, parsed.body, auth.actor);
    return apiSuccess(product);
  } catch (error) {
    return masterErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  const auth = await resolveAdminActor(request);
  if (!auth.ok) return auth.response;

  const id = parseIdParam((await context.params).id);
  if (id === null) return apiError("BAD_REQUEST", 'Parameter "id" harus bilangan bulat positif.', 400);

  try {
    const product = await deleteProduct(id, auth.actor);
    return apiSuccess(product);
  } catch (error) {
    return masterErrorResponse(error);
  }
}
