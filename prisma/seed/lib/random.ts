/**
 * Utilitas angka acak deterministik untuk seeder.
 *
 * Dengan seed yang tetap, data dummy yang dihasilkan selalu sama di setiap
 * eksekusi (reproducible) — penting agar hasil pengujian model AI konsisten.
 */

/** Hash string → bilangan bulat 32-bit (FNV-1a). Dipakai sebagai seed PRNG. */
export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * PRNG mulberry32: cepat, ringan, dan cukup baik untuk data simulasi.
 * Mengembalikan fungsi yang menghasilkan angka pseudo-acak di rentang [0, 1).
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
