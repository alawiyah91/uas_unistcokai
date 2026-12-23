/** Utilitas angka yang dipakai bersama modul forecasting & routing. */

/** Membulatkan angka ke sejumlah digit desimal tertentu. */
export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
