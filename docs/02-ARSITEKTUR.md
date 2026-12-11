# 02 — Arsitektur Teknis

## Stack
| Bagian | Pilihan | Alasan |
|---|---|---|
| Runtime | **Bun 1.4+** | Cepat, TypeScript & test runner & bundler bawaan |
| Server | **`Bun.serve`** tanpa framework | Cukup untuk file statis, beberapa route auth, dan WebSocket |
| Realtime | WebSocket bawaan Bun + pub/sub (`ws.subscribe`) | Nol dependensi, room lewat topik |
| Bahasa | **TypeScript** (strict) di server, client, dan `shared/` | Tipe protokol dipakai bersama |
| Database | **PostgreSQL 16** (bawaan Ubuntu 24.04) | Akun, sesi, statistik, riwayat match |
| Klien DB | **`Bun.SQL`** bawaan | Tanpa ORM, query dengan template literal yang aman dari SQL injection |
| Login | **Google OAuth 2.0 / OpenID Connect**, authorization code + PKCE | Wajib login sebelum main |
| Client | Vanilla TS + Canvas 2D, di-bundle dengan `Bun.build` | Ringan di HP |
| Tes | `bun test` | Bawaan |
| Proses | **Docker + Docker Compose** | VPS sudah menjalankan beberapa app produksi lain; container mengisolasi app ini agar tidak mengganggu mereka. Restart otomatis lewat `restart: unless-stopped`. |
| Proxy | Nginx + Let's Encrypt (reverse proxy yang sudah ada di host) | HTTPS + upgrade WebSocket; tambahkan satu vhost baru yang meneruskan ke port host container. Jangan ubah vhost app lain. |

> **Catatan deploy (keputusan 2026-12-11):** Deploy memakai **Docker**, bukan install langsung di host. VPS ini menjalankan app produksi lain — jangan sentuh PostgreSQL, Nginx, atau port milik app lain. App ini memakai port host sendiri (default **3210**, 3000/3001 sudah dipakai) dan database sendiri (container PostgreSQL terpisah atau database khusus). Detail di `docs/04-DEPLOY-UBUNTU.md`.

Dependensi produksi: **satu saja**, `jose` (verifikasi tanda tangan ID token Google via JWKS). Selebihnya bawaan Bun.

Status match yang sedang berjalan tetap **di memori server**. Database hanya ditulis pada momen penting: login, simpan profil, mulai match, akhir match.

## Struktur folder
```
semut-nakal/
├── CLAUDE.md
├── README.md
├── package.json
├── tsconfig.json
├── bunfig.toml
├── .env.example
├── db/
│   └── migrations/
│       └── 001_init.sql          # skema awal (lihat docs/06-DATABASE.md)
├── scripts/
│   ├── migrate.ts                # jalankan migrasi
│   ├── build-client.ts           # bundle public/src → public/dist
│   └── bot-client.ts             # bot penguji (pakai sesi uji, lihat Auth mode dev)
├── server/
│   ├── index.ts                  # Bun.serve: routes + websocket
│   ├── config.ts                 # baca & validasi env
│   ├── db.ts                     # koneksi Bun.SQL
│   ├── auth/
│   │   ├── google.ts             # bangun URL login, tukar code, verifikasi ID token
│   │   ├── session.ts            # buat/cek/cabut sesi, cookie
│   │   └── routes.ts             # /auth/google, /auth/google/callback, /auth/logout
│   ├── api/
│   │   └── me.ts                 # GET /api/me, PUT /api/me/profile, GET /api/me/stats
│   ├── repo/                     # semua query SQL di sini
│   │   ├── users.ts
│   │   ├── sessions.ts
│   │   └── matches.ts
│   ├── game/
│   │   ├── connections.ts        # peta userId → ws, satu koneksi aktif per akun
│   │   ├── matchmaking.ts        # antrean & room kode
│   │   ├── match.ts              # state machine pertandingan
│   │   └── persist.ts            # simpan hasil match ke DB (satu transaksi)
│   ├── validate.ts
│   └── ratelimit.ts
├── shared/                       # dipakai server & client, tanpa API Bun/DOM
│   ├── constants.ts
│   ├── rng.ts
│   ├── terrain.ts
│   ├── physics.ts
│   ├── avatar.ts
│   ├── weapons.ts                # 6 senjata: rentang sudut, kecepatan, damage, radius, pengali gravitasi & angin
│   └── protocol.ts               # tipe pesan WebSocket (discriminated union)
├── public/
│   ├── index.html
│   ├── privacy.html              # kebijakan privasi (wajib untuk layar izin Google)
│   ├── terms.html
│   ├── css/style.css
│   ├── src/                      # sumber TS client
│   │   ├── main.ts
│   │   ├── api.ts                # fetch ke /api/*
│   │   ├── net.ts                # WebSocket + reconnect
│   │   ├── screens/              # login, onboarding, home, editor, lobby, game, result
│   │   ├── render/
│   │   ├── input.ts
│   │   └── audio.ts
│   └── dist/                     # hasil build (di-.gitignore)
├── tests/
├── Dockerfile                   # image Bun multi-stage untuk server
├── docker-compose.yml           # service app + db PostgreSQL (produksi)
├── docker-compose.dev.yml       # override pengembangan (hot-reload)
├── .dockerignore
└── deploy/
    ├── nginx-semut-nakal.conf   # satu vhost tambahan untuk reverse proxy host
    └── backup-db.sh             # pg_dump lewat docker compose exec
```

## Alur login (Google OAuth, wajib)
```
Pemain buka situs
  └─ GET /api/me → 401 → layar Login ("Masuk dengan Google")
       └─ GET /auth/google
            server: buat state + code_verifier (PKCE) + nonce,
                    simpan di cookie sementara `oauth` (HttpOnly, Secure, SameSite=Lax, 10 menit)
            redirect → accounts.google.com (scope: openid email profile)
       └─ Google → GET /auth/google/callback?code&state
            server: cocokkan state, tukar code + code_verifier di token endpoint Google,
                    verifikasi ID token (jose + JWKS Google): iss, aud = CLIENT_ID, exp, nonce,
                    email_verified harus true
            upsert users berdasarkan google_sub, isi last_login_at
            buat sesi: token acak 32 byte → cookie `sid` (HttpOnly, Secure, SameSite=Lax, 30 hari),
                       simpan SHA-256(token) di tabel sessions
            redirect → /  (atau /#onboarding jika nickname/avatar masih kosong)
Onboarding (sekali): pilih nickname (unik) + buat karakter → PUT /api/me/profile
            lalu pilih senjata (permanen) → POST /api/me/weapon
Lobi → WebSocket /ws (cookie `sid` ikut otomatis karena satu domain)
```

Aturan sesi:
- Sesi berlaku 30 hari, diperpanjang otomatis (geser `expires_at`) jika dipakai dan sisa < 15 hari; `last_seen_at` diperbarui maksimal sekali per 10 menit.
- `POST /auth/logout` mencabut sesi (`revoked_at`) dan menghapus cookie.
- Akun dengan `banned_at` tidak bisa membuat sesi baru, dan sesi aktifnya ditolak.
- Satu akun hanya boleh punya **satu koneksi WebSocket aktif**. Koneksi baru menggantikan yang lama (yang lama diberi pesan `kicked` lalu ditutup). Ini mencegah satu akun masuk antrean dua kali.
- Mode dev: jika `AUTH_DEV_LOGIN=1` **dan** `NODE_ENV!=production`, tersedia `GET /auth/dev?nick=Tester1` untuk membuat sesi akun uji tanpa Google. Dipakai bot penguji dan tes e2e. Server menolak start jika flag ini menyala di produksi.

## HTTP routes
| Method & path | Auth | Keterangan |
|---|---|---|
| `GET /` dan file statis | – | `public/` dan `public/dist/` |
| `GET /auth/google` | – | Mulai login |
| `GET /auth/google/callback` | – | Selesaikan login |
| `POST /auth/logout` | sesi | Keluar |
| `GET /api/me` | sesi | `{id, nickname, avatar, weapon, email, needsOnboarding}`; `needsOnboarding` true jika nickname, avatar, atau senjata masih kosong |
| `PUT /api/me/profile` | sesi | `{nickname, avatar}`; nickname 3–16 `[A-Za-z0-9_]`, unik (409 jika terpakai) |
| `POST /api/me/weapon` | sesi | `{weapon: 'semangka'\|'nanas'\|'durian'\|'bazoka'\|'granat'\|'palu'}`; hanya sekali, 409 `weapon_locked` jika sudah dipilih (dijaga trigger database) |
| `GET /api/me/stats` | sesi | Isi `user_stats` + 10 match terakhir |
| `GET /api/nickname-available?n=` | sesi | Cek ketersediaan saat mengetik (rate limited) |
| `GET /health` | – | `{ok, db, matches, online, uptime}` |
| `GET /ws` | sesi + profil lengkap (termasuk senjata) | Upgrade WebSocket |

Request yang mengubah data (`POST`/`PUT`) wajib header `Origin` sama dengan `APP_URL` (perlindungan CSRF sederhana, di samping SameSite=Lax).

## Prinsip game: server berwenang
- Client hanya mengirim niat: jalan, berhenti, bidik, tembak (sudut & power).
- Server memvalidasi, mensimulasikan, menyiarkan hasil lengkap. Lintasan dihitung instan di server; client hanya memutar animasinya.
- Medan dari `seed` yang dikirim server; `shared/terrain.ts` deterministik. Kawah dikirim sebagai `{x,y,r}` berurutan.
- Identitas pemain di dalam game selalu dari sesi di server (bukan dari pesan client). Nickname, avatar, dan **senjata** dibaca dari DB saat koneksi dibuka; client tidak pernah mengirim senjatanya.
- **Sudut** di protokol adalah sudut elevasi (derajat) relatif terhadap arah hadap semut: 0 = mendatar ke depan, 90 = tegak. Server menolak `aim`/`shoot` di luar rentang senjata pemain (`shared/weapons.ts`), lalu mengubahnya ke arah dunia berdasarkan `facing`.

## Protokol WebSocket
Pesan JSON `{t: "<tipe>", ...}`. Semua tipe didefinisikan sebagai discriminated union di `shared/protocol.ts` (`ClientMsg`, `ServerMsg`), sehingga server & client tervalidasi tipe saat kompilasi. Validasi runtime tetap dilakukan di `server/validate.ts`.

### Client → Server
| `t` | Isi | Keterangan |
|---|---|---|
| `queue:join` / `queue:leave` | – | Antrean acak |
| `room:create` | – | Room privat, dapat kode |
| `room:join` | `code` | Gabung room privat |
| `move:start` | `dir: -1\|1` | Hanya pada giliran sendiri, sebelum menembak |
| `move:stop` | – | |
| `aim` | `elevation, power` | ≤10/detik, diteruskan ke lawan |
| `shoot` | `elevation (dalam rentang senjata), power (0–100)` | Sekali per giliran |
| `emote` | `id` | Opsional |
| `rematch` | – | |
| `leave` | – | Menyerah |
| `ping` | `ts` | Ukur latensi |

### Server → Client
| `t` | Isi |
|---|---|
| `ready` | `{you: {id, nickname, avatar, weapon}}` setelah koneksi diterima |
| `kicked` | `{reason: 'other_session'}` |
| `queue:status` | `{waiting}` |
| `room:created` | `{code}` |
| `match:start` | `{matchId, seed, you, players:[{nickname, avatar, weapon, x, y, facing, hp}], firstTurn, craters?}` (craters terisi saat reconnect) |
| `turn:start` | `{turnIndex, turnNumber, wind, endsAt, stamina}` |
| `ant:pos` | `{i, x, y, facing, stamina}` |
| `aim` | `{i, elevation, power}` |
| `shot:result` | `{i, weapon, elevation, power, path, impact, crater, damage:[{i,amount}], falls:[{i,path,fallDamage}], ants:[{i,x,y,hp,alive}]}` |
| `match:end` | `{winner: team\|null, reason, stats}` |
| `opponent:status` | `{connected, graceEndsAt?}` |
| `rematch:status` | `{votes}` |
| `error` | `{code, message}` |
| `pong` | `{ts}` |

Room di sisi server memakai pub/sub Bun: setiap match punya topik `match:<id>`; siaran memakai `server.publish(topic, json)`.

## Menyimpan hasil match
- Saat match dimulai: `INSERT matches` + `match_players` (nickname, avatar, dan senjata disalin).
- Saat selesai: satu transaksi — update `matches` (ended_at, turns, winner_team, end_reason), update `match_players` (result, hp_end, shots, damage), upsert `user_stats` (tambah counter).
- Jika DB gagal saat match berakhir, hasil dicatat ke log dan dicoba ulang 3× dengan jeda; gameplay tidak pernah menunggu DB.
- Jika server restart, match yang `ended_at IS NULL` lebih tua dari 1 jam ditandai `end_reason='server'` tanpa pemenang saat startup.

## Terrain & fisika
- Bitmask `Uint8Array` 800×450 sel (1 sel = 2 unit dunia 1600×900).
- Generate dari seed: gelombang sinus + noise, dataran di ~15% dan ~85% lebar.
- Langkah fisika tetap `DT = 1/120`, tanpa `Math.random` di `shared/`.
- `simulateShot(terrain, ants, shooter, weapon, elevation, power, wind)` murni dan dapat diuji; parameter senjata (kecepatan maks, damage, radius) dari `shared/weapons.ts`.
- Nilai awal fisika di `docs/01-GAME-DESIGN.md`, semua dipusatkan di `shared/constants.ts`.

## Matchmaking & reconnect
- Antrean FIFO, match dibuat begitu ada 2 pemain.
- Room privat: kode 5 karakter dari `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, kedaluwarsa 10 menit.
- Pemain putus di tengah match: lawan diberi tahu, grace 30 detik. Kembali dengan sesi yang sama (cookie) → server mengirim snapshot match. Identitas reconnect = akun, bukan token terpisah.

## Keamanan
- Rahasia hanya di `.env` (tidak di-commit): `GOOGLE_CLIENT_SECRET`, `DATABASE_URL`, `SESSION_SECRET` (dipakai menandatangani cookie `oauth` sementara).
- Cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`. Di dev (http://localhost) `Secure` dimatikan otomatis.
- Semua query lewat template literal `Bun.SQL` (parameterized). `unsafe()` hanya untuk migrasi.
- Rate limit: per IP untuk `/auth/*` dan `/api/*` (mis. 30/menit), per koneksi WS 30 pesan/detik, `shoot` sekali per giliran.
- Maks 5 koneksi WebSocket per IP; Nginx `limit_conn` sebagai lapis kedua.
- Header keamanan dari server: `Content-Security-Policy` (default-src 'self'; connect-src 'self' wss:), `X-Content-Type-Options`, `Referrer-Policy`.
- Email pemain tidak pernah dikirim ke pemain lain; lawan hanya melihat nickname & avatar.
- PostgreSQL hanya mendengarkan localhost.

## Kapasitas perkiraan
VPS 2 core / 4 GB: Bun + PostgreSQL berbagi mesin dengan nyaman. Atur PostgreSQL ringan (`shared_buffers=512MB`, `max_connections=50`); pool `Bun.SQL` maks 10 koneksi. Ratusan match bersamaan aman karena DB hanya disentuh di awal/akhir match.
