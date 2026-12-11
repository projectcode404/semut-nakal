// Registri koneksi WebSocket: satu koneksi aktif per akun.
// Koneksi baru menendang yang lama (pesan `kicked`), mencegah satu akun antre dua kali.
import type { ServerWebSocket } from "bun";
import type { PublicMe, ServerMsg } from "../../shared/protocol.ts";

export type WsData = { me: PublicMe };

const byUser = new Map<string, ServerWebSocket<WsData>>();

export function send(ws: ServerWebSocket<WsData>, msg: ServerMsg): void {
  ws.send(JSON.stringify(msg));
}

export function registerConnection(ws: ServerWebSocket<WsData>): void {
  const uid = ws.data.me.id;
  const existing = byUser.get(uid);
  if (existing && existing !== ws) {
    send(existing, { t: "kicked", reason: "other_session" });
    existing.close(4000, "other_session");
  }
  byUser.set(uid, ws);
}

export function unregisterConnection(ws: ServerWebSocket<WsData>): void {
  const uid = ws.data.me.id;
  if (byUser.get(uid) === ws) byUser.delete(uid);
}

export function onlineCount(): number {
  return byUser.size;
}
