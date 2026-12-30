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
| Fase | **Phase 1** |
| Platform saat ini | Progressive Web App |
| Status data | Penyimpanan lokal di perangkat |
| Repositori | [caknoer/GESIT-KURIR](https://github.com/caknoer/GESIT-KURIR) |
| Aplikasi | [Buka GESIT PWA](https://caknoer.github.io/GESIT-KURIR/) |

### Aturan versi

- Selama pengembangan Phase 1, versi produk tetap **v1.0**.
- Ketika pengembangan memasuki Phase 2, versi produk berubah menjadi **v2.0**.
- Perbaikan bug, penyempurnaan UI, dan penambahan fitur di dalam fase yang sama tidak otomatis menaikkan versi utama.
- Versi database dan format backup dikelola terpisah dari versi produk.

---

## Fitur aplikasi

Fitur di bawah ini merujuk pada implementasi aplikasi saat ini. Rencana pengembangan tidak dianggap sebagai fitur yang sudah tersedia.

### 1. Beranda

- Ringkasan jumlah data penerima dan informasi pengantaran.
- Ringkasan data yang masih perlu dilengkapi.
- Penanda data penerima yang belum lengkap.
- Kutipan pengingat dan sindiran yang berganti secara berkala.
- Akses cepat ke bagian penting aplikasi.

### 2. Data penerima dan paket

- Menambahkan data penerima.
- Menyimpan nama, nomor telepon, alamat, desa, dusun, dan catatan patokan.
- Mengedit dan menghapus data penerima.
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

Ketersediaan koordinat bergantung pada izin lokasi dan perangkat yang digunakan.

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
- Mengelola backup dan pemulihan data.

### 6. Backup dan pemulihan

- Mengekspor data aplikasi ke file JSON.
- Memeriksa isi backup sebelum pemulihan.
- Memulihkan data dengan mode **Merge** atau **Replace**.
- Mempertahankan identitas data dan relasi riwayat sesuai validasi format backup.

**Penting:** backup tetap perlu dilakukan secara berkala. Penyimpanan lokal bukan pengganti salinan cadangan.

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

Data aplikasi disimpan di IndexedDB pada browser/perangkat yang digunakan. Saat ini GESIT **belum menyediakan login akun dan sinkronisasi cloud**.

Artinya:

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

### Phase 2 — GESIT v2.0

Fokus: pengembangan GESIT menuju **Super App Kurir**.

Arah pengembangan yang direncanakan:

- Sistem akun pengguna.
- Backup terjadwal dan pengelolaan cloud.
- Sinkronisasi data lintas perangkat.
- Pengembangan fitur operasional kurir yang lebih terpadu.
- Evaluasi arsitektur dan kebutuhan aplikasi Android Native.

Fitur Phase 2 merupakan rencana, bukan klaim bahwa fitur tersebut sudah tersedia.

### PWA dan Android Native

PWA tetap menjadi platform yang dipertahankan. Android Native dapat dikembangkan sebagai platform terpisah menggunakan **Kotlin dan Jetpack Compose** apabila kebutuhan teknis dan operasionalnya sudah jelas.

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
