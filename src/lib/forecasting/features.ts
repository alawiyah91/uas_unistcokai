/**
 * Rekayasa fitur (feature engineering) untuk model Random Forest Regressor
 * deret waktu (PRD 6.1): lag penjualan mingguan, rata-rata bergerak, tren,
 * dan indikator musiman (awal/akhir bulan serta hari raya).
 *
 * Semua fungsi murni & deterministik — dipakai bersama oleh seeder (simulasi
 * histori) dan layanan prediksi restock.
 */

export type CalendarFeatures = {
  /** Posisi minggu dalam bulan (1–5) yang dipetakan ke gelombang sinus. */
  weekOfMonthSin: number;
  weekOfMonthCos: number;
  /** 1 bila target jatuh di 10 hari pertama bulan (gajian/awal bulan). */
  isEarlyMonth: number;
  /** 1 bila target jatuh di 7 hari terakhir bulan (akhir bulan). */
  isEndMonth: number;
  /** 1 bila target berada pada pekan hari raya / libur panjang. */
  isHoliday: number;
  /** Nomor minggu dalam setahun (1–53), dipakai untuk tren musiman tahunan. */
  weekOfYearSin: number;
  weekOfYearCos: number;
};

/** Jendela pekan hari raya (bulan 1–12, tanggal) — berlaku setiap tahun. */
const HOLIDAY_WINDOWS: ReadonlyArray<{
  label: string;
  start: [number, number];
  end: [number, number];
}> = [
  { label: "Natal & Tahun Baru", start: [12, 20], end: [1, 5] },
  { label: "Idul Fitri", start: [3, 18], end: [3, 24] },
  { label: "HUT Kemerdekaan RI", start: [8, 15], end: [8, 19] },
  { label: "Galungan & Kuningan", start: [4, 12], end: [4, 26] },
  { label: "Idul Adha", start: [5, 25], end: [5, 31] },
];

/**
 * Apakah tanggal (akhir pekan target) termasuk pekan hari raya / libur panjang.
 * Perbandingan memakai tanggal kalender UTC agar konsisten di semua zona waktu.
 */
export function isHolidayWeek(recordedAt: Date | string): boolean {
  const date = typeof recordedAt === "string" ? new Date(recordedAt) : recordedAt;
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();

  for (const window of HOLIDAY_WINDOWS) {
    const [startMonth, startDay] = window.start;
    const [endMonth, endDay] = window.end;

    // Jendela yang melewati pergantian tahun (mis. 20 Des – 5 Jan).
    if (startMonth > endMonth) {
      if (month === startMonth && day >= startDay) return true;
      if (month === endMonth && day <= endDay) return true;
      if (month > startMonth || month < endMonth) return true;
    } else if (
      (month === startMonth && day >= startDay) ||
      (month === endMonth && day <= endDay) ||
      (month > startMonth && month < endMonth)
    ) {
      return true;
    }
  }
  return false;
}

/** Nomor minggu ISO-8601 (1–53) dari tanggal kalender UTC. */
export function getIsoWeekNumber(date: Date): number {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNumber = target.getUTCDay() || 7; // Senin = 1 ... Minggu = 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);

  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const daysSinceYearStart = (target.getTime() - yearStart.getTime()) / 86_400_000;
  return Math.ceil((daysSinceYearStart + 1) / 7);
}

/**
 * Fitur kalender untuk sebuah tanggal target (minggu yang diprediksi).
 * Indikator musiman ini yang membedakan pola awal bulan / akhir bulan / hari raya.
 */
export function getCalendarFeatures(recordedAt: Date | string): CalendarFeatures {
  const date = typeof recordedAt === "string" ? new Date(recordedAt) : recordedAt;
  const day = date.getUTCDate();

  // Minggu ke berapa dalam bulan (1..5) berdasarkan tanggal akhir pekan.
  const weekOfMonth = Math.min(5, Math.max(1, Math.ceil(day / 7)));
  const weekOfYear = getIsoWeekNumber(date);

  return {
    weekOfMonthSin: Math.sin((2 * Math.PI * weekOfMonth) / 5),
    weekOfMonthCos: Math.cos((2 * Math.PI * weekOfMonth) / 5),
    isEarlyMonth: day <= 10 ? 1 : 0,
    isEndMonth: day >= 23 ? 1 : 0,
    isHoliday: isHolidayWeek(date) ? 1 : 0,
    weekOfYearSin: Math.sin((2 * Math.PI * weekOfYear) / 52),
    weekOfYearCos: Math.cos((2 * Math.PI * weekOfYear) / 52),
  };
}
