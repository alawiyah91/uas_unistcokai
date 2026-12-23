import { timingSafeEqual } from "node:crypto";

import type { NextResponse } from "next/server";

import { apiError } from "../api/response";
import { ROLES } from "../constants";
import { getSessionUser } from "./session";

/** Header yang membawa API key Admin. */
export const ADMIN_API_KEY_HEADER = "x-api-key";

function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, "utf8");
  const bufferB = Buffer.from(b, "utf8");

  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

/** Mengambil API key dari header `x-api-key` atau `Authorization: Bearer <key>`. */
export function extractApiKey(request: Request): string | null {
  const headerKey = request.headers.get(ADMIN_API_KEY_HEADER)?.trim();
  if (headerKey) return headerKey;

  const authorization = request.headers.get("authorization");
  if (authorization?.toLowerCase().startsWith("bearer ")) {
    return authorization.slice("bearer ".length).trim() || null;
  }

  return null;
}

/**
 * Guard endpoint khusus Admin (F-04, F-05, F-07, aksi generate).
 *
 * Dua cara autentikasi yang diterima:
 *   1. Sesi login (cookie `unistock_session`) dengan `users.role === "admin"`.
 *   2. API key Admin pada header `x-api-key` atau `Authorization: Bearer <key>`
 *      (untuk integrasi/curl dan pengujian; nilainya dari env `ADMIN_API_KEY`).
 *
 * Cara pakai di route handler:
 *   const denied = await requireAdmin(request);
 *   if (denied) return denied;
 *
 * @returns `NextResponse` berisi galat 401/403/500 bila tidak berhak, atau `null` bila lolos.
 */
export async function requireAdmin(request: Request): Promise<NextResponse | null> {
  // 1) Sesi login
  const sessionUser = await getSessionUser();
  if (sessionUser) {
    if (sessionUser.role === ROLES.ADMIN) return null;
    return apiError(
      "FORBIDDEN",
      "Akses ditolak. Endpoint ini khusus Admin / Supervisor Distribusi.",
      403,
    );
  }

  // 2) API key Admin
  const expectedKey = process.env.ADMIN_API_KEY?.trim();
  if (!expectedKey) {
    return apiError(
      "SERVER_MISCONFIGURED",
      "ADMIN_API_KEY belum diatur di environment server.",
      500,
    );
  }

  const providedKey = extractApiKey(request);
  if (!providedKey || !safeEqual(providedKey, expectedKey)) {
    return apiError(
      "UNAUTHORIZED",
      "Akses ditolak. Silakan masuk sebagai Admin atau sertakan API key Admin yang valid pada header x-api-key.",
      401,
    );
  }

  return null;
}
