/**
 * Menyiapkan skema database Turso/libSQL (produksi Vercel).
 *
 * Skrip membaca TURSO_DATABASE_URL & TURSO_AUTH_TOKEN, lalu menjalankan seluruh
 * file migrasi di prisma/migrations/<timestamp>_<nama>/migration.sql terhadap
 * database remote (tanpa mengubah database SQLite lokal).
 *
 * Pemakaian (PowerShell):
 *   $env:TURSO_DATABASE_URL="libsql://..."; $env:TURSO_AUTH_TOKEN="..."; npm run db:turso
 * Lanjutkan dengan seeder: npm run db:seed (dengan env yang sama).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { createClient } from "@libsql/client";

async function main() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!url) {
    console.error("TURSO_DATABASE_URL belum diatur. Skrip ini hanya untuk database Turso/libSQL remote.");
    process.exitCode = 1;
    return;
  }

  const client = createClient({ url, authToken });

  try {
    const existing = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'",
    );
    if (existing.rows.length > 0) {
      console.log("Skema sudah ada di database remote (tabel users ditemukan). Migrasi dilewati.");
    } else {
      const migrationsDir = path.resolve(process.cwd(), "prisma", "migrations");
      const folders = readdirSync(migrationsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
        .map((entry) => entry.name)
        .sort();

      for (const folder of folders) {
        const file = path.join(migrationsDir, folder, "migration.sql");
        if (!existsSync(file)) continue;
        console.log(`Menerapkan migrasi ${folder} ...`);
        await client.executeMultiple(readFileSync(file, "utf8"));
      }
    }

    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    console.log(
      "Tabel di database remote:",
      tables.rows.map((row) => String(row.name)).join(", "),
    );
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error("Gagal menyiapkan database remote:", error);
  process.exitCode = 1;
});
