import { connection, type NextRequest } from "next/server";

import { apiError, apiSuccess } from "@/lib/api/response";
import { readJsonObjectBody } from "@/lib/api/request";
import { masterErrorResponse, resolveAdminActor } from "@/lib/master/http";
import { createUser, getMasterData } from "@/lib/master/service";

/**
 * GET /api/users — daftar akun pengguna (termasuk nonaktif) untuk Admin (FR-02).
 * POST /api/users — tambah akun baru. Body: { name, email, password, role? }
 */
export async function GET(request: NextRequest) {
  await connection();
  const auth = await resolveAdminActor(request);
  if (!auth.ok) return auth.response;

  try {
    const data = await getMasterData();
    return apiSuccess(data.users, { total: data.users.length });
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
    const user = await createUser(parsed.body, auth.actor);
    return apiSuccess(user, undefined, { status: 201 });
  } catch (error) {
    return masterErrorResponse(error);
  }
}
