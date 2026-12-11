// Semua angka gameplay terpusat di sini (lihat docs/01-GAME-DESIGN.md "Fisika").
// Nilai awal; akan disetel lewat panel debug di Tahap 3.

// Dunia & medan.
export const WORLD = { width: 1600, height: 900 } as const;
export const CELL = 2; // 1 sel bitmask = 2 unit dunia
export const TERRAIN_COLS = WORLD.width / CELL; // 800
export const TERRAIN_ROWS = WORLD.height / CELL; // 450

// Bentuk medan (koordinat y: 0 di atas/langit, makin besar makin ke bawah).
export const PLATEAU_Y = 520; // tinggi permukaan dataran tempat semut berdiri
export const TERRAIN_AMP = 220; // variasi turun dari dataran (lembah)
export const WATER_Y = 840; // garis air: kaki di bawah ini = tenggelam (kalah)
export const PLATEAU_CENTER_FRAC = [0.15, 0.85] as const; // posisi dua dataran
export const PLATEAU_HALF_WIDTH = 60; // setengah lebar dataran (unit)

// Simulasi.
export const DT = 1 / 120; // langkah tetap, deterministik
export const GRAVITY = 400; // unit/s² (nilai default)
export const WIND_ACCEL_PER_UNIT = 12; // percepatan horizontal = angin × ini (default)

// Nilai yang bisa disetel saat uji main (panel debug Tahap 3). Default = nilai di atas.
// Online 1v1 tidak memakai ini (server otoritatif memakai default), jadi determinisme aman.
export const TUNING = { gravity: GRAVITY, windAccelPerUnit: WIND_ACCEL_PER_UNIT };
export const WIND_MIN = -10;
export const WIND_MAX = 10;
export const MAX_SHOT_STEPS = 120 * 15; // batas aman (15 detik terbang)

// Semut.
export const HP_MAX = 100;
export const STAMINA_MAX = 100;
export const STAMINA_PER_UNIT = 0.5; // 1 stamina per 2 unit jarak
export const MAX_CLIMB = 6; // lereng maksimum yang bisa didaki per langkah 1 unit
export const ANT_CENTER_DY = 18; // pusat badan di atas kaki (untuk tabrakan)
export const ANT_HIT_RADIUS = 14; // radius tabrakan proyektil–semut
export const MUZZLE_DY = 18; // tinggi titik luncur di atas kaki

// Jatuh.
export const FALL_SAFE = 60; // jatuh sampai sejauh ini tidak melukai
export const FALL_DMG_PER_UNIT = 1 / 4; // damage per unit di atas FALL_SAFE
export const FALL_DMG_MAX = 25;
