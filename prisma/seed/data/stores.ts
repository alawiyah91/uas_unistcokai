export type SeedStore = {
  storeCode: string;
  name: string;
  ownerName: string;
  address: string;
  latitude: number;
  longitude: number;
  /** Kelas toko (PRD: stores.tier): Platinum (besar), Gold (menengah), Silver (kecil). */
  tier: "Platinum" | "Gold" | "Silver";
  /** Email sales lapangan yang ditugaskan mengelola toko ini. */
  assignedSalesEmail?: string;
  /**
   * Faktor ukuran toko terhadap permintaan dasar produk (1.0 = warung sedang).
   * Dipakai simulator penjualan untuk membedakan toko besar vs toko kecil.
   */
  demandFactor: number;
};

/**
 * 25 toko/warung General Trade di Denpasar Selatan, Bali (Sesetan, Pemogan,
 * Pedungan, Sidakarya, Renon, Panjer, Sanur Kaja/Kauh) — seluruh koordinat
 * berada dalam radius ± 0,5–7 km dari depot (Sesetan) dan dibagi ke 2 sales.
 */
export const seedStores: SeedStore[] = [
  { storeCode: "STR-001", name: "Warung Bu Made", ownerName: "I Made Sutarja", address: "Jl. Raya Sesetan No. 152, Sesetan, Denpasar Selatan, Bali 80223", latitude: -8.6938, longitude: 115.2142, tier: "Gold", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.1 },
  { storeCode: "STR-002", name: "Toko Sumber Rejeki", ownerName: "I Ketut Wirata", address: "Jl. Raya Pemogan No. 45, Pemogan, Denpasar Selatan, Bali 80221", latitude: -8.7052, longitude: 115.2093, tier: "Silver", assignedSalesEmail: "sales@unistock.id", demandFactor: 0.9 },
  { storeCode: "STR-003", name: "Warung Sari Wangi", ownerName: "Ni Wayan Sari", address: "Jl. Tukad Badung No. 27, Renon, Denpasar Selatan, Bali 80226", latitude: -8.6812, longitude: 115.2238, tier: "Gold", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.2 },
  { storeCode: "STR-004", name: "Toko Berkah Jaya", ownerName: "I Nyoman Suarta", address: "Jl. Tukad Balian No. 88, Renon, Denpasar Selatan, Bali 80226", latitude: -8.6788, longitude: 115.2295, tier: "Platinum", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.35 },
  { storeCode: "STR-005", name: "Warung Ni Luh", ownerName: "Ni Luh Kerti", address: "Jl. Bypass Ngurah Rai No. 210, Sidakarya, Denpasar Selatan, Bali 80224", latitude: -8.7128, longitude: 115.2248, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.8 },
  { storeCode: "STR-006", name: "Toko Anugerah", ownerName: "I Gede Wardana", address: "Jl. Raya Sesetan No. 310, Sesetan, Denpasar Selatan, Bali 80223", latitude: -8.7012, longitude: 115.2168, tier: "Gold", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.05 },
  { storeCode: "STR-007", name: "Warung Merta Jaya", ownerName: "I Wayan Merta", address: "Jl. Raya Kediri No. 12, Panjer, Denpasar Selatan, Bali 80225", latitude: -8.6884, longitude: 115.2286, tier: "Gold", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.15 },
  { storeCode: "STR-008", name: "Toko Sinar Abadi", ownerName: "I Komang Adi", address: "Jl. Raya Pemogan No. 190, Pedungan, Denpasar Selatan, Bali 80222", latitude: -8.7086, longitude: 115.2052, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.85 },
  { storeCode: "STR-009", name: "Warung Dewi Sri", ownerName: "Ni Made Dewi", address: "Jl. Danau Tamblingan No. 76, Sanur, Denpasar Selatan, Bali 80228", latitude: -8.6893, longitude: 115.2568, tier: "Platinum", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.3 },
  { storeCode: "STR-010", name: "Toko Harapan", ownerName: "I Putu Sudarma", address: "Jl. Danau Poso No. 18, Sanur Kauh, Denpasar Selatan, Bali 80228", latitude: -8.7015, longitude: 115.2482, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.95 },
  { storeCode: "STR-011", name: "Warung Taman Sari", ownerName: "Ni Ketut Rai", address: "Jl. Danau Buyan No. 9, Sanur, Denpasar Selatan, Bali 80228", latitude: -8.6945, longitude: 115.2605, tier: "Gold", assignedSalesEmail: "sales2@unistock.id", demandFactor: 1.1 },
  { storeCode: "STR-012", name: "Toko Mekar Sari", ownerName: "I Wayan Sukra", address: "Jl. Hang Tuah No. 55, Sanur Kaja, Denpasar Selatan, Bali 80227", latitude: -8.6848, longitude: 115.2536, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.9 },
  { storeCode: "STR-013", name: "Warung Ayu Lestari", ownerName: "Ni Putu Ayu", address: "Jl. Tukad Yeh Aya No. 14, Renon, Denpasar Selatan, Bali 80226", latitude: -8.6742, longitude: 115.232, tier: "Silver", assignedSalesEmail: "sales@unistock.id", demandFactor: 0.95 },
  { storeCode: "STR-014", name: "Toko Karya Mandiri", ownerName: "I Made Wirawan", address: "Jl. Tukad Pakerisan No. 66, Panjer, Denpasar Selatan, Bali 80225", latitude: -8.6822, longitude: 115.2368, tier: "Gold", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.15 },
  { storeCode: "STR-015", name: "Warung Sri Rejeki", ownerName: "Ni Kadek Sri", address: "Jl. Pulau Moyo No. 21, Pedungan, Denpasar Selatan, Bali 80222", latitude: -8.7068, longitude: 115.2025, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.85 },
  { storeCode: "STR-016", name: "Toko Jaya Makmur", ownerName: "I Ketut Marta", address: "Jl. Pulau Saelus No. 33, Pedungan, Denpasar Selatan, Bali 80222", latitude: -8.7112, longitude: 115.1988, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.8 },
  { storeCode: "STR-017", name: "Warung Sumber Urip", ownerName: "I Wayan Urip", address: "Jl. Raya Sidakarya No. 72, Sidakarya, Denpasar Selatan, Bali 80224", latitude: -8.7165, longitude: 115.2168, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.85 },
  { storeCode: "STR-018", name: "Toko Bintang Timur", ownerName: "I Komang Sujana", address: "Jl. Raya Sesetan No. 420, Sesetan, Denpasar Selatan, Bali 80223", latitude: -8.7048, longitude: 115.2158, tier: "Gold", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.0 },
  { storeCode: "STR-019", name: "Warung Gita Sari", ownerName: "Ni Luh Gita", address: "Jl. Taman Sari No. 5, Sesetan, Denpasar Selatan, Bali 80223", latitude: -8.6978, longitude: 115.2112, tier: "Silver", assignedSalesEmail: "sales@unistock.id", demandFactor: 0.9 },
  { storeCode: "STR-020", name: "Toko Wira Bhakti", ownerName: "I Nyoman Wira", address: "Jl. Raya Pemogan No. 88, Pemogan, Denpasar Selatan, Bali 80221", latitude: -8.7022, longitude: 115.2075, tier: "Gold", assignedSalesEmail: "sales2@unistock.id", demandFactor: 1.05 },
  { storeCode: "STR-021", name: "Warung Purnama", ownerName: "I Putu Purnama", address: "Jl. Danau Beratan No. 12, Sanur Kauh, Denpasar Selatan, Bali 80228", latitude: -8.6988, longitude: 115.2438, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.9 },
  { storeCode: "STR-022", name: "Toko Surya Mas", ownerName: "I Gede Surya", address: "Jl. Danau Tondano No. 40, Sanur Kauh, Denpasar Selatan, Bali 80228", latitude: -8.7032, longitude: 115.2528, tier: "Gold", assignedSalesEmail: "sales@unistock.id", demandFactor: 1.1 },
  { storeCode: "STR-023", name: "Warung Cempaka", ownerName: "Ni Wayan Cempaka", address: "Jl. Tukad Bilok No. 7, Panjer, Denpasar Selatan, Bali 80225", latitude: -8.6835, longitude: 115.2218, tier: "Silver", assignedSalesEmail: "sales@unistock.id", demandFactor: 0.9 },
  { storeCode: "STR-024", name: "Toko Dharma Bakti", ownerName: "I Ketut Dharma", address: "Jl. Tukad Badung No. 95, Renon, Denpasar Selatan, Bali 80226", latitude: -8.6772, longitude: 115.2264, tier: "Gold", assignedSalesEmail: "sales2@unistock.id", demandFactor: 1.05 },
  { storeCode: "STR-025", name: "Warung Sari Bumi", ownerName: "Ni Made Sari", address: "Jl. Bypass Ngurah Rai No. 320, Sidakarya, Denpasar Selatan, Bali 80224", latitude: -8.7182, longitude: 115.2215, tier: "Silver", assignedSalesEmail: "sales2@unistock.id", demandFactor: 0.85 },
];
