import { createHmac, timingSafeEqual } from "node:crypto";

import { ROLES, isRole, type Role } from "../constants";

/**
 * Token sesi F-01: cookie httpOnly berisi token bertanda tangan HMAC-SHA256
 * (stateless, tanpa tabel sesi). Format: base64url(payload).signature
 *
 * Modul ini murni (tanpa next/headers) agar dapat dipakai di Server Component,
 * Route Handler, maupun Proxy (src/proxy.ts).
 */

export const SESSION_COOKIE_NAME = "unistock_session";
/** Umur sesi: 8 jam. */
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
};

type SessionPayload = SessionUser & {
  iat: number;
  exp: number;
};

function getSecret(): string {
  const secret =
    process.env.AUTH_SECRET?.trim() ||
    process.env.ADMIN_API_KEY?.trim() ||
    "unistock-dev-only-fallback-secret";

  if (secret.length < 16) {
    throw new Error("AUTH_SECRET terlalu pendek (minimal 16 karakter).");
  }
  return secret;
}

function sign(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

/** Membuat token sesi bertanda tangan untuk seorang pengguna. */
export function createSessionToken(
  user: SessionUser,
  now: Date = new Date(),
): string {
  const issuedAt = Math.floor(now.getTime() / 1000);
  const payload: SessionPayload = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    iat: issuedAt,
    exp: issuedAt + SESSION_MAX_AGE_SECONDS,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${encodedPayload}.${sign(encodedPayload, getSecret())}`;
}

/**
 * Memverifikasi token sesi (tanda tangan + masa berlaku).
 * @returns data pengguna, atau `null` bila token tidak valid/kedaluwarsa.
 */
export function verifySessionToken(
  token: string | null | undefined,
  now: Date = new Date(),
): SessionUser | null {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  let secret: string;
  try {
    secret = getSecret();
  } catch {
    return null;
  }

  const expectedSignature = sign(encodedPayload, secret);
  const providedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;

    if (
      typeof payload.id !== "number" ||
      typeof payload.name !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string" ||
      !isRole(payload.role) ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    if (payload.exp * 1000 <= now.getTime()) return null;

    return {
      id: payload.id,
      name: payload.name,
      email: payload.email,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

/** Opsi cookie sesi. `secure` diisi true bila request berjalan di atas HTTPS. */
export function sessionCookieOptions(secure = false) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

/** Halaman awal setelah login sesuai peran pengguna. */
export function getHomePathForRole(role: Role): "/admin" | "/sales" {
  return role === ROLES.ADMIN ? "/admin" : "/sales";
}
