import { PrismaClient } from "@prisma/client";

/**
 * Prisma Client singleton.
 *
 * Pada mode development, Next.js melakukan hot-reload sehingga modul ini bisa
 * dievaluasi ulang berkali-kali. Menyimpan instance di `globalThis` mencegah
 * terbukanya koneksi SQLite baru setiap kali hot-reload.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
