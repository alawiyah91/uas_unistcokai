import { connection, NextResponse } from "next/server";

import { APP_NAME } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/health
 * Pemeriksaan kesehatan aplikasi + koneksi database.
 * Selalu dievaluasi saat request (tidak di-cache).
 */
export async function GET() {
  await connection();

  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;

    return NextResponse.json({
      status: "ok",
      app: APP_NAME,
      database: "connected",
      latencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[UniStock AI] Health check gagal:", error);

    return NextResponse.json(
      {
        status: "error",
        app: APP_NAME,
        database: "disconnected",
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
