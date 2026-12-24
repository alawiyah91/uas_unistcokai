import { ROLES, type Role } from "../../../src/lib/constants";

export type SeedUser = {
  name: string;
  email: string;
  /** Kata sandi mentah — akan di-hash dengan bcrypt sebelum disimpan. */
  password: string;
  role: Role;
};

/**
 * Akun demo UniStock AI (1 Admin/Area Manager + 2 Sales Representative).
 * Kredensial ini juga dicantumkan di README untuk keperluan login lokal.
 */
export const seedUsers: SeedUser[] = [
  {
    name: "Ni Komang Ayu Lestari",
    email: "admin@unistock.id",
    password: "Admin@12345",
    role: ROLES.ADMIN,
  },
  {
    name: "I Wayan Agus Pratama",
    email: "sales@unistock.id",
    password: "Sales@12345",
    role: ROLES.SALES,
  },
  {
    name: "Ni Putu Eka Wulandari",
    email: "sales2@unistock.id",
    password: "Sales@12345",
    role: ROLES.SALES,
  },
];
