// Pembungkus fetch ke /api/*. Cookie ikut otomatis (same-origin).
import type { Avatar } from "../../shared/avatar.ts";
import type { WeaponId } from "../../shared/weapons.ts";

export type Me = {
  id: string;
  nickname: string | null;
  avatar: Avatar | null;
  weapon: WeaponId | null;
  email: string | null;
  needsOnboarding: boolean;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function parse(res: Response): Promise<unknown> {
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const code = (data as { code?: string } | null)?.code ?? "error";
    const message = (data as { message?: string } | null)?.message ?? "Gagal.";
    throw new ApiError(res.status, code, message);
  }
  return data;
}

export async function getMe(): Promise<Me | null> {
  const res = await fetch("/api/me");
  if (res.status === 401) return null;
  return (await parse(res)) as Me;
}

export async function putProfile(nickname: string, avatar: Avatar): Promise<void> {
  await parse(
    await fetch("/api/me/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname, avatar }),
    }),
  );
}

export async function postWeapon(weapon: WeaponId): Promise<void> {
  await parse(
    await fetch("/api/me/weapon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weapon }),
    }),
  );
}

export async function nicknameAvailable(n: string): Promise<boolean> {
  const res = await fetch(`/api/nickname-available?n=${encodeURIComponent(n)}`);
  const data = (await parse(res)) as { available: boolean };
  return data.available;
}

export type StatsResponse = {
  stats: {
    matches_played: number;
    wins: number;
    losses: number;
    draws: number;
  } | null;
  matches: unknown[];
};

export async function getStats(): Promise<StatsResponse> {
  return (await parse(await fetch("/api/me/stats"))) as StatsResponse;
}

export async function logout(): Promise<void> {
  await fetch("/auth/logout", { method: "POST" });
}
