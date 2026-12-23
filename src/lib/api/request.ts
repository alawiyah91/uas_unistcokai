/** Helper parsing input request untuk API route. */

/**
 * Parse query/body integer positif.
 * @returns `undefined` bila parameter tidak diberikan/kosong, `null` bila tidak valid.
 */
export function parsePositiveIntParam(raw: string | null | undefined): number | undefined | null {
  if (raw === null || raw === undefined) return undefined;

  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  if (!/^\d+$/.test(trimmed)) return null;

  const value = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export type JsonObjectBodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false };

/**
 * Membaca body JSON yang harus berupa objek.
 * Body kosong diperlakukan sebagai objek kosong `{}`.
 */
export async function readJsonObjectBody(
  request: Request,
): Promise<JsonObjectBodyResult> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false };
  }

  if (text.trim() === "") return { ok: true, body: {} };

  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}
