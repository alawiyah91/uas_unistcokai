import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AppShell } from "@/components/layout/app-shell";
import { getSessionUser } from "@/lib/auth/session";
import { ROLES } from "@/lib/constants";

// Ruang terautentikasi: render per request (cek sesi + data live), boleh blocking.
export const instant = false;

/** Layout ruang Sales: wajib sesi login dengan role "sales". */
export default async function SalesLayout({ children }: { children: ReactNode }) {
  await connection();

  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== ROLES.SALES) redirect("/admin");

  return (
    <AppShell variant="sales" user={user}>
      {children}
    </AppShell>
  );
}
