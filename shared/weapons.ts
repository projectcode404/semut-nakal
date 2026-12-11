// Data 6 senjata. Angka awal dari docs/01-GAME-DESIGN.md (bagian Senjata).
// Dipakai server (otoritatif) & client. Deterministik, tanpa API Bun/DOM.
// Sudut = elevasi (derajat) relatif arah hadap semut: 0 mendatar, 90 tegak.

export const WEAPON_IDS = ["semangka", "nanas", "durian", "bazoka", "granat", "palu"] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

export type Weapon = {
  id: WeaponId;
  name: string; // teks untuk pemain (Bahasa Indonesia)
  angleMin: number; // batas bawah rentang elevasi (derajat)
  angleMax: number; // batas atas rentang elevasi (derajat)
  damageMax: number; // damage di pusat ledakan
  blastRadius: number; // radius ledakan (unit dunia)
  maxSpeed: number; // kecepatan peluru pada power 100 (unit/s)
  gravityMul: number; // pengali gravitasi untuk proyektil ini
  windMul: number; // pengali angin untuk proyektil ini
};

export const WEAPONS: Record<WeaponId, Weapon> = {
  semangka: { id: "semangka", name: "Semangka", angleMin: 10, angleMax: 80, damageMax: 20, blastRadius: 52, maxSpeed: 900, gravityMul: 1, windMul: 1 },
  nanas: { id: "nanas", name: "Nanas", angleMin: 20, angleMax: 70, damageMax: 26, blastRadius: 42, maxSpeed: 900, gravityMul: 1, windMul: 1 },
  durian: { id: "durian", name: "Durian", angleMin: 30, angleMax: 60, damageMax: 32, blastRadius: 34, maxSpeed: 900, gravityMul: 1, windMul: 1 },
  bazoka: { id: "bazoka", name: "Bazoka", angleMin: 30, angleMax: 60, damageMax: 28, blastRadius: 36, maxSpeed: 1200, gravityMul: 0.6, windMul: 0.4 },
  granat: { id: "granat", name: "Granat", angleMin: 60, angleMax: 85, damageMax: 38, blastRadius: 46, maxSpeed: 900, gravityMul: 1, windMul: 1 },
  palu: { id: "palu", name: "Palu Petir", angleMin: 45, angleMax: 85, damageMax: 45, blastRadius: 28, maxSpeed: 820, gravityMul: 1, windMul: 1.3 },
};

export function isWeaponId(x: unknown): x is WeaponId {
  return typeof x === "string" && (WEAPON_IDS as readonly string[]).includes(x);
}

// True jika elevasi (derajat) berada dalam rentang senjata (batas inklusif).
export function isAngleInRange(weapon: WeaponId, elevationDeg: number): boolean {
  const w = WEAPONS[weapon];
  return elevationDeg >= w.angleMin && elevationDeg <= w.angleMax;
}
