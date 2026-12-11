// Medan deterministik: bitmask solid 800×450, dibuat dari seed.
// Murni & dapat diuji. Koordinat dunia: x→kanan, y→bawah (0 langit, height dasar).
import {
  WORLD,
  CELL,
  TERRAIN_COLS,
  TERRAIN_ROWS,
  PLATEAU_Y,
  TERRAIN_AMP,
  WATER_Y,
  PLATEAU_CENTER_FRAC,
  PLATEAU_HALF_WIDTH,
} from "./constants.ts";
import { mulberry32 } from "./rng.ts";

export type Terrain = {
  cols: number;
  rows: number;
  cell: number;
  width: number;
  height: number;
  solid: Uint8Array; // baris-mayor: idx = row*cols + col
};

export const PLATEAU_X = PLATEAU_CENTER_FRAC.map((f) => Math.round(f * WORLD.width));

function emptyTerrain(): Terrain {
  return {
    cols: TERRAIN_COLS,
    rows: TERRAIN_ROWS,
    cell: CELL,
    width: WORLD.width,
    height: WORLD.height,
    solid: new Uint8Array(TERRAIN_COLS * TERRAIN_ROWS),
  };
}

function inPlateau(x: number): boolean {
  return PLATEAU_X.some((cx) => Math.abs(x - cx) <= PLATEAU_HALF_WIDTH);
}

// Tinggi permukaan (y) untuk kolom x. Selalu >= PLATEAU_Y, sehingga dataran
// adalah titik tertinggi (tidak ada bukit yang menghalangi antar-dataran).
function surfaceHeightAt(x: number, waves: { f: number; p: number; a: number }[], norm: number): number {
  if (inPlateau(x)) return PLATEAU_Y;
  let v = 0;
  for (const w of waves) v += w.a * 0.5 * (1 + Math.sin((w.f * 2 * Math.PI * x) / WORLD.width + w.p));
  const h01 = v / norm; // [0,1]
  return PLATEAU_Y + h01 * TERRAIN_AMP;
}

export function generate(seed: number): Terrain {
  const t = emptyTerrain();
  const rng = mulberry32(seed);
  const waves = Array.from({ length: 4 }, (_, k) => ({
    f: (k + 1) * (1 + rng()),
    p: rng() * Math.PI * 2,
    a: 1 / (k + 1),
  }));
  const norm = waves.reduce((s, w) => s + w.a, 0);

  for (let col = 0; col < t.cols; col++) {
    const x = col * CELL + CELL / 2;
    const h = surfaceHeightAt(x, waves, norm);
    const startRow = Math.max(0, Math.floor(h / CELL));
    for (let row = startRow; row < t.rows; row++) t.solid[row * t.cols + col] = 1;
  }
  return t;
}

export function isSolid(t: Terrain, x: number, y: number): boolean {
  if (x < 0 || x >= t.width || y < 0 || y >= t.height) return false;
  const col = Math.floor(x / t.cell);
  const row = Math.floor(y / t.cell);
  return t.solid[row * t.cols + col] === 1;
}

// y permukaan (atas tanah) di kolom x, dipindai dari atas. height jika kosong.
export function surfaceY(t: Terrain, x: number): number {
  if (x < 0 || x >= t.width) return t.height;
  const col = Math.floor(x / t.cell);
  for (let row = 0; row < t.rows; row++) {
    if (t.solid[row * t.cols + col] === 1) return row * t.cell;
  }
  return t.height;
}

// Permukaan padat pertama pada/di bawah fromY (untuk jatuh). height jika tidak ada.
export function surfaceYBelow(t: Terrain, x: number, fromY: number): number {
  if (x < 0 || x >= t.width) return t.height;
  const col = Math.floor(x / t.cell);
  const startRow = Math.max(0, Math.floor(fromY / t.cell));
  for (let row = startRow; row < t.rows; row++) {
    if (t.solid[row * t.cols + col] === 1) return row * t.cell;
  }
  return t.height;
}

// Lubangi lingkaran (ledakan). Mengubah terrain di tempat.
export function carve(t: Terrain, cx: number, cy: number, r: number): void {
  const minCol = Math.max(0, Math.floor((cx - r) / t.cell));
  const maxCol = Math.min(t.cols - 1, Math.floor((cx + r) / t.cell));
  const minRow = Math.max(0, Math.floor((cy - r) / t.cell));
  const maxRow = Math.min(t.rows - 1, Math.floor((cy + r) / t.cell));
  const r2 = r * r;
  for (let row = minRow; row <= maxRow; row++) {
    const py = row * t.cell + t.cell / 2;
    for (let col = minCol; col <= maxCol; col++) {
      const px = col * t.cell + t.cell / 2;
      if ((px - cx) ** 2 + (py - cy) ** 2 <= r2) t.solid[row * t.cols + col] = 0;
    }
  }
}

export type Spawn = { x: number; y: number; facing: 1 | -1 };

// Dua titik spawn di dataran, saling berhadapan.
export function spawnPositions(t: Terrain): [Spawn, Spawn] {
  const left = PLATEAU_X[0]!;
  const right = PLATEAU_X[1]!;
  return [
    { x: left, y: surfaceY(t, left), facing: 1 },
    { x: right, y: surfaceY(t, right), facing: -1 },
  ];
}

// Apakah y ini di dalam/di bawah garis air (tenggelam).
export function isWater(y: number): boolean {
  return y >= WATER_Y;
}
