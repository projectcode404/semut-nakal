# 05 — Log Pengerjaan

Catatan tiap tahap: tanggal, yang dibuat, keputusan penting, kendala, cara mencoba.

## 2026-12-11 — Tahap 3: Mode latihan lokal (satu layar)

**Yang dibuat**
- Halaman mandiri `public/latihan.html` + bundle `public/src/latihan.ts` (entrypoint kedua di `scripts/build-client.ts`). Tanpa login; murni client memakai simulasi `shared/`.
- `public/src/game/engine.ts` — `LocalMatch`: dua semut bergiliran, angin acak per giliran (`Math.random`, hanya di client), timer 25 dtk (lewat = giliran berpindah), gerak (stamina) + bidik + tembak sekali, terapkan `simulateShot`→`carve`→`settleFall`, damage jatuh & tenggelam, deteksi menang/seri, efek (floats, booms, getar), `terrainDirty`.
- `public/src/game/render.ts` — langit, air (di belakang medan, tampak lewat kawah), medan via layer offscreen bitmask (grass/dirt, repaint saat berubah → kawah terlihat), semut (pakai `drawAntPreview`, dibalik sesuai hadap), busur bidik hanya pada rentang sudut senjata, garis bidik pendek (ikut power), proyektil, ledakan, angka damage; `computeView` fit-to-layar + `screenToWorld`.
- `public/src/latihan.ts` — kanvas (DPR-aware), HUD DOM (HP, timer, angin, power, stamina, pemilih senjata per semut, tombol ◀▶/Tembak), input: keyboard (←→ jalan, ↑↓ sudut, Spasi isi power lalu lepas tembak, D debug, R ulang) & pointer tarik-lepas (sentuh/mouse), panel debug (setel gravitasi, angin×, dan angka senjata giliran; reset default), overlay menang/seri, loop RAF.
- Tautan "Latihan"/"Coba latihan" ditambahkan di layar Awal & Login.
- `shared/constants.ts`: objek `TUNING {gravity, windAccelPerUnit}` (mutable, dipakai panel debug); `physics.ts` membacanya. Default = nilai semula → determinisme & online tak terpengaruh (server memakai default).

**Tes (35 hijau total)** — `tests/engine.test.ts` (tanpa DOM): pertandingan penuh sampai ada pemenang (tembakan melukai lawan, yang kalah mati & yang menang hidup), menembak mengubah medan.

**Keputusan & kendala**
- Kamera: dipilih fit-to-layar + getar kecil (seluruh arena terlihat, enak di HP) alih-alih ikuti-perbesar; bisa disetel nanti.
- Medan dirender ke canvas offscreen resolusi grid (800×450) lalu diskalakan, di-repaint hanya saat medan berubah → kawah tampak tanpa menggambar 360k sel tiap frame.
- `Math.random` dipakai untuk angin & seed di `engine.ts` (client/latihan) — tidak melanggar aturan "shared bebas `Math.random`".
- **Belum diverifikasi manual** di perangkat nyata ("terasa enak"); perlu pemilik mencoba `/latihan.html`.

**Cara mencoba**: `bun run build` lalu `bun run dev` → buka `http://localhost:3210/latihan.html` (atau tombol "Latihan"/"Coba latihan"). `bun test` 35 hijau, `bun run typecheck` bersih.

## 2026-12-11 — Tahap 2: Simulasi bersama (tanpa jaringan)

**Yang dibuat (semua di `shared/`, murni & deterministik)**
- `rng.ts`: `mulberry32(seed)` + `randInt`. Tanpa `Math.random`.
- `constants.ts`: semua angka gameplay terpusat — dunia 1600×900, sel 2 unit (800×450), `DT=1/120`, gravitasi 400, angin ×12/unit, HP 100, stamina (1/2 unit), daki maks 6, jatuh (aman 60, 1/4 per unit, maks 25), garis air `WATER_Y=840`, dataran `PLATEAU_Y=520` di 15%/85%.
- `terrain.ts`: `generate(seed)` (sinus berlapis + override dataran rata sebagai titik tertinggi agar tak ada penghalang antar-dataran), `isSolid`, `surfaceY`, `surfaceYBelow`, `carve`, `spawnPositions`, `isWater`.
- `physics.ts`: `simulateShot` (parameter per senjata: kecepatan, gravitasi×, angin×, radius, damage; falloff linear; tabrakan tanah & semut; keluar arena = hilang; menolak sudut di luar rentang & power di luar 0–100), `walkStep` (daki ≤6, selain itu terhalang), `settleFall` (jatuh + damage + tenggelam bila sampai garis air).

**Tes (33 hijau total)** — `terrain.test.ts`: determinisme seed, dataran rata & tertinggi, padat/kosong, carve, spawn, garis air. `physics.test.ts`: sudut di luar rentang ditolak, determinisme lintasan, falloff (pusat penuh/tepi nol/setengah), tembakan kena lawan, **keenam senjata menjangkau lawan dari spawn tanpa angin**, jatuh (aman/jauh/ambang), tenggelam saat kolom dilubangi menembus air, walkStep.

**Keputusan & kendala**
- Model air: medan padat sampai dasar; `WATER_Y` adalah ambang tenggelam. Secara alami semua permukaan di atas air (aman); tenggelam hanya terjadi bila kawah/ledakan melubangi kolom menembus `WATER_Y` atau terdorong keluar arena. Render air kosmetik menyusul di Tahap 3.
- Dataran dipaksa menjadi titik tertinggi (semua kolom lain y ≥ `PLATEAU_Y`) agar lintasan antar-dataran tidak terhalang bukit — menjamin keenam senjata bisa saling menjangkau.
- `simulateShot` murni (tak mengubah terrain/ants); pemanggil menerapkan kawah & damage. Lintasan disampel tiap 3 langkah untuk animasi client.

**Cara mencoba**: `bun test` (33 hijau), `bun run typecheck` (bersih). Belum ada tampilan; render & mode latihan di Tahap 3.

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

## 2026-12-11 — Tahap 1: Akun & login Google

**Yang dibuat**
- `shared/`: `weapons.ts` (6 senjata + `isAngleInRange`), `avatar.ts` (bounds + `isValidAvatar`), `protocol.ts` (tipe pesan WS awal: hello/ready/kicked/ping/pong/error, `PublicMe` tanpa email).
- `server/auth/google.ts`: PKCE S256, `buildAuthUrl`, `exchangeCode`, `verifyIdToken` (jose + JWKS; resolver bisa di-inject untuk tes).
- `server/auth/session.ts`: sesi token 32B (simpan SHA-256), cookie `sid` (Secure mati di http), geser masa berlaku, cabut; cookie `oauth` ditandatangani HS256 (SESSION_SECRET).
- `server/auth/routes.ts`: `/auth/google`, `/auth/google/callback`, `/auth/logout` (cek Origin), `/auth/dev` (hanya saat `AUTH_DEV_LOGIN=1`).
- `server/repo/users.ts` & `sessions.ts`: semua query SQL (Bun.SQL template literal).
- `server/validate.ts` (nickname/avatar/weapon/Origin, `HttpError`), `server/ratelimit.ts` (fixed-window per IP, `clientIp` hanya percaya proxy lokal).
- `server/api/me.ts`: `/api/me`, `PUT /api/me/profile`, `POST /api/me/weapon`, `/api/nickname-available`, `/api/me/stats`.
- `server/game/connections.ts`: satu koneksi WS per akun (yang lama di-`kicked`).
- `server/index.ts`: wiring auth+API+rate limit, `/ws` butuh sesi + profil lengkap, bersih sesi saat start + tiap 24 jam, `online` di `/health` dari jumlah koneksi.
- Client: `api.ts`, `dom.ts`, `render/ant.ts` (pratinjau semut sederhana), layar `login`/`onboarding`/`home`, router `main.ts`; `privacy.html` & `terms.html`.
- Tes (19, hijau): `pure` (validasi/senjata), `verify-idtoken` (JWKS + token palsu buatan sendiri, nonce/aud/exp/email_verified/kunci salah), `repo-db` (sesi buat/kedaluwarsa/cabut, nickname 409, weapon_locked 409), `server-integration` (/api/me & /ws tanpa sesi → 401, /auth/dev → 404 saat dev mati, server menolak start saat `AUTH_DEV_LOGIN=1` + produksi).

**Keputusan & kendala**
- Avatar JSONB: Bun.SQL meng-encode `JSON.stringify(x)::jsonb` sebagai string JSON (jsonb_typeof `string`). Solusi: bind **objek langsung** (`${avatar}`) → jsonb object. 
- Deteksi unique violation: Bun.SQL menaruh SQLSTATE di `errno` (bukan `code`), jadi `isUniqueViolation` cek keduanya.
- `chooseWeapon` pakai `WHERE weapon IS NULL`: percobaan kedua tak menyentuh trigger, langsung 409 `weapon_locked` dari repo.
- Bind-mount Docker dev sempat membuat `public/dist` milik root; ditambahkan `user: ${UID:-1000}:${GID:-1000}` di `docker-compose.dev.yml`.
- **Belum**: login Google sungguhan belum diuji (menunggu `GOOGLE_CLIENT_ID/SECRET`). Semua jalur lain diverifikasi lewat dev-login.

**Cara mencoba**
- `bun run dev` → buka `http://localhost:3210`. Di localhost ada kotak "Login dev": isi nick → masuk tanpa Google.
- Onboarding: nickname (cek ketersediaan langsung) → pembuat karakter (◀▶ + Acak + pratinjau) → pilih senjata (konfirmasi permanen). Lalu layar Awal: statistik, titik koneksi hijau (WS), Ubah Karakter, Keluar.
- Buka tab kedua & login akun sama → tab pertama menerima `kicked` (indikator jadi merah).
- `bun run typecheck` bersih, `bun test` hijau.
