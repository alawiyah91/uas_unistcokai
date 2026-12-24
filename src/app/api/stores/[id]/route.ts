import { connection, type NextRequest } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { readJsonObjectBody } from "@/lib/api/request";
import { masterErrorResponse, parseIdParam, resolveAdminActor } from "@/lib/master/http";
import { deleteStore, updateStore } from "@/lib/master/service";

/**
 * PATCH  /api/stores/[id] — perbarui data toko (FR-02).
 * DELETE /api/stores/[id] — nonaktifkan toko (soft delete; riwayat tetap tersimpan).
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
    const store = await updateStore(id, parsed.body, auth.actor);
    return apiSuccess(store);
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
    const store = await deleteStore(id, auth.actor);
    return apiSuccess(store);
  } catch (error) {
    return masterErrorResponse(error);
  }
}
