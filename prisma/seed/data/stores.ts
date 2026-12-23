export type SeedStore = {
  storeCode: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  /** Email sales lapangan yang ditugaskan mengelola toko ini (opsional). */
  assignedSalesEmail?: string;
  /**
   * Faktor ukuran toko terhadap permintaan dasar produk (1.0 = warung sedang).
   * Dipakai simulator penjualan untuk membedakan toko besar vs toko kecil.
   */
  demandFactor: number;
};

/**
 * 10 toko/warung General Trade di Denpasar Selatan, Bali.
 * Seluruh koordinat berada di sekitar depot (Sesetan) dengan radius ± 1–5 km
 * sehingga masuk akal untuk rute kunjungan harian sales.
 */
export const seedStores: SeedStore[] = [
  {
    storeCode: "STR-001",
    name: "Warung Bu Made",
    address: "Jl. Raya Sesetan No. 152, Sesetan, Denpasar Selatan, Bali 80223",
    latitude: -8.6938,
    longitude: 115.2142,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 1.1,
  },
  {
    storeCode: "STR-002",
    name: "Toko Sumber Rejeki",
    address: "Jl. Raya Pemogan No. 45, Pemogan, Denpasar Selatan, Bali 80221",
    latitude: -8.7052,
    longitude: 115.2093,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 0.9,
  },
  {
    storeCode: "STR-003",
    name: "Warung Sari Wangi",
    address: "Jl. Tukad Badung No. 27, Renon, Denpasar Selatan, Bali 80226",
    latitude: -8.6812,
    longitude: 115.2238,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 1.2,
  },
  {
    storeCode: "STR-004",
    name: "Toko Berkah Jaya",
    address: "Jl. Tukad Balian No. 88, Renon, Denpasar Selatan, Bali 80226",
    latitude: -8.6788,
    longitude: 115.2295,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 1.35,
  },
  {
    storeCode: "STR-005",
    name: "Warung Ni Luh",
    address: "Jl. Bypass Ngurah Rai No. 210, Sidakarya, Denpasar Selatan, Bali 80224",
    latitude: -8.7128,
    longitude: 115.2248,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 0.8,
  },
  {
    storeCode: "STR-006",
    name: "Toko Anugerah",
    address: "Jl. Raya Sesetan No. 310, Sesetan, Denpasar Selatan, Bali 80223",
    latitude: -8.7012,
    longitude: 115.2168,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 1.05,
  },
  {
    storeCode: "STR-007",
    name: "Warung Merta Jaya",
    address: "Jl. Raya Kediri No. 12, Panjer, Denpasar Selatan, Bali 80225",
    latitude: -8.6884,
    longitude: 115.2286,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 1.15,
  },
  {
    storeCode: "STR-008",
    name: "Toko Sinar Abadi",
    address: "Jl. Raya Pemogan No. 190, Pedungan, Denpasar Selatan, Bali 80222",
    latitude: -8.7086,
    longitude: 115.2052,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 0.85,
  },
  {
    storeCode: "STR-009",
    name: "Warung Dewi Sri",
    address: "Jl. Danau Tamblingan No. 76, Sanur, Denpasar Selatan, Bali 80228",
    latitude: -8.6893,
    longitude: 115.2568,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 1.3,
  },
  {
    storeCode: "STR-010",
    name: "Toko Harapan",
    address: "Jl. Danau Poso No. 18, Sanur Kauh, Denpasar Selatan, Bali 80228",
    latitude: -8.7015,
    longitude: 115.2482,
    assignedSalesEmail: "sales@unistock.id",
    demandFactor: 0.95,
  },
];
