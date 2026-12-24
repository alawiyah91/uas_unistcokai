import type { PrismaClient } from "@prisma/client";

import { createPrismaClient } from "./prisma-client";

/**
 * Prisma Client singleton.
 *
 * Pada mode development, Next.js melakukan hot-reload sehingga modul ini bisa
 * dievaluasi ulang berkali-kali. Menyimpan instance di `globalThis` mencegah
 * terbukanya koneksi database baru setiap kali hot-reload.
 *
 * `createPrismaClient()` otomatis memilih SQLite lokal atau Turso/libSQL
 * (produksi Vercel) berdasarkan environment variable.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  createPrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
