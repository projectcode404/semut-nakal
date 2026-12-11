# 06 — Database (PostgreSQL 16)

Skema ada di `db/migrations/001_init.sql` dan `002_weapon.sql`, keduanya sudah diuji di PostgreSQL 16. Perubahan skema berikutnya **selalu** lewat file migrasi baru (`002_...sql`), jangan mengedit file lama yang sudah dijalankan di server.

## Diagram
```mermaid
erDiagram
  users ||--o{ sessions : "punya"
  users ||--|| user_stats : "punya"
  users ||--o{ match_players : "ikut"
  matches ||--|{ match_players : "berisi"

  users {
    uuid id PK
    text google_sub UK
    citext email
    boolean email_verified
    citext nickname UK
    jsonb avatar
    text weapon
    timestamptz weapon_chosen_at
    text role
    timestamptz banned_at
    timestamptz last_login_at
  }
  sessions {
    uuid id PK
    uuid user_id FK
    bytea token_hash UK
    timestamptz expires_at
    timestamptz revoked_at
  }
  user_stats {
    uuid user_id PK
    int matches_played
    int wins
    int losses
    int rating
  }
  matches {
    uuid id PK
    text mode
    text source
    bigint seed
    smallint winner_team
    text end_reason
  }
  match_players {
    uuid match_id PK
    smallint slot PK
    uuid user_id FK
    smallint team
    text weapon
    text result
  }
```

## Tabel
| Tabel | Fungsi | Catatan |
|---|---|---|
| `users` | Satu baris per akun Google | Kunci identitas = `google_sub`, bukan email (email bisa berubah). `nickname` & `avatar` NULL sampai onboarding selesai. Nickname unik tanpa membedakan huruf besar/kecil (`citext`), format `^[A-Za-z0-9_]{3,16}$` dijaga database. |
| `users.weapon` | Senjata permanen | `semangka`, `nanas`, `durian`, `bazoka`, `granat`, atau `palu` (Palu Petir). Trigger `lock_weapon` menolak perubahan setelah terisi (error dengan HINT `weapon_locked` → HTTP 409). Admin bisa mengganti dalam transaksi dengan `SET LOCAL semutnakal.allow_weapon_change = 'on'`. |
| `sessions` | Sesi login | Hanya menyimpan **hash SHA-256** token. Jika database bocor, token tidak bisa dipakai. |
| `user_stats` | Counter ringkas | Dibuat saat onboarding selesai; diperbarui di akhir match. `rating` disiapkan untuk peringkat. |
| `matches` | Riwayat pertandingan | `mode` sudah mendukung `2v2` untuk nanti. |
| `match_players` | Peserta per match | Nickname, avatar, dan senjata disalin agar riwayat tidak berubah jika pemain ganti nama. |
| `schema_migrations` | Catatan migrasi | Dibuat otomatis oleh `scripts/migrate.ts`. |

## Query penting (contoh, pakai `Bun.SQL`)
```ts
// Upsert saat login Google
const [user] = await sql`
  INSERT INTO users (google_sub, email, email_verified, google_name, last_login_at)
  VALUES (${sub}, ${email}, ${emailVerified}, ${name}, now())
  ON CONFLICT (google_sub) DO UPDATE
    SET email = EXCLUDED.email,
        email_verified = EXCLUDED.email_verified,
        google_name = EXCLUDED.google_name,
        last_login_at = now()
  RETURNING id, nickname, avatar, banned_at`;

// Cek sesi dari cookie
const [row] = await sql`
  SELECT u.id, u.nickname, u.avatar, u.banned_at, s.id AS session_id, s.expires_at
  FROM sessions s JOIN users u ON u.id = s.user_id
  WHERE s.token_hash = ${sha256(token)}
    AND s.revoked_at IS NULL AND s.expires_at > now()`;

// Simpan profil (onboarding / ubah karakter); 23505 = nickname terpakai → HTTP 409
await sql`UPDATE users SET nickname = ${nick}, avatar = ${avatar} WHERE id = ${userId}`;
await sql`INSERT INTO user_stats (user_id) VALUES (${userId}) ON CONFLICT DO NOTHING`;

// Pilih senjata sekali; WHERE weapon IS NULL membuat percobaan kedua tidak mengubah apa pun
const rows = await sql`
  UPDATE users SET weapon = ${weapon}
  WHERE id = ${userId} AND weapon IS NULL
  RETURNING weapon`;
if (rows.length === 0) throw new HttpError(409, 'weapon_locked');
```

## Perawatan rutin
- **Bersihkan sesi kedaluwarsa** sekali sehari (dijalankan server saat startup + tiap 24 jam):
  `DELETE FROM sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days';`
- **Backup harian** dengan `deploy/backup-db.sh` lewat cron (lihat `docs/04-DEPLOY-UBUNTU.md`): `pg_dump -Fc`, simpan 14 hari terakhir.
- **Uji restore** sesekali: `pg_restore -d semut_nakal_tes backup.dump`.

## Pengaturan PostgreSQL untuk VPS 2 core / 4 GB
Di `/etc/postgresql/16/main/conf.d/semut-nakal.conf`:
```
listen_addresses = 'localhost'
max_connections = 50
shared_buffers = 512MB
effective_cache_size = 1536MB
work_mem = 8MB
maintenance_work_mem = 128MB
```

## Privasi data
- Data yang disimpan: ID Google, email, nama Google, nickname, avatar, statistik, riwayat match, IP & user agent sesi.
- Wajib dijelaskan di `public/privacy.html` (juga syarat layar izin Google).
- Hapus akun: `DELETE FROM users WHERE id = ...` — sesi, statistik, dan baris `match_players` ikut terhapus (CASCADE). Sediakan tombol "Hapus akun" di layar profil pada Tahap 5.
