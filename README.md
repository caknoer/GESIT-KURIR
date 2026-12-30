# GESIT PWA

**Gaya Elit, Kerja Sulit**  
**Kerjanya Gesit, Hidup Nggak Makin Sulit.**

GESIT PWA adalah aplikasi pendamping kerja kurir berbasis web yang dapat dipasang (Progressive Web App). Proyek ini menggunakan React, TypeScript, Vite, Tailwind CSS, dan Dexie (IndexedDB).

## Status proyek

Versi proyek saat ini: **1.2.0**

Repositori ini merupakan fondasi PWA GESIT yang sedang dikembangkan. Jangan menganggap seluruh rancangan fitur GESIT sudah tersedia. Fitur yang belum tercantum sebagai tersedia masih masuk tahap pengembangan.

## Fitur yang tersedia pada kode saat ini

- Menambahkan data paket: penerima, nomor HP, resi, alamat, desa, dusun, dan catatan.
- Pencarian paket berdasarkan penerima, nomor HP, resi, alamat, desa, dusun, dan catatan.
- Filter status dan pengelompokan daftar berdasarkan desa atau dusun.
- Status paket: belum diantar, berhasil, dan gagal.
- Riwayat perubahan status pengiriman.
- Scan barcode/QR melalui BarcodeDetector browser yang mendukung.
- OCR label melalui Tesseract.js (mesin OCR dimuat dari CDN, sehingga pemuatan awal memerlukan internet).
- Menyimpan koordinat GPS paket dan membuka navigasi Google Maps.
- Foto rumah dengan kompresi gambar.
- Mode terang dan gelap.
- Backup dan restore data JSON.
- Penyimpanan lokal menggunakan IndexedDB.
- PWA installable dan cache aset untuk penggunaan offline setelah aplikasi dimuat.

## Teknologi

- React 18
- TypeScript
- Vite 6
- Tailwind CSS 3
- Dexie 4 / IndexedDB
- vite-plugin-pwa
- GitHub Actions dan GitHub Pages

## Menjalankan secara lokal

Membutuhkan Node.js 20 atau lebih baru.

```bash
npm install
npm run dev
```

## Build produksi

```bash
npm run build
npm run preview
```

## Deploy ke GitHub Pages

Workflow GitHub Actions `.github/workflows/deploy-pages.yml` membangun dan men-deploy branch `main` ke GitHub Pages.

Pastikan pengaturan repository:
**Settings → Pages → Build and deployment → Source: GitHub Actions**

Alamat deployment:
https://caknoer.github.io/GESIT-KURIR/

Konfigurasi Vite dan PWA sudah menggunakan base path `/GESIT-KURIR/`.

## Penyimpanan dan kompatibilitas data

Data aplikasi disimpan secara lokal di browser/perangkat. Data tidak otomatis tersinkron ke cloud atau perangkat lain.

**Penting:** nama database IndexedDB saat ini tetap `GESIT_LITE_DB` untuk menjaga kompatibilitas dengan data yang mungkin sudah tersimpan dari versi sebelumnya. Jangan mengganti nama database atau menghapus object store tanpa membuat strategi migrasi data terlebih dahulu.

Format backup saat ini:

- `app`: `GESIT`
- `format`: `gesit-local-backup`
- `version`: `1`
- `data.packages`
- `data.deliveryHistory`
- `data.settings`

Backup JSON ini disiapkan sebagai jembatan migrasi ke versi Android Native Kotlin + Jetpack Compose di masa mendatang. Aplikasi native harus memiliki importer yang memvalidasi format dan mempertahankan ID serta relasi data.

## Catatan penggunaan

- Berikan izin kamera untuk scan barcode dan mengambil foto.
- Berikan izin lokasi untuk merekam koordinat rumah penerima.
- OCR membutuhkan koneksi saat library Tesseract.js pertama kali dimuat dari CDN.
- Data lokal dapat hilang jika data situs/browser dihapus atau perangkat rusak. Buat backup secara berkala.
- Backup yang berisi foto dapat berukuran besar. Simpan salinannya di tempat aman.

## Arah pengembangan

Pengembangan berikutnya mencakup audit dan penyelarasan fitur dengan rancangan GESIT, pemisahan modul, peningkatan Smart Address Memory, peta interaktif, pengelolaan kontak, serta persiapan standar data bersama untuk GESIT Android Native.

GESIT PWA dan GESIT Android Native merupakan target platform berbeda. PWA tetap dipertahankan, sementara versi native nantinya dibangun dengan Kotlin dan Jetpack Compose tanpa mengorbankan kompatibilitas backup.
