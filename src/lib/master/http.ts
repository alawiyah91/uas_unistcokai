import type { NextResponse } from "next/server";

import { API_ADMIN_ACTOR, type ActivityActor } from "../activity/logger";
import { apiError } from "../api/response";
import { requireAdmin } from "../auth/admin";
import { getSessionUser } from "../auth/session";
import { MasterDataError } from "./service";

export type AdminActorResult =
  | { ok: true; actor: ActivityActor; userId: number | null }
  | { ok: false; response: NextResponse };

/** Guard API Admin (sesi Admin atau x-api-key) + pelaku untuk jejak audit. */
export async function resolveAdminActor(request: Request): Promise<AdminActorResult> {
  const denied = await requireAdmin(request);
  if (denied) return { ok: false, response: denied };

  const user = await getSessionUser();
  return {
    ok: true,
    actor: user ? { userId: user.id, userName: user.name, userRole: user.role } : API_ADMIN_ACTOR,
    userId: user?.id ?? null,
  };
}

/** Memetakan galat domain master data ke respons API standar. */
export function masterErrorResponse(error: unknown): NextResponse {
  if (error instanceof MasterDataError) {
    return apiError(error.code, error.message, error.status, error.details);
  }
  console.error("[UniStock AI] Gagal memproses data master:", error);
  return apiError("INTERNAL_ERROR", "Gagal memproses data master.", 500);
}

/** Parse parameter id dari path; null bila tidak valid. */
export function parseIdParam(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
