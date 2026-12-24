import { connection, NextResponse, type NextRequest } from "next/server";

import { apiSuccess } from "@/lib/api/response";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth/session";

function isHttpsRequest(request: NextRequest): boolean {
  return (
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https"
  );
}

/**
 * URL tujuan redirect yang mempertahankan host yang dipakai pengguna
 * (mis. localhost:3000, IP LAN, atau domain Vercel) — bukan hostname internal
 * proses (`0.0.0.0`).
 */
function loginRedirectUrl(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  if (!host) return new URL("/login", request.url).toString();

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProto || request.nextUrl.protocol.replace(/:$/, "") || "http";
  return `${protocol}://${host}/login`;
}

function clearSessionCookie(response: NextResponse, request: NextRequest): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions(isHttpsRequest(request)),
    maxAge: 0,
    expires: new Date(0),
  });
}

/**
 * GET /api/auth/logout
 * Logout satu langkah untuk browser: hapus cookie sesi lalu langsung
 * redirect 303 ke /login. Dipakai tombol "Keluar" (`window.location.replace`)
 * sehingga tidak perlu menunggu dua kali perjalanan (hapus sesi + navigasi
 * client) — halaman login terbuka secepat satu request biasa.
 *
 * Cache-Control: no-store agar browser/proxy tidak pernah menyimpan respons ini.
 */
export async function GET(request: NextRequest) {
  await connection();

  const response = NextResponse.redirect(loginRedirectUrl(request), 303);
  clearSessionCookie(response, request);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * POST /api/auth/logout
 * Menghapus cookie sesi (logout) — dipakai integrasi/pengujian yang memanggil
 * API secara langsung. Respons JSON { data: { loggedOut: true } }.
 */
export async function POST(request: NextRequest) {
  await connection();

  const response = apiSuccess({ loggedOut: true });
  clearSessionCookie(response, request);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
