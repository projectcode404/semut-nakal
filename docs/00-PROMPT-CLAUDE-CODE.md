# 00 — Prompt untuk Claude Code

Cara pakai: clone repo ini, buka foldernya di terminal, jalankan `claude`, lalu tempel **Prompt Utama**. Setelah satu tahap selesai dan kamu cek sendiri, mulai sesi baru (`/clear`) dan tempel **Prompt Lanjutan** untuk tahap berikutnya.

Prasyarat di laptop: Bun 1.4+, PostgreSQL (lokal atau Docker), Git. Untuk Tahap 1 butuh Client ID Google (`docs/07-GOOGLE-LOGIN.md`).

---

## Prompt Utama (tempel pertama kali)

```
Kamu akan membangun game browser "Semut Nakal": game artillery berbasis giliran
(seperti Gunbound/Worms) dengan semut kartun yang bisa dikustomisasi, PvP online
1v1 dengan pemain sungguhan. Setiap pemain wajib login dengan Google; akun,
profil, statistik, dan riwayat match disimpan di PostgreSQL.

Stack sudah diputuskan: Bun + TypeScript, Bun.serve tanpa framework, WebSocket
bawaan Bun, Bun.SQL untuk PostgreSQL 16, jose untuk verifikasi ID token Google,
client vanilla TS + Canvas 2D yang di-bundle dengan Bun.build.

Baca dulu seluruh dokumen ini sebelum menulis kode apa pun:
- CLAUDE.md (aturan proyek)
- docs/01-GAME-DESIGN.md (apa yang dibangun)
- docs/02-ARSITEKTUR.md (stack, struktur folder, alur login, protokol, keamanan)
- docs/03-RENCANA-PENGERJAAN.md (urutan tahap & kriteria selesai)
- docs/06-DATABASE.md dan db/migrations/001_init.sql (skema yang sudah diuji)
- docs/07-GOOGLE-LOGIN.md (alur OAuth)
- docs/04-DEPLOY-UBUNTU.md (target: Ubuntu 24.04, 2 core, 4 GB, systemd + Nginx)

Lalu:
1. Ringkas pemahamanmu dalam 10 poin, sebutkan bagian dokumen yang ambigu atau
   bertentangan beserta usulan keputusanmu. Tunggu persetujuanku.
2. Setelah kusetujui, kerjakan HANYA Tahap 0 dari docs/03-RENCANA-PENGERJAAN.md.
3. Di akhir tahap: jalankan `bun test` dan `bun run typecheck`, jalankan server dan
   cek kriteria "Selesai jika", centang kotak di docs/03-RENCANA-PENGERJAAN.md,
   tambahkan catatan ke docs/05-LOG-PENGERJAAN.md (tanggal, yang dibuat, keputusan,
   kendala, cara mencoba), lalu commit "tahap-0: ringkasan".
4. Berhenti dan laporkan: apa yang selesai, perintah untuk mencobanya, dan apa
   yang perlu kusiapkan untuk Tahap 1 (misalnya Client ID Google).

Aturan penting:
- Server berwenang penuh: client hanya mengirim niat, server menghitung hasil.
- Identitas pemain selalu dari sesi di server, tidak pernah dari isi pesan client.
- Kode di shared/ deterministik: tanpa Math.random, langkah waktu tetap, tanpa API Bun/DOM.
- Dependensi produksi hanya `jose`. Minta izin sebelum menambah apa pun.
- Skema database hanya berubah lewat file migrasi baru, jangan edit 001_init.sql.
- Semua query lewat template literal Bun.SQL; sql.unsafe hanya di scripts/migrate.ts.
- Jangan pernah menulis rahasia ke repo; semua dari .env.
- Teks untuk pemain dalam Bahasa Indonesia.
- Jika perlu menyimpang dari dokumen, perbarui dokumennya dulu dan jelaskan alasannya.
```

---

## Prompt Lanjutan (per tahap)

Ganti `N` dengan nomor tahap berikutnya.

```
Lanjutkan Tahap N di docs/03-RENCANA-PENGERJAAN.md.
Baca ulang CLAUDE.md, catatan terakhir di docs/05-LOG-PENGERJAAN.md, dan bagian
dokumen yang relevan dengan tahap ini. Kerjakan sampai semua kriteria "Selesai jika"
terpenuhi, jalankan `bun test` dan `bun run typecheck`, centang kotak, tulis catatan
di docs/05-LOG-PENGERJAAN.md, lalu commit "tahap-N: ringkasan".
Akhiri dengan: perintah untuk mencobanya + apa yang harus terlihat, dan daftar hal
yang terasa kurang atau perlu disetel.
```

---

## Tambahan per tahap (tempel setelah Prompt Lanjutan bila perlu)

**Tahap 1 — Login Google**
```
Sebelum menulis kode auth, tuliskan diagram urutan (mermaid) alur login dari klik
tombol sampai WebSocket terbuka, dan daftar ancaman yang ditangani: CSRF di
callback (state), replay ID token (nonce), pencurian code (PKCE), fixation sesi,
cookie di http lokal, sesi milik akun yang dibanned, dua tab sekaligus.
Tulis tes untuk masing-masing. Untuk tes verifikasi ID token, buat pasangan kunci
sendiri dan JWKS lokal; jangan memanggil server Google di tes.
```

**Tahap 3 — Rasa main**
```
Buat panel debug tersembunyi (tombol D) dengan slider gravitasi, kekuatan angin,
dan untuk tiap senjata: rentang sudut, kecepatan maks, radius ledakan, damage maks.
Tampilkan juga statistik latihan per senjata (persentase kena, rata-rata damage per
giliran) supaya keenamnya bisa diseimbangkan. Nilai final yang kupilih nanti
dipindahkan ke shared/constants.ts.
```

**Tahap 4 — Karakter**
```
Gaya kartun lucu: garis tepi tebal gelap (#2b1d14), kepala besar proporsi chibi,
mata besar ekspresif, berdiri tegak dengan DUA tangan dan DUA kaki (bukan enam
kaki), perut semut oval menonjol di belakang pinggang, tangan kanan memegang
senjata pemain yang dibawa langsung (semangka, nanas, durian, bazoka, granat,
atau Palu Petir; lihat bagian Senjata di docs/01-GAME-DESIGN.md). Palu Petir harus
desain orisinal (palu batu berukir kilat), jangan meniru palu karakter mana pun. Tangan, kaki, dan badan memakai warna kulit yang dipilih. Setiap bagian (rambut, alis, mata, mulut)
adalah fungsi gambar terpisah di public/src/render/ant.ts dengan titik jangkar
relatif ke kepala, supaya kombinasi apa pun tidak bertabrakan.
```

**Tahap 5 — Online**
```
Sebelum menulis kode jaringan, tunjukkan diagram state machine match dan daftar
kasus tepi: dua pesan shoot beruntun, shoot setelah timer habis, reconnect saat
proyektil terbang, kedua pemain putus, akun yang sama dari dua perangkat, database
mati saat match berakhir. Tulis tes untuk masing-masing di tests/match.test.ts dulu.
```

**Tahap 7 — Deploy**
```
Lengkapi file di deploy/ sesuai docs/04-DEPLOY-UBUNTU.md. Jalankan uji beban 50 bot
(scripts/bot-client.ts lewat /auth/dev) selama 2 menit, catat CPU, memori, dan
jumlah koneksi PostgreSQL di docs/05-LOG-PENGERJAAN.md.
```

---

## Tips
- Satu sesi = satu tahap. Dokumen di `docs/` yang menjaga kesinambungan antar sesi.
- Selalu cek hasil sendiri di HP sungguhan sebelum lanjut.
- Jika hasil melenceng, minta Claude memperbarui dokumen dulu, baru kode.
- `git push` setelah tiap tahap.
