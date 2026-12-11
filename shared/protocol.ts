// Tipe pesan WebSocket, dipakai bersama server & client sebagai discriminated union.
// Tahap 1 baru memakai sebagian kecil (hello/ready/kicked/ping/pong/error).
// Tipe gameplay (match, turn, shot, dll.) ditambahkan di Tahap 5.
import type { Avatar } from "./avatar.ts";
import type { WeaponId } from "./weapons.ts";

// Identitas pemain yang aman dibagikan (tanpa email).
export type PublicMe = {
  id: string;
  nickname: string;
  avatar: Avatar;
  weapon: WeaponId;
};

// Client → Server
export type ClientMsg = { t: "ping"; ts: number };

// Server → Client
export type ServerMsg =
  | { t: "hello" } // dikirim saat koneksi dibuka, sebelum verifikasi selesai
  | { t: "ready"; you: PublicMe } // sesi diterima, profil lengkap
  | { t: "kicked"; reason: "other_session" }
  | { t: "pong"; ts: number }
  | { t: "error"; code: string; message: string };
