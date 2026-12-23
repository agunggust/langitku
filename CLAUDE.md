# Langitku

Widget iPhone (app Scriptable, JavaScript) yang mengubah data cuaca jadi saran singkat. Harus berlaku untuk kota mana pun, jangan ada kota yang ditulis mati di kode.

## Aturan

- `langitku.js` tetap satu file, karena pengguna menempelnya ke Scriptable.
- Tanpa npm dependency dan tanpa API key.
- Jangan pakai top-level `await`, karena file ini juga dimuat oleh Node untuk tes.
- Logika murni ada di bagian atas dan dites di `test.js`. Jalankan `node --test` setiap selesai mengubah.
- Kode Scriptable (`ListWidget`, `Request`, `Location`) tidak bisa jalan di Node. Tampilan dicek pengguna di iPhone 17 Pro.
- Gambar latar tema dilukis dengan `DrawContext`, tanpa file gambar. Tema baru: tambah ke `THEME_NAMES`, `getTheme`, dan satu fungsi `paint...`.
- Widget tidak bisa beranimasi. Gerakan hanya ada di layar WebView (`livePage`). `animateSky` dikirim sebagai teks, jadi tidak boleh memakai apa pun dari luar fungsinya.
- Teks baru wajib ada di `TEXT.id` dan `TEXT.en`.
- Angka hujan Open-Meteo di jam X adalah total satu jam sebelum X.

## Versi Claude

- `claude/widget.js` dan `claude/widget.json` adalah widget untuk app Claude, terpisah dari `langitku.js`. Batas saran ditulis di keduanya, jadi ubah di dua tempat.
- Ubah lewat skill `iphone-widget-builder`: jalankan pemeriksanya, lalu perbarui artifact yang sudah ada. Push ke GitHub tidak memperbarui widget di HP.
- `node --test` tidak menguji versi ini.

## Status

Versi pertama sudah tampil benar di iPhone (preview medium). Tujuh tema dan menu tema lewat tap widget sudah ditambahkan. Tes logika lulus. Pengguna sudah mencoba versi Scriptable dan versi Claude di iPhone, dan keduanya aman (23 Desember 2026).

## Langkah berikut

1. Pengguna mencoba semua tema dan menu tap di iPhone dan memilih tema bawaan.
2. Ganti gambar simulasi di `docs/` dengan screenshot iPhone asli, dan pilih lisensi.
3. `git init`, commit, lalu buat repo GitHub (tanya nama dan visibilitas dulu).
4. Ide lanjutan: widget Lock Screen, dan catat ramalan lalu bandingkan dengan kejadian nyata untuk mengukur akurasi saran.
