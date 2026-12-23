import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { getSessionUser } from "@/lib/auth/session";
import { ROLES } from "@/lib/constants";

// Ruang terautentikasi: render per request (cek sesi + data live), boleh blocking.
export const instant = false;

/** Layout ruang Admin: wajib sesi login dengan role "admin". */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await connection();

  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== ROLES.ADMIN) redirect("/sales");

  return (
    <AppShell variant="admin" user={user}>
      {children}
    </AppShell>
  );
}
