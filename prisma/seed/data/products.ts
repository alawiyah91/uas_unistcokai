export type SeedProduct = {
  skuCode: string;
  name: string;
  category: string;
  /** Harga satuan dalam Rupiah (bilangan bulat). */
  unitPrice: number;
  /** Safety stock dalam unit (berlaku untuk semua toko). */
  safetyStock: number;
  /** Permintaan dasar mingguan tipikal untuk satu warung ukuran sedang (unit). */
  weeklyDemandBase: number;
  /** Tingkat fluktuasi acak permintaan mingguan (0–1, mis. 0.1 = ±10%). */
  demandVolatility: number;
};

/** 6 SKU Unilever yang umum dijual di warung/toko kelontong (General Trade). */
export const seedProducts: SeedProduct[] = [
  {
    skuCode: "UNV-LF-085",
    name: "Lifebuoy Sabun Mandi Batang 85g",
    category: "Personal Care",
    unitPrice: 4500,
    safetyStock: 8,
    weeklyDemandBase: 22,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-SL-750",
    name: "Sunlight Jeruk Nipis 750ml",
    category: "Home Care",
    unitPrice: 17500,
    safetyStock: 6,
    weeklyDemandBase: 16,
    demandVolatility: 0.09,
  },
  {
    skuCode: "UNV-RN-770",
    name: "Rinso Anti Noda 770g",
    category: "Home Care",
    unitPrice: 20500,
    safetyStock: 5,
    weeklyDemandBase: 11,
    demandVolatility: 0.11,
  },
  {
    skuCode: "UNV-PD-190",
    name: "Pepsodent Pencegah Gigi Berlubang 190g",
    category: "Personal Care",
    unitPrice: 14500,
    safetyStock: 6,
    weeklyDemandBase: 15,
    demandVolatility: 0.09,
  },
  {
    skuCode: "UNV-BG-520",
    name: "Bango Kecap Manis Pouch 520ml",
    category: "Foods",
    unitPrice: 22000,
    safetyStock: 5,
    weeklyDemandBase: 12,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-ML-800",
    name: "Molto Pewangi Pakaian Mawar 800ml",
    category: "Home Care",
    unitPrice: 19000,
    safetyStock: 4,
    weeklyDemandBase: 8,
    demandVolatility: 0.12,
  },
];
