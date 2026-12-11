// Pratinjau semut sederhana untuk onboarding (Tahap 1).
// Render berlapis lengkap (8 gaya rambut, ekspresi, senjata dibawa) menyusul di Tahap 4.
import type { Avatar } from "../../../shared/avatar.ts";
import { WEAPONS, type WeaponId } from "../../../shared/weapons.ts";

export const SKIN_COLORS = ["#b5422a", "#5a3821", "#9c6b3f", "#c08a5a", "#e3c18a", "#2e2a27", "#e08a2e", "#6f7d3a"];
export const HAIR_COLORS = ["#2a2a2a", "#6b4423", "#e6c664", "#c0392b", "#2f6fb0", "#e06aa0", "#3a9d5a", "#f0f0f0"];
const WEAPON_COLORS: Record<WeaponId, string> = {
  semangka: "#2e8b3d", nanas: "#e0b020", durian: "#7a8a3a",
  bazoka: "#555", granat: "#3a5a3a", palu: "#8a8a90",
};

// Gambar semut antropomorfik menghadap kanan di tengah (cx, cy) dengan tinggi ~ s.
export function drawAntPreview(
  ctx: CanvasRenderingContext2D,
  avatar: Avatar,
  weapon: WeaponId | null,
  cx: number,
  cy: number,
  s: number,
): void {
  const skin = SKIN_COLORS[avatar.skin] ?? SKIN_COLORS[0]!;
  const hair = HAIR_COLORS[avatar.hairColor] ?? HAIR_COLORS[0]!;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = Math.max(2, s * 0.035);
  ctx.strokeStyle = "#1a1a1a";
  ctx.lineJoin = "round";

  const headR = s * 0.28;
  const headY = -s * 0.12;

  // Abdomen (perut oval) di belakang pinggang.
  blob(ctx, s * 0.22, s * 0.28, s * 0.26, s * 0.2, skin);
  // Kaki.
  leg(ctx, -s * 0.06, s * 0.3, s * 0.34);
  leg(ctx, s * 0.06, s * 0.3, s * 0.34);
  // Badan.
  blob(ctx, 0, s * 0.12, s * 0.17, s * 0.22, skin);
  // Tangan.
  arm(ctx, -s * 0.12, s * 0.06, -s * 0.2);
  arm(ctx, s * 0.12, s * 0.06, s * 0.2);

  // Senjata yang dibawa (ikon sederhana di tangan depan).
  if (weapon) {
    ctx.fillStyle = WEAPON_COLORS[weapon];
    circle(ctx, s * 0.26, s * 0.04, s * 0.09);
  }

  // Kepala.
  blob(ctx, 0, headY, headR, headR, skin);
  // Antena.
  antenna(ctx, -headR * 0.4, headY - headR * 0.8, -s * 0.06);
  antenna(ctx, headR * 0.4, headY - headR * 0.8, s * 0.06);
  // Rambut (blok sederhana bila bukan botak=0).
  if (avatar.hair !== 0) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, headY - headR * 0.35, headR * 0.95, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  // Mata (variasi ringan berdasarkan indeks).
  eye(ctx, headR * 0.1, headY, headR * 0.16, avatar.eyes);
  eye(ctx, headR * 0.55, headY, headR * 0.16, avatar.eyes);
  // Alis.
  ctx.strokeStyle = "#1a1a1a";
  brow(ctx, headR * 0.1, headY - headR * 0.3, headR * 0.2, avatar.brows);
  brow(ctx, headR * 0.55, headY - headR * 0.3, headR * 0.2, avatar.brows);
  // Bulu mata & rona untuk cewek (gender 0).
  if (avatar.gender === 0) {
    ctx.fillStyle = "#e06aa0";
    circle(ctx, -headR * 0.15, headY + headR * 0.3, headR * 0.1);
  }
  // Mulut.
  mouth(ctx, headR * 0.3, headY + headR * 0.45, headR * 0.3, avatar.mouth);

  ctx.restore();
}

function blob(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  c.fill();
  c.stroke();
}
function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fill();
  c.stroke();
}
function leg(c: CanvasRenderingContext2D, x: number, y: number, len: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y + len);
  c.stroke();
}
function arm(c: CanvasRenderingContext2D, x: number, y: number, dx: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + dx, y + Math.abs(dx) * 0.2);
  c.stroke();
}
function antenna(c: CanvasRenderingContext2D, x: number, y: number, dx: number) {
  c.beginPath();
  c.moveTo(x, y + y * 0 + Math.abs(x));
  c.quadraticCurveTo(x + dx, y - Math.abs(dx), x + dx * 1.5, y - Math.abs(dx) * 1.6);
  c.stroke();
}
function eye(c: CanvasRenderingContext2D, x: number, y: number, r: number, variant: number) {
  c.fillStyle = "#fff";
  circle(c, x, y, r);
  c.fillStyle = "#1a1a1a";
  const look = variant === 3 ? r * 0.3 : 0; // berbinar → pupil kecil
  c.beginPath();
  c.arc(x + r * 0.2, y, r * (variant === 1 ? 0.3 : 0.5) + look * 0, 0, 2 * Math.PI);
  c.fill();
}
function brow(c: CanvasRenderingContext2D, x: number, y: number, w: number, variant: number) {
  c.beginPath();
  if (variant === 2) {
    // marah
    c.moveTo(x - w / 2, y - 2);
    c.lineTo(x + w / 2, y + 4);
  } else if (variant === 3) {
    // sedih
    c.moveTo(x - w / 2, y + 4);
    c.lineTo(x + w / 2, y - 2);
  } else {
    c.moveTo(x - w / 2, y);
    c.lineTo(x + w / 2, y);
  }
  c.stroke();
}
function mouth(c: CanvasRenderingContext2D, x: number, y: number, w: number, variant: number) {
  c.beginPath();
  if (variant === 3) {
    c.arc(x, y, w * 0.4, 0, 2 * Math.PI); // kaget (O)
  } else if (variant === 5) {
    c.moveTo(x - w / 2, y);
    c.lineTo(x + w / 2, y); // datar
  } else {
    c.moveTo(x - w / 2, y);
    c.quadraticCurveTo(x, y + w * 0.5, x + w / 2, y); // senyum
  }
  c.stroke();
}
