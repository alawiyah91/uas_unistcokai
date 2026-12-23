import type { SeedProduct } from "../data/products";
import type { SeedStore } from "../data/stores";
import { createSeededRandom, hashString } from "./random";

/** Jumlah minggu histori penjualan yang dibangkitkan (8 minggu terakhir). */
export const SALES_HISTORY_WEEKS = 8;

export type WeeklySalesRecord = {
  storeCode: string;
  skuCode: string;
  weekNumber: number;
  currentStock: number;
  unitsSold: number;
  recordedAt: Date;
};

/**
 * Menghasilkan tanggal akhir minggu (hari Minggu pukul 00.00 UTC) untuk
 * `totalWeeks` minggu terakhir, terurut dari yang paling lama.
 *
 * Memakai UTC agar tanggal tidak bergeser mengikuti timezone mesin/seeder;
 * dalam WITA (Denpasar) tanggal tersebut tetap tampil sebagai hari Minggu.
 *
 * Contoh: bila dijalankan Senin, 21 Desember 2026 → 1 Nov s.d. 20 Des 2026.
 */
export function getWeekEndDates(
  totalWeeks: number,
  referenceDate: Date = new Date(),
): Date[] {
  const anchor = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
    ),
  );

  // Mundur ke hari Minggu terakhir (getUTCDay(): 0 = Minggu).
  anchor.setUTCDate(anchor.getUTCDate() - anchor.getUTCDay());

  // Bila Minggu ini belum terlewati penuh, pakai Minggu sebelumnya.
  if (anchor.getTime() > referenceDate.getTime()) {
    anchor.setUTCDate(anchor.getUTCDate() - 7);
  }

  const dates: Date[] = [];
  for (let i = totalWeeks - 1; i >= 0; i--) {
    const date = new Date(anchor);
    date.setUTCDate(anchor.getUTCDate() - i * 7);
    dates.push(date);
  }
  return dates;
}

/**
 * Nomor minggu ISO-8601 (1–53) dari tanggal kalender UTC sebuah Date.
 */
export function getIsoWeekNumber(date: Date): number {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNumber = target.getUTCDay() || 7; // Senin = 1 ... Minggu = 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber); // Kamis di minggu yang sama

  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const daysSinceYearStart =
    (target.getTime() - yearStart.getTime()) / 86_400_000;

  return Math.ceil((daysSinceYearStart + 1) / 7);
}

type SimulateSalesParams = {
  stores: SeedStore[];
  products: SeedProduct[];
  /** Tanggal akhir minggu (terurut menaik) hasil getWeekEndDates(). */
  weekEnds: Date[];
};

/**
 * Simulasi histori penjualan mingguan untuk setiap kombinasi toko × produk.
 *
 * Model sederhana namun konsisten dengan kondisi lapangan:
 * - Permintaan = permintaan dasar × faktor ukuran toko × tren × musiman × noise.
 * - Stok awal minggu pertama cukup untuk beberapa minggu; separuh kombinasi
 *   memulai dengan stok awal rendah agar fase siklus restock-nya bervariasi.
 * - Penjualan tidak dapat melebihi stok tersedia (mencerminkan lost sales saat OOS).
 * - Restock dilakukan di akhir minggu bila sisa stok turun di bawah titik pesan
 *   (safety stock + 30% kebutuhan mingguan), dengan target persediaan 1,45–2,05
 *   minggu kebutuhan + safety stock. Siklus restock alami tiap ± 2 minggu.
 *
 * Semua keacakan memakai seed deterministik per kombinasi toko–produk.
 */
export function generateSalesHistory({
  stores,
  products,
  weekEnds,
}: SimulateSalesParams): WeeklySalesRecord[] {
  const records: WeeklySalesRecord[] = [];

  for (const store of stores) {
    for (const product of products) {
      const random = createSeededRandom(
        hashString(`${store.storeCode}:${product.skuCode}`),
      );

      const baseDemand = product.weeklyDemandBase * store.demandFactor;

      // Tren mingguan per kombinasi: -2% s.d. +2,5% per minggu.
      const weeklyTrend = -0.02 + random() * 0.045;
      // Fluktuasi musiman (amplitudo 3–7%, fase acak).
      const seasonalAmplitude = 0.03 + random() * 0.04;
      const seasonalPhase = random() * Math.PI * 2;
      // Target persediaan setelah restock: 1,45–2,05 minggu permintaan.
      const restockCoverage = 1.45 + random() * 0.6;
      // Fase siklus restock: setengah kombinasi berstok awal penuh, sisanya
      // berstok awal rendah sehingga siklus restock-nya bergeser satu minggu.
      // Hasil akhirnya: variasi tingkat prioritas restock yang seimbang.
      const isEarlyCycle = random() < 0.5;

      const expectedDemand = (weekIndex: number) =>
        baseDemand *
        Math.max(0.5, 1 + weeklyTrend * weekIndex) *
        (1 +
          seasonalAmplitude *
            Math.sin(seasonalPhase + (weekIndex * Math.PI) / 4));

      let stock = 0;

      weekEnds.forEach((weekEnd, weekIndex) => {
        const expected = expectedDemand(weekIndex);
        const noise = 1 + (random() * 2 - 1) * product.demandVolatility;
        const potentialDemand = Math.max(1, Math.round(expected * noise));

        // Stok awal minggu pertama (sudah termasuk hasil restock sebelumnya).
        if (weekIndex === 0) {
          const initialStockFactor = isEarlyCycle ? 1 : 0.55;
          stock = Math.ceil(
            potentialDemand * restockCoverage * initialStockFactor +
              product.safetyStock,
          );
        }

        // Realisasi penjualan dibatasi stok yang tersedia.
        const unitsSold = Math.min(potentialDemand, stock);
        stock -= unitsSold;

        records.push({
          storeCode: store.storeCode,
          skuCode: product.skuCode,
          weekNumber: getIsoWeekNumber(weekEnd),
          currentStock: stock,
          unitsSold,
          recordedAt: weekEnd,
        });

        // Keputusan restock di akhir minggu untuk menyambut minggu berikutnya.
        const nextExpected = expectedDemand(weekIndex + 1);
        const reorderPoint = product.safetyStock + 0.3 * nextExpected;

        if (stock < reorderPoint) {
          const targetStock = Math.ceil(
            nextExpected * restockCoverage + product.safetyStock,
          );
          stock = Math.max(stock, targetStock);
        }
      });
    }
  }

  return records;
}
