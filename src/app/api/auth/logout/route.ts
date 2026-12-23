import { connection, type NextRequest } from "next/server";

import { apiSuccess } from "@/lib/api/response";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth/session";

/**
 * POST /api/auth/logout
 * Menghapus cookie sesi (logout).
 */
export async function POST(request: NextRequest) {
  await connection();

  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";

  const response = apiSuccess({ loggedOut: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions(isHttps),
    maxAge: 0,
  });

  return response;
}
