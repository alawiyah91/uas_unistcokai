/**
 * Menyiapkan / memigrasikan skema database Turso/libSQL (produksi Vercel).
 *
 * Skrip membaca TURSO_DATABASE_URL & TURSO_AUTH_TOKEN, lalu menerapkan file
 * migrasi di prisma/migrations/<timestamp>_<nama>/migration.sql yang BELUM
 * pernah diterapkan ke database remote. Daftar migrasi yang sudah jalan dicatat
 * di tabel `_app_migrations`, sehingga penambahan migrasi baru bersifat
 * inkremental (tidak menghapus data).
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
    await client.execute(
      "CREATE TABLE IF NOT EXISTS _app_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))",
    );

    const migrationsDir = path.resolve(process.cwd(), "prisma", "migrations");
    const folders = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
      .map((entry) => entry.name)
      .sort();

    const applied = await client.execute("SELECT name FROM _app_migrations");
    const appliedNames = new Set(applied.rows.map((row) => String(row.name)));

    // Database lama yang dibuat sebelum tabel _app_migrations ada: anggap
    // migrasi yang tabel utamanya sudah ada sebagai sudah diterapkan.
    const legacyTables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    const tableNames = new Set(legacyTables.rows.map((row) => String(row.name)));

    for (const folder of folders) {
      if (appliedNames.has(folder)) {
        console.log(`= Migrasi ${folder} sudah pernah diterapkan (skip).`);
        continue;
      }

      const file = path.join(migrationsDir, folder, "migration.sql");
      if (!existsSync(file)) continue;
      const sql = readFileSync(file, "utf8");

      // Deteksi database lama: jika SEMUA tabel yang dibuat migrasi ini sudah
      // ada, cukup catat sebagai diterapkan tanpa menjalankan ulang DDL.
      const createdTables = [...sql.matchAll(/CREATE TABLE\s+"?(\w+)"?/gi)].map(
        (match) => match[1],
      );
      const alreadyReflected =
        createdTables.length > 0 &&
        createdTables.every((table) => tableNames.has(table)) &&
        tableNames.has("users");

      if (alreadyReflected) {
        console.log(`= Migrasi ${folder} terdeteksi sudah ada di database lama (dicatat, skip DDL).`);
      } else {
        console.log(`+ Menerapkan migrasi ${folder} ...`);
        await client.executeMultiple(sql);
      }

      await client.execute({
        sql: "INSERT OR IGNORE INTO _app_migrations (name) VALUES (?)",
        args: [folder],
      });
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
