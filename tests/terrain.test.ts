// Tes medan: determinisme, bentuk dataran, kawah, spawn.
import { expect, test } from "bun:test";
import {
  generate,
  isSolid,
  surfaceY,
  carve,
  spawnPositions,
  isWater,
  PLATEAU_X,
} from "../shared/terrain.ts";
import { PLATEAU_Y, WATER_Y, WORLD } from "../shared/constants.ts";

test("determinisme: seed sama → medan identik, seed beda → berbeda", () => {
  const a = generate(12345);
  const b = generate(12345);
  const c = generate(99999);
  expect(a.solid).toEqual(b.solid);
  expect(a.solid).not.toEqual(c.solid);
});

test("dataran rata di 15% dan 85%, dan merupakan titik tertinggi", () => {
  const t = generate(777);
  for (const cx of PLATEAU_X) {
    expect(surfaceY(t, cx)).toBe(PLATEAU_Y);
  }
  // Tidak ada kolom yang lebih tinggi (y lebih kecil) dari dataran.
  let minY = Infinity;
  for (let x = 0; x < WORLD.width; x += 4) minY = Math.min(minY, surfaceY(t, x));
  expect(minY).toBe(PLATEAU_Y);
});

test("tanah padat di bawah permukaan, kosong di atas", () => {
  const t = generate(42);
  const x = PLATEAU_X[0]!;
  expect(isSolid(t, x, PLATEAU_Y - 4)).toBe(false); // di atas permukaan = langit
  expect(isSolid(t, x, PLATEAU_Y + 4)).toBe(true); // di bawah permukaan = tanah
  expect(isSolid(t, x, WORLD.height - 2)).toBe(true); // dasar tetap padat
});

test("carve melubangi lingkaran", () => {
  const t = generate(42);
  const x = PLATEAU_X[0]!;
  const y = PLATEAU_Y + 20;
  expect(isSolid(t, x, y)).toBe(true);
  carve(t, x, y, 30);
  expect(isSolid(t, x, y)).toBe(false); // pusat terhapus
  expect(isSolid(t, x, y + 60)).toBe(true); // di luar radius tetap padat
});

test("spawn di dua dataran, saling berhadapan", () => {
  const t = generate(42);
  const [a, b] = spawnPositions(t);
  expect(a.x).toBe(PLATEAU_X[0]!);
  expect(b.x).toBe(PLATEAU_X[1]!);
  expect(a.y).toBe(PLATEAU_Y);
  expect(a.facing).toBe(1);
  expect(b.facing).toBe(-1);
});

test("garis air", () => {
  expect(isWater(WATER_Y)).toBe(true);
  expect(isWater(WATER_Y - 1)).toBe(false);
});
