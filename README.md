# Langitku

Widget iPhone yang menjawab satu pertanyaan sebelum keluar rumah: perlu bawa apa hari ini?

Widget cuaca biasa menampilkan angka. Langitku mengubah angka itu jadi saran singkat, misalnya "Hujan sekitar 16:00. Bawa payung." Bisa dipakai di kota mana saja.

## Tampilan

![Contoh widget Langitku di Home Screen: versi Scriptable, layar animasi hujan, dan versi Claude](docs/preview-hp.png)

Gambar di halaman ini adalah simulasi dari kode widget dengan data cuaca contoh, bukan foto layar iPhone. Huruf dan sebagian ikon di iPhone sedikit berbeda.

## Fitur

- Lokasi otomatis dari HP, atau kota yang diketik sendiri
- Saran untuk hujan, kualitas udara, UV, dan panas
- Jam mengikuti zona waktu tempat yang dipilih
- Bahasa Indonesia dan Inggris
- Menampilkan data terakhir (maksimal 6 jam) saat internet mati, dengan label "Data lama"
- Tanpa API key

## Cara pasang

1. Pasang app [Scriptable](https://scriptable.app) dari App Store.
2. Buat script baru bernama `Langitku`, lalu tempel isi `langitku.js`.
3. Jalankan sekali di dalam app dan izinkan akses lokasi.
4. Tambahkan widget Scriptable ke Home Screen.
5. Tahan widget, pilih Edit Widget, lalu pilih script `Langitku`.

Kolom Parameter bersifat opsional:

| Parameter | Hasil |
|---|---|
| kosong | Lokasi HP, bahasa Indonesia |
| `Samarinda` | Kota Samarinda |
| `Tokyo\|en` | Kota Tokyo, bahasa Inggris |
| `\|en` | Lokasi HP, bahasa Inggris |
| `\|\|bukit` | Lokasi HP, tema bukit |
| `Tokyo\|en\|batik` | Kota Tokyo, bahasa Inggris, tema batik |

## Tema

| Tema | Tampilan |
|---|---|
| `langit` (bawaan) | Gambar cuaca saat ini, warna langit ikut fajar, siang, senja, dan malam |
| `bukit` | Siluet perbukitan berlapis, warnanya ikut waktu |
| `batik` | Motif kawung emas, cokelat di siang hari dan biru tua di malam hari |
| `poster` | Warna blok tebal dengan matahari atau bulan besar |
| `hitam` | Latar hitam dengan busur posisi matahari atau bulan |
| `kucing` | Kucing yang memakai barang sesuai saran: payung, masker, atau kacamata hitam. Malam hari tidur |
| `mochi` | Matahari, awan, atau bulan berwajah lucu |

![Tujuh tema versi Scriptable saat hujan, panas terik, sore cerah, dan malam](docs/tema-scriptable.png)

Cara ganti tema:

- Tap widget di Home Screen, tutup layar animasi, lalu pilih dari menu. Pilihan berlaku untuk widget itu. Widget lain dengan parameter yang sama ikut berganti.
- Jalankan script dari dalam app. Pilihan berlaku untuk semua widget.

Pilihan dari menu mengalahkan tema di Parameter. Widget di Home Screen baru berganti saat iOS memperbaruinya, jadi bisa ada jeda. Tema bawaan bisa diganti di `CONFIG.theme`.

## Animasi

Widget iOS hanya bisa menampilkan gambar diam. Jadi geraknya dibagi dua:

- Di Home Screen, tema `langit`, `bukit`, `kucing`, dan `mochi` menggambar hujan deras atau panas membakar. Susunannya berganti saat widget diperbarui.
- Saat widget di-tap, layar penuh menampilkan animasi cuaca: hujan, petir, salju, api, awan, atau bintang. Kalau Reduce Motion di iPhone aktif, gambarnya diam.

Efek panas muncul saat siang, langit cerah atau berawan sebagian, dan suhu terasa saat itu minimal 36°C (`CONFIG.heatFeels`).

Untuk melihat semua animasi tanpa menunggu cuacanya, pilih "Contoh animasi" di menu.

## Versi Claude

Folder `claude/` berisi versi untuk widget app Claude, tanpa Scriptable. Perlu iOS 26.4 ke atas dan app Claude terbaru.

- `widget.js` adalah kodenya, `widget.json` adalah keterangannya (host, lokasi, pembaruan).
- Ada tiga tema: `kucing`, `mochi`, dan `langit`. Ganti lewat tombol palet di widget.
- Lokasi selalu dari HP, teks hanya bahasa Indonesia, dan tidak ada layar animasi.
- File ini tidak bisa ditempel ke Scriptable. Pemasangannya lewat artifact di Claude.

![Tiga tema versi Claude saat hujan, panas terik, sore cerah, dan malam](docs/tema-claude.png)

Kode kedua versi terpisah, jadi perubahan di satu versi tidak ikut ke versi lain.

## Aturan saran

| Saran | Syarat |
|---|---|
| Payung | Peluang hujan minimal 50% dan curah minimal 0,2 mm per jam, dalam 12 jam ke depan |
| Masker (kelompok sensitif) | US AQI 101 sampai 150 |
| Masker (semua) | US AQI 151 ke atas |
| Sunscreen | UV index minimal 6 di sisa hari ini |
| Minum | Suhu terasa minimal 36°C di sisa hari ini |

Batas AQI dan UV mengikuti kategori indeksnya. Batas hujan dan panas adalah pilihan pembuat. Semuanya bisa diubah di `CONFIG`.

## Keterbatasan

- Kualitas udara berasal dari model, bukan alat ukur di dekat pengguna. Angkanya bisa berbeda dari kondisi lapangan.
- Ramalan hujan bisa meleset, terutama hujan lokal yang singkat.
- iOS yang menentukan kapan widget diperbarui. Script hanya meminta sekitar 30 menit sekali.
- Kota dengan nama sama akan memakai hasil pencarian pertama.

## Privasi

Koordinat dibulatkan ke dua desimal (sekitar 1 km) sebelum dikirim ke Open-Meteo. Data terakhir disimpan di HP.

## Tes

```bash
node --test
```

## Sumber data

Data cuaca dari [Open-Meteo.com](https://open-meteo.com/), lisensi CC BY 4.0. Data kualitas udara dari CAMS melalui Open-Meteo. API gratisnya untuk pemakaian non-komersial.
