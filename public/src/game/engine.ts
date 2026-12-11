// Mesin pertandingan latihan lokal (satu perangkat, tanpa jaringan).
// Memakai simulasi deterministik di shared/. Angin memakai Math.random di sini
// (hanya client/latihan; shared tetap bebas Math.random).
import { generate, carve, spawnPositions, type Terrain } from "../../../shared/terrain.ts";
import { simulateShot, walkStep, settleFall, type AntState, type ShotResult, type Vec } from "../../../shared/physics.ts";
import { WEAPONS, type WeaponId } from "../../../shared/weapons.ts";
import { HP_MAX, STAMINA_MAX, WIND_MIN, WIND_MAX } from "../../../shared/constants.ts";

export type Ant = AntState & { stamina: number; weapon: WeaponId };
export type Phase = "aim" | "anim" | "over";
export type FloatText = { x: number; y: number; text: string; age: number; color: string };
export type Boom = { x: number; y: number; r: number; age: number };

export const TURN_MS = 25000;
const WALK_SPEED = 72; // unit/detik
const EXPLODE_MS = 450;

export class LocalMatch {
  terrain: Terrain;
  ants: [Ant, Ant];
  current: 0 | 1 = 0;
  wind = 0;
  phase: Phase = "aim";
  elevation = 45;
  power = 50;
  timeLeft = TURN_MS;
  shake = 0;
  floats: FloatText[] = [];
  booms: Boom[] = [];
  winner: 0 | 1 | null | undefined = undefined; // undefined=berjalan, null=seri
  moveDir: 0 | 1 | -1 = 0;
  turnNumber = 1;
  terrainDirty = false; // true setelah medan berubah (perlu repaint layer)
  readonly seed: number;

  private anim: { res: ShotResult; t: number; exploded: boolean; flightMs: number } | null = null;

  constructor(seed = (Math.random() * 1e9) | 0, w0: WeaponId = "nanas", w1: WeaponId = "nanas") {
    this.seed = seed;
    this.terrain = generate(seed);
    const [a, b] = spawnPositions(this.terrain);
    this.ants = [
      { x: a.x, y: a.y, facing: a.facing, hp: HP_MAX, alive: true, stamina: STAMINA_MAX, weapon: w0 },
      { x: b.x, y: b.y, facing: b.facing, hp: HP_MAX, alive: true, stamina: STAMINA_MAX, weapon: w1 },
    ];
    this.startTurn();
  }

  get cur(): Ant {
    return this.ants[this.current];
  }

  setWeapon(i: 0 | 1, w: WeaponId): void {
    this.ants[i].weapon = w;
    if (i === this.current) this.clampElevation();
  }

  private clampElevation(): void {
    const w = WEAPONS[this.cur.weapon];
    this.elevation = Math.max(w.angleMin, Math.min(w.angleMax, this.elevation));
  }

  private startTurn(): void {
    this.wind = WIND_MIN + Math.floor(Math.random() * (WIND_MAX - WIND_MIN + 1));
    this.timeLeft = TURN_MS;
    this.power = 50;
    const w = WEAPONS[this.cur.weapon];
    this.elevation = Math.round((w.angleMin + w.angleMax) / 2);
    this.moveDir = 0;
    this.cur.stamina = STAMINA_MAX;
    this.phase = "aim";
  }

  aimBy(dDeg: number): void {
    if (this.phase !== "aim") return;
    this.elevation += dDeg;
    this.clampElevation();
  }

  // Set elevasi dari arah tembak yang diinginkan (dx,dy dunia; y ke bawah).
  setAimFromDirection(dx: number, dy: number): void {
    if (this.phase !== "aim") return;
    const f = this.cur.facing;
    let deg = (Math.atan2(-dy, dx * f) * 180) / Math.PI; // 0 mendatar depan, 90 atas
    this.elevation = deg;
    this.clampElevation();
  }

  setPower(p: number): void {
    this.power = Math.max(0, Math.min(100, p));
  }

  fire(): void {
    if (this.phase !== "aim") return;
    const res = simulateShot(
      this.terrain,
      this.ants,
      this.current,
      this.cur.weapon,
      this.elevation,
      this.power,
      this.wind,
    );
    const flightMs = Math.max(300, Math.min(1500, res.path.length * 22));
    this.anim = { res, t: 0, exploded: false, flightMs };
    this.phase = "anim";
    this.moveDir = 0;
  }

  getProjectile(): Vec | null {
    if (!this.anim || this.anim.exploded) return null;
    const { res, t, flightMs } = this.anim;
    const prog = Math.min(1, t / flightMs);
    const idx = Math.min(res.path.length - 1, Math.floor(prog * (res.path.length - 1)));
    return res.path[idx] ?? null;
  }

  step(dtMs: number): void {
    // Peluruhan efek.
    for (const f of this.floats) f.age += dtMs;
    this.floats = this.floats.filter((f) => f.age < 1200);
    for (const b of this.booms) b.age += dtMs;
    this.booms = this.booms.filter((b) => b.age < EXPLODE_MS);
    this.shake = Math.max(0, this.shake - dtMs);

    if (this.phase === "aim") this.stepAim(dtMs);
    else if (this.phase === "anim") this.stepAnim(dtMs);
  }

  private stepAim(dtMs: number): void {
    if (this.moveDir !== 0) this.doMove(dtMs);
    this.timeLeft -= dtMs;
    if (this.timeLeft <= 0) this.endTurn(); // giliran lewat tanpa menembak
  }

  private doMove(dtMs: number): void {
    let budget = (WALK_SPEED * dtMs) / 1000;
    while (budget >= 1 && this.cur.stamina > 0) {
      const r = walkStep(this.terrain, this.cur, this.moveDir as 1 | -1);
      if (!r.moved) break;
      this.cur.x = r.x;
      this.cur.y = r.y;
      this.cur.stamina = Math.max(0, this.cur.stamina - r.staminaCost);
      budget -= 1;
    }
    const f = settleFall(this.terrain, this.cur.x, this.cur.y);
    if (f.fallDistance > 0) {
      this.cur.y = f.y;
      if (f.drowned) this.kill(this.current, "byur!");
      else if (f.fallDamage > 0) this.damage(this.current, f.fallDamage, "jatuh");
    }
  }

  private stepAnim(dtMs: number): void {
    if (!this.anim) return;
    this.anim.t += dtMs;
    if (!this.anim.exploded) {
      if (this.anim.t >= this.anim.flightMs) {
        this.anim.exploded = true;
        this.anim.t = 0;
        this.applyImpact(this.anim.res);
      }
    } else if (this.anim.t >= EXPLODE_MS) {
      this.anim = null;
      this.endTurn();
    }
  }

  private applyImpact(res: ShotResult): void {
    if (!res.impact || !res.crater) return;
    carve(this.terrain, res.crater.x, res.crater.y, res.crater.r);
    this.terrainDirty = true;
    this.booms.push({ x: res.impact.x, y: res.impact.y, r: res.crater.r, age: 0 });
    this.shake = 320;
    for (const d of res.damage) this.damage(d.i, d.amount, `-${d.amount}`);
    // Medan berubah → jatuhkan semut yang kehilangan pijakan.
    for (let i = 0; i < this.ants.length; i++) {
      const a = this.ants[i]!;
      if (!a.alive) continue;
      const f = settleFall(this.terrain, a.x, a.y);
      if (f.fallDistance > 0) {
        a.y = f.y;
        if (f.drowned) this.kill(i as 0 | 1, "byur!");
        else if (f.fallDamage > 0) this.damage(i as 0 | 1, f.fallDamage, "jatuh");
      }
    }
  }

  private damage(i: number, amount: number, label: string): void {
    const a = this.ants[i]!;
    if (!a.alive) return;
    a.hp = Math.max(0, a.hp - amount);
    this.floats.push({ x: a.x, y: a.y - 40, text: label, age: 0, color: "#c0392b" });
    if (a.hp <= 0) this.kill(i as 0 | 1, "K.O.");
  }

  private kill(i: 0 | 1, label: string): void {
    const a = this.ants[i]!;
    if (!a.alive) return;
    a.alive = false;
    a.hp = 0;
    this.floats.push({ x: a.x, y: a.y - 60, text: label, age: 0, color: "#1a1a1a" });
  }

  private endTurn(): void {
    const aliveA = this.ants[0].alive;
    const aliveB = this.ants[1].alive;
    if (!aliveA || !aliveB) {
      this.winner = !aliveA && !aliveB ? null : aliveA ? 0 : 1;
      this.phase = "over";
      return;
    }
    this.current = (this.current === 0 ? 1 : 0) as 0 | 1;
    this.turnNumber++;
    this.startTurn();
  }
}
