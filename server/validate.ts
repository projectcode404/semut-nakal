// Validasi setiap input HTTP & WebSocket di satu tempat.
// Server tidak pernah mempercayai client: semua yang masuk diperiksa di sini.
import { config } from "./config.ts";
import { isValidAvatar, type Avatar } from "../shared/avatar.ts";
import { isWeaponId, type WeaponId } from "../shared/weapons.ts";

// Error dengan kode HTTP, dipakai route untuk membalas rapi.
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

const NICKNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export function isValidNickname(x: unknown): x is string {
  return typeof x === "string" && NICKNAME_RE.test(x);
}

export function parseProfileBody(body: unknown): { nickname: string; avatar: Avatar } {
  if (typeof body !== "object" || body === null) {
    throw new HttpError(400, "bad_request", "Body harus objek.");
  }
  const { nickname, avatar } = body as Record<string, unknown>;
  if (!isValidNickname(nickname)) {
    throw new HttpError(400, "bad_nickname", "Nickname 3–16 huruf/angka/underscore.");
  }
  if (!isValidAvatar(avatar)) {
    throw new HttpError(400, "bad_avatar", "Avatar tidak valid.");
  }
  return { nickname, avatar };
}

export function parseWeaponBody(body: unknown): WeaponId {
  if (typeof body !== "object" || body === null) {
    throw new HttpError(400, "bad_request", "Body harus objek.");
  }
  const { weapon } = body as Record<string, unknown>;
  if (!isWeaponId(weapon)) {
    throw new HttpError(400, "bad_weapon", "Senjata tidak dikenal.");
  }
  return weapon;
}

// Perlindungan CSRF sederhana untuk POST/PUT: Origin harus sama dengan APP_URL.
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (origin !== config.appUrl) {
    throw new HttpError(403, "bad_origin", "Origin tidak diizinkan.");
  }
}
