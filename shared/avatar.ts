// Avatar = objek indeks pilihan (lihat docs/01-GAME-DESIGN.md "Kustomisasi").
// Dipakai server (validasi) & client (render, Tahap 4). Deterministik.
// Render berlapis lengkap menyusul di Tahap 4; di sini cukup data & validasi.

export type Avatar = {
  gender: number;
  hair: number;
  hairColor: number;
  brows: number;
  eyes: number;
  mouth: number;
  skin: number;
};

// Jumlah pilihan per bagian (indeks valid: 0..count-1).
export const AVATAR_COUNTS = {
  gender: 2, // Cewek, Cowok
  hair: 8, // Botak, Jambul, Poni, Kuncir dua, Keriting, Mohawk, Rambut panjang, Kuncir kuda
  hairColor: 8, // hitam, cokelat, pirang, merah, biru, pink, hijau, putih
  brows: 5, // Tipis, Tebal, Marah, Sedih, Melengkung
  eyes: 6, // Bulat, Sipit, Berbinar, Mengantuk, Kacamata, Bintang
  mouth: 6, // Senyum, Lebar, Kucing, Kaget, Gigi kelinci, Datar
  skin: 8, // 8 tone warna kulit
} as const;

export type AvatarPart = keyof typeof AVATAR_COUNTS;
export const AVATAR_PARTS = Object.keys(AVATAR_COUNTS) as AvatarPart[];

// Validasi ketat: objek dengan tepat kunci yang benar, indeks bilangan bulat dalam jangkauan.
export function isValidAvatar(x: unknown): x is Avatar {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return false;
  const obj = x as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length !== AVATAR_PARTS.length) return false;
  for (const part of AVATAR_PARTS) {
    const v = obj[part];
    if (typeof v !== "number" || !Number.isInteger(v)) return false;
    if (v < 0 || v >= AVATAR_COUNTS[part]) return false;
  }
  return true;
}

// Avatar default aman (semua indeks 0) — dipakai sebagai titik awal editor.
export function defaultAvatar(): Avatar {
  return { gender: 0, hair: 0, hairColor: 0, brows: 0, eyes: 0, mouth: 0, skin: 0 };
}
