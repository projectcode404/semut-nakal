# 01 — Game Design Document: Semut Nakal

## Ringkasan
Semut Nakal adalah game artillery berbasis giliran (seperti Gunbound/Worms) untuk browser HP dan laptop. Dua pemain sungguhan bertemu online (PvP 1v1), masing-masing mengendalikan seekor semut kartun yang bisa dikustomisasi. Bergiliran, pemain bergerak sedikit, membidik dengan sudut dan kekuatan, membaca angin, lalu menembak. Tanah hancur terkena ledakan. Yang HP-nya habis atau jatuh ke air, kalah.

Target rasa: lucu, cepat (satu match 3–6 menit), mudah dipahami dalam 10 detik pertama.

## Alur pemain
Setiap pemain **wajib login dengan Google** sebelum bisa bermain.

1. **Layar Login** — ilustrasi semut, judul, satu tombol "Masuk dengan Google", tautan Kebijakan Privasi & Ketentuan.
2. **Onboarding (sekali saja, setelah login pertama)** — pilih nickname (3–16 huruf/angka/underscore, unik, dicek langsung saat mengetik) lalu buat karakter, lalu **pilih senjata (permanen)**. Tidak bisa dilewati.
3. **Layar Awal** — avatar & nickname, ringkasan statistik (main, menang, kalah), senjata yang dimiliki, tombol "Main", "Ubah Karakter", "Keluar".
4. **Pembuat Karakter** — ubah tampilan semut kapan saja (lihat bagian Kustomisasi). Disimpan ke akun di server, jadi sama di semua perangkat.
5. **Lobi** — dua pilihan:
   - **Cari Lawan**: masuk antrean, dipasangkan otomatis dengan pemain lain yang sedang mengantre.
   - **Main dengan Teman**: buat room → dapat kode 5 huruf, atau masukkan kode dari teman.
6. **Pertandingan** — lihat bagian Gameplay.
7. **Hasil** — Menang/Kalah, statistik singkat (damage, tembakan kena), tombol "Main Lagi" (rematch, perlu keduanya setuju) dan "Kembali ke Lobi".

## Kustomisasi karakter
Semua digambar secara prosedural (vektor di canvas), tanpa file gambar, sehingga kombinasi bebas dan ringan.

| Bagian | Pilihan versi pertama |
|---|---|
| Gender | Cewek, Cowok (cewek: bulu mata + pipi merona; cowok: tanpa bulu mata) |
| Gaya rambut | Botak, Jambul, Poni, Kuncir dua, Keriting, Mohawk, Rambut panjang, Kuncir kuda (8) |
| Warna rambut | 8 warna (hitam, cokelat, pirang, merah, biru, pink, hijau, putih) |
| Alis | Tipis, Tebal, Marah, Sedih, Melengkung (5) |
| Mata | Bulat, Sipit, Berbinar, Mengantuk, Kacamata, Bintang (6) |
| Mulut | Senyum, Lebar, Kucing (:3), Kaget (O), Gigi kelinci, Datar (6) |
| Warna kulit (badan semut) | 8 tone: merah bata, cokelat tua, cokelat susu, sawo matang, kuning langsat, hitam, oranye, hijau lumut |

Aturan:
- Pilihan "Acak" untuk sekali tekan.
- Pratinjau besar yang berkedip/bergoyang sesekali (idle animation).
- Data avatar adalah objek kecil berisi indeks pilihan, disimpan di kolom `users.avatar` (JSONB), divalidasi server (indeks di luar jangkauan → ditolak).

```json
{ "gender": 0, "hair": 3, "hairColor": 1, "brows": 0, "eyes": 2, "mouth": 1, "skin": 4 }
```

## Senjata
Setiap pemain memilih **satu senjata, sekali saja**, di akhir onboarding. Senjata tidak bisa diganti (dikunci di database). Senjata adalah benda yang **dibawa dan dilempar/ditembakkan langsung oleh semut**: dipegang dua tangan atau dipanggul saat berjalan, lalu diayun/dilempar/ditembakkan saat menembak.

Setiap senjata punya **rentang sudut** yang boleh dipakai. Polanya: makin sempit rentang sudut dan makin sulit dibidik, makin besar damage-nya. Sudut di sini adalah **sudut elevasi** relatif terhadap arah hadap semut: 0° = mendatar ke depan, 90° = tegak ke atas. Semua senjata hanya menembak ke arah hadap.

| Senjata | Rentang sudut | Damage maks | Radius ledakan | Kecepatan maks | Ciri |
|---|---|---|---|---|---|
| Semangka | 10°–80° (paling lebar) | 20 | 52 | 900 | Pecah dengan cipratan lebar, mudah kena walau tidak tepat |
| Nanas | 20°–70° | 26 | 42 | 900 | Seimbang, cocok untuk pemula |
| Durian | 30°–60° | 32 | 34 | 900 | Ledakan kecil tapi sakit (duri) |
| Bazoka | 30°–60° | 28 | 36 | 1200 | Peluru cepat, gravitasi ×0,6 dan angin ×0,4: lintasan hampir lurus, paling akurat |
| Granat | 60°–85° | 38 | 46 | 900 | Melambung tinggi, lama di udara, sulit dibidik |
| Palu Petir | 45°–85° | **45** | 28 | 820 | Terberat: lemparan lambat, angin ×1,3, ledakan sempit sehingga harus kena tepat |

Gambaran saat dibawa dan ditembakkan:
- **Semangka, nanas, durian**: dipeluk/dipanggul, lalu dilempar dengan dua tangan. Buah berputar di udara dan pecah saat mendarat (cipratan merah untuk semangka, kuning untuk nanas, krem untuk durian).
- **Bazoka**: dipanggul di bahu, menembakkan peluru dengan asap kecil di belakangnya.
- **Granat**: digenggam, pin dicabut, lalu dilempar melambung.
- **Palu Petir**: palu batu orisinal dengan ukiran kilat (tidak meniru palu karakter mana pun), diputar lalu dilempar; meledak dengan kilatan petir.

Aturan:
- Busur bidik di HUD hanya menyala pada rentang sudut senjata; sudut di luar rentang tidak bisa dipilih. Server juga menolak sudut di luar rentang.
- Senjata selalu terlihat dibawa semut, dan ikonnya tampil di HUD, jadi lawan tahu apa yang dihadapi.
- Layar pilih senjata: enam kartu dengan animasi contoh lempar, kipas rentang sudut, angka damage, lalu konfirmasi "Pilihan ini permanen. Yakin?" di dalam halaman.
- Angka di tabel adalah nilai awal; disetel lewat panel debug saat uji main dengan target **rata-rata damage per giliran yang berdekatan** (palu tetap sedikit paling tinggi, sesuai keputusan desain, tapi diimbangi kesulitannya).
- Nanti (di luar v1): senjata baru dan "tiket ganti senjata" langka. Database sudah menyediakan jalur aman untuk mengganti senjata oleh admin.

## Gameplay

### Arena
- Dunia berukuran 1600 × 900 unit (logika), kamera mengikuti dan bisa diperbesar/perkecil sedikit.
- Tema kebun dilihat dari samping: tanah cokelat berlapis, rumput di permukaan, kerikil dan akar sebagai hiasan, langit sore, genangan air di dasar.
- Tanah dibuat dari *seed* (angka acak) oleh server, sehingga kedua pemain menghasilkan medan yang identik.
- Tanah dapat hancur: setiap ledakan melubangi lingkaran.

### Giliran
- Pemain pertama ditentukan acak.
- Durasi giliran **25 detik**. Jika habis tanpa menembak, giliran lewat.
- Dalam satu giliran: bergerak (pakai stamina), membidik, menembak **satu kali**. Setelah menembak, tidak bisa bergerak lagi.
- Setelah proyektil selesai (meledak/keluar arena) dan semua semut berhenti jatuh, giliran berpindah.

### Kontrol
- **HP (sentuh):** tombol ◀ ▶ untuk berjalan; **tarik-lepas** dari semut ke arah berlawanan (seperti menarik pegas) untuk mengatur sudut dan power; tombol "Tembak" sebagai alternatif setelah membidik.
- **Laptop:** ← → jalan, ↑ ↓ ubah sudut, tahan Spasi untuk mengisi power lalu lepas untuk menembak; mouse tarik-lepas juga bisa.
- Indikator: busur sudut di sekitar semut (hanya rentang senjata yang menyala), bar power, angka sudut elevasi, dan garis bidik pendek (hanya 60 unit pertama lintasan, tidak menampilkan lintasan penuh).

### Fisika (nilai awal, akan disetel)
| Parameter | Nilai |
|---|---|
| Gravitasi | 400 unit/s² |
| Kecepatan peluru maksimum (power 100) | sesuai senjata (lihat tabel Senjata) |
| Angin | bilangan bulat −10..+10 per giliran, percepatan horizontal = angin × 12 unit/s² |
| Langkah simulasi | tetap 1/120 detik (deterministik) |
| Radius ledakan & damage maksimum | sesuai senjata; damage berkurang linear sampai 0 di tepi radius |
| HP semut | 100 |
| Stamina | 100, berjalan memakan 1 per 2 unit jarak |
| Lereng maksimum yang bisa didaki | 6 unit per langkah 1 unit |
| Damage jatuh | 0 sampai 60 unit jatuh, lalu 1 per 4 unit berikutnya (maks 25) |

- Tembak diri sendiri **mungkin** (ikut kena damage).
- Semut yang tanah di bawahnya hilang akan jatuh. Menyentuh air = langsung kalah.
- Proyektil keluar kiri/kanan/bawah arena = hilang tanpa ledakan. Di atas arena tetap dilanjutkan (bisa jatuh kembali).

### Menang/kalah
- HP lawan 0 atau lawan jatuh ke air → menang.
- Lawan keluar/putus koneksi lebih dari **30 detik** → menang (walkover).
- Batas pertandingan 30 giliran; jika tercapai, HP tertinggi menang, seri jika sama.

## Tampilan & nuansa
- Gaya kartun lucu: garis tepi tebal gelap, warna cerah, bayangan sederhana.
- Semut berdiri tegak seperti manusia mini (antropomorfik): kepala besar (proporsi chibi), dua antena, badan kecil, **dua tangan dan dua kaki** dengan garis tepi tebal, serta perut semut (abdomen) oval yang menonjol di belakang pinggang agar tetap terbaca sebagai semut. Kaki melangkah saat berjalan, senjata dibawa dengan dua tangan atau dipanggul (lihat bagian Senjata), dan saat diam semut sesekali bergestur (melambai, berkacak pinggang, menutup mulut).
- Ekspresi berubah otomatis: kaget saat terkena, senang saat tembakan kena, sedih saat kalah.
- Efek: debu saat ledakan, angka damage melayang, getaran kamera kecil.
- Angin ditampilkan sebagai panah + daun kecil yang melayang di HUD.
- Suara (opsional versi pertama): bunyi tembak, ledakan, "aduh" kecil. Semua dihasilkan dengan WebAudio, tanpa file.

## HUD pertandingan
- Atas: nama + avatar kecil + bar HP kedua pemain, timer giliran di tengah, indikator angin.
- Bawah: kontrol gerak, bar stamina, bar power, sudut, tombol tembak.
- Toast singkat: "Giliranmu!", "Giliran lawan", "Lawan terputus, menunggu 30 detik…".

## Di luar cakupan versi pertama
2v2, senjata tambahan per kelas sudut, tiket ganti senjata, item/power-up, peta lain, peringkat/leaderboard (kolom rating sudah disiapkan), chat bebas (hanya emote cepat jika waktu cukup), penonton.
