# GESIT Lite

Aplikasi PWA sederhana untuk pencatatan pengiriman paket kurir. Dibangun dengan React, TypeScript, Vite, Tailwind CSS, dan Dexie (IndexedDB).

## Fitur v1

- Tambah paket: nama penerima, nomor HP, alamat, dan catatan.
- Daftar paket dengan pencarian dan filter status.
- Status pengiriman: Belum diantar, Berhasil, dan Gagal.
- Statistik paket.
- Database lokal menggunakan IndexedDB.
- Backup dan restore JSON dengan format stabil `gesit-local-backup` versi 1.
- PWA installable dan dukungan offline setelah aplikasi pertama kali dimuat.
- Riwayat perubahan status.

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

## Deploy

Workflow GitHub Actions `.github/workflows/deploy-pages.yml` men-deploy branch `main` ke GitHub Pages. Aktifkan **Settings → Pages → Build and deployment → Source: GitHub Actions** jika belum aktif.

URL setelah deployment:
`https://caknoer.github.io/GESIT-LITE/`

## Database dan migrasi ke APK

Database aktif disimpan di IndexedDB dengan nama `GESIT_LITE_DB`. Backup menggunakan JSON dengan struktur:

- `app`: GESIT
- `format`: gesit-local-backup
- `version`: 1
- `data.packages`
- `data.deliveryHistory`
- `data.settings`

Versi APK Kotlin mendatang harus menyediakan importer untuk format tersebut. Impor saat ini menggabungkan berdasarkan ID: data dengan ID sama diperbarui, sedangkan data lain tetap dipertahankan.

## Catatan penting

- Data tersimpan pada browser/perangkat yang digunakan, bukan di cloud.
- Instal aplikasi dan buka setidaknya sekali saat online agar aset tersimpan untuk penggunaan offline.
- Backup rutin sebelum membersihkan data browser, mengganti perangkat, atau menghapus aplikasi.
- Jangan mengandalkan satu salinan database lokal sebagai satu-satunya arsip data operasional.
