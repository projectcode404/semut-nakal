// Rate limit sederhana di memori: fixed-window per kunci (mis. "auth:<ip>").
// Cukup untuk satu proses; Nginx limit_req/limit_conn sebagai lapis kedua.
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// True jika permintaan masih diizinkan; false jika melewati batas.
export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now >= b.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (b.count >= limit) return false;
  b.count++;
  return true;
}

// Bersihkan bucket kedaluwarsa sesekali agar map tidak membengkak.
export function sweepRateLimits(): void {
  const now = Date.now();
  for (const [k, b] of buckets) if (now >= b.resetAt) buckets.delete(k);
}

// Ambil IP klien. Hanya percaya X-Real-IP/X-Forwarded-For dari proxy lokal (127.0.0.1).
export function clientIp(req: Request, remoteAddr: string | undefined): string {
  if (remoteAddr === "127.0.0.1" || remoteAddr === "::1") {
    const xri = req.headers.get("x-real-ip");
    if (xri) return xri.trim();
    const xff = req.headers.get("x-forwarded-for");
    if (xff) return xff.split(",")[0]!.trim();
  }
  return remoteAddr ?? "unknown";
}
