# GESIT PWA — Phase 0 Audit

Tanggal pembaruan: 30 Desember 2026  
Repositori: https://github.com/caknoer/GESIT-KURIR  
Status: **Phase 0 — menunggu pengujian perangkat Android**

## Tujuan

Menstabilkan fondasi PWA dan melindungi data lokal sebelum pengembangan fitur Phase 1. Catatan ini membedakan implementasi yang sudah diperiksa dari pengujian yang hanya dapat dilakukan pada perangkat nyata.

## Kondisi teknis terverifikasi

- React 18, TypeScript, Vite 6, Tailwind CSS 3, Dexie 4.
- Database IndexedDB bernama `GESIT_LITE_DB`, schema Dexie versi 1.
- Object store: `packages`, `deliveryHistory`, `settings`.
- Backup JSON format `gesit-local-backup`, versi 1.
- PWA menggunakan vite-plugin-pwa dan GitHub Pages.
- OCR Tesseract.js dimuat dari CDN; pemuatan awal memerlukan internet.
- BarcodeDetector bergantung pada dukungan browser/perangkat.
- Data disimpan lokal. Belum ada login atau sinkronisasi cloud.

## Pekerjaan Phase 0

### Implementasi dan pemeriksaan kode

- [x] Menambahkan `package-lock.json`.
- [x] Mengubah CI ke `npm ci`.
- [x] Menambahkan automated test menggunakan Vitest dan fake-indexeddb.
- [x] Memisahkan validasi backup dari UI.
- [x] Memvalidasi struktur paket, riwayat, pengaturan, ID duplikat, koordinat, dan relasi riwayat ke paket.
- [x] Menambahkan preview jumlah record.
- [x] Menyediakan mode Merge dan Replace.
- [x] Menjalankan restore dalam transaksi IndexedDB.
- [x] Mempertahankan format backup v1 lama tanpa mewajibkan metadata tambahan.
- [x] Memvalidasi metadata schema/backup ID jika metadata opsional tersebut tersedia.
- [x] Mempertahankan nama database `GESIT_LITE_DB`.
- [x] Mempertahankan versi produk GESIT v1.0 selama Phase 1 belum dimulai.

### Automated test dan CI

Test mencakup:
- Export ketiga object store.
- Preview tanpa mengubah database.
- Merge mempertahankan data lokal yang tidak bertabrakan.
- Replace mengganti isi ketiga store.
- Penolakan riwayat orphan sebelum perubahan database.
- Penolakan ID paket duplikat dan koordinat tidak valid.
- Penolakan format backup yang tidak didukung.
- Penerimaan backup v1 lama tanpa metadata opsional.
- Penolakan schema metadata yang tidak didukung.

CI menjalankan instalasi dependency, automated test, typecheck, dan production build. Deployment GitHub Pages juga memiliki workflow terpisah.

## Pengujian yang masih wajib dilakukan di Android

- [ ] Membuka PWA hasil deployment dan memeriksa tampilan dasar.
- [ ] Membuat paket, mengubah status, dan memastikan data bertahan setelah aplikasi ditutup.
- [ ] Mengekspor backup dan memastikan file JSON dapat dibuka.
- [ ] Menguji Merge tanpa menghilangkan data lokal yang tidak ada di backup.
- [ ] Menguji Replace setelah backup lokal aman disimpan.
- [ ] Menguji file JSON rusak dan memastikan database tidak berubah.
- [ ] Mematikan internet dan membuka kembali PWA.
- [ ] Force-close aplikasi lalu membuka kembali dan memeriksa data.
- [ ] Memastikan foto dan koordinat ikut terbawa dalam backup/restore.
- [ ] Memeriksa ikon aplikasi setelah pembaruan PWA.

## Gerbang kelulusan Phase 0

Phase 0 belum dinyatakan selesai sampai pengujian Android di atas dilakukan. Tes simulasi IndexedDB dan keberhasilan GitHub Actions bukan pengganti pengujian perangkat fisik.

## Batasan yang diketahui

- Data lokal dapat hilang jika data situs/browser dihapus atau perangkat rusak.
- OCR memerlukan koneksi internet saat library belum tersedia di cache.
- Dukungan BarcodeDetector tidak merata.
- Pengujian storage penuh, pembaruan service worker lintas versi, dan lintas-browser belum dilakukan.

Setelah seluruh gerbang Phase 0 lulus, Phase 1 berfokus pada Smart Package Management. Versi produk tetap **v1.0** sampai memasuki Phase 2.
