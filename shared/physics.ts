// Fisika deterministik: lintasan tembakan, jalan, jatuh. Murni & dapat diuji.
// Semua langkah waktu tetap DT. Server menjalankan ini; client hanya menganimasikan.
import {
  DT,
  GRAVITY,
  WIND_ACCEL_PER_UNIT,
  MAX_SHOT_STEPS,
  STAMINA_PER_UNIT,
  MAX_CLIMB,
  ANT_CENTER_DY,
  ANT_HIT_RADIUS,
  MUZZLE_DY,
  FALL_SAFE,
  FALL_DMG_PER_UNIT,
  FALL_DMG_MAX,
} from "./constants.ts";
import { WEAPONS, isAngleInRange, type WeaponId } from "./weapons.ts";
import { isSolid, surfaceY, surfaceYBelow, isWater, type Terrain } from "./terrain.ts";

export type Vec = { x: number; y: number };

export type AntState = {
  x: number;
  y: number; // posisi kaki
  facing: 1 | -1;
  hp: number;
  alive: boolean;
};

export type ShotResult = {
  path: Vec[]; // titik lintasan (termasuk titik ledak)
  impact: Vec | null; // null = keluar arena tanpa meledak
  crater: { x: number; y: number; r: number } | null;
  damage: { i: number; amount: number }[]; // damage ledakan per semut
};

const DEG = Math.PI / 180;

// Simulasikan satu tembakan. TIDAK mengubah terrain/ants; pemanggil menerapkan hasil.
export function simulateShot(
  terrain: Terrain,
  ants: readonly AntState[],
  shooter: number,
  weapon: WeaponId,
  elevationDeg: number,
  power: number,
  wind: number,
): ShotResult {
  if (!isAngleInRange(weapon, elevationDeg)) {
    throw new RangeError(`Sudut ${elevationDeg}° di luar rentang senjata ${weapon}.`);
  }
  if (power < 0 || power > 100) throw new RangeError(`Power ${power} di luar 0–100.`);

  const w = WEAPONS[weapon];
  const s = ants[shooter]!;
  const speed = (w.maxSpeed * power) / 100;
  const facing = s.facing;

  // Elevasi relatif arah hadap: 0 mendatar ke depan, 90 tegak ke atas.
  let vx = speed * Math.cos(elevationDeg * DEG) * facing;
  let vy = -speed * Math.sin(elevationDeg * DEG);
  let x = s.x + facing * 6;
  let y = s.y - MUZZLE_DY;

  const gravity = GRAVITY * w.gravityMul;
  const windAcc = wind * WIND_ACCEL_PER_UNIT * w.windMul;

  const path: Vec[] = [{ x, y }];
  let impact: Vec | null = null;

  for (let step = 0; step < MAX_SHOT_STEPS; step++) {
    vx += windAcc * DT;
    vy += gravity * DT;
    x += vx * DT;
    y += vy * DT;

    // Keluar kiri/kanan/bawah → hilang tanpa ledakan. Di atas (y<0) tetap lanjut.
    if (x < 0 || x >= terrain.width || y >= terrain.height) break;

    // Tabrakan dengan semut (lewati penembak di awal agar tidak meledak di moncong).
    for (let i = 0; i < ants.length; i++) {
      const a = ants[i]!;
      if (!a.alive) continue;
      if (i === shooter && step < 6) continue;
      const dx = x - a.x;
      const dy = y - (a.y - ANT_CENTER_DY);
      if (dx * dx + dy * dy <= ANT_HIT_RADIUS * ANT_HIT_RADIUS) {
        impact = { x, y };
        break;
      }
    }
    if (impact) break;

    // Tabrakan dengan tanah.
    if (y >= 0 && isSolid(terrain, x, y)) {
      impact = { x, y };
      break;
    }

    if (step % 3 === 0) path.push({ x, y });
  }

  if (!impact) return { path, impact: null, crater: null, damage: [] };

  path.push(impact);
  const crater = { x: impact.x, y: impact.y, r: w.blastRadius };
  const damage: { i: number; amount: number }[] = [];
  for (let i = 0; i < ants.length; i++) {
    const a = ants[i]!;
    if (!a.alive) continue;
    const dist = Math.hypot(impact.x - a.x, impact.y - (a.y - ANT_CENTER_DY));
    if (dist < w.blastRadius) {
      const amount = Math.round(w.damageMax * (1 - dist / w.blastRadius));
      if (amount > 0) damage.push({ i, amount });
    }
  }
  return { path, impact, crater, damage };
}

export type WalkResult = { x: number; y: number; moved: boolean; staminaCost: number };

// Coba melangkah 1 unit ke arah dir. Mendaki lereng hingga MAX_CLIMB; selain itu terhalang.
// Turunan curam dibiarkan (settleFall yang menjatuhkan setelahnya).
export function walkStep(terrain: Terrain, ant: AntState, dir: 1 | -1): WalkResult {
  const nx = ant.x + dir;
  if (nx < 0 || nx >= terrain.width) return { x: ant.x, y: ant.y, moved: false, staminaCost: 0 };
  const ny = surfaceY(terrain, nx);
  const rise = ant.y - ny; // >0 berarti tanah di depan lebih tinggi
  if (rise > MAX_CLIMB) return { x: ant.x, y: ant.y, moved: false, staminaCost: 0 };
  const newY = ny <= ant.y ? ny : ant.y; // naik ke lereng, atau tetap (lalu jatuh)
  return { x: nx, y: newY, moved: true, staminaCost: STAMINA_PER_UNIT };
}

export type FallResult = { x: number; y: number; fallDistance: number; fallDamage: number; drowned: boolean };

// Jatuhkan semut ke permukaan di bawahnya (dipakai setelah medan berubah / didorong).
export function settleFall(terrain: Terrain, x: number, y: number): FallResult {
  const surface = surfaceYBelow(terrain, x, y);
  const fallDistance = Math.max(0, surface - y);
  const drowned = surface >= terrain.height || isWater(surface);
  const fallDamage = drowned
    ? 0
    : Math.min(FALL_DMG_MAX, Math.max(0, Math.floor((fallDistance - FALL_SAFE) * FALL_DMG_PER_UNIT)));
  return { x, y: surface, fallDistance, fallDamage, drowned };
}
