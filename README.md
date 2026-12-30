# GESIT PWA

**Gaya Elit, Kerja Sulit**  
*Kerjanya Gesit, Hidup Nggak Makin Sulit.*

GESIT adalah aplikasi pendamping kerja kurir untuk membantu mengelola data penerima, alamat, lokasi rumah, dan aktivitas pengantaran dalam satu aplikasi yang ringan dan dapat dipasang di perangkat.

GESIT dikembangkan dengan pendekatan **mobile-first**. Aplikasi ini dirancang untuk kebutuhan kerja lapangan, terutama ketika kurir harus mengelola banyak alamat dan mengingat detail lokasi penerima.

> GESIT bukan sekadar daftar paket. Tujuannya adalah membantu pekerjaan kurir lebih tertata tanpa membuat aplikasi terasa seperti pekerjaan tambahan.

---

## Status pengembangan

| Informasi | Status |
|---|---|
| Produk | GESIT PWA |
| Versi produk | **v1.0** |
| Fase | **Phase 3** (Smart Productivity) |
| Platform saat ini | Progressive Web App |
| Status data | Penyimpanan lokal di perangkat |
| Repositori | [caknoer/GESIT-KURIR](https://github.com/caknoer/GESIT-KURIR) |
| Aplikasi | [Buka GESIT PWA](https://caknoer.github.io/GESIT-KURIR/) |

### Aturan versi

- Selama pengembangan Phase 1, versi produk tetap **v1.0**.
- Phase 0 sampai Phase 3 tetap menggunakan versi produk **v1.0**.
- Versi produk berubah menjadi **v2.0** saat Native Android resmi dirilis pada Phase 4.
- Perbaikan bug, penyempurnaan UI, dan penambahan fitur di dalam fase yang sama tidak otomatis menaikkan versi utama.
- Versi database dan format backup dikelola terpisah dari versi produk.

---

## Fitur aplikasi

Fitur di bawah ini merujuk pada implementasi aplikasi saat ini. Rencana pengembangan tidak dianggap sebagai fitur yang sudah tersedia.

### 1. Beranda

- Ringkasan jumlah data penerima dan informasi pengantaran.
- Ringkasan data yang masih perlu dilengkapi.
- Penanda data penerima yang belum lengkap.
- Rekap jumlah penerima yang ditambahkan dan perubahan status pengantaran berdasarkan hari, minggu, tahun, atau total. Statistik status dihitung dari riwayat perubahan lokal, bukan hanya status terakhir penerima.
- Kutipan pengingat dan sindiran yang berganti secara berkala.
- Akses cepat ke bagian penting aplikasi.

### 2. Data penerima dan paket

- Menambahkan data penerima.
- Menyimpan nama, nomor telepon, alamat, desa, dusun, dan catatan patokan.
- Mengedit dan menghapus data penerima.
- Mengubah status pengantaran menjadi belum diantar, berhasil, atau gagal.
- Mencatat perubahan status pengantaran ke riwayat lokal.
- Melihat detail data dalam daftar yang dapat dibuka dan ditutup.
- Pencarian data penerima.
- Filter wilayah desa dan dusun.
- Penanda data yang belum lengkap, termasuk desa yang belum diisi.
- Menyimpan foto rumah penerima dengan kompresi gambar.
- Menyimpan koordinat lokasi rumah penerima.
- Membuka navigasi menuju koordinat melalui Google Maps.
- Menghubungi penerima melalui WhatsApp atau telepon jika nomor tersedia.

### 3. Peta dan lokasi

- Menampilkan data penerima yang memiliki koordinat.
- Membantu menemukan kembali lokasi rumah penerima.
- Membuka petunjuk arah melalui Google Maps.
- Menyaring penerima berdasarkan desa dan dusun secara terpisah dari filter tab Penerima.
- Mengelompokkan titik GPS berdasarkan dusun.
- Menampilkan jumlah penerima di wilayah terpilih dan jumlah yang sudah memiliki koordinat.
- Menandai penerima yang belum memiliki koordinat agar bisa dilengkapi sebelum berangkat.
- Mengurutkan titik penerima berdasarkan jarak garis lurus dari lokasi GPS saat ini, dengan opsi reset ke urutan desa/dusun.
- Membuka navigasi satu per satu menuju koordinat penerima melalui Google Maps.

Pengurutan berdasarkan GPS menggunakan perkiraan jarak garis lurus secara berulang (nearest-neighbor), bukan jarak jalan, kondisi lalu lintas, atau optimasi rute tercepat. Periksa urutan dan navigasi Google Maps sebelum berangkat. Ketersediaan koordinat bergantung pada izin lokasi dan perangkat yang digunakan.

### 4. Berita

- Menampilkan berita dari sumber RSS yang didukung.
- Mengatur sumber berita yang ingin ditampilkan.
- Memuat ulang berita secara berkala.
- Membuka artikel dari sumber aslinya.

### 5. Lainnya dan pengaturan

- Mengubah tema terang dan gelap.
- Menyimpan wishlist dan tujuan pribadi.
- Melihat jadwal salat berdasarkan kota dan metode perhitungan yang dipilih.
- Mengatur sumber berita.
- Membuat backup terenkripsi dengan password khusus.
- Memulihkan backup terenkripsi atau file JSON lama yang belum dienkripsi.

### 6. Akun lokal dan keamanan

- Pembuatan akun lokal menggunakan username dan password.
- Password diproses dengan PBKDF2 dan salt acak, bukan disimpan sebagai teks biasa.
- Authenticator TOTP 6 digit dapat diaktifkan saat pembuatan akun.
- Secret TOTP dienkripsi menggunakan kunci turunan password.
- Aplikasi dapat dikunci kembali dari tombol kunci di header.
- Login biometrik/WebAuthn dapat didaftarkan dari menu **Lainnya → Biometrik** setelah verifikasi password dan TOTP (jika aktif).
- Login biometrik menggunakan platform authenticator perangkat melalui WebAuthn dan verifikasi tanda tangan kunci publik secara lokal.
- Pendaftaran biometrik terikat pada perangkat, browser, dan origin GESIT ini; tidak ikut dipindahkan melalui backup.
- Login password tetap tersedia sebagai metode cadangan.
- Ketersediaan biometrik bergantung pada dukungan WebAuthn, HTTPS, browser, serta autentikator perangkat Android.

**Batas keamanan saat ini:** kunci akun dan biometrik melindungi akses melalui antarmuka aplikasi, tetapi data paket yang sudah tersimpan di IndexedDB belum dienkripsi saat tersimpan. Verifikasi biometrik dilakukan lokal pada browser/perangkat yang sama dan bukan pengganti enkripsi database. Jangan menganggap akun lokal ini setara dengan akun server atau perlindungan data perangkat penuh.

### 7. Backup dan pemulihan

- Mengekspor data aplikasi ke file JSON.
- Memeriksa isi backup sebelum pemulihan.
- Backup baru dienkripsi menggunakan AES-256-GCM dengan kunci turunan PBKDF2-SHA256.
- Password backup diminta saat ekspor dan tidak disimpan oleh aplikasi.
- Restore menerima backup terenkripsi maupun format JSON lama yang belum dienkripsi.
- Memeriksa struktur dan relasi data sebelum pemulihan.
- Mendukung mode **Merge** atau **Replace**.
- Metadata akun lokal, pembatasan login, dan kredensial biometrik perangkat tidak ikut diekspor dan dipertahankan saat mode Replace.

**Penting:** password backup tidak dapat dipulihkan jika hilang. Simpan terpisah dari file backup. File backup JSON lama tetap dapat dipulihkan, tetapi tidak memiliki perlindungan enkripsi. Backup terenkripsi tidak berarti database aktif di IndexedDB ikut terenkripsi. Buat salinan cadangan secara berkala.

---

## Teknologi

GESIT PWA dibangun menggunakan:

- **React 18** sebagai library antarmuka.
- **TypeScript** untuk penulisan kode bertipe.
- **Vite 6** sebagai build tool dan development server.
- **Tailwind CSS 3** untuk styling.
- **Dexie 4** sebagai pengelola IndexedDB.
- **IndexedDB** untuk penyimpanan data lokal.
- **Lucide React** untuk ikon.
- **vite-plugin-pwa** untuk dukungan Progressive Web App.
- **Vitest** dan **fake-indexeddb** untuk automated test.
- **GitHub Actions** untuk proses CI dan deployment.
- **GitHub Pages** untuk hosting aplikasi.

---

## Menjalankan proyek secara lokal

### Persyaratan

- Node.js 22 atau lebih baru.
- npm.
- Git.

### Instalasi

```bash
git clone https://github.com/caknoer/GESIT-KURIR.git
cd GESIT-KURIR
npm install
npm run dev
```

Vite akan menampilkan alamat development server di terminal.

### Menjalankan pemeriksaan

```bash
npm test
npm run build
```

### Preview hasil build

```bash
npm run preview
```

---

## Deployment

GESIT menggunakan GitHub Actions untuk membangun dan men-deploy aplikasi ke GitHub Pages.

Alamat aplikasi:

https://caknoer.github.io/GESIT-KURIR/

Pengaturan repository:

**Settings → Pages → Build and deployment → Source: GitHub Actions**

Konfigurasi Vite dan PWA menggunakan base path:

`/GESIT-KURIR/`

---

## Penyimpanan dan keamanan data

### Penyimpanan lokal

Data aplikasi disimpan di IndexedDB pada browser/perangkat yang digunakan. GESIT menggunakan akun lokal pada perangkat. GESIT **tidak menggunakan server akun, cloud, atau sinkronisasi otomatis**.

Artinya:

- Username dan password hanya berlaku pada perangkat ini.
- Data tidak otomatis muncul di perangkat lain.
- Menghapus data situs atau penyimpanan browser dapat menghapus data aplikasi.
- Kerusakan atau kehilangan perangkat dapat menyebabkan data hilang jika tidak ada backup.
- Foto rumah dapat membuat ukuran backup menjadi besar.

### Kompatibilitas database

Nama database IndexedDB saat ini adalah:

`GESIT_LITE_DB`

Nama tersebut dipertahankan untuk menjaga kompatibilitas dengan data dari versi sebelumnya. Jangan mengganti nama database, mengubah struktur object store, atau menghapus data lama tanpa strategi migrasi yang sudah diuji.

Object store yang digunakan:

- `packages`
- `deliveryHistory`
- `settings`

### Format backup

Format backup saat ini menggunakan identitas:

- `app`: `GESIT`
- `format`: `gesit-local-backup`
- `version`: `1`

Data backup mencakup:

- `data.packages`
- `data.deliveryHistory`
- `data.settings`

Perubahan format backup harus mempertimbangkan kompatibilitas dengan file backup versi sebelumnya. Jangan mengubah format secara sepihak tanpa validasi dan strategi migrasi.

---

## Roadmap pengembangan

Roadmap dibagi menjadi fase agar pengembangan tidak berubah menjadi tumpukan fitur yang sulit dirawat.

### Phase 1 — GESIT v1.0

Fokus: menyempurnakan PWA sebagai alat kerja kurir yang praktis dan stabil.

Prioritas pengembangan:

- Penyempurnaan pengelolaan data penerima dan paket.
- Pencarian, filter, dan pengelompokan wilayah.
- Penyempurnaan peta dan pengelolaan titik lokasi.
- Penyempurnaan pengalaman penggunaan di perangkat mobile.
- Keandalan backup dan pemulihan data.
- Pengujian pada perangkat Android dan perbaikan bug.
- Menjaga kompatibilitas data dari versi sebelumnya.

### Phase 2 — GESIT v1.0: Local Account & Data Security

Fokus: keamanan lokal tanpa biaya server dan tanpa ketergantungan cloud.

- Akun lokal dengan username dan password.
- Authenticator TOTP.
- Penguncian aplikasi dan login biometrik/WebAuthn lokal tanpa server.
- Enkripsi data lokal dan penguatan pemulihan akun.
- Backup lokal yang aman dan kompatibel.

### Phase 3 — GESIT v1.0: Smart Productivity

Fokus: produktivitas kerja kurir, pengelompokan wilayah, navigasi, dan statistik yang benar-benar berguna.

### Phase 4 — Native Android (opsional)

Jika keterbatasan PWA benar-benar menghambat pekerjaan, GESIT dapat dikembangkan sebagai aplikasi Android Native. **Versi v2.0 hanya diterbitkan saat Native Android resmi dirilis.**

### PWA dan Android Native

PWA tetap menjadi platform utama selama masih memadai. Android Native dapat dikembangkan sebagai platform terpisah menggunakan **Kotlin dan Jetpack Compose** apabila kebutuhan teknis dan operasionalnya sudah jelas.

Keduanya harus tetap mempertimbangkan kompatibilitas data dan mekanisme pertukaran backup.

---

## Catatan penggunaan

1. Berikan izin lokasi jika ingin menyimpan koordinat rumah penerima.
2. Pastikan koordinat tersimpan dengan benar sebelum mengandalkannya untuk navigasi.
3. Periksa kembali nama, nomor telepon, alamat, desa, dan dusun sebelum menyimpan data.
4. Buat backup secara berkala dan simpan salinannya di tempat yang aman.
5. Sebelum menggunakan mode Replace, pastikan backup data saat ini sudah tersedia.
6. Ketersediaan fitur tertentu dapat dipengaruhi izin browser, koneksi internet, dan dukungan perangkat.

---

## Prinsip pengembangan

Pengembangan GESIT mengikuti prinsip berikut:

- **Jangan mengorbankan fitur lama:** penambahan fitur tidak boleh sembarangan menghapus atau menyembunyikan fungsi yang sudah ada.
- **Utamakan kebutuhan lapangan:** fitur harus membantu pekerjaan kurir, bukan sekadar menambah menu.
- **Data adalah prioritas:** perubahan database harus disertai validasi dan strategi kompatibilitas.
- **Mobile-first:** antarmuka harus nyaman digunakan di layar ponsel.
- **Ringan dan mudah dipahami:** hindari kompleksitas yang tidak memberi manfaat nyata.
- **Uji sebelum menyatakan selesai:** implementasi kode, automated test, dan pengujian perangkat nyata adalah hal yang berbeda.

---

**GESIT**  
*Gaya Elit, Kerja Sulit.*  
*Kerjanya Gesit, Hidup Nggak Makin Sulit.*
