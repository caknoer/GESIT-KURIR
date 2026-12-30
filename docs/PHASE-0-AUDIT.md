# GESIT PWA — Phase 0 Audit

Tanggal audit: 30 Desember 2026  
Repositori: https://github.com/caknoer/GESIT-KURIR  
Status: **Phase 0 — berjalan, belum lulus**

## Tujuan

Menstabilkan fondasi PWA dan melindungi data lokal sebelum pengembangan fitur Phase 1. Dokumen ini mencatat kondisi kode yang benar-benar ditemukan pada repositori, bukan daftar fitur impian.

## Kondisi yang terverifikasi

- React 18, TypeScript, Vite 6, Tailwind CSS 3, Dexie 4.
- Database IndexedDB bernama `GESIT_LITE_DB`, schema Dexie versi 1.
- Object store: `packages`, `deliveryHistory`, `settings`.
- Data paket menyimpan foto sebagai `photoDataUrl` dan koordinat latitude/longitude.
- Backup JSON berisi packages, deliveryHistory, settings; format `gesit-local-backup`, versi 1.
- PWA memakai vite-plugin-pwa dan GitHub Pages.
- OCR Tesseract.js dimuat dari CDN, sehingga tidak sepenuhnya offline pada pemakaian awal.
- Barcode memakai BarcodeDetector browser, dukungannya bergantung pada browser/perangkat.
- Build dan TypeScript check pada GitHub Actions berhasil pada commit `9aef2df7515f6d5ececb3d9a388029fc4d025286`.

## Temuan audit — perlu ditangani

### P0 — integritas backup dan restore

1. `importDatabase` memakai `bulkPut`; perilakunya merge/upsert, bukan replace database.
2. Validasi hanya memeriksa sebagian field paket. Riwayat dan settings belum divalidasi secara mendalam.
3. Relasi `deliveryHistory.packageId` belum diperiksa terhadap paket yang tersedia.
4. Tidak ada preview jumlah record dan pilihan mode Merge/Replace.
5. Tidak ada metadata backup seperti `backupId`, `schemaVersion`, checksum, atau identitas perangkat.
6. Penggantian foto dan ukuran backup besar perlu diuji pada perangkat Android nyata.

### P0 — keamanan dan pemisahan data

1. Belum ada identitas akun atau isolasi data per akun.
2. Belum ada sinkronisasi cloud. Data hanya tersimpan di browser/perangkat.
3. Logout/transfer akun belum relevan karena autentikasi belum dibuat; harus dirancang sebelum fitur akun diwajibkan.
4. Jangan mengganti nama database `GESIT_LITE_DB` atau menghapus store tanpa migrasi eksplisit.

### P1 — stabilitas dan kualitas

1. Belum ditemukan test suite otomatis dalam struktur proyek saat audit.
2. Tidak ada `package-lock.json`; instalasi CI memakai `npm install`, sehingga dependency resolution belum sepenuhnya terkunci.
3. OCR membutuhkan unduhan library dari CDN.
4. BarcodeDetector tidak tersedia di semua browser.
5. Belum ada pengujian terotomasi untuk offline, storage penuh, force-close, restore rusak, dan perangkat Android fisik.

## Urutan perbaikan Phase 0

- [ ] Tambahkan lockfile dan ubah CI ke instalasi reproducible (`npm ci`).
- [ ] Pisahkan validasi backup dari UI dan validasi seluruh entity.
- [ ] Tetapkan mode Merge dan Replace dengan konfirmasi eksplisit.
- [ ] Jalankan restore dalam transaksi atomik; Replace harus menghapus isi store yang ditargetkan hanya setelah validasi dan konfirmasi.
- [ ] Validasi referensi riwayat terhadap paket; tentukan kebijakan riwayat orphan.
- [ ] Tambahkan metadata schema backup dan strategi migrasi format.
- [ ] Tambahkan unit test untuk export/import, data rusak, ID duplikat, dan relasi.
- [ ] Uji PWA offline, update service worker, storage terbatas, dan pemulihan pada Android.
- [ ] Pertahankan database `GESIT_LITE_DB` untuk kompatibilitas data lama.
- [ ] Selaraskan versi produk ke `v1.0` selama Phase 1 belum selesai.

## Gerbang kelulusan Phase 0

Phase 0 baru dinyatakan selesai jika:
- Build dan typecheck lulus.
- Backup lama versi 1 masih bisa dibaca.
- Merge dan Replace berfungsi sesuai definisi.
- Backup invalid tidak mengubah database.
- Restore valid mempertahankan semua record dan relasi.
- Tes otomatis tersedia dan lulus.
- Uji offline dan pemulihan data dasar lulus.

## Batas audit

Audit ini berbasis pemeriksaan kode dan konfigurasi repositori. Pengujian fisik di perangkat Android, simulasi storage penuh, serta pengujian lintas-browser belum dilakukan dan tidak boleh dianggap lulus.
