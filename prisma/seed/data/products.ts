export type SeedProduct = {
  skuCode: string;
  name: string;
  /** Merek Unilever (PRD: products.brand). */
  brand: string;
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

/** 15 SKU Unilever (6 merek: Lifebuoy, Pepsodent, Sunsilk, Clear, Dove, Rinso, Sunlight, Molto, Bango, Royco, Sariwangi). */
export const seedProducts: SeedProduct[] = [
  {
    skuCode: "UNV-LF-085",
    name: "Lifebuoy Sabun Mandi Batang 85g",
    brand: "Lifebuoy",
    category: "Personal Care",
    unitPrice: 4500,
    safetyStock: 10,
    weeklyDemandBase: 22,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-LF-170",
    name: "Lifebuoy Shampoo Anti Ketombe 170ml",
    brand: "Lifebuoy",
    category: "Personal Care",
    unitPrice: 18500,
    safetyStock: 5,
    weeklyDemandBase: 9,
    demandVolatility: 0.11,
  },
  {
    skuCode: "UNV-PD-190",
    name: "Pepsodent Pencegah Gigi Berlubang 190g",
    brand: "Pepsodent",
    category: "Personal Care",
    unitPrice: 14500,
    safetyStock: 8,
    weeklyDemandBase: 16,
    demandVolatility: 0.09,
  },
  {
    skuCode: "UNV-PD-045",
    name: "Pepsodent Kids 45g",
    brand: "Pepsodent",
    category: "Personal Care",
    unitPrice: 9500,
    safetyStock: 5,
    weeklyDemandBase: 8,
    demandVolatility: 0.12,
  },
  {
    skuCode: "UNV-SS-170",
    name: "Sunsilk Shampoo Black Shine 170ml",
    brand: "Sunsilk",
    category: "Personal Care",
    unitPrice: 19500,
    safetyStock: 5,
    weeklyDemandBase: 10,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-CL-170",
    name: "Clear Men Cool Sport Menthol 170ml",
    brand: "Clear",
    category: "Personal Care",
    unitPrice: 19500,
    safetyStock: 5,
    weeklyDemandBase: 9,
    demandVolatility: 0.11,
  },
  {
    skuCode: "UNV-DV-100",
    name: "Dove Beauty Bar 100g",
    brand: "Dove",
    category: "Personal Care",
    unitPrice: 11500,
    safetyStock: 5,
    weeklyDemandBase: 8,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-RN-770",
    name: "Rinso Anti Noda 770g",
    brand: "Rinso",
    category: "Home Care",
    unitPrice: 20500,
    safetyStock: 6,
    weeklyDemandBase: 12,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-RN-800",
    name: "Rinso Liquid Matic 800ml",
    brand: "Rinso",
    category: "Home Care",
    unitPrice: 24000,
    safetyStock: 4,
    weeklyDemandBase: 7,
    demandVolatility: 0.11,
  },
  {
    skuCode: "UNV-SL-750",
    name: "Sunlight Jeruk Nipis 750ml",
    brand: "Sunlight",
    category: "Home Care",
    unitPrice: 17500,
    safetyStock: 7,
    weeklyDemandBase: 18,
    demandVolatility: 0.09,
  },
  {
    skuCode: "UNV-SL-290",
    name: "Sunlight Sabun Cuci Piring Batang 2x145g",
    brand: "Sunlight",
    category: "Home Care",
    unitPrice: 9000,
    safetyStock: 6,
    weeklyDemandBase: 11,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-ML-800",
    name: "Molto Pewangi Pakaian Mawar 800ml",
    brand: "Molto",
    category: "Home Care",
    unitPrice: 19000,
    safetyStock: 4,
    weeklyDemandBase: 8,
    demandVolatility: 0.12,
  },
  {
    skuCode: "UNV-BG-520",
    name: "Bango Kecap Manis Pouch 520ml",
    brand: "Bango",
    category: "Foods",
    unitPrice: 22000,
    safetyStock: 6,
    weeklyDemandBase: 13,
    demandVolatility: 0.1,
  },
  {
    skuCode: "UNV-RY-200",
    name: "Royco Kaldu Ayam 200g",
    brand: "Royco",
    category: "Foods",
    unitPrice: 10000,
    safetyStock: 6,
    weeklyDemandBase: 12,
    demandVolatility: 0.09,
  },
  {
    skuCode: "UNV-SW-025",
    name: "Sariwangi Teh Melati 25s",
    brand: "Sariwangi",
    category: "Foods",
    unitPrice: 6500,
    safetyStock: 6,
    weeklyDemandBase: 11,
    demandVolatility: 0.1,
  },
];
