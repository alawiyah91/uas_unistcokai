/**
 * Utilitas tanggal "date-only" (tanpa jam) untuk route_date dan filter tanggal.
 *
 * Konvensi: tanggal disimpan sebagai Date pukul 00.00 UTC dan ditampilkan
 * sebagai string "YYYY-MM-DD" berdasarkan komponen UTC, sehingga tidak bergeser
 * mengikuti timezone mesin/server.
 */

/** Date -> "YYYY-MM-DD" (komponen UTC). */
export function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * "YYYY-MM-DD" -> Date pukul 00.00 UTC.
 * @returns `null` bila format salah atau tanggal tidak ada di kalender (mis. 2026-02-30).
 */
export function parseDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(Date.UTC(year, month - 1, day));
  const isValidCalendarDate =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;

  return isValidCalendarDate ? date : null;
}

/**
 * Tanggal hari ini pada zona waktu tertentu (default Asia/Makassar / WITA),
 * dikembalikan sebagai Date pukul 00.00 UTC.
 */
export function getTodayDateInTimeZone(
  timeZone = "Asia/Makassar",
  now: Date = new Date(),
): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  const today = parseDateOnly(`${part("year")}-${part("month")}-${part("day")}`);
  if (!today) {
    throw new Error(`Gagal menentukan tanggal hari ini untuk zona waktu ${timeZone}.`);
  }
  return today;
}
