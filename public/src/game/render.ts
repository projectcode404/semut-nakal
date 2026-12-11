// Render dunia latihan ke Canvas 2D. Semua digambar dengan kode (tanpa gambar).
// Medan dirender ke layer offscreen (resolusi grid) lalu diskalakan; kawah tampak
// karena layer di-repaint saat medan berubah.
import { WORLD, WATER_Y, MUZZLE_DY } from "../../../shared/constants.ts";
import { WEAPONS } from "../../../shared/weapons.ts";
import { type Terrain } from "../../../shared/terrain.ts";
import { drawAntPreview } from "../render/ant.ts";
import { defaultAvatar, type Avatar } from "../../../shared/avatar.ts";
import type { LocalMatch } from "./engine.ts";

const DEG = Math.PI / 180;

// Dua avatar berbeda agar pemain mudah dibedakan saat latihan.
export const PRACTICE_AVATARS: [Avatar, Avatar] = [
  { ...defaultAvatar(), gender: 0, hair: 3, hairColor: 5, eyes: 2, skin: 0 },
  { ...defaultAvatar(), gender: 1, hair: 5, hairColor: 4, eyes: 0, skin: 4 },
];

export type View = { scale: number; ox: number; oy: number };

export function computeView(cw: number, ch: number): View {
  const scale = Math.min(cw / WORLD.width, ch / WORLD.height);
  return { scale, ox: (cw - WORLD.width * scale) / 2, oy: (ch - WORLD.height * scale) / 2 };
}

export type TerrainLayer = { canvas: HTMLCanvasElement; repaint: () => void };

export function createTerrainLayer(terrain: Terrain): TerrainLayer {
  const canvas = document.createElement("canvas");
  canvas.width = terrain.cols;
  canvas.height = terrain.rows;
  const lctx = canvas.getContext("2d")!;
  const img = lctx.createImageData(terrain.cols, terrain.rows);

  const repaint = () => {
    const data = img.data;
    const top = new Int32Array(terrain.cols).fill(-1);
    for (let col = 0; col < terrain.cols; col++) {
      for (let row = 0; row < terrain.rows; row++) {
        if (terrain.solid[row * terrain.cols + col] === 1) {
          top[col] = row;
          break;
        }
      }
    }
    for (let row = 0; row < terrain.rows; row++) {
      for (let col = 0; col < terrain.cols; col++) {
        const i = (row * terrain.cols + col) * 4;
        if (terrain.solid[row * terrain.cols + col] === 1) {
          const depth = row - top[col]!;
          let r: number, g: number, b: number;
          if (depth < 3) [r, g, b] = [74, 157, 58]; // rumput
          else if (depth < 8) [r, g, b] = [122, 74, 36]; // tanah atas
          else [r, g, b] = [92, 56, 28]; // tanah dalam
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = 255;
        } else {
          data[i + 3] = 0; // transparan
        }
      }
    }
    lctx.putImageData(img, 0, 0);
  };

  repaint();
  return { canvas, repaint };
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  match: LocalMatch,
  layer: TerrainLayer,
  view: View,
  cw: number,
  ch: number,
): void {
  // Getar kamera.
  let shx = 0,
    shy = 0;
  if (match.shake > 0) {
    const m = (match.shake / 320) * 6;
    shx = (Math.random() * 2 - 1) * m;
    shy = (Math.random() * 2 - 1) * m;
  }

  // Langit.
  const sky = ctx.createLinearGradient(0, 0, 0, ch);
  sky.addColorStop(0, "#bfe3ff");
  sky.addColorStop(1, "#e8f7d6");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.translate(view.ox + shx, view.oy + shy);
  ctx.scale(view.scale, view.scale);

  // Air (di belakang medan; tampak lewat lubang di bawah garis air).
  ctx.fillStyle = "rgba(60,140,210,0.85)";
  ctx.fillRect(0, WATER_Y, WORLD.width, WORLD.height - WATER_Y);

  // Medan.
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer.canvas, 0, 0, WORLD.width, WORLD.height);

  // Semut.
  for (let i = 0; i < match.ants.length; i++) drawAnt(ctx, match, i as 0 | 1);

  // Busur bidik + garis bidik (hanya saat membidik).
  if (match.phase === "aim") drawAim(ctx, match);

  // Proyektil.
  const p = match.getProjectile();
  if (p) {
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Ledakan.
  for (const b of match.booms) {
    const f = b.age / 450;
    ctx.strokeStyle = `rgba(255,150,40,${1 - f})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * (0.4 + f), 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,220,120,${0.5 * (1 - f)})`;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * (0.4 + f) * 0.7, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Angka damage melayang.
  ctx.textAlign = "center";
  ctx.font = "bold 30px system-ui, sans-serif";
  for (const fl of match.floats) {
    const a = 1 - fl.age / 1200;
    ctx.fillStyle = fl.color;
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillText(fl.text, fl.x, fl.y - fl.age * 0.03);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

function drawAnt(ctx: CanvasRenderingContext2D, match: LocalMatch, i: 0 | 1): void {
  const ant = match.ants[i]!;
  const s = 70;
  ctx.save();
  ctx.translate(ant.x, ant.y);
  ctx.scale(ant.facing, 1);
  ctx.globalAlpha = ant.alive ? 1 : 0.4;
  drawAntPreview(ctx, PRACTICE_AVATARS[i], ant.weapon, 0, -s * 0.5, s);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawAim(ctx: CanvasRenderingContext2D, match: LocalMatch): void {
  const ant = match.cur;
  const w = WEAPONS[ant.weapon];
  const f = ant.facing;
  const cx = ant.x;
  const cy = ant.y - MUZZLE_DY;
  const R = 86;

  // Busur hanya pada rentang sudut senjata.
  ctx.lineWidth = 7;
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  for (let e = w.angleMin; e <= w.angleMax; e++) {
    const vx = Math.cos(e * DEG) * f;
    const vy = -Math.sin(e * DEG);
    const px = cx + vx * R;
    const py = cy + vy * R;
    if (e === w.angleMin) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Penunjuk elevasi saat ini.
  const vx = Math.cos(match.elevation * DEG) * f;
  const vy = -Math.sin(match.elevation * DEG);
  ctx.strokeStyle = "#1f5a1f";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + vx * R, cy + vy * R);
  ctx.stroke();

  // Garis bidik pendek (60 unit pertama lintasan), panjang ikut power.
  const len = 60 * (0.4 + (match.power / 100) * 0.6);
  ctx.strokeStyle = "rgba(192,57,43,0.9)";
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + vx * len, cy + vy * len);
  ctx.stroke();
  ctx.setLineDash([]);
}

// Konversi layar → dunia (untuk input tarik-lepas).
export function screenToWorld(view: View, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - view.ox) / view.scale, y: (sy - view.oy) / view.scale };
}
