// Mode latihan lokal (satu layar). Bootstrap: kanvas, HUD, input, loop, debug.
// Tidak perlu login; semua berjalan di client memakai simulasi shared/.
import { h } from "./dom.ts";
import { LocalMatch, TURN_MS } from "./game/engine.ts";
import { computeView, createTerrainLayer, drawScene, screenToWorld, type TerrainLayer, type View } from "./game/render.ts";
import { WEAPONS, WEAPON_IDS, type WeaponId } from "../../shared/weapons.ts";
import { HP_MAX, STAMINA_MAX, MUZZLE_DY, TUNING, GRAVITY, WIND_ACCEL_PER_UNIT } from "../../shared/constants.ts";

const root = document.getElementById("game")!;

// Snapshot default untuk reset panel debug.
const DEFAULTS = {
  gravity: GRAVITY,
  windAccelPerUnit: WIND_ACCEL_PER_UNIT,
  weapons: JSON.parse(JSON.stringify(WEAPONS)) as typeof WEAPONS,
};

// ---- DOM ----
const canvas = h("canvas", { class: "game-canvas" }) as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;

const hpBar0 = h("i", { class: "hp__fill" });
const hpBar1 = h("i", { class: "hp__fill" });
const chip0 = h("div", { class: "chip" }, h("span", {}, "Pemain 1"), h("div", { class: "hp" }, hpBar0));
const chip1 = h("div", { class: "chip" }, h("span", {}, "Pemain 2"), h("div", { class: "hp" }, hpBar1));
const timerEl = h("div", { class: "timer" }, "25");
const windEl = h("div", { class: "wind" }, "💨 0");
const hudTop = h("div", { class: "hud hud--top" }, chip0, h("div", { class: "hud__center" }, timerEl, windEl), chip1);

const sel0 = weaponSelect(0);
const sel1 = weaponSelect(1);
const powerFill = h("i", { class: "power__fill" });
const btnLeft = h("button", { class: "btn btn--round" }, "◀");
const btnRight = h("button", { class: "btn btn--round" }, "▶");
const btnFire = h("button", { class: "btn btn--fire" }, "Tembak");
const staminaFill = h("i", { class: "stamina__fill" });
const hudBottom = h(
  "div",
  { class: "hud hud--bottom" },
  h("div", { class: "ctrl" }, btnLeft, btnRight),
  h("div", { class: "gauges" },
    h("div", { class: "gauge" }, h("span", {}, "Power"), h("div", { class: "power" }, powerFill)),
    h("div", { class: "gauge" }, h("span", {}, "Stamina"), h("div", { class: "stamina" }, staminaFill)),
  ),
  h("div", { class: "weaps" },
    h("label", {}, "P1 ", sel0),
    h("label", {}, "P2 ", sel1),
  ),
  btnFire,
);

const overlay = h("div", { class: "over hidden" });
const debugPanel = h("div", { class: "debug hidden" });
const hint = h(
  "div",
  { class: "hint" },
  "Tahan Tembak / Spasi untuk isi power lalu lepas · atau tarik-lepas dari semut · ◀▶ jalan · D = debug",
);

root.append(canvas, hudTop, hudBottom, hint, overlay, debugPanel);

function weaponSelect(i: 0 | 1): HTMLSelectElement {
  const s = h("select", { class: "wsel" }) as HTMLSelectElement;
  for (const id of WEAPON_IDS) s.append(h("option", { value: id }, WEAPONS[id].name));
  s.addEventListener("change", () => {
    match.setWeapon(i, s.value as WeaponId);
    if (!debugPanel.classList.contains("hidden")) buildDebug();
  });
  return s;
}

// ---- Match ----
let match = new LocalMatch();
let layer: TerrainLayer = createTerrainLayer(match.terrain);
sel0.value = match.ants[0].weapon;
sel1.value = match.ants[1].weapon;

function newMatch(): void {
  const w0 = sel0.value as WeaponId;
  const w1 = sel1.value as WeaponId;
  match = new LocalMatch((Math.random() * 1e9) | 0, w0, w1);
  layer = createTerrainLayer(match.terrain);
  overlay.classList.add("hidden");
}

// ---- Input ----
// Laju pengisian power saat menahan (persen/detik). Lebih kecil = jeda lebih
// panjang & lebih mudah dibidik (gaya Gunbound: isi dari 0 lalu lepas).
const POWER_CHARGE_RATE = 34;
let charging = false;
let dragging = false;

function startCharge(): void {
  if (match.phase !== "aim" || charging) return;
  charging = true;
  match.setPower(0); // mulai dari nol agar ada sapuan penuh 0→100
}
function releaseCharge(): void {
  if (!charging) return;
  charging = false;
  match.fire();
}

document.addEventListener("keydown", (e) => {
  if (e.repeat && e.code !== "ArrowUp" && e.code !== "ArrowDown") return;
  switch (e.code) {
    case "ArrowLeft": match.moveDir = -1; break;
    case "ArrowRight": match.moveDir = 1; break;
    case "ArrowUp": match.aimBy(2); break;
    case "ArrowDown": match.aimBy(-2); break;
    case "Space": startCharge(); e.preventDefault(); break;
    case "KeyD": toggleDebug(); break;
    case "KeyR": newMatch(); break;
  }
});
document.addEventListener("keyup", (e) => {
  if ((e.code === "ArrowLeft" && match.moveDir === -1) || (e.code === "ArrowRight" && match.moveDir === 1)) {
    match.moveDir = 0;
  }
  if (e.code === "Space") releaseCharge();
});

function holdMove(btn: HTMLElement, dir: 1 | -1) {
  btn.addEventListener("pointerdown", (e) => { e.preventDefault(); match.moveDir = dir; });
  const stop = () => { if (match.moveDir === dir) match.moveDir = 0; };
  btn.addEventListener("pointerup", stop);
  btn.addEventListener("pointerleave", stop);
  btn.addEventListener("pointercancel", stop);
}
holdMove(btnLeft, -1);
holdMove(btnRight, 1);
// Tahan Tembak untuk mengisi power (lepas untuk menembak) — sama seperti Spasi.
btnFire.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  btnFire.setPointerCapture(e.pointerId);
  startCharge();
});
btnFire.addEventListener("pointerup", releaseCharge);
btnFire.addEventListener("pointercancel", releaseCharge);

// Tarik-lepas pada kanvas (sentuh & mouse) → atur sudut & power.
canvas.addEventListener("pointerdown", (e) => {
  if (match.phase !== "aim") return;
  dragging = true;
  canvas.setPointerCapture(e.pointerId);
  updateAimFromPointer(e);
});
canvas.addEventListener("pointermove", (e) => { if (dragging) updateAimFromPointer(e); });
canvas.addEventListener("pointerup", () => {
  if (!dragging) return;
  dragging = false;
  if (match.power > 2) match.fire();
});

function updateAimFromPointer(e: PointerEvent): void {
  const rect = canvas.getBoundingClientRect();
  const world = screenToWorld(currentView, e.clientX - rect.left, e.clientY - rect.top);
  const ax = match.cur.x;
  const ay = match.cur.y - MUZZLE_DY;
  const dx = ax - world.x; // tarik ke belakang: tembak ke arah berlawanan
  const dy = ay - world.y;
  match.setAimFromDirection(dx, dy);
  match.setPower(Math.min(100, (Math.hypot(dx, dy) / 240) * 100));
}

// ---- Debug ----
function toggleDebug(): void {
  debugPanel.classList.toggle("hidden");
  if (!debugPanel.classList.contains("hidden")) buildDebug();
}
function numRow(label: string, value: number, step: number, apply: (v: number) => void) {
  const inp = h("input", { class: "dbg__inp", type: "number", step: String(step), value: String(value) }) as HTMLInputElement;
  inp.addEventListener("input", () => { const v = Number(inp.value); if (Number.isFinite(v)) apply(v); });
  return h("label", { class: "dbg__row" }, h("span", {}, label), inp);
}
function buildDebug(): void {
  const w = WEAPONS[match.cur.weapon];
  debugPanel.replaceChildren(
    h("h3", {}, `Debug — ${w.name} (giliran P${match.current + 1})`),
    numRow("Gravitasi", TUNING.gravity, 10, (v) => (TUNING.gravity = v)),
    numRow("Angin ×/unit", TUNING.windAccelPerUnit, 1, (v) => (TUNING.windAccelPerUnit = v)),
    numRow("Damage maks", w.damageMax, 1, (v) => (w.damageMax = v)),
    numRow("Radius ledak", w.blastRadius, 1, (v) => (w.blastRadius = v)),
    numRow("Kecepatan maks", w.maxSpeed, 10, (v) => (w.maxSpeed = v)),
    numRow("Sudut min", w.angleMin, 1, (v) => (w.angleMin = v)),
    numRow("Sudut maks", w.angleMax, 1, (v) => (w.angleMax = v)),
    numRow("Gravitasi ×", w.gravityMul, 0.1, (v) => (w.gravityMul = v)),
    numRow("Angin ×", w.windMul, 0.1, (v) => (w.windMul = v)),
    h("button", { class: "btn btn--ghost", onclick: resetTuning }, "Reset default"),
    h("button", { class: "btn btn--ghost", onclick: toggleDebug }, "Tutup"),
  );
}
function resetTuning(): void {
  TUNING.gravity = DEFAULTS.gravity;
  TUNING.windAccelPerUnit = DEFAULTS.windAccelPerUnit;
  for (const id of WEAPON_IDS) Object.assign(WEAPONS[id], DEFAULTS.weapons[id]);
  buildDebug();
}

// ---- Loop ----
let currentView: View = computeView(1, 1);
let last = performance.now();

function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
}
window.addEventListener("resize", resize);

function frame(now: number): void {
  const dt = Math.min(50, now - last);
  last = now;

  if (charging && match.phase === "aim") match.setPower(Math.min(100, match.power + (dt / 1000) * POWER_CHARGE_RATE));
  match.step(dt);
  if (match.terrainDirty) { layer.repaint(); match.terrainDirty = false; }

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (canvas.width !== Math.floor(cw * dpr)) resize();
  currentView = computeView(cw, ch);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScene(ctx, match, layer, currentView, cw, ch);

  updateHud();
  requestAnimationFrame(frame);
}

function updateHud(): void {
  hpBar0.style.width = `${(match.ants[0].hp / HP_MAX) * 100}%`;
  hpBar1.style.width = `${(match.ants[1].hp / HP_MAX) * 100}%`;
  chip0.classList.toggle("chip--active", match.current === 0 && match.phase !== "over");
  chip1.classList.toggle("chip--active", match.current === 1 && match.phase !== "over");
  timerEl.textContent = String(Math.max(0, Math.ceil(match.timeLeft / 1000)));
  timerEl.classList.toggle("timer--low", match.timeLeft < 6000);
  const dir = match.wind < 0 ? "←" : match.wind > 0 ? "→" : "·";
  windEl.textContent = `💨 ${dir}${Math.abs(match.wind)}`;
  powerFill.style.width = `${match.power}%`;
  staminaFill.style.width = `${(match.cur.stamina / STAMINA_MAX) * 100}%`;
  sel0.value = match.ants[0].weapon;
  sel1.value = match.ants[1].weapon;

  if (match.phase === "over" && overlay.classList.contains("hidden")) showOver();
}

function showOver(): void {
  const title =
    match.winner === null ? "Seri!" : `Pemain ${(match.winner as number) + 1} menang! 🎉`;
  overlay.replaceChildren(
    h("div", { class: "card" },
      h("h2", {}, title),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: newMatch }, "Main lagi"),
        h("a", { class: "btn btn--ghost", href: "/" }, "Keluar"),
      ),
    ),
  );
  overlay.classList.remove("hidden");
}

resize();
requestAnimationFrame(frame);
