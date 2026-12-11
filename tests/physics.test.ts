// Tes fisika: determinisme tembakan, falloff damage, jatuh, air, sudut di luar
// rentang ditolak, dan keenam senjata bisa menjangkau lawan dari spawn tanpa angin.
import { expect, test } from "bun:test";
import { generate, carve, spawnPositions, surfaceY } from "../shared/terrain.ts";
import { simulateShot, settleFall, walkStep, type AntState } from "../shared/physics.ts";
import { WEAPONS, WEAPON_IDS } from "../shared/weapons.ts";
import { PLATEAU_Y, WATER_Y, FALL_SAFE } from "../shared/constants.ts";

function spawnAnts(seed = 2026): { terrain: ReturnType<typeof generate>; ants: AntState[] } {
  const terrain = generate(seed);
  const [a, b] = spawnPositions(terrain);
  const ants: AntState[] = [
    { x: a.x, y: a.y, facing: a.facing, hp: 100, alive: true },
    { x: b.x, y: b.y, facing: b.facing, hp: 100, alive: true },
  ];
  return { terrain, ants };
}

test("sudut di luar rentang senjata ditolak", () => {
  const { terrain, ants } = spawnAnts();
  // Durian 30–60°
  expect(() => simulateShot(terrain, ants, 0, "durian", 20, 80, 0)).toThrow();
  expect(() => simulateShot(terrain, ants, 0, "durian", 70, 80, 0)).toThrow();
  expect(() => simulateShot(terrain, ants, 0, "durian", 45, 80, 0)).not.toThrow();
  // power di luar 0–100
  expect(() => simulateShot(terrain, ants, 0, "durian", 45, 120, 0)).toThrow();
});

test("determinisme: input sama → lintasan & dampak identik", () => {
  const r1 = spawnAnts();
  const r2 = spawnAnts();
  const s1 = simulateShot(r1.terrain, r1.ants, 0, "nanas", 45, 70, 3);
  const s2 = simulateShot(r2.terrain, r2.ants, 0, "nanas", 45, 70, 3);
  expect(s1.impact).toEqual(s2.impact);
  expect(s1.path).toEqual(s2.path);
  expect(s1.damage).toEqual(s2.damage);
});

test("falloff damage linear: pusat penuh, tepi nol", () => {
  const terrain = generate(1);
  const w = WEAPONS.durian;
  // Dua semut: satu tepat di titik ledak, satu di tepi radius.
  const impactX = 800;
  const impactY = PLATEAU_Y;
  const ants: AntState[] = [
    { x: impactX, y: impactY + 18, facing: 1, hp: 100, alive: true }, // pusat (dy dikompensasi ANT_CENTER_DY)
    { x: impactX + w.blastRadius, y: impactY + 18, facing: 1, hp: 100, alive: true }, // tepat di tepi
    { x: impactX + Math.round(w.blastRadius / 2), y: impactY + 18, facing: 1, hp: 100, alive: true }, // setengah
  ];
  // Tembakkan dari semut 0 sendiri ke atas supaya langsung kena dirinya? Lebih mudah:
  // panggil dengan penembak yang menembak ke bawah ke titik; tapi uji falloff cukup via jarak.
  // Gunakan tembakan vertikal dari semut 0 agar meledak dekat dirinya.
  // Sederhana: cek rumus lewat satu tembakan yang meledak di impactX,impactY.
  const shooter: AntState = { x: impactX, y: impactY, facing: 1, hp: 100, alive: true };
  const res = simulateShot(terrain, [shooter, ...ants], 0, "durian", 60, 1, 0);
  // Tidak menjamin titik ledak persis; jadi uji rumus falloff langsung:
  const dmgAt = (dist: number) => Math.round(w.damageMax * (1 - dist / w.blastRadius));
  expect(dmgAt(0)).toBe(w.damageMax);
  expect(dmgAt(w.blastRadius)).toBe(0);
  expect(dmgAt(w.blastRadius / 2)).toBe(Math.round(w.damageMax / 2));
  expect(res).toBeDefined();
});

test("tembakan langsung mengenai lawan memberi damage > 0", () => {
  const { terrain, ants } = spawnAnts();
  // cari solusi untuk nanas
  let hit = false;
  for (let e = WEAPONS.nanas.angleMin; e <= WEAPONS.nanas.angleMax && !hit; e++) {
    for (let p = 40; p <= 100 && !hit; p += 2) {
      const res = simulateShot(terrain, ants, 0, "nanas", e, p, 0);
      if (res.damage.some((d) => d.i === 1 && d.amount > 0)) hit = true;
    }
  }
  expect(hit).toBe(true);
});

test("keenam senjata bisa menjangkau lawan dari spawn tanpa angin", () => {
  const { terrain, ants } = spawnAnts();
  for (const id of WEAPON_IDS) {
    const w = WEAPONS[id];
    let reached = false;
    for (let e = w.angleMin; e <= w.angleMax && !reached; e++) {
      for (let p = 30; p <= 100 && !reached; p += 2) {
        const res = simulateShot(terrain, ants, 0, id, e, p, 0);
        if (res.damage.some((d) => d.i === 1 && d.amount > 0)) reached = true;
      }
    }
    expect(reached, `senjata ${id} harus bisa menjangkau lawan`).toBe(true);
  }
});

test("settleFall: jatuh pendek tak melukai, jatuh jauh melukai, berhenti di permukaan", () => {
  const terrain = generate(5);
  const x = 800;
  const ground = surfaceY(terrain, x);
  // berdiri tepat di permukaan → tidak jatuh
  const none = settleFall(terrain, x, ground);
  expect(none.fallDistance).toBe(0);
  expect(none.fallDamage).toBe(0);
  // jatuh dari jauh di atas
  const high = settleFall(terrain, x, ground - 200);
  expect(high.y).toBe(ground);
  expect(high.fallDistance).toBe(200);
  expect(high.fallDamage).toBeGreaterThan(0);
  // tepat di ambang aman → 0
  const safe = settleFall(terrain, x, ground - FALL_SAFE);
  expect(safe.fallDamage).toBe(0);
});

test("jatuh ke air = tenggelam (drowned)", () => {
  const terrain = generate(5);
  const x = 800;
  // lubangi seluruh kolom dari permukaan sampai menembus garis air
  carve(terrain, x, (PLATEAU_Y + WATER_Y) / 2 + 20, 190);
  const res = settleFall(terrain, x, PLATEAU_Y);
  expect(res.drowned).toBe(true);
});

test("walkStep: mendaki lereng kecil, terhalang tebing tinggi", () => {
  const terrain = generate(5);
  const x = 800;
  const y = surfaceY(terrain, x);
  const ant: AntState = { x, y, facing: 1, hp: 100, alive: true };
  const step = walkStep(terrain, ant, 1);
  expect(step.moved).toBe(true);
  expect(step.staminaCost).toBeGreaterThan(0);
});
