import { connection, type NextRequest } from "next/server";

import { readJsonObjectBody } from "@/lib/api/request";
import { apiError, apiSuccess } from "@/lib/api/response";
import { verifyPassword } from "@/lib/auth/password";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getHomePathForRole,
  sessionCookieOptions,
  type SessionUser,
} from "@/lib/auth/session";
import { isRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

/**
 * POST /api/auth/login
 * Body: { email, password }
 * Memverifikasi kredensial (bcrypt) lalu memasang cookie sesi httpOnly.
 * Respons: { data: { user: SessionUser, redirectTo: "/admin" | "/sales" } }
 */
export async function POST(request: NextRequest) {
  await connection();

  const parsedBody = await readJsonObjectBody(request);
  if (!parsedBody.ok) {
    return apiError(
      "BAD_REQUEST",
      "Body permintaan harus berupa objek JSON yang valid.",
      400,
    );
  }

  const { body } = parsedBody;
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return apiError(
      "BAD_REQUEST",
      "Email dan kata sandi wajib diisi.",
      400,
    );
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    const passwordValid = user
      ? await verifyPassword(password, user.passwordHash)
      : false;

    if (!user || !passwordValid || !isRole(user.role)) {
      return apiError(
        "INVALID_CREDENTIALS",
        "Email atau kata sandi salah. Periksa kembali kredensial Anda.",
        401,
      );
    }

    if (!user.isActive) {
      return apiError(
        "ACCOUNT_INACTIVE",
        "Akun ini sudah dinonaktifkan oleh Admin. Hubungi Admin / Supervisor Distribusi.",
        403,
      );
    }

    const sessionUser: SessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    const token = createSessionToken(sessionUser);
    const isHttps =
      request.nextUrl.protocol === "https:" ||
      request.headers.get("x-forwarded-proto") === "https";

    const response = apiSuccess({
      user: sessionUser,
      redirectTo: getHomePathForRole(user.role),
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      ...sessionCookieOptions(isHttps),
    });

    return response;
  } catch (error) {
    console.error("[UniStock AI] Gagal memproses login:", error);
    return apiError("INTERNAL_ERROR", "Gagal memproses login. Coba lagi.", 500);
  }
}
