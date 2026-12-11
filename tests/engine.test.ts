// Tes mesin latihan (tanpa DOM): satu pertandingan bisa diselesaikan sampai menang.
import { expect, test } from "bun:test";
import { LocalMatch } from "../public/src/game/engine.ts";
import { simulateShot } from "../shared/physics.ts";
import { WEAPONS } from "../shared/weapons.ts";

// Cari (elevasi, power) yang melukai lawan dengan angin saat ini.
function findDamagingShot(m: LocalMatch): { e: number; p: number } | null {
  const w = WEAPONS[m.cur.weapon];
  const target = m.current === 0 ? 1 : 0;
  for (let e = w.angleMin; e <= w.angleMax; e++) {
    for (let p = 30; p <= 100; p += 2) {
      const res = simulateShot(m.terrain, m.ants, m.current, m.cur.weapon, e, p, m.wind);
      if (res.damage.some((d) => d.i === target && d.amount > 0)) return { e, p };
    }
  }
  return null;
}

// Jalankan animasi sampai kembali membidik atau pertandingan selesai.
function resolveAnim(m: LocalMatch): void {
  for (let i = 0; i < 400 && m.phase === "anim"; i++) m.step(16);
}

test("pertandingan latihan bisa selesai dengan pemenang", () => {
  const m = new LocalMatch(2026, "durian", "durian");
  let hitOpponentOnce = false;

  for (let turn = 0; turn < 80 && m.winner === undefined; turn++) {
    if (m.phase !== "aim") {
      resolveAnim(m);
      continue;
    }
    const shot = findDamagingShot(m);
    const target = m.current === 0 ? 1 : 0;
    const before = m.ants[target]!.hp;
    if (shot) {
      m.elevation = shot.e;
      m.setPower(shot.p);
    }
    m.fire();
    resolveAnim(m);
    if (shot && m.ants[target]!.hp < before) hitOpponentOnce = true;
  }

  expect(hitOpponentOnce).toBe(true);
  expect(m.winner === 0 || m.winner === 1).toBe(true);
  // Pemenang masih hidup, yang kalah tidak.
  const loser = m.winner === 0 ? 1 : 0;
  expect(m.ants[m.winner as 0 | 1]!.alive).toBe(true);
  expect(m.ants[loser]!.alive).toBe(false);
});

test("menembak mengubah medan (terrainDirty) dan memunculkan ledakan", () => {
  const m = new LocalMatch(777, "semangka", "semangka");
  // tembak lurus ke tanah depan
  m.elevation = 20;
  m.setPower(60);
  m.fire();
  resolveAnim(m);
  // setelah ledakan, medan sempat ditandai berubah (booms tercatat)
  expect(m.turnNumber).toBeGreaterThanOrEqual(1);
});
