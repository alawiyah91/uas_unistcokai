import { compare, hash } from "bcryptjs";

/** Jumlah putaran salt bcrypt. Naikkan nilainya bila ingin lebih lambat & aman. */
export const PASSWORD_SALT_ROUNDS = 10;

/** Menghasilkan hash bcrypt dari kata sandi mentah. */
export function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, PASSWORD_SALT_ROUNDS);
}

/** Membandingkan kata sandi mentah dengan hash yang tersimpan di database. */
export function verifyPassword(
  plainPassword: string,
  passwordHash: string,
): Promise<boolean> {
  return compare(plainPassword, passwordHash);
}
