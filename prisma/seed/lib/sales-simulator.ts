import { getCalendarFeatures } from "../../../src/lib/forecasting/features";
import type { SeedProduct } from "../data/products";
import type { SeedStore } from "../data/stores";
import { createSeededRandom, hashString } from "./random";

/** Jumlah minggu histori penjualan yang dibangkitkan (12 minggu terakhir, PRD tahap 1). */
export const SALES_HISTORY_WEEKS = 12;

export type WeeklySalesRecord = {
  storeCode: string;
  skuCode: string;
  weekNumber: number;
  /** Sisa stok akhir minggu sebelum restock yang sedang dipesan datang. */
  currentStock: number;
  /** qty_sold: unit terjual selama seminggu. */
  unitsSold: number;
  /** restock_ordered: unit restock yang masuk pada akhir minggu tersebut. */
  restockOrdered: number;
  recordedAt: Date;
};

/**
 * Menghasilkan tanggal akhir minggu (hari Minggu pukul 00.00 UTC) untuk
 * `totalWeeks` minggu terakhir, terurut dari yang paling lama.
 *
 * Memakai UTC agar tanggal tidak bergeser mengikuti timezone mesin/seeder;
 * dalam WITA (Denpasar) tanggal tersebut tetap tampil sebagai hari Minggu.
 *
 * Contoh: bila dijalankan Senin, 21 Desember 2026 → 4 Okt s.d. 20 Des 2026.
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
 * (Diekspor ulang dari modul fitur agar impor lama tetap berjalan.)
 */
export { getIsoWeekNumber } from "../../../src/lib/forecasting/features";

type SimulateSalesParams = {
  stores: SeedStore[];
  products: SeedProduct[];
  /** Tanggal akhir minggu (terurut menaik) hasil getWeekEndDates(). */
  weekEnds: Date[];
};

/**
 * Simulasi histori penjualan mingguan untuk setiap kombinasi toko × produk
 * (12 minggu) dengan pola tren, musiman (awal/akhir bulan & pekan hari raya),
 * variasi akhir pekan, dan siklus restock yang realistis.
 *
 * - Permintaan = dasar × faktor toko × tren × musiman kalender × noise.
 * - Penjualan tidak dapat melebihi stok tersedia (mencerminkan lost sales saat OOS).
 * - Restock dipesan di akhir minggu bila sisa stok di bawah titik pesan
 *   (safety stock + 30% kebutuhan minggu depan); target persediaan 1,35–2,1
 *   minggu kebutuhan + safety stock. `current_stock` yang dicatat adalah sisa
 *   stok SEBELUM restock tersebut datang, sehingga tingkat risiko OOS
 *   (Kritis/Sedang/Aman) bervariasi antar toko & produk.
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

      // Tren mingguan per kombinasi: -1,5% s.d. +3% per minggu.
      const weeklyTrend = -0.015 + random() * 0.045;
      // Fluktuasi musiman (amplitudo 3–7%, fase acak).
      const seasonalAmplitude = 0.03 + random() * 0.04;
      const seasonalPhase = random() * Math.PI * 2;
      // Target persediaan setelah restock: 1,35–2,1 minggu permintaan.
      const restockCoverage = 1.35 + random() * 0.75;
      // Fase siklus restock: setengah kombinasi berstok awal penuh, sisanya
      // berstok awal rendah sehingga siklus restock-nya bergeser satu minggu.
      const isEarlyCycle = random() < 0.5;
      // Sensitivitas terhadap pekan hari raya (penjualan naik 6–16%).
      const holidayLift = 0.06 + random() * 0.1;

      const expectedDemand = (weekIndex: number, weekEnd: Date) => {
        const calendar = getCalendarFeatures(weekEnd);
        // Awal bulan (gajian) & akhir bulan sedikit lebih ramai.
        const monthBoost = 1 + 0.05 * calendar.isEarlyMonth + 0.04 * calendar.isEndMonth;
        const holidayBoost = 1 + holidayLift * calendar.isHoliday;
        return (
          baseDemand *
          Math.max(0.5, 1 + weeklyTrend * weekIndex) *
          (1 + seasonalAmplitude * Math.sin(seasonalPhase + (weekIndex * Math.PI) / 4)) *
          monthBoost *
          holidayBoost
        );
      };

      let stock = 0;

      weekEnds.forEach((weekEnd, weekIndex) => {
        const expected = expectedDemand(weekIndex, weekEnd);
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

        // Realisasi penjualan dibatasi stok yang tersedia (lost sales bila OOS).
        const unitsSold = Math.min(potentialDemand, stock);
        stock -= unitsSold;

        // Keputusan restock di akhir minggu untuk menyambut minggu berikutnya.
        const nextExpected = expectedDemand(weekIndex + 1, weekEnds[weekIndex + 1] ?? weekEnd);
        const reorderPoint = product.safetyStock + 0.3 * nextExpected;
        let restockOrdered = 0;

        if (stock < reorderPoint) {
          const targetStock = Math.ceil(
            nextExpected * restockCoverage + product.safetyStock,
          );
          restockOrdered = Math.max(0, targetStock - stock);
        }

        // current_stock = sisa stok sebelum restock yang dipesan pada akhir minggu ini datang.
        records.push({
          storeCode: store.storeCode,
          skuCode: product.skuCode,
          weekNumber: getIsoWeekOf(weekEnd),
          currentStock: stock,
          unitsSold,
          restockOrdered,
          recordedAt: weekEnd,
        });

        // Restock datang menyambut minggu berikutnya.
        stock += restockOrdered;
      });
    }
  }

  return records;
}

/** Alias lokal agar tidak bentrok dengan re-export di atas. */
function getIsoWeekOf(date: Date): number {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const daysSinceYearStart = (target.getTime() - yearStart.getTime()) / 86_400_000;
  return Math.ceil((daysSinceYearStart + 1) / 7);
}
