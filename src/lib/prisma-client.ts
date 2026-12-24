import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { PrismaClient } from "@prisma/client";

/**
 * Factory Prisma Client yang mendukung dua mode database:
 *
 * 1. **Turso / libSQL (produksi di Vercel)** — aktif bila `TURSO_DATABASE_URL`
 *    diisi (disediakan integrasi Vercel Marketplace), atau `DATABASE_URL`
 *    berbentuk `libsql://` / `https://`. Koneksi memakai driver adapter
 *    `@prisma/adapter-libsql` + token `TURSO_AUTH_TOKEN`.
 * 2. **SQLite lokal (pengembangan)** — `DATABASE_URL="file:./dev.db"`, memakai
 *    engine Prisma biasa tanpa adapter.
 */

type PrismaLogLevel = "query" | "info" | "warn" | "error";

function resolveRemoteDatabase(): { url: string; authToken?: string } | null {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const authToken =
    process.env.TURSO_AUTH_TOKEN?.trim() ||
    process.env.DATABASE_AUTH_TOKEN?.trim() ||
    undefined;

  if (tursoUrl) return { url: tursoUrl, authToken };

  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  if (/^(libsql|https?):\/\//i.test(databaseUrl)) {
    return { url: databaseUrl, authToken };
  }

  return null;
}

export function createPrismaClient(
  options: { log?: PrismaLogLevel[] } = {},
): PrismaClient {
  const remote = resolveRemoteDatabase();

  if (remote) {
    const adapter = new PrismaLibSQL({
      url: remote.url,
      authToken: remote.authToken,
    });
    return new PrismaClient({
      adapter,
      ...(options.log ? { log: options.log } : {}),
    });
  }

  return new PrismaClient(options.log ? { log: options.log } : undefined);
}
