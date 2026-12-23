import { NextResponse, type NextRequest } from "next/server";

import {
  SESSION_COOKIE_NAME,
  getHomePathForRole,
  verifySessionToken,
} from "@/lib/auth/token";
import { ROLES } from "@/lib/constants";

/**
 * Proxy (pengganti middleware di Next.js 16) — penjaga rute halaman F-01:
 *   - /admin/**  : wajib sesi role "admin"
 *   - /sales/**  : wajib sesi role "sales"
 *   - /login     : pengguna yang sudah login diarahkan ke ruangnya
 *
 * Redirect di sini berupa HTTP 307 asli. Layout & page tetap memeriksa sesi
 * lagi sebagai lapisan pertahanan kedua.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const user = verifySessionToken(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
  );

  if (pathname === "/login") {
    if (user) {
      return NextResponse.redirect(
        new URL(getHomePathForRole(user.role), request.url),
      );
    }
    return NextResponse.next();
  }

  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  const isSalesArea = pathname === "/sales" || pathname.startsWith("/sales/");
  if (!isAdminArea && !isSalesArea) return NextResponse.next();

  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (isAdminArea && user.role !== ROLES.ADMIN) {
    return NextResponse.redirect(new URL("/sales", request.url));
  }

  if (isSalesArea && user.role !== ROLES.SALES) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/admin", "/admin/:path*", "/sales", "/sales/:path*"],
};
