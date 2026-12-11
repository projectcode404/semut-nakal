# 05 — Log Pengerjaan

Catatan tiap tahap: tanggal, yang dibuat, keputusan penting, kendala, cara mencoba.

## 2026-12-11 — Perencanaan
- Konsep: artillery berbasis giliran bertema semut, PvP online 1v1 dengan pemain sungguhan.
- Kustomisasi karakter: gender, gaya & warna rambut, alis, mata, mulut, warna kulit. Gaya kartun lucu, digambar dengan kode.
- Stack diputuskan: **Bun + TypeScript**, `Bun.serve` tanpa framework, WebSocket bawaan, **PostgreSQL 16** via `Bun.SQL`, login **Google OAuth** wajib, systemd + Nginx.
  - Alasan Bun dipilih atas Node: preferensi pemilik; TS, test runner, bundler, WebSocket pub/sub, dan klien Postgres semuanya bawaan.
  - Framework (Elysia/Hono) ditunda sampai API bertambah banyak.
- Target server: VPS Ubuntu 24.04.5 LTS, 2 core, 4 GB RAM.
- Skema awal `db/migrations/001_init.sql` dibuat dan diuji di PostgreSQL 16 dengan `scripts/migrate.ts` (Bun 1.4.4): migrasi idempoten, nickname unik case-insensitive, format nickname dijaga constraint.
- Tahap 0 dikerjakan via Claude Code (lihat catatan 2026-12-11 — Tahap 0).
- Bentuk karakter diputuskan: semut antropomorfik berdiri tegak, dua tangan dan dua kaki (bukan enam kaki), abdomen oval di belakang pinggang, membawa senjatanya sendiri.
- Senjata (revisi): 6 senjata yang dibawa langsung oleh semut, dipilih sekali saat onboarding dan dikunci. Semangka 10–80° dmg 20, Nanas 20–70° dmg 26, Durian 30–60° dmg 32, Bazoka 30–60° dmg 28 (cepat, lurus), Granat 60–85° dmg 38, Palu Petir 45–85° dmg 45 (berat, ledakan sempit). Pola: rentang sempit / sulit dibidik = damage besar.
- `002_weapon.sql` ditulis ulang untuk 6 senjata (belum pernah dijalankan di server, jadi aman diedit) dan diuji ulang dari database kosong. "Palu Thor" diganti "Palu Petir" dengan desain orisinal untuk menghindari masalah hak cipta/merek Marvel.
- Nama game ditetapkan: **Semut Nakal** (repo `semut-nakal`, database `semut_nakal`). Sebelum rilis publik: cek merek di PDKI DJKI, Play Store, dan ketersediaan domain.

## 2026-12-11 — Tahap 0: Fondasi proyek

**Yang dibuat**
- `.gitignore`, `.env.example`, `bunfig.toml` (sebelumnya disebut di docs tapi belum ada), dan `git init` (repo baru).
- `package.json`: tambah script `dev`, `start`, `build`, `bot`, `typecheck`.
- `server/config.ts`: baca & validasi env, gagal cepat dengan pesan Indonesia; tolak `AUTH_DEV_LOGIN=1` saat produksi; kredensial Google hanya wajib di produksi.
- `server/db.ts`: koneksi `Bun.SQL` (pool maks 10), `checkDbConnection` saat start, `isDbHealthy` untuk `/health`.
- `server/index.ts`: `Bun.serve` melayani `public/` + `public/dist/` (cegah path traversal), header keamanan (CSP/nosniff/referrer-policy), `GET /health` dengan status DB, `/ws` yang menerima siapa saja (ping→pong, kirim `hello`).
- `scripts/build-client.ts`: `Bun.build` target browser, sourcemap di dev, minify di produksi.
- Client: `public/index.html`, `public/css/style.css`, `public/src/main.ts` — buka WebSocket dan menampilkan **Terhubung**.
- `tests/foundation.test.ts`: tes asap (script wajib, dependensi produksi hanya `jose`, `.env` di-ignore, berkas inti ada).

**Keputusan**
- A–G dari ringkasan disetujui pemilik. DB dev: role `semut` + database `semut_nakal` dibuat via `sudo -u postgres`; `.env` lokal (tidak di-commit) memakai `postgres://semut:semut@127.0.0.1:5432/semut_nakal`, `AUTH_DEV_LOGIN=1`.
- CSP dev memakai `connect-src 'self' ws: wss:`; produksi `'self' wss:`.
- `/health` mengembalikan `{ok, db, matches, online, uptime}`; `matches`/`online` = 0 di Tahap 0.
- Kredensial Google dibiarkan kosong di dev; server tetap jalan (wajib hanya saat `NODE_ENV=production`).

**Kendala**
- Port 3000 di mesin dev ini sudah dipakai aplikasi lain (SvelteKit), sehingga server gagal `EADDRINUSE` di 3000. (Ditindaklanjuti dengan keputusan port di bawah.)

**Cara mencoba**
- `bun install`
- `bun run db:migrate` → menerapkan `001_init.sql` dan `002_weapon.sql`.
- `bun run build` → `public/dist/main.js`.
- `bun run dev` → buka `http://localhost:3210`, muncul **Terhubung**.
- `curl http://localhost:3210/health` → `{"ok":true,"db":true,"matches":0,"online":0,"uptime":...}`.
- `bun run typecheck` bersih, `bun test` hijau (4 tes).

## 2026-12-11 — Keputusan: port & deploy Docker

- **Port**: default diubah dari 3000 → **3210**. VPS menjalankan beberapa app produksi lain; 3000 & 3001 sudah dipakai. Diubah di `server/config.ts` (fallback), `.env.example`, `.env` lokal, dan referensi di docs 02/03/04/07. Port tetap bisa di-override lewat `PORT` di `.env`.
- **Deploy**: diputuskan memakai **Docker + Docker Compose**, bukan install langsung di host (sebelumnya systemd + PostgreSQL/Nginx di host). Alasan: isolasi dari app produksi lain di VPS yang sama — jangan sentuh PostgreSQL/Nginx/port milik app lain. App punya container DB sendiri dan port host sendiri (3210, hanya di loopback), reverse proxy host cukup ditambah satu vhost.
- `docs/04-DEPLOY-UBUNTU.md` ditulis ulang untuk alur Docker; `docs/02-ARSITEKTUR.md` (tabel stack + struktur folder) disesuaikan.
- **Berkas Docker dibuat lebih awal (atas permintaan, termasuk untuk dev):**
  - `Dockerfile` — multi-stage (deps → builder → runtime). Runtime pakai `bun install --production` (hanya `jose`) + source + `public/dist` dari stage builder, jalan sebagai user non-root `bun`.
  - `docker-compose.yml` — service `app` + `db` (postgres:16). `app` memetakan port hanya ke `127.0.0.1:${PORT}`; `db` tanpa port ke host, volume `db-data`, healthcheck. `DATABASE_URL` disusun dari `POSTGRES_*` dengan host `db` (menimpa nilai host-run).
  - `docker-compose.dev.yml` — override dev: bind-mount source, `node_modules` dari image, `AUTH_DEV_LOGIN=1`, command `build → db:migrate → bun --watch`. DB dev diekspos di `127.0.0.1:5434` (5432/5433 dipakai app lain).
  - `.dockerignore`, `deploy/nginx-semut-nakal.conf` (satu vhost), `deploy/backup-db.sh` (pg_dump via `docker compose exec`).
  - `.env.example` + `.env` lokal ditambah `POSTGRES_USER/PASSWORD/DB`.
- **Diverifikasi**: `docker compose config` valid (prod & dev); stack dev `up --build` → client ter-bundle di container, migrasi jalan ke container DB, `/health`=`{"ok":true,"db":true,...}`, index + `/dist/main.js` terlayani, WebSocket `hello`+`pong`. Image produksi (`--target runtime`) juga build sukses. Stack dibersihkan (`down -v`); port 3000/3001 app lain tidak tersentuh.
- **Cara pakai dev dengan Docker**: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` → `http://localhost:3210`. Alternatif tanpa Docker tetap jalan: `bun run dev` (pakai PostgreSQL host).
