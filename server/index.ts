// Server utama Semut Nakal: file statis + /health + /ws.
// Tahap 0: /ws menerima siapa saja (hanya untuk membuktikan koneksi).
// Auth WebSocket & game state menyusul di tahap berikutnya.
import { join, normalize } from "node:path";
import { config } from "./config.ts";
import { checkDbConnection, isDbHealthy } from "./db.ts";

const START = Date.now();
const PUBLIC_DIR = join(import.meta.dir, "..", "public");

// Pastikan DB bisa dihubungi sebelum mulai melayani.
try {
  await checkDbConnection();
} catch (err) {
  console.error("[start] Gagal menghubungi database:", err instanceof Error ? err.message : err);
  console.error("[start] Cek DATABASE_URL dan apakah PostgreSQL berjalan.");
  process.exit(1);
}

// Header keamanan dasar untuk semua respons HTTP.
// connect-src mengizinkan ws: di dev (localhost) selain wss: di produksi.
const connectSrc = config.isProd ? "'self' wss:" : "'self' ws: wss:";
const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    `connect-src ${connectSrc}`,
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

function withSecurity(res: Response): Response {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  return res;
}

// Melayani berkas dari public/ (termasuk public/dist/). Cegah path traversal.
async function serveStatic(pathname: string): Promise<Response> {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const full = normalize(join(PUBLIC_DIR, rel));
  if (!full.startsWith(PUBLIC_DIR)) {
    return new Response("Dilarang", { status: 403 });
  }
  const file = Bun.file(full);
  if (!(await file.exists())) {
    return new Response("Tidak ditemukan", { status: 404 });
  }
  return new Response(file);
}

const server = Bun.serve({
  port: config.port,
  async fetch(req, srv) {
    const url = new URL(req.url);

    // Upgrade WebSocket. Tahap 0: terima siapa saja.
    if (url.pathname === "/ws") {
      if (srv.upgrade(req)) return undefined;
      return withSecurity(new Response("Perlu upgrade WebSocket", { status: 426 }));
    }

    if (url.pathname === "/health") {
      const db = await isDbHealthy();
      const body = {
        ok: db,
        db,
        matches: 0, // belum ada game state di Tahap 0
        online: 0,
        uptime: Math.floor((Date.now() - START) / 1000),
      };
      return withSecurity(
        new Response(JSON.stringify(body), {
          status: db ? 200 : 503,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }

    return withSecurity(await serveStatic(url.pathname));
  },
  websocket: {
    open(ws) {
      ws.send(JSON.stringify({ t: "hello", msg: "terhubung" }));
    },
    message(ws, raw) {
      // Tahap 0: pantulkan ping sederhana saja.
      try {
        const data = JSON.parse(typeof raw === "string" ? raw : raw.toString());
        if (data?.t === "ping") ws.send(JSON.stringify({ t: "pong", ts: data.ts }));
      } catch {
        // abaikan pesan yang bukan JSON
      }
    },
  },
});

console.log(`[start] Semut Nakal berjalan di ${config.appUrl} (port ${server.port}, ${config.nodeEnv})`);
