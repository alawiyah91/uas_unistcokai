import { NextResponse } from "next/server";

/**
 * Bentuk respons standar untuk seluruh API route UniStock AI:
 *   sukses -> { data, meta? }
 *   gagal  -> { error: { code, message, details? } }
 */

export type ApiSuccessInit = {
  status?: number;
};

/** Membuat respons sukses JSON. `meta` hanya disertakan bila diberikan. */
export function apiSuccess<TData, TMeta = undefined>(
  data: TData,
  meta?: TMeta,
  init?: ApiSuccessInit,
): NextResponse {
  const body =
    meta === undefined ? { data } : { data, meta };

  return NextResponse.json(body, { status: init?.status ?? 200 });
}

/** Membuat respons galat JSON dengan kode & status HTTP yang konsisten. */
export function apiError(
  code: string,
  message: string,
  status: number,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details === undefined ? {} : { details }),
      },
    },
    { status },
  );
}
