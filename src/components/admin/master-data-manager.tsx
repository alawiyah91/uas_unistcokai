"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CircleAlert,
  LoaderCircle,
  MoveHorizontal,
  Package,
  Pencil,
  Plus,
  Power,
  Search,
  UserCog,
  X,
  type LucideIcon,
} from "lucide-react";

import {
  STORE_TIERS,
  type MasterData,
  type MasterProduct,
  type MasterStore,
  type MasterUser,
  type StoreTier,
} from "@/lib/master/service";
import { cn, formatNumber } from "@/lib/utils";

type TabKey = "stores" | "products" | "users";

const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: "stores", label: "Toko / Warung", icon: Building2 },
  { key: "products", label: "Produk (SKU)", icon: Package },
  { key: "users", label: "Akun Sales & Admin", icon: UserCog },
];

const TIER_STYLES: Record<string, string> = {
  Platinum: "bg-violet-50 text-violet-700 ring-violet-600/15",
  Gold: "bg-amber-50 text-amber-800 ring-amber-600/20",
  Silver: "bg-slate-100 text-slate-700 ring-slate-500/15",
};

const INPUT_CLASS =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none disabled:opacity-60";
const LABEL_CLASS = "text-[11px] font-semibold text-slate-600";

type ModalState =
  | { type: "store"; item: MasterStore | null }
  | { type: "product"; item: MasterProduct | null }
  | { type: "user"; item: MasterUser | null }
  | null;

/**
 * Manajemen Data Master (FR-02): CRUD Toko/Warung, Produk/SKU, dan Akun Sales.
 * Penghapusan bersifat nonaktifkan (soft delete) agar riwayat tetap tersimpan.
 */
export function MasterDataManager({ initialData }: { initialData: MasterData }) {
  const router = useRouter();
  // Data selalu berasal dari server component; setiap mutasi memanggil
  // router.refresh() sehingga daftar terbaru langsung mengalir lewat props.
  const data = initialData;
  const [tab, setTab] = useState<TabKey>("stores");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<ModalState>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const activeSales = useMemo(
    () => data.users.filter((user) => user.role === "sales" && user.isActive),
    [data.users],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (...values: Array<string | number | null | undefined>) =>
      q === "" || values.some((value) => String(value ?? "").toLowerCase().includes(q));

    return {
      stores: data.stores.filter((store) =>
        match(store.storeCode, store.name, store.ownerName, store.address, store.tier, store.assignedSalesName),
      ),
      products: data.products.filter((product) =>
        match(product.skuCode, product.name, product.brand, product.category),
      ),
      users: data.users.filter((user) => match(user.name, user.email, user.role)),
    };
  }, [data, query]);

  const counts = {
    stores: data.stores.length,
    products: data.products.length,
    users: data.users.length,
    activeStores: data.stores.filter((item) => item.isActive).length,
    activeProducts: data.products.filter((item) => item.isActive).length,
    activeUsers: data.users.filter((item) => item.isActive).length,
  };

  async function request<T>(url: string, init: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(payload?.error?.message ?? "Permintaan gagal diproses.");
    }
    return payload.data as T;
  }

  async function toggleActive(kind: TabKey, item: MasterStore | MasterProduct | MasterUser) {
    const endpoint =
      kind === "stores" ? "stores" : kind === "products" ? "products" : "users";
    const activating = !item.isActive;
    if (!activating) {
      const label = "storeCode" in item ? `${item.storeCode} ${item.name}` : "name" in item ? item.name : "";
      if (!window.confirm(`Nonaktifkan ${label}? Data tidak dihapus — riwayatnya tetap tersimpan dan dapat diaktifkan kembali.`)) {
        return;
      }
    }
    setBusyId(item.id);
    setNotice(null);
    try {
      await request<Record<string, unknown>>(`/api/${endpoint}/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: activating }),
      });
      setNotice({
        type: "success",
        text: activating ? "Data berhasil diaktifkan kembali." : "Data dinonaktifkan (soft delete) — riwayat tetap tersimpan.",
      });
      router.refresh();
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Gagal memproses." });
    } finally {
      setBusyId(null);
    }
  }

  function handleSaved(message: string) {
    setModal(null);
    setNotice({ type: "success", text: message });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {/* Tab + pencarian */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Kelompok data master" className="flex flex-wrap gap-1.5">
          {TABS.map((item) => {
            const active = item.key === tab;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition",
                  active
                    ? "bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-md shadow-brand-600/25"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <item.icon className="size-4" aria-hidden="true" />
                {item.label}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold",
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {counts[item.key]}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative flex-1 sm:w-64">
            <span className="sr-only">Cari data master</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari kode, nama, kategori…"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-800 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              setModal(
                tab === "stores"
                  ? { type: "store", item: null }
                  : tab === "products"
                    ? { type: "product", item: null }
                    : { type: "user", item: null },
              )
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:from-brand-700 hover:to-brand-600"
          >
            <Plus className="size-4" aria-hidden="true" />
            {tab === "stores" ? "Tambah Toko" : tab === "products" ? "Tambah Produk" : "Tambah Akun"}
          </button>
        </div>
      </div>

      {/* Petunjuk gulir horizontal untuk layar < xl (tablet/laptop kecil) */}
      <p className="flex items-center gap-1.5 text-[11px] leading-relaxed text-slate-500 xl:hidden">
        <MoveHorizontal className="size-3.5 shrink-0 text-brand-500" aria-hidden="true" />
        Tabel dapat digeser ke kiri/kanan untuk melihat semua kolom pada layar ini.
      </p>

      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700",
          )}
        >
          <span className="flex items-start gap-2">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup notifikasi" className="rounded p-0.5 hover:bg-black/5">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* ============ TAB: TOKO ============ */}
      {tab === "stores" ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-slate-50/80 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3">Toko</th>
                  <th scope="col" className="px-3 py-3">Pemilik</th>
                  <th scope="col" className="px-3 py-3">Tier</th>
                  <th scope="col" className="px-3 py-3">Koordinat</th>
                  <th scope="col" className="px-3 py-3">Sales</th>
                  <th scope="col" className="px-3 py-3 text-right">Histori</th>
                  <th scope="col" className="px-3 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.stores.map((store) => (
                  <tr key={store.id} className={cn("border-t border-slate-100 transition-colors hover:bg-brand-50/40", !store.isActive && "bg-slate-50/60 opacity-70")}>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{store.name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{store.storeCode}</p>
                      <p className="mt-0.5 max-w-[320px] text-[11px] leading-snug break-words text-slate-500">{store.address}</p>
                    </td>
                    <td className="px-3 py-3.5 text-xs text-slate-600">{store.ownerName ?? "—"}</td>
                    <td className="px-3 py-3.5">
                      {store.tier ? (
                        <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1", TIER_STYLES[store.tier] ?? TIER_STYLES.Silver)}>
                          {store.tier}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-3.5 font-mono text-[11px] text-slate-500">
                      {store.latitude.toFixed(4)}, {store.longitude.toFixed(4)}
                    </td>
                    <td className="px-3 py-3.5 text-xs text-slate-600">{store.assignedSalesName ?? "—"}</td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600">{formatNumber(store.historyRows)}</td>
                    <td className="px-3 py-3.5">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1", store.isActive ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15" : "bg-slate-100 text-slate-500 ring-slate-400/15")}>
                        {store.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setModal({ type: "store", item: store })} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">
                          <Pencil className="size-3" aria-hidden="true" /> Ubah
                        </button>
                        <button type="button" disabled={busyId === store.id} onClick={() => toggleActive("stores", store)} className={cn("inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm transition disabled:opacity-50", store.isActive ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50" : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50")}>
                          {busyId === store.id ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <Power className="size-3" aria-hidden="true" />}
                          {store.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.stores.length === 0 ? (
                  <tr><td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-500">Tidak ada toko yang cocok dengan pencarian.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* ============ TAB: PRODUK ============ */}
      {tab === "products" ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-slate-50/80 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3">SKU &amp; Produk</th>
                  <th scope="col" className="px-3 py-3">Merek</th>
                  <th scope="col" className="px-3 py-3">Kategori</th>
                  <th scope="col" className="px-3 py-3 text-right">Harga Satuan</th>
                  <th scope="col" className="px-3 py-3 text-right">Safety Stock</th>
                  <th scope="col" className="px-3 py-3 text-right">Histori</th>
                  <th scope="col" className="px-3 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.products.map((product) => (
                  <tr key={product.id} className={cn("border-t border-slate-100 transition-colors hover:bg-brand-50/40", !product.isActive && "bg-slate-50/60 opacity-70")}>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{product.name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{product.skuCode}</p>
                    </td>
                    <td className="px-3 py-3.5 text-xs text-slate-600">{product.brand ?? "—"}</td>
                    <td className="px-3 py-3.5 text-xs text-slate-600">{product.category}</td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700">Rp {formatNumber(product.unitPrice)}</td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700">{formatNumber(product.safetyStock)}</td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600">{formatNumber(product.historyRows)}</td>
                    <td className="px-3 py-3.5">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1", product.isActive ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15" : "bg-slate-100 text-slate-500 ring-slate-400/15")}>
                        {product.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setModal({ type: "product", item: product })} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">
                          <Pencil className="size-3" aria-hidden="true" /> Ubah
                        </button>
                        <button type="button" disabled={busyId === product.id} onClick={() => toggleActive("products", product)} className={cn("inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm transition disabled:opacity-50", product.isActive ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50" : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50")}>
                          {busyId === product.id ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <Power className="size-3" aria-hidden="true" />}
                          {product.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.products.length === 0 ? (
                  <tr><td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-500">Tidak ada produk yang cocok dengan pencarian.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* ============ TAB: AKUN ============ */}
      {tab === "users" ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50/80 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3">Nama &amp; Email</th>
                  <th scope="col" className="px-3 py-3">Peran</th>
                  <th scope="col" className="px-3 py-3 text-right">Toko Binaan</th>
                  <th scope="col" className="px-3 py-3">Dibuat</th>
                  <th scope="col" className="px-3 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.users.map((user) => (
                  <tr key={user.id} className={cn("border-t border-slate-100 transition-colors hover:bg-brand-50/40", !user.isActive && "bg-slate-50/60 opacity-70")}>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{user.name}</p>
                      <p className="text-[11px] text-slate-500">{user.email}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1", user.role === "admin" ? "bg-brand-50 text-brand-700 ring-brand-600/15" : "bg-violet-50 text-violet-700 ring-violet-600/15")}>
                        {user.role === "admin" ? "Admin / Area Manager" : "Sales Representative"}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600">{user.role === "sales" ? user.assignedStoreCount : "—"}</td>
                    <td className="px-3 py-3.5 text-xs text-slate-500">{new Date(user.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="px-3 py-3.5">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1", user.isActive ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15" : "bg-slate-100 text-slate-500 ring-slate-400/15")}>
                        {user.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setModal({ type: "user", item: user })} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">
                          <Pencil className="size-3" aria-hidden="true" /> Ubah
                        </button>
                        <button type="button" disabled={busyId === user.id} onClick={() => toggleActive("users", user)} className={cn("inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm transition disabled:opacity-50", user.isActive ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50" : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50")}>
                          {busyId === user.id ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <Power className="size-3" aria-hidden="true" />}
                          {user.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.users.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">Tidak ada akun yang cocok dengan pencarian.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {modal ? (
        <MasterModal
          key={`${modal.type}-${modal.item?.id ?? "new"}`}
          modal={modal}
          salesOptions={activeSales}
          categories={data.categories}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Modal form tambah / ubah
// ---------------------------------------------------------------------------
type MasterModalProps = {
  modal: NonNullable<ModalState>;
  salesOptions: MasterUser[];
  categories: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

function MasterModal({ modal, salesOptions, categories, onClose, onSaved }: MasterModalProps) {
  const editing = modal.item !== null;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nilai awal formulir per jenis data.
  const store = modal.type === "store" ? modal.item : null;
  const product = modal.type === "product" ? modal.item : null;
  const user = modal.type === "user" ? modal.item : null;

  const [form, setForm] = useState<Record<string, string | boolean>>((): Record<string, string | boolean> =>
    modal.type === "store"
      ? {
          storeCode: store?.storeCode ?? "",
          name: store?.name ?? "",
          ownerName: store?.ownerName ?? "",
          tier: store?.tier ?? "Silver",
          address: store?.address ?? "",
          latitude: store ? String(store.latitude) : "-8.6985",
          longitude: store ? String(store.longitude) : "115.2135",
          assignedSalesId: store?.assignedSalesId ? String(store.assignedSalesId) : "",
          isActive: store?.isActive ?? true,
        }
      : modal.type === "product"
        ? {
            skuCode: product?.skuCode ?? "",
            name: product?.name ?? "",
            brand: product?.brand ?? "",
            category: product?.category ?? categories[0] ?? "",
            unitPrice: product ? String(product.unitPrice) : "",
            safetyStock: product ? String(product.safetyStock) : "5",
            isActive: product?.isActive ?? true,
          }
        : {
            name: user?.name ?? "",
            email: user?.email ?? "",
            role: user?.role ?? "sales",
            password: "",
            isActive: user?.isActive ?? true,
          },
  );

  function setField(field: string, value: string | boolean) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  const title =
    modal.type === "store"
      ? editing ? "Ubah Data Toko" : "Tambah Toko Baru"
      : modal.type === "product"
        ? editing ? "Ubah Data Produk" : "Tambah Produk Baru"
        : editing ? "Ubah Akun" : "Tambah Akun Baru";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    let endpoint = "";
    let body: Record<string, unknown> = {};
    let successMessage = "";

    if (modal.type === "store") {
      const latitude = Number(form.latitude);
      const longitude = Number(form.longitude);
      if (String(form.latitude).trim() === "" || String(form.longitude).trim() === "" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        setError("Latitude dan longitude harus berupa angka (derajat desimal).");
        setSubmitting(false);
        return;
      }
      endpoint = editing ? `/api/stores/${store!.id}` : "/api/stores";
      body = {
        storeCode: form.storeCode,
        name: form.name,
        ownerName: String(form.ownerName).trim() === "" ? null : form.ownerName,
        tier: form.tier as StoreTier,
        address: form.address,
        latitude,
        longitude,
        assignedSalesId: form.assignedSalesId === "" ? null : Number(form.assignedSalesId),
        ...(editing ? { isActive: Boolean(form.isActive) } : {}),
      };
      successMessage = editing ? "Data toko berhasil diperbarui." : "Toko baru berhasil ditambahkan.";
    } else if (modal.type === "product") {
      const unitPrice = Number(form.unitPrice);
      const safetyStock = Number(form.safetyStock);
      if (!Number.isInteger(unitPrice) || !Number.isInteger(safetyStock)) {
        setError("Harga satuan dan safety stock harus berupa bilangan bulat (Rupiah / unit).");
        setSubmitting(false);
        return;
      }
      endpoint = editing ? `/api/products/${product!.id}` : "/api/products";
      body = {
        skuCode: form.skuCode,
        name: form.name,
        brand: String(form.brand).trim() === "" ? null : form.brand,
        category: form.category,
        unitPrice,
        safetyStock,
        ...(editing ? { isActive: Boolean(form.isActive) } : {}),
      };
      successMessage = editing ? "Data produk berhasil diperbarui." : "Produk baru berhasil ditambahkan.";
    } else {
      const password = String(form.password ?? "");
      if (!editing && password.length < 8) {
        setError("Kata sandi minimal 8 karakter.");
        setSubmitting(false);
        return;
      }
      endpoint = editing ? `/api/users/${user!.id}` : "/api/users";
      body = {
        name: form.name,
        email: form.email,
        role: form.role,
        ...(password !== "" ? { password } : {}),
        ...(editing ? { isActive: Boolean(form.isActive) } : {}),
      };
      successMessage = editing ? "Akun berhasil diperbarui." : "Akun baru berhasil ditambahkan.";
    }

    try {
      const response = await fetch(endpoint, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error?.message ?? "Gagal menyimpan data. Periksa kembali isian Anda.");
        return;
      }
      onSaved(successMessage);
    } catch {
      setError("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="master-modal-title"
        className="animate-rise flex max-h-[93dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl shadow-slate-950/30 ring-1 ring-white/40 sm:max-w-2xl sm:rounded-3xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-brand-50 via-white to-white px-5 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-brand-600 uppercase">Manajemen Data Master</p>
            <h2 id="master-modal-title" className="mt-1 text-lg font-extrabold tracking-tight text-slate-950">{title}</h2>
          </div>
          <button type="button" onClick={onClose} disabled={submitting} aria-label="Tutup formulir" className="grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-100 disabled:opacity-50">
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="scrollbar-slim min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
            {error ? (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            {modal.type === "store" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="m-storeCode" className={LABEL_CLASS}>Kode toko *</label>
                    <input id="m-storeCode" required value={String(form.storeCode)} onChange={(e) => setField("storeCode", e.target.value.toUpperCase())} placeholder="STR-026" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="m-name" className={LABEL_CLASS}>Nama toko / warung *</label>
                    <input id="m-name" required value={String(form.name)} onChange={(e) => setField("name", e.target.value)} placeholder="Warung Sari Jaya" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="m-owner" className={LABEL_CLASS}>Nama pemilik</label>
                    <input id="m-owner" value={String(form.ownerName)} onChange={(e) => setField("ownerName", e.target.value)} placeholder="I Made …" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                  <div>
                    <label htmlFor="m-tier" className={LABEL_CLASS}>Tier toko *</label>
                    <select id="m-tier" value={String(form.tier)} onChange={(e) => setField("tier", e.target.value)} disabled={submitting} className={INPUT_CLASS}>
                      {STORE_TIERS.map((tier) => <option key={tier} value={tier}>{tier}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="m-address" className={LABEL_CLASS}>Alamat lengkap *</label>
                  <textarea id="m-address" required rows={2} value={String(form.address)} onChange={(e) => setField("address", e.target.value)} placeholder="Jl. … No. …, Denpasar Selatan, Bali" disabled={submitting} className={cn(INPUT_CLASS, "resize-none")} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="m-lat" className={LABEL_CLASS}>Latitude *</label>
                    <input id="m-lat" required type="number" step="0.000001" value={String(form.latitude)} onChange={(e) => setField("latitude", e.target.value)} disabled={submitting} className={INPUT_CLASS} />
                  </div>
                  <div>
                    <label htmlFor="m-lon" className={LABEL_CLASS}>Longitude *</label>
                    <input id="m-lon" required type="number" step="0.000001" value={String(form.longitude)} onChange={(e) => setField("longitude", e.target.value)} disabled={submitting} className={INPUT_CLASS} />
                  </div>
                </div>
                <div>
                  <label htmlFor="m-sales" className={LABEL_CLASS}>Sales penanggung jawab</label>
                  <select id="m-sales" value={String(form.assignedSalesId)} onChange={(e) => setField("assignedSalesId", e.target.value)} disabled={submitting} className={INPUT_CLASS}>
                    <option value="">— Belum ditugaskan —</option>
                    {salesOptions.map((sales) => <option key={sales.id} value={sales.id}>{sales.name} ({sales.email})</option>)}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-400">Hanya akun Sales berstatus aktif yang dapat dipilih.</p>
                </div>
                {editing ? (
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={Boolean(form.isActive)} onChange={(e) => setField("isActive", e.target.checked)} disabled={submitting} className="size-4 rounded border-slate-300 text-brand-600" />
                    Toko aktif (ikut dihitung pada prediksi &amp; rute)
                  </label>
                ) : null}
              </>
            ) : null}

            {modal.type === "product" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="m-sku" className={LABEL_CLASS}>Kode SKU *</label>
                    <input id="m-sku" required value={String(form.skuCode)} onChange={(e) => setField("skuCode", e.target.value.toUpperCase())} placeholder="UNV-LF-085" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="m-pname" className={LABEL_CLASS}>Nama produk *</label>
                    <input id="m-pname" required value={String(form.name)} onChange={(e) => setField("name", e.target.value)} placeholder="Lifebuoy Sabun Mandi Batang 85g" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="m-brand" className={LABEL_CLASS}>Merek Unilever</label>
                    <input id="m-brand" value={String(form.brand)} onChange={(e) => setField("brand", e.target.value)} placeholder="Lifebuoy" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                  <div>
                    <label htmlFor="m-category" className={LABEL_CLASS}>Kategori *</label>
                    <input id="m-category" required list="m-category-list" value={String(form.category)} onChange={(e) => setField("category", e.target.value)} placeholder="Personal Care" disabled={submitting} className={INPUT_CLASS} />
                    <datalist id="m-category-list">
                      {categories.map((category) => <option key={category} value={category} />)}
                    </datalist>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="m-price" className={LABEL_CLASS}>Harga satuan (Rp) *</label>
                    <input id="m-price" required type="number" min={0} step={1} value={String(form.unitPrice)} onChange={(e) => setField("unitPrice", e.target.value)} placeholder="4500" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                  <div>
                    <label htmlFor="m-safety" className={LABEL_CLASS}>Safety stock (unit) *</label>
                    <input id="m-safety" required type="number" min={0} step={1} value={String(form.safetyStock)} onChange={(e) => setField("safetyStock", e.target.value)} disabled={submitting} className={INPUT_CLASS} />
                  </div>
                </div>
                {editing ? (
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={Boolean(form.isActive)} onChange={(e) => setField("isActive", e.target.checked)} disabled={submitting} className="size-4 rounded border-slate-300 text-brand-600" />
                    Produk aktif (diikutkan pada prediksi &amp; rekomendasi restock)
                  </label>
                ) : null}
              </>
            ) : null}

            {modal.type === "user" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="m-uname" className={LABEL_CLASS}>Nama lengkap *</label>
                    <input id="m-uname" required value={String(form.name)} onChange={(e) => setField("name", e.target.value)} placeholder="Nama Sales / Manajer" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                  <div>
                    <label htmlFor="m-uemail" className={LABEL_CLASS}>Email *</label>
                    <input id="m-uemail" required type="email" value={String(form.email)} onChange={(e) => setField("email", e.target.value)} placeholder="nama@unistock.id" disabled={submitting} className={INPUT_CLASS} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="m-urole" className={LABEL_CLASS}>Peran *</label>
                    <select id="m-urole" value={String(form.role)} onChange={(e) => setField("role", e.target.value)} disabled={submitting || (editing && user?.role === "admin")} className={INPUT_CLASS}>
                      <option value="sales">Sales Representative</option>
                      <option value="admin">Admin / Area Manager</option>
                    </select>
                    {editing && user?.role === "admin" ? (
                      <p className="mt-1 text-[11px] text-slate-400">Peran Admin tidak dapat diubah dari formulir ini.</p>
                    ) : null}
                  </div>
                  <div>
                    <label htmlFor="m-upass" className={LABEL_CLASS}>{editing ? "Kata sandi baru (opsional)" : "Kata sandi *"}</label>
                    <input id="m-upass" type="password" autoComplete="new-password" value={String(form.password)} onChange={(e) => setField("password", e.target.value)} placeholder={editing ? "Kosongkan bila tidak diubah" : "Minimal 8 karakter"} disabled={submitting} className={INPUT_CLASS} />
                  </div>
                </div>
                {editing ? (
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={Boolean(form.isActive)} onChange={(e) => setField("isActive", e.target.checked)} disabled={submitting} className="size-4 rounded border-slate-300 text-brand-600" />
                    Akun aktif (dapat login ke UniStock AI)
                  </label>
                ) : null}
              </>
            ) : null}
          </div>

          <footer className="flex shrink-0 flex-col gap-2 border-t border-slate-100 bg-white/90 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:pb-4">
            <button type="button" onClick={onClose} disabled={submitting} className="inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-200/70 disabled:opacity-50">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:from-brand-700 hover:to-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
              {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {submitting ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Data"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
