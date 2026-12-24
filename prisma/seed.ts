/**
 * Seeder database UniStock AI.
 *
 * Menghasilkan data dummy realistis (sesuai PRD tahap 1):
 *   - 3 akun pengguna (1 Admin/Area Manager, 2 Sales Lapangan) dengan kata sandi ter-hash bcrypt
 *   - 25 toko/warung General Trade di Denpasar Selatan beserta koordinat GPS, tier & pemilik
 *   - 15 produk SKU Unilever (merek, kategori, harga satuan, safety stock)
 *   - 4.500 baris histori penjualan mingguan (25 toko × 15 produk × 12 minggu)
 *
 * Jalankan dengan:  npm run db:seed
 * (atau otomatis lewat: npm run db:setup / npm run db:reset)
 *
 * PERHATIAN: seeder ini mengosongkan seluruh tabel sebelum mengisi data baru.
 */
import { existsSync } from "node:fs";
import path from "node:path";

import type { Prisma, PrismaClient, User } from "@prisma/client";

import { hashPassword } from "../src/lib/auth/password";
import { createPrismaClient } from "../src/lib/prisma-client";
import { formatDate, formatNumber, formatRupiah } from "../src/lib/utils";
import { seedProducts } from "./seed/data/products";
import { seedStores } from "./seed/data/stores";
import { seedUsers } from "./seed/data/users";
import {
  SALES_HISTORY_WEEKS,
  generateSalesHistory,
  getIsoWeekNumber,
  getWeekEndDates,
} from "./seed/lib/sales-simulator";

/** Muat .env secara manual bila seeder dijalankan langsung via `tsx prisma/seed.ts`. */
function loadEnvIfNeeded(): void {
  if (process.env.DATABASE_URL) return;

  const envPath = path.resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;

  const processWithLoader = process as NodeJS.Process & {
    loadEnvFile?: (filePath: string) => void;
  };
  processWithLoader.loadEnvFile?.(envPath);
}

/** Kosongkan semua tabel (urutan anak → induk) dan reset AUTOINCREMENT SQLite. */
async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.visitStopLog.deleteMany(),
    prisma.visitStopItem.deleteMany(),
    prisma.visitRouteStop.deleteMany(),
    prisma.visitRoute.deleteMany(),
    prisma.activityLog.deleteMany(),
    prisma.predictionEvalSample.deleteMany(),
    prisma.restockPrediction.deleteMany(),
    prisma.predictionRun.deleteMany(),
    prisma.salesHistory.deleteMany(),
    prisma.store.deleteMany(),
    prisma.product.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  // Biarkan ID kembali mulai dari 1 setiap kali seeding.
  try {
    await prisma.$executeRawUnsafe("DELETE FROM sqlite_sequence");
  } catch {
    // Tabel sqlite_sequence belum ada (database baru) — tidak masalah.
  }
}

async function seedUsersData(prisma: PrismaClient): Promise<Map<string, User>> {
  const usersByEmail = new Map<string, User>();

  for (const seedUser of seedUsers) {
    const email = seedUser.email.toLowerCase();
    const user = await prisma.user.create({
      data: {
        name: seedUser.name,
        email,
        passwordHash: await hashPassword(seedUser.password),
        role: seedUser.role,
      },
    });
    usersByEmail.set(email, user);
  }

  return usersByEmail;
}

async function seedProductsData(prisma: PrismaClient): Promise<Map<string, number>> {
  await prisma.product.createMany({
    data: seedProducts.map((product) => ({
      skuCode: product.skuCode,
      name: product.name,
      brand: product.brand,
      category: product.category,
      unitPrice: product.unitPrice,
      safetyStock: product.safetyStock,
    })),
  });

  const products = await prisma.product.findMany({
    select: { id: true, skuCode: true },
  });

  return new Map(products.map((product) => [product.skuCode, product.id]));
}

async function seedStoresData(
  prisma: PrismaClient,
  usersByEmail: Map<string, User>,
): Promise<Map<string, number>> {
  await prisma.store.createMany({
    data: seedStores.map((store) => ({
      storeCode: store.storeCode,
      name: store.name,
      ownerName: store.ownerName,
      address: store.address,
      latitude: store.latitude,
      longitude: store.longitude,
      tier: store.tier,
      assignedSalesId: store.assignedSalesEmail
        ? (usersByEmail.get(store.assignedSalesEmail.toLowerCase())?.id ?? null)
        : null,
    })),
  });

  const stores = await prisma.store.findMany({
    select: { id: true, storeCode: true },
  });

  return new Map(stores.map((store) => [store.storeCode, store.id]));
}

async function seedSalesHistoryData(
  prisma: PrismaClient,
  storeIdByCode: Map<string, number>,
  productIdBySku: Map<string, number>,
): Promise<{ count: number; totalUnitsSold: number; totalRevenue: number }> {
  const weekEnds = getWeekEndDates(SALES_HISTORY_WEEKS);
  const weeklyRecords = generateSalesHistory({
    stores: seedStores,
    products: seedProducts,
    weekEnds,
  });

  const priceBySku = new Map(
    seedProducts.map((product) => [product.skuCode, product.unitPrice]),
  );

  const rows: Prisma.SalesHistoryCreateManyInput[] = weeklyRecords.map(
    (record) => {
      const storeId = storeIdByCode.get(record.storeCode);
      const productId = productIdBySku.get(record.skuCode);

      if (storeId === undefined || productId === undefined) {
        throw new Error(
          `Data referensi tidak ditemukan untuk ${record.storeCode} / ${record.skuCode}`,
        );
      }

      return {
        storeId,
        productId,
        weekNumber: record.weekNumber,
        currentStock: record.currentStock,
        unitsSold: record.unitsSold,
        restockOrdered: record.restockOrdered,
        recordedAt: record.recordedAt,
      };
    },
  );

  const { count } = await prisma.salesHistory.createMany({ data: rows });

  const totalUnitsSold = weeklyRecords.reduce(
    (total, record) => total + record.unitsSold,
    0,
  );
  const totalRevenue = weeklyRecords.reduce(
    (total, record) =>
      total + record.unitsSold * (priceBySku.get(record.skuCode) ?? 0),
    0,
  );

  return { count, totalUnitsSold, totalRevenue };
}

function printSummary(
  stats: {
    storeCount: number;
    productCount: number;
    salesHistoryCount: number;
    totalUnitsSold: number;
    totalRevenue: number;
    periodStart: Date;
    periodEnd: Date;
    weekNumbers: number[];
  },
): void {
  console.log("\nSeeder UniStock AI selesai — data dummy berhasil dibuat.\n");
  console.log("Akun demo (email / kata sandi):");
  for (const user of seedUsers) {
    console.log(`  - ${user.email} / ${user.password}  [${user.role}]`);
  }
  console.log("\nRingkasan data:");
  console.log(`  - Toko                 : ${stats.storeCount}`);
  console.log(`  - Produk               : ${stats.productCount}`);
  console.log(
    `  - Histori penjualan    : ${formatNumber(stats.salesHistoryCount)} baris` +
      ` (${stats.storeCount} toko x ${stats.productCount} produk x ${SALES_HISTORY_WEEKS} minggu)`,
  );
  console.log(
    `  - Periode              : ${formatDate(stats.periodStart)} s.d. ${formatDate(stats.periodEnd)}` +
      ` (minggu ISO ${stats.weekNumbers[0]}–${stats.weekNumbers[stats.weekNumbers.length - 1]})`,
  );
  console.log(`  - Total unit terjual   : ${formatNumber(stats.totalUnitsSold)} unit`);
  console.log(`  - Estimasi nilai jual  : ${formatRupiah(stats.totalRevenue)}`);
  console.log("");
}

async function main(): Promise<void> {
  loadEnvIfNeeded();

  // Otomatis memakai Turso/libSQL bila TURSO_DATABASE_URL diisi, atau SQLite lokal.
  const prisma = createPrismaClient({ log: ["error"] });

  try {
    console.log("Mengosongkan tabel lama...");
    await resetDatabase(prisma);

    const usersByEmail = await seedUsersData(prisma);
    const productIdBySku = await seedProductsData(prisma);
    const storeIdByCode = await seedStoresData(prisma, usersByEmail);
    const sales = await seedSalesHistoryData(
      prisma,
      storeIdByCode,
      productIdBySku,
    );

    const weekEnds = getWeekEndDates(SALES_HISTORY_WEEKS);

    printSummary({
      storeCount: storeIdByCode.size,
      productCount: productIdBySku.size,
      salesHistoryCount: sales.count,
      totalUnitsSold: sales.totalUnitsSold,
      totalRevenue: sales.totalRevenue,
      periodStart: weekEnds[0],
      periodEnd: weekEnds[weekEnds.length - 1],
      weekNumbers: weekEnds.map(getIsoWeekNumber),
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Seeder gagal dijalankan:", error);
  process.exitCode = 1;
});
