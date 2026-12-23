# Langitku

Widget iPhone (app Scriptable, JavaScript) yang mengubah data cuaca jadi saran singkat. Harus berlaku untuk kota mana pun, jangan ada kota yang ditulis mati di kode.

## Aturan

- `langitku.js` tetap satu file, karena pengguna menempelnya ke Scriptable.
- Tanpa npm dependency dan tanpa API key.
- Jangan pakai top-level `await`, karena file ini juga dimuat oleh Node untuk tes.
- Logika murni ada di bagian atas dan dites di `test.js`. Jalankan `node --test` setiap selesai mengubah.
- Kode Scriptable (`ListWidget`, `Request`, `Location`) tidak bisa jalan di Node. Tampilan dicek pengguna di iPhone 17 Pro.
- Teks baru wajib ada di `TEXT.id` dan `TEXT.en`.
- Angka hujan Open-Meteo di jam X adalah total satu jam sebelum X.

## Status

Versi pertama selesai dan tes logika lulus. Belum dicoba di iPhone.

## Langkah berikut

1. Pengguna mencoba di iPhone ukuran small dan medium, lalu perbaiki tampilan.
2. Tambah screenshot ke README dan pilih lisensi.
3. `git init`, commit, lalu buat repo GitHub (tanya nama dan visibilitas dulu).
4. Ide lanjutan: widget Lock Screen, dan catat ramalan lalu bandingkan dengan kejadian nyata untuk mengukur akurasi saran.
