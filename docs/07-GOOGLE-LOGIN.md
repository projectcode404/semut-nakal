# 07 — Menyiapkan Login Google

Dikerjakan sekali oleh pemilik proyek di Google Cloud Console. Hasilnya dua nilai untuk `.env`: `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`.

> Tampilan Google Cloud Console sering berubah. Jika nama menu berbeda, cari bagian **Google Auth Platform** / **OAuth consent screen** dan **Clients / Credentials**.

## 1. Buat project
1. Buka https://console.cloud.google.com/ dan login.
2. Buat project baru, misalnya `semut-nakal`.

## 2. Atur layar izin (consent screen / branding)
1. Buka **Google Auth Platform** (atau **APIs & Services → OAuth consent screen**).
2. Nama aplikasi: `Semut Nakal`. Email dukungan: email kamu.
3. Audience / User type: **External**.
4. Isi domain aplikasi:
   - Beranda: `https://game.domainkamu.com`
   - Kebijakan privasi: `https://game.domainkamu.com/privacy.html`
   - Persyaratan layanan: `https://game.domainkamu.com/terms.html`
   - Authorized domain: `domainkamu.com`
5. Scope: cukup `openid`, `email`, `profile` (ketiganya non-sensitif).
6. Selama masih uji coba, status **Testing** hanya mengizinkan akun yang ditambahkan sebagai *test users* (tambahkan akunmu dan teman penguji). Saat siap dibuka untuk umum, ubah ke **In production / Publish app**. Untuk scope dasar ini biasanya tidak perlu proses verifikasi panjang, tapi Google bisa meminta verifikasi merek jika menampilkan logo.

## 3. Buat OAuth Client
1. Buka **Clients** (atau **Credentials → Create credentials → OAuth client ID**).
2. Application type: **Web application**. Nama: `semut-nakal-web`.
3. **Authorized JavaScript origins**:
   - `https://game.domainkamu.com`
   - `http://localhost:3210` (untuk pengembangan; port 3000/3001 dipakai app lain)
4. **Authorized redirect URIs**:
   - `https://game.domainkamu.com/auth/google/callback`
   - `http://localhost:3210/auth/google/callback`
5. Simpan. Salin **Client ID** dan **Client secret**.

## 4. Isi `.env`
```
APP_URL=https://game.domainkamu.com
GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=xxxxxxxx
```
Di laptop untuk pengembangan: `APP_URL=http://localhost:3210`.

Client secret jangan pernah di-commit atau ditempel ke chat publik. Jika bocor, buat secret baru di halaman client yang sama dan hapus yang lama.

## Cara kerja di server (ringkas)
1. `/auth/google` → buat `state`, `nonce`, dan `code_verifier` (PKCE), simpan di cookie sementara bertanda tangan, redirect ke Google.
2. Google mengembalikan pemain ke `/auth/google/callback?code=...&state=...`.
3. Server mencocokkan `state`, menukar `code` di `https://oauth2.googleapis.com/token`, lalu memverifikasi ID token dengan `jose` + JWKS Google (`https://www.googleapis.com/oauth2/v3/certs`): `iss` = `https://accounts.google.com` atau `accounts.google.com`, `aud` = `GOOGLE_CLIENT_ID`, `exp` belum lewat, `nonce` cocok, `email_verified` = true.
4. Upsert `users` berdasarkan klaim `sub`, buat sesi, set cookie `sid`, redirect ke game.

## Masalah umum
| Pesan | Penyebab |
|---|---|
| `redirect_uri_mismatch` | URL callback di `.env`/`APP_URL` tidak persis sama dengan yang didaftarkan (cek http vs https, garis miring akhir) |
| `access_denied` / "app not verified" | Status masih Testing dan akun belum jadi test user |
| Kembali ke halaman login terus | Cookie `Secure` di http, atau domain cookie salah; cek `APP_URL` |
| `invalid_client` | Client ID/secret salah atau tertukar |
