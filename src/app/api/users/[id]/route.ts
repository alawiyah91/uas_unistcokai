import { connection, type NextRequest } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { readJsonObjectBody } from "@/lib/api/request";
import { masterErrorResponse, parseIdParam, resolveAdminActor } from "@/lib/master/http";
import { deleteUser, updateUser } from "@/lib/master/service";

/**
 * PATCH  /api/users/[id] — perbarui akun (nama, email, peran, status, kata sandi opsional).
 * DELETE /api/users/[id] — nonaktifkan akun (soft delete; tidak bisa login, riwayat tetap ada).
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
    const user = await updateUser(id, parsed.body, auth.actor, auth.userId);
    return apiSuccess(user);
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
    const user = await deleteUser(id, auth.actor, auth.userId);
    return apiSuccess(user);
  } catch (error) {
    return masterErrorResponse(error);
  }
}
