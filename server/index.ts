// Server utama Semut Nakal: file statis, header keamanan, /health,
// route auth & API, dan /ws (sesi valid + profil lengkap, satu koneksi per akun).
import type { ServerWebSocket } from "bun";
import { join, normalize } from "node:path";
import { config } from "./config.ts";
import { checkDbConnection, isDbHealthy } from "./db.ts";
import { handleAuth } from "./auth/routes.ts";
import { handleApi } from "./api/me.ts";
import { sessionFromRequest } from "./auth/session.ts";
import { HttpError } from "./validate.ts";
import { allow, clientIp, sweepRateLimits } from "./ratelimit.ts";
import { deleteStaleSessions } from "./repo/sessions.ts";
import {
  registerConnection,
  unregisterConnection,
  onlineCount,
  send,
  type WsData,
} from "./game/connections.ts";
import type { ClientMsg, PublicMe } from "../shared/protocol.ts";

const START = Date.now();
const PUBLIC_DIR = join(import.meta.dir, "..", "public");

try {
  await checkDbConnection();
} catch (err) {
  console.error("[start] Gagal menghubungi database:", err instanceof Error ? err.message : err);
  console.error("[start] Cek DATABASE_URL dan apakah PostgreSQL berjalan.");
  process.exit(1);
}

// ---- Perawatan berkala ----
await deleteStaleSessions().catch(() => {});
setInterval(() => void deleteStaleSessions().catch(() => {}), 24 * 3600_000);
setInterval(() => sweepRateLimits(), 10 * 60_000);

// ---- Header keamanan ----
const connectSrc = config.isProd ? "'self' wss:" : "'self' ws: wss:";
const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    `connect-src ${connectSrc}`,
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

function withSecurity(res: Response): Response {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  return res;
}

function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) {
    return new Response(JSON.stringify({ code: err.code, message: err.message }), {
      status: err.status,
      headers: { "Content-Type": "application/json" },
    });
  }
  console.error("[http] Kesalahan tak terduga:", err instanceof Error ? err.message : err);
  return new Response(JSON.stringify({ code: "internal", message: "Terjadi kesalahan." }), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });
}

async function serveStatic(pathname: string): Promise<Response> {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const full = normalize(join(PUBLIC_DIR, rel));
  if (!full.startsWith(PUBLIC_DIR)) return new Response("Dilarang", { status: 403 });
  const file = Bun.file(full);
  if (!(await file.exists())) return new Response("Tidak ditemukan", { status: 404 });
  return new Response(file);
}

const server = Bun.serve<WsData>({
  port: config.port,
  async fetch(req, srv) {
    const url = new URL(req.url);
    const ip = clientIp(req, srv.requestIP(req)?.address);

    // WebSocket: wajib sesi valid & profil lengkap (termasuk senjata).
    if (url.pathname === "/ws") {
      const session = await sessionFromRequest(req);
      if (!session || !session.nickname || !session.avatar || !session.weapon) {
        return withSecurity(new Response("Perlu login & profil lengkap", { status: 401 }));
      }
      const me: PublicMe = {
        id: session.userId,
        nickname: session.nickname,
        avatar: session.avatar,
        weapon: session.weapon,
      };
      if (srv.upgrade(req, { data: { me } })) return undefined;
      return withSecurity(new Response("Perlu upgrade WebSocket", { status: 426 }));
    }

    if (url.pathname === "/health") {
      const db = await isDbHealthy();
      return withSecurity(
        new Response(
          JSON.stringify({
            ok: db,
            db,
            matches: 0,
            online: onlineCount(),
            uptime: Math.floor((Date.now() - START) / 1000),
          }),
          { status: db ? 200 : 503, headers: { "Content-Type": "application/json" } },
        ),
      );
    }

    // Rate limit untuk /auth/* dan /api/*.
    if (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/api/")) {
      if (!allow(`req:${ip}`, 60, 60_000)) {
        return withSecurity(errorResponse(new HttpError(429, "rate_limited", "Terlalu banyak permintaan.")));
      }
      try {
        const res = (await handleAuth(req, url, ip)) ?? (await handleApi(req, url));
        if (res) return withSecurity(res);
      } catch (err) {
        return withSecurity(errorResponse(err));
      }
      return withSecurity(new Response("Tidak ditemukan", { status: 404 }));
    }

    return withSecurity(await serveStatic(url.pathname));
  },
  websocket: {
    open(ws: ServerWebSocket<WsData>) {
      registerConnection(ws);
      send(ws, { t: "ready", you: ws.data.me });
    },
    message(ws: ServerWebSocket<WsData>, raw) {
      let msg: ClientMsg;
      try {
        msg = JSON.parse(typeof raw === "string" ? raw : raw.toString()) as ClientMsg;
      } catch {
        return;
      }
      if (msg.t === "ping") send(ws, { t: "pong", ts: msg.ts });
    },
    close(ws: ServerWebSocket<WsData>) {
      unregisterConnection(ws);
    },
  },
});

console.log(`[start] Semut Nakal berjalan di ${config.appUrl} (port ${server.port}, ${config.nodeEnv})`);
