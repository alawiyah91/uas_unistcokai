import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Jejak audit (append-only) untuk seluruh pembaruan data UniStock AI:
 * generate prediksi, generate/arsip rute, dan pencatatan kunjungan.
 *
 * Setiap entri menyimpan pelaku (user atau API Admin), aksi, ringkasan yang
 * mudah dibaca, dan metadata JSON untuk detail perubahan.
 */

export type ActivityActor = {
  userId?: number | null;
  userName?: string | null;
  userRole?: string | null;
};

/** Aktor bawaan ketika endpoint Admin dipanggil memakai API key (bukan sesi). */
export const API_ADMIN_ACTOR: ActivityActor = {
  userId: null,
  userName: "API Admin (x-api-key)",
  userRole: "admin",
};

/** Aktor sistem (mis. proses internal tanpa pengguna). */
export const SYSTEM_ACTOR: ActivityActor = {
  userId: null,
  userName: "Sistem",
  userRole: null,
};

/** PrismaClient biasa maupun transaction client (`tx`) sama-sama bisa menulis log. */
export type ActivityClient = PrismaClient | Prisma.TransactionClient;

export type ActivityInput = {
  actor?: ActivityActor;
  /** Kode aksi, mis. "prediction.generate", "route.generate", "route.archive", "visit.update". */
  action: string;
  entityType?: string | null;
  entityId?: number | null;
  summary: string;
  /** Detail terstruktur; akan disimpan sebagai JSON string. */
  metadata?: unknown;
};

/** Menulis satu baris activity_logs. Panggil di dalam transaksi yang sama dengan perubahan datanya. */
export async function logActivity(
  client: ActivityClient,
  input: ActivityInput,
): Promise<void> {
  const actor = input.actor ?? SYSTEM_ACTOR;

  await client.activityLog.create({
    data: {
      userId: actor.userId ?? null,
      userName: actor.userName ?? "Sistem",
      userRole: actor.userRole ?? null,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      summary: input.summary,
      metadata:
        input.metadata === undefined ? null : JSON.stringify(input.metadata),
    },
  });
}
