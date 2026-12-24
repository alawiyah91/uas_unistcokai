import { logActivity, type ActivityActor } from "../activity/logger";
import { hashPassword } from "../auth/password";
import { ALL_ROLES, ROLES, isRole, type Role } from "../constants";
import { prisma } from "../prisma";

/**
 * Layanan FR-02 — Manajemen Data Master (CRUD Produk, Toko/Warung, Akun Sales).
 *
 * Penghapusan selalu bersifat SOFT DELETE (`is_active = false`) agar seluruh
 * riwayat penjualan, prediksi, rute, dan kunjungan yang merujuk data tersebut
 * tetap utuh. Setiap perubahan dicatat di activity_logs (append-only).
 */

export type MasterErrorCode = "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" | "FORBIDDEN";

export class MasterDataError extends Error {
  constructor(
    readonly code: MasterErrorCode,
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "MasterDataError";
  }
}

export const STORE_TIERS = ["Platinum", "Gold", "Silver"] as const;
export type StoreTier = (typeof STORE_TIERS)[number];

// ---------------------------------------------------------------------------
// Tipe baris untuk UI & API
// ---------------------------------------------------------------------------
export type MasterStore = {
  id: number;
  storeCode: string;
  name: string;
  ownerName: string | null;
  address: string;
  latitude: number;
  longitude: number;
  tier: string | null;
  isActive: boolean;
  assignedSalesId: number | null;
  assignedSalesName: string | null;
  historyRows: number;
};

export type MasterProduct = {
  id: number;
  skuCode: string;
  name: string;
  brand: string | null;
  category: string;
  unitPrice: number;
  safetyStock: number;
  isActive: boolean;
  historyRows: number;
};

export type MasterUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  assignedStoreCount: number;
};

export type MasterData = {
  stores: MasterStore[];
  products: MasterProduct[];
  users: MasterUser[];
  categories: string[];
};

// ---------------------------------------------------------------------------
// Validasi input
// ---------------------------------------------------------------------------
type Body = Record<string, unknown>;

function badRequest(message: string): never {
  throw new MasterDataError("BAD_REQUEST", message, 400);
}

function requiredString(body: Body, field: string, label: string, min = 1, max = 200): string {
  const value = body[field];
  if (typeof value !== "string") badRequest(`${label} wajib diisi berupa teks.`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    badRequest(`${label} harus ${min}–${max} karakter.`);
  }
  return trimmed;
}

function optionalString(body: Body, field: string, label: string, max = 200): string | null | undefined {
  if (body[field] === undefined) return undefined;
  if (body[field] === null) return null;
  if (typeof body[field] !== "string") badRequest(`${label} harus berupa teks atau null.`);
  const trimmed = (body[field] as string).trim();
  if (trimmed.length > max) badRequest(`${label} maksimal ${max} karakter.`);
  return trimmed === "" ? null : trimmed;
}

function numberInRange(body: Body, field: string, label: string, min: number, max: number, integer = false): number {
  const value = body[field];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    badRequest(`${label} wajib berupa angka.`);
  }
  if (integer && !Number.isInteger(value)) badRequest(`${label} harus bilangan bulat.`);
  if (value < min || value > max) badRequest(`${label} harus di antara ${min} dan ${max}.`);
  return value;
}

function optionalId(body: Body, field: string, label: string): number | null | undefined {
  if (body[field] === undefined) return undefined;
  if (body[field] === null) return null;
  const value = body[field];
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    badRequest(`${label} harus berupa id (bilangan bulat positif) atau null.`);
  }
  return value;
}

function optionalBoolean(body: Body, field: string, label: string): boolean | undefined {
  if (body[field] === undefined) return undefined;
  if (typeof body[field] !== "boolean") badRequest(`${label} harus berupa boolean.`);
  return body[field] as boolean;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------
/** Semua data master (termasuk yang nonaktif) untuk halaman Manajemen Data Master. */
export async function getMasterData(): Promise<MasterData> {
  const [stores, products, users, categories] = await Promise.all([
    prisma.store.findMany({
      orderBy: { storeCode: "asc" },
      include: {
        assignedSales: { select: { id: true, name: true } },
        _count: { select: { salesHistory: true } },
      },
    }),
    prisma.product.findMany({
      orderBy: { id: "asc" },
      include: { _count: { select: { salesHistory: true } } },
    }),
    prisma.user.findMany({
      orderBy: { id: "asc" },
      include: { _count: { select: { assignedStores: true } } },
    }),
    prisma.product.findMany({
      distinct: ["category"],
      select: { category: true },
      orderBy: { category: "asc" },
    }),
  ]);

  return {
    stores: stores.map((store) => ({
      id: store.id,
      storeCode: store.storeCode,
      name: store.name,
      ownerName: store.ownerName,
      address: store.address,
      latitude: store.latitude,
      longitude: store.longitude,
      tier: store.tier,
      isActive: store.isActive,
      assignedSalesId: store.assignedSalesId,
      assignedSalesName: store.assignedSales?.name ?? null,
      historyRows: store._count.salesHistory,
    })),
    products: products.map((product) => ({
      id: product.id,
      skuCode: product.skuCode,
      name: product.name,
      brand: product.brand,
      category: product.category,
      unitPrice: product.unitPrice,
      safetyStock: product.safetyStock,
      isActive: product.isActive,
      historyRows: product._count.salesHistory,
    })),
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: isRole(user.role) ? user.role : ROLES.SALES,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
      assignedStoreCount: user._count.assignedStores,
    })),
    categories: categories.map((row) => row.category),
  };
}

// ---------------------------------------------------------------------------
// Toko / Warung
// ---------------------------------------------------------------------------
const STORE_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,19}$/;

async function validateAssignedSales(assignedSalesId: number | null | undefined): Promise<void> {
  if (assignedSalesId === undefined || assignedSalesId === null) return;
  const sales = await prisma.user.findUnique({
    where: { id: assignedSalesId },
    select: { id: true, role: true, isActive: true },
  });
  if (!sales || sales.role !== ROLES.SALES) {
    badRequest(`Akun sales dengan id ${assignedSalesId} tidak ditemukan.`);
  }
  if (!sales.isActive) {
    badRequest("Akun sales yang dipilih sudah nonaktif.");
  }
}

export async function createStore(body: Body, actor?: ActivityActor): Promise<MasterStore> {
  const storeCode = requiredString(body, "storeCode", "Kode toko", 3, 20).toUpperCase();
  if (!STORE_CODE_PATTERN.test(storeCode)) {
    badRequest("Kode toko hanya boleh huruf, angka, dan tanda hubung (3–20 karakter), mis. STR-026.");
  }
  const name = requiredString(body, "name", "Nama toko", 2, 120);
  const ownerName = optionalString(body, "ownerName", "Nama pemilik", 120) ?? null;
  const address = requiredString(body, "address", "Alamat", 5, 300);
  const latitude = numberInRange(body, "latitude", "Latitude", -90, 90);
  const longitude = numberInRange(body, "longitude", "Longitude", -180, 180);
  const tier = requiredString(body, "tier", "Tier toko", 1, 20);
  if (!(STORE_TIERS as readonly string[]).includes(tier)) {
    badRequest(`Tier toko harus salah satu dari: ${STORE_TIERS.join(", ")}.`);
  }
  const assignedSalesId = optionalId(body, "assignedSalesId", "Sales penanggung jawab") ?? null;
  await validateAssignedSales(assignedSalesId);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const store = await tx.store.create({
        data: { storeCode, name, ownerName, address, latitude, longitude, tier, assignedSalesId },
        include: { assignedSales: { select: { name: true } } },
      });
      await logActivity(tx, {
        actor,
        action: "master.create",
        entityType: "store",
        entityId: store.id,
        summary: `Toko baru ${store.storeCode} ${store.name} ditambahkan (tier ${tier})`,
        metadata: { storeId: store.id, storeCode, name, ownerName, address, latitude, longitude, tier, assignedSalesId },
      });
      return store;
    });
    return {
      id: created.id,
      storeCode: created.storeCode,
      name: created.name,
      ownerName: created.ownerName,
      address: created.address,
      latitude: created.latitude,
      longitude: created.longitude,
      tier: created.tier,
      isActive: created.isActive,
      assignedSalesId: created.assignedSalesId,
      assignedSalesName: created.assignedSales?.name ?? null,
      historyRows: 0,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MasterDataError("CONFLICT", `Kode toko ${storeCode} sudah dipakai.`, 409);
    }
    throw error;
  }
}

export async function updateStore(
  id: number,
  body: Body,
  actor?: ActivityActor,
): Promise<MasterStore> {
  const existing = await prisma.store.findUnique({ where: { id } });
  if (!existing) throw new MasterDataError("NOT_FOUND", `Toko dengan id ${id} tidak ditemukan.`, 404);

  const data: {
    storeCode?: string;
    name?: string;
    ownerName?: string | null;
    address?: string;
    latitude?: number;
    longitude?: number;
    tier?: string;
    assignedSalesId?: number | null;
    isActive?: boolean;
  } = {};

  if (body.storeCode !== undefined) {
    const storeCode = requiredString(body, "storeCode", "Kode toko", 3, 20).toUpperCase();
    if (!STORE_CODE_PATTERN.test(storeCode)) {
      badRequest("Kode toko hanya boleh huruf, angka, dan tanda hubung (3–20 karakter).");
    }
    data.storeCode = storeCode;
  }
  if (body.name !== undefined) data.name = requiredString(body, "name", "Nama toko", 2, 120);
  if (body.ownerName !== undefined) {
    data.ownerName = optionalString(body, "ownerName", "Nama pemilik", 120) ?? null;
  }
  if (body.address !== undefined) data.address = requiredString(body, "address", "Alamat", 5, 300);
  if (body.latitude !== undefined) data.latitude = numberInRange(body, "latitude", "Latitude", -90, 90);
  if (body.longitude !== undefined) data.longitude = numberInRange(body, "longitude", "Longitude", -180, 180);
  if (body.tier !== undefined) {
    const tier = requiredString(body, "tier", "Tier toko", 1, 20);
    if (!(STORE_TIERS as readonly string[]).includes(tier)) {
      badRequest(`Tier toko harus salah satu dari: ${STORE_TIERS.join(", ")}.`);
    }
    data.tier = tier;
  }
  if (body.assignedSalesId !== undefined) {
    const assignedSalesId = optionalId(body, "assignedSalesId", "Sales penanggung jawab") ?? null;
    await validateAssignedSales(assignedSalesId);
    data.assignedSalesId = assignedSalesId;
  }
  if (body.isActive !== undefined) data.isActive = optionalBoolean(body, "isActive", "Status aktif")!;

  if (Object.keys(data).length === 0) badRequest("Tidak ada perubahan yang dikirim.");

  // Toko nonaktif tidak boleh menjadi penanggung jawab rute aktif; cukup pastikan sales aktif.
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const store = await tx.store.update({
        where: { id },
        data,
        include: {
          assignedSales: { select: { name: true } },
          _count: { select: { salesHistory: true } },
        },
      });
      const changed = Object.keys(data).join(", ");
      await logActivity(tx, {
        actor,
        action: "master.update",
        entityType: "store",
        entityId: id,
        summary: `Data toko ${store.storeCode} ${store.name} diperbarui (${changed})${data.isActive === true ? " · diaktifkan kembali" : ""}`,
        metadata: { storeId: id, before: existing, changes: data },
      });
      return store;
    });
    return {
      id: updated.id,
      storeCode: updated.storeCode,
      name: updated.name,
      ownerName: updated.ownerName,
      address: updated.address,
      latitude: updated.latitude,
      longitude: updated.longitude,
      tier: updated.tier,
      isActive: updated.isActive,
      assignedSalesId: updated.assignedSalesId,
      assignedSalesName: updated.assignedSales?.name ?? null,
      historyRows: updated._count.salesHistory,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MasterDataError("CONFLICT", "Kode toko sudah dipakai toko lain.", 409);
    }
    throw error;
  }
}

/** Soft delete toko: `is_active = false`, seluruh riwayat penjualan/prediksi/rute tetap tersimpan. */
export async function deleteStore(id: number, actor?: ActivityActor): Promise<MasterStore> {
  const existing = await prisma.store.findUnique({ where: { id } });
  if (!existing) throw new MasterDataError("NOT_FOUND", `Toko dengan id ${id} tidak ditemukan.`, 404);
  if (!existing.isActive) {
    throw new MasterDataError("CONFLICT", `Toko ${existing.storeCode} sudah nonaktif.`, 409);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const store = await tx.store.update({
      where: { id },
      data: { isActive: false },
      include: {
        assignedSales: { select: { name: true } },
        _count: { select: { salesHistory: true } },
      },
    });
    await logActivity(tx, {
      actor,
      action: "master.delete",
      entityType: "store",
      entityId: id,
      summary: `Toko ${store.storeCode} ${store.name} dinonaktifkan (soft delete) — riwayat ${store._count.salesHistory} baris penjualan tetap tersimpan`,
      metadata: { storeId: id, storeCode: store.storeCode, name: store.name, softDelete: true },
    });
    return store;
  });

  return {
    id: updated.id,
    storeCode: updated.storeCode,
    name: updated.name,
    ownerName: updated.ownerName,
    address: updated.address,
    latitude: updated.latitude,
    longitude: updated.longitude,
    tier: updated.tier,
    isActive: updated.isActive,
    assignedSalesId: updated.assignedSalesId,
    assignedSalesName: updated.assignedSales?.name ?? null,
    historyRows: updated._count.salesHistory,
  };
}

// ---------------------------------------------------------------------------
// Produk / SKU
// ---------------------------------------------------------------------------
const SKU_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,29}$/;

export async function createProduct(body: Body, actor?: ActivityActor): Promise<MasterProduct> {
  const skuCode = requiredString(body, "skuCode", "Kode SKU", 3, 30).toUpperCase();
  if (!SKU_PATTERN.test(skuCode)) {
    badRequest("Kode SKU hanya boleh huruf, angka, dan tanda hubung (3–30 karakter), mis. UNV-LF-085.");
  }
  const name = requiredString(body, "name", "Nama produk", 2, 160);
  const brand = optionalString(body, "brand", "Merek", 80) ?? null;
  const category = requiredString(body, "category", "Kategori", 2, 80);
  const unitPrice = numberInRange(body, "unitPrice", "Harga satuan", 0, 1_000_000_000, true);
  const safetyStock = numberInRange(body, "safetyStock", "Safety stock", 0, 1_000_000, true);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: { skuCode, name, brand, category, unitPrice, safetyStock },
      });
      await logActivity(tx, {
        actor,
        action: "master.create",
        entityType: "product",
        entityId: product.id,
        summary: `Produk baru ${product.skuCode} ${product.name} (${category}) ditambahkan`,
        metadata: { productId: product.id, skuCode, name, brand, category, unitPrice, safetyStock },
      });
      return product;
    });
    return { ...created, historyRows: 0 };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MasterDataError("CONFLICT", `Kode SKU ${skuCode} sudah dipakai.`, 409);
    }
    throw error;
  }
}

export async function updateProduct(
  id: number,
  body: Body,
  actor?: ActivityActor,
): Promise<MasterProduct> {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new MasterDataError("NOT_FOUND", `Produk dengan id ${id} tidak ditemukan.`, 404);

  const data: {
    skuCode?: string;
    name?: string;
    brand?: string | null;
    category?: string;
    unitPrice?: number;
    safetyStock?: number;
    isActive?: boolean;
  } = {};

  if (body.skuCode !== undefined) {
    const skuCode = requiredString(body, "skuCode", "Kode SKU", 3, 30).toUpperCase();
    if (!SKU_PATTERN.test(skuCode)) badRequest("Kode SKU hanya boleh huruf, angka, dan tanda hubung (3–30 karakter).");
    data.skuCode = skuCode;
  }
  if (body.name !== undefined) data.name = requiredString(body, "name", "Nama produk", 2, 160);
  if (body.brand !== undefined) data.brand = optionalString(body, "brand", "Merek", 80) ?? null;
  if (body.category !== undefined) data.category = requiredString(body, "category", "Kategori", 2, 80);
  if (body.unitPrice !== undefined) data.unitPrice = numberInRange(body, "unitPrice", "Harga satuan", 0, 1_000_000_000, true);
  if (body.safetyStock !== undefined) data.safetyStock = numberInRange(body, "safetyStock", "Safety stock", 0, 1_000_000, true);
  if (body.isActive !== undefined) data.isActive = optionalBoolean(body, "isActive", "Status aktif")!;

  if (Object.keys(data).length === 0) badRequest("Tidak ada perubahan yang dikirim.");

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const product = await tx.product.update({
        where: { id },
        data,
        include: { _count: { select: { salesHistory: true } } },
      });
      const changed = Object.keys(data).join(", ");
      await logActivity(tx, {
        actor,
        action: "master.update",
        entityType: "product",
        entityId: id,
        summary: `Data produk ${product.skuCode} ${product.name} diperbarui (${changed})${data.isActive === true ? " · diaktifkan kembali" : ""}`,
        metadata: { productId: id, before: existing, changes: data },
      });
      return product;
    });
    return {
      id: updated.id,
      skuCode: updated.skuCode,
      name: updated.name,
      brand: updated.brand,
      category: updated.category,
      unitPrice: updated.unitPrice,
      safetyStock: updated.safetyStock,
      isActive: updated.isActive,
      historyRows: updated._count.salesHistory,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MasterDataError("CONFLICT", "Kode SKU sudah dipakai produk lain.", 409);
    }
    throw error;
  }
}

/** Soft delete produk: `is_active = false`, riwayat penjualan & prediksi tetap tersimpan. */
export async function deleteProduct(id: number, actor?: ActivityActor): Promise<MasterProduct> {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new MasterDataError("NOT_FOUND", `Produk dengan id ${id} tidak ditemukan.`, 404);
  if (!existing.isActive) {
    throw new MasterDataError("CONFLICT", `Produk ${existing.skuCode} sudah nonaktif.`, 409);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const product = await tx.product.update({
      where: { id },
      data: { isActive: false },
      include: { _count: { select: { salesHistory: true } } },
    });
    await logActivity(tx, {
      actor,
      action: "master.delete",
      entityType: "product",
      entityId: id,
      summary: `Produk ${product.skuCode} ${product.name} dinonaktifkan (soft delete) — riwayat ${product._count.salesHistory} baris penjualan tetap tersimpan`,
      metadata: { productId: id, skuCode: product.skuCode, name: product.name, softDelete: true },
    });
    return product;
  });

  return {
    id: updated.id,
    skuCode: updated.skuCode,
    name: updated.name,
    brand: updated.brand,
    category: updated.category,
    unitPrice: updated.unitPrice,
    safetyStock: updated.safetyStock,
    isActive: updated.isActive,
    historyRows: updated._count.salesHistory,
  };
}

// ---------------------------------------------------------------------------
// Akun Sales / Pengguna
// ---------------------------------------------------------------------------
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createUser(body: Body, actor?: ActivityActor): Promise<MasterUser> {
  const name = requiredString(body, "name", "Nama", 2, 120);
  const email = requiredString(body, "email", "Email", 5, 160).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) badRequest("Format email tidak valid.");
  const password = body.password;
  if (typeof password !== "string" || password.length < 8 || password.length > 100) {
    badRequest("Kata sandi minimal 8 karakter.");
  }
  const role = body.role === undefined ? ROLES.SALES : String(body.role);
  if (!isRole(role)) badRequest(`Peran harus salah satu dari: ${ALL_ROLES.join(", ")}.`);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email, passwordHash: await hashPassword(password), role },
      });
      await logActivity(tx, {
        actor,
        action: "master.create",
        entityType: "user",
        entityId: user.id,
        summary: `Akun baru ${user.name} (${user.email}, peran ${role}) ditambahkan`,
        metadata: { userId: user.id, name, email, role },
      });
      return user;
    });
    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
      assignedStoreCount: 0,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MasterDataError("CONFLICT", `Email ${email} sudah terdaftar.`, 409);
    }
    throw error;
  }
}

export async function updateUser(
  id: number,
  body: Body,
  actor?: ActivityActor,
  actingUserId: number | null = null,
): Promise<MasterUser> {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new MasterDataError("NOT_FOUND", `Akun dengan id ${id} tidak ditemukan.`, 404);

  const data: {
    name?: string;
    email?: string;
    passwordHash?: string;
    role?: string;
    isActive?: boolean;
  } = {};

  if (body.name !== undefined) data.name = requiredString(body, "name", "Nama", 2, 120);
  if (body.email !== undefined) {
    const email = requiredString(body, "email", "Email", 5, 160).toLowerCase();
    if (!EMAIL_PATTERN.test(email)) badRequest("Format email tidak valid.");
    data.email = email;
  }
  if (body.password !== undefined && body.password !== null && body.password !== "") {
    if (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 100) {
      badRequest("Kata sandi minimal 8 karakter.");
    }
    data.passwordHash = await hashPassword(body.password);
  }
  if (body.role !== undefined) {
    if (typeof body.role !== "string" || !isRole(body.role)) {
      badRequest(`Peran harus salah satu dari: ${ALL_ROLES.join(", ")}.`);
    }
    data.role = body.role;
  }
  if (body.isActive !== undefined) data.isActive = optionalBoolean(body, "isActive", "Status aktif")!;

  if (Object.keys(data).length === 0) badRequest("Tidak ada perubahan yang dikirim.");

  // Pengaman: admin tidak dapat menonaktifkan / menurunkan perannya sendiri.
  if (actingUserId === id) {
    if (data.isActive === false) {
      throw new MasterDataError("FORBIDDEN", "Anda tidak dapat menonaktifkan akun Anda sendiri.", 409);
    }
    if (data.role !== undefined && data.role !== existing.role) {
      throw new MasterDataError("FORBIDDEN", "Anda tidak dapat mengubah peran akun Anda sendiri.", 409);
    }
  }

  // Pengaman: minimal harus ada satu admin aktif.
  const losesAdminRole =
    existing.role === ROLES.ADMIN && existing.isActive && (data.role === ROLES.SALES || data.isActive === false);
  if (losesAdminRole) {
    const otherActiveAdmins = await prisma.user.count({
      where: { role: ROLES.ADMIN, isActive: true, id: { not: id } },
    });
    if (otherActiveAdmins === 0) {
      throw new MasterDataError("FORBIDDEN", "Sistem harus memiliki minimal satu Admin aktif.", 409);
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data,
        include: { _count: { select: { assignedStores: true } } },
      });
      const changedFields = Object.keys(data).filter((key) => key !== "passwordHash");
      if (data.passwordHash) changedFields.push("password");
      await logActivity(tx, {
        actor,
        action: "master.update",
        entityType: "user",
        entityId: id,
        summary: `Akun ${user.name} (${user.email}) diperbarui (${changedFields.join(", ")})${data.isActive === true ? " · diaktifkan kembali" : ""}`,
        metadata: {
          userId: id,
          before: { name: existing.name, email: existing.email, role: existing.role, isActive: existing.isActive },
          changes: { ...data, passwordHash: undefined, passwordChanged: Boolean(data.passwordHash) },
        },
      });
      return user;
    });
    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: isRole(updated.role) ? updated.role : ROLES.SALES,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      assignedStoreCount: updated._count.assignedStores,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new MasterDataError("CONFLICT", "Email sudah dipakai akun lain.", 409);
    }
    throw error;
  }
}

/** Soft delete akun: `is_active = false` sehingga tidak bisa login, riwayat tetap tersimpan. */
export async function deleteUser(
  id: number,
  actor?: ActivityActor,
  actingUserId: number | null = null,
): Promise<MasterUser> {
  const existing = await prisma.user.findUnique({
    where: { id },
    include: { _count: { select: { assignedStores: true } } },
  });
  if (!existing) throw new MasterDataError("NOT_FOUND", `Akun dengan id ${id} tidak ditemukan.`, 404);
  if (!existing.isActive) {
    throw new MasterDataError("CONFLICT", `Akun ${existing.email} sudah nonaktif.`, 409);
  }
  if (actingUserId === id) {
    throw new MasterDataError("FORBIDDEN", "Anda tidak dapat menonaktifkan akun Anda sendiri.", 409);
  }
  if (existing.role === ROLES.ADMIN) {
    const otherActiveAdmins = await prisma.user.count({
      where: { role: ROLES.ADMIN, isActive: true, id: { not: id } },
    });
    if (otherActiveAdmins === 0) {
      throw new MasterDataError("FORBIDDEN", "Sistem harus memiliki minimal satu Admin aktif.", 409);
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: { isActive: false },
      include: { _count: { select: { assignedStores: true } } },
    });
    await logActivity(tx, {
      actor,
      action: "master.delete",
      entityType: "user",
      entityId: id,
      summary: `Akun ${user.name} (${user.email}) dinonaktifkan (soft delete) — riwayat & ${existing._count.assignedStores} toko binaan tetap tersimpan`,
      metadata: { userId: id, email: user.email, name: user.name, softDelete: true },
    });
    return user;
  });

  return {
    id: updated.id,
    name: updated.name,
    email: updated.email,
    role: isRole(updated.role) ? updated.role : ROLES.SALES,
    isActive: updated.isActive,
    createdAt: updated.createdAt.toISOString(),
    assignedStoreCount: updated._count.assignedStores,
  };
}
