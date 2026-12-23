import { redirect } from "next/navigation";

// Situs publik sudah dihapus: akar situs langsung diarahkan ke halaman login.
export const instant = false;

/**
 * Halaman pertama website adalah halaman login.
 * Pengunjung tanpa sesi tetap di /login; pengguna yang sudah memiliki sesi
 * akan diteruskan Proxy (/login) ke ruang Admin atau Sales sesuai perannya.
 */
export default async function RootPage() {
  redirect("/login");
}
