// Koneksi tunggal ke PostgreSQL lewat Bun.SQL (pool maksimum 10).
// Semua query sebenarnya ada di server/repo/. Di sini hanya koneksi + cek sehat.
import { SQL } from "bun";
import { config } from "./config.ts";

export const sql = new SQL({
  url: config.databaseUrl,
  max: 10,
});

// Dipanggil saat start: memastikan database bisa dihubungi sebelum melayani.
export async function checkDbConnection(): Promise<void> {
  await sql`SELECT 1`;
}

// Dipakai oleh /health: true jika query ringan berhasil.
export async function isDbHealthy(): Promise<boolean> {
  try {
    await sql`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
