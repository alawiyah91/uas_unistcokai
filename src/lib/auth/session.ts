import { cookies } from "next/headers";

import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
  type SessionUser,
} from "./token";

// Definisi token & opsi cookie ada di ./token (murni, juga dipakai Proxy).
export {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  getHomePathForRole,
  sessionCookieOptions,
  verifySessionToken,
} from "./token";
export type { SessionUser } from "./token";

/** Membaca & memverifikasi sesi dari cookie request (server component / route handler). */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}
