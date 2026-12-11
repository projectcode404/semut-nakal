# 03 — Rencana Pengerjaan

Dikerjakan bertahap. Setiap tahap harus **bisa dijalankan dan diuji** sebelum lanjut, dan diakhiri satu commit dengan pesan yang jelas. Centang kotak saat selesai.

Sudah tersedia sejak perencanaan: `db/migrations/001_init.sql` dan `002_weapon.sql` (diuji di PostgreSQL 16), `scripts/migrate.ts`, `package.json`, `tsconfig.json`, `.env.example`.

## Tahap 0 — Fondasi proyek
- [x] Lengkapi `package.json`: script `dev` (`bun --watch server/index.ts`), `start`, `build` (bundle client), `test`, `db:migrate`, `bot`, `typecheck` (`bunx tsc --noEmit`).
- [x] `server/config.ts`: baca env, gagal start dengan pesan jelas jika ada yang kosong; tolak `AUTH_DEV_LOGIN=1` saat `NODE_ENV=production`.
- [x] `server/db.ts`: koneksi `Bun.SQL` (pool maks 10), cek koneksi saat start.
- [x] `server/index.ts`: `Bun.serve` melayani `public/` dan `public/dist/`, `GET /health` (termasuk status DB), endpoint `/ws` yang untuk sementara menerima siapa saja.
- [x] `scripts/build-client.ts` dengan `Bun.build` (target browser, sourcemap di dev).
- [x] Header keamanan dasar (CSP, nosniff, referrer-policy).
- [x] `public/index.html` menampilkan "Terhubung" setelah WebSocket terbuka.

**Selesai jika:** PostgreSQL lokal berjalan, `bun run db:migrate` sukses, `bun run dev` → `http://localhost:3210` menampilkan "Terhubung", `curl /health` → `{"ok":true,"db":true,...}`, `bun run typecheck` bersih. (Port default 3210; 3000/3001 dipakai app lain di VPS.)

## Tahap 1 — Akun & login Google
- [x] `server/auth/google.ts`: URL login (state, nonce, PKCE S256), tukar code, verifikasi ID token dengan `jose` + JWKS.
- [x] `server/auth/session.ts`: buat sesi (token 32 byte, simpan SHA-256), baca cookie, perpanjang, cabut; cookie Secure otomatis mati di http://localhost.
- [x] `server/repo/users.ts`, `server/repo/sessions.ts`.
- [x] Routes `/auth/google`, `/auth/google/callback`, `/auth/logout`, `/auth/dev` (hanya dev).
- [x] `shared/weapons.ts` (data 6 senjata dari `docs/01-GAME-DESIGN.md`).
- [x] API `/api/me`, `PUT /api/me/profile`, `POST /api/me/weapon`, `/api/nickname-available`, `/api/me/stats`; cek Origin untuk POST/PUT; rate limit per IP.
- [x] `/ws` hanya menerima sesi valid dengan profil lengkap; satu koneksi aktif per akun (yang lama di-`kicked`).
- [x] Client: layar Login, layar Onboarding (nickname → pembuat karakter sederhana → pilih senjata dengan konfirmasi permanen), layar Awal dengan tombol Keluar.
- [x] `public/privacy.html` dan `public/terms.html` (bahasa sederhana, sesuai `docs/06-DATABASE.md` bagian Privasi).
- [x] Bersihkan sesi kedaluwarsa saat start + tiap 24 jam.
- [x] Tes: sesi (buat, kedaluwarsa, cabut), validasi nickname, 409 saat nickname terpakai, senjata tidak bisa dipilih dua kali (409 `weapon_locked`), `/ws` menolak tanpa sesi, dev login mati di produksi. Verifikasi ID token diuji dengan JWKS & token palsu buatan sendiri (bukan memanggil Google).

**Selesai jika:** login Google sungguhan berhasil di localhost (ikuti `docs/07-GOOGLE-LOGIN.md`), onboarding menyimpan nickname, avatar, dan senjata ke database, senjata tidak bisa diganti, refresh halaman tetap login, logout berfungsi, membuka tab kedua menendang koneksi pertama, `bun test` hijau.

> Status 2026-12-11: kode Tahap 1 selesai & diverifikasi lewat **dev-login** (`/auth/dev`) + `bun test` hijau (19 tes, termasuk verifikasi ID token dengan JWKS buatan sendiri). Satu syarat **menunggu kredensial Google**: uji "login Google sungguhan di localhost" baru bisa dicentang setelah `GOOGLE_CLIENT_ID/SECRET` diisi dan redirect URI `http://localhost:3210/auth/google/callback` didaftarkan.

## Tahap 2 — Simulasi bersama (tanpa jaringan)
- [x] `shared/rng.ts` (mulberry32), `shared/constants.ts`.
- [x] `shared/terrain.ts`: `generate(seed)`, `isSolid`, `surfaceY`, `carve`, posisi spawn.
- [x] `shared/physics.ts`: `simulateShot` (dengan parameter senjata), `walkStep`, `settleFall`.
- [x] Tes determinisme, kawah, jatuh, air, falloff damage, sudut di luar rentang senjata ditolak, keenam senjata bisa menjangkau lawan dari posisi spawn tanpa angin.

**Selesai jika:** `bun test` hijau. ✓ (33 tes hijau, `bun run typecheck` bersih per 2026-12-11)

## Tahap 3 — Mode latihan lokal (satu layar)
- [x] Render medan, langit, air, dekorasi; render semut sementara.
- [x] Input sentuh, mouse, keyboard; tarik-lepas untuk membidik.
- [x] Animasi proyektil, ledakan, kawah, angka damage, kamera (getar).
- [x] Dua semut bergantian di satu perangkat, masing-masing bisa memilih senjata untuk latihan, busur bidik sesuai rentang senjata.
- [x] Timer, angin, menang/kalah.
- [x] Panel debug (tombol D) untuk menyetel konstanta fisika dan angka tiap senjata.

**Selesai jika:** satu pertandingan penuh bisa dimainkan di HP dan laptop, dan terasa enak.

> Status 2026-12-11: kode selesai di `/latihan.html` (bundle terpisah, tanpa login). Logika pertandingan penuh diverifikasi otomatis (`tests/engine.test.ts`: tembakan melukai lawan, medan berubah, pertandingan sampai ada pemenang) + typecheck/build bersih. **Uji "terasa enak di HP & laptop" perlu dicoba manual** oleh pemilik di browser (buka `/latihan.html`). Kamera masih fit-to-layar + getar; ikuti-perbesar bisa disetel kemudian bila perlu.

## Tahap 4 — Kustomisasi karakter lengkap
- [ ] `shared/avatar.ts`: daftar pilihan, tipe `Avatar`, `isValidAvatar()`.
- [ ] `public/src/render/ant.ts`: semut berlapis, arah hadap, animasi jalan, ekspresi, enam senjata yang dibawa semut (pose memegang/memanggul) dengan animasi lempar/tembak masing-masing dan efek pecah/ledak khas.
- [ ] Layar pilih senjata final: enam kartu dengan animasi contoh lempar dan kipas rentang sudut.
- [ ] Layar Pembuat Karakter lengkap (pratinjau besar, ikon pilihan, Acak), simpan lewat `PUT /api/me/profile`.
- [ ] `public/dev/avatars.html`: 40 kombinasi acak + semua pilihan per bagian.

**Selesai jika:** semua kombinasi tampil rapi dan tersimpan di akun (terlihat sama saat login di perangkat lain).

## Tahap 5 — Online 1v1
- [ ] `server/game/connections.ts`, `matchmaking.ts`, `match.ts` sesuai protokol di `docs/02-ARSITEKTUR.md`, pub/sub topik `match:<id>`.
- [ ] `server/game/persist.ts` + `server/repo/matches.ts`: simpan awal & akhir match dalam transaksi, update `user_stats`; tandai match yatim saat startup.
- [ ] Client: Lobi (Cari Lawan, Buat/Gabung Room), layar Game dari event server, layar Hasil.
- [ ] Reconnect (grace 30 dtk), menyerah, rematch.
- [ ] `scripts/bot-client.ts` memakai `/auth/dev`.
- [ ] Tes state machine + e2e dua klien sampai match selesai dan tercatat di DB.

**Selesai jika:** dua akun Google berbeda di dua perangkat bisa saling menemukan lewat antrean dan kode room, main sampai selesai, statistik di layar Awal bertambah, menutup tab lawan memicu walkover setelah 30 detik.

## Tahap 6 — Poles
- [ ] Efek (debu, getar, daun angin, ekspresi otomatis), suara WebAudio + mute, emote cepat.
- [ ] Layar profil: statistik & 10 match terakhir, tombol "Hapus akun" (dengan konfirmasi di dalam halaman).
- [ ] Responsif potret & lanskap, aman notch, cegah zoom tak sengaja.
- [ ] Pesan error yang ramah.

## Tahap 7 — Keamanan & deploy
- [ ] Tinjau ulang validasi, rate limit, CSP, cookie.
- [ ] `deploy/semut-nakal.service`, `deploy/nginx-semut-nakal.conf`, `deploy/backup-db.sh` sesuai `docs/04-DEPLOY-UBUNTU.md`.
- [ ] Uji beban: 50 bot bermain bersamaan 2 menit; catat CPU, memori, koneksi DB.
- [ ] Perbarui README.

## Definisi selesai (versi 1.0)
- Pemain login dengan Google, membuat karakter sekali, lalu bisa bertanding 1v1 online lewat HTTPS.
- Hasil match & statistik tersimpan di PostgreSQL, backup harian berjalan.
- `bun test` dan `bun run typecheck` bersih, tidak ada error console selama satu pertandingan.
- Berjalan di VPS dengan systemd, otomatis hidup setelah reboot.

## Rencana sesudah 1.0
2v2, senjata tambahan per kelas sudut, tiket ganti senjata, item, peta baru, peringkat Elo + leaderboard, penonton, panel admin (ban).
