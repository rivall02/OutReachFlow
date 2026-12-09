# Deploy OutreachFlow pada satu VPS

> **Arsip, jangan ikuti perintah deploy di halaman ini.** Rancangan VPS di bawah dibuat sebelum branch dipisahkan dan tidak berlaku untuk branch `deploy` saat ini. Branch `main` digunakan di komputer sendiri; panduan website publik ada di [README branch `deploy`](https://github.com/rivall02/OutReachFlow/tree/deploy) dan `docs/DEPLOY.md` pada branch tersebut.

Panduan ini menyiapkan **satu server** untuk satu atau beberapa akun Google yang tercantum di `ALLOWED_GOOGLE_EMAILS`. Web dan satu worker memakai SQLite serta direktori berkas yang sama. Jangan jalankan worker kedua atau memindahkan SQLite WAL ke network filesystem. Ini belum menjadi arsitektur SaaS multi-server.

## Yang diperlukan

- VPS Linux dengan Docker Engine dan Docker Compose plugin, domain milik Anda, DNS A/AAAA menuju VPS, serta port 80 dan 443 terbuka.
- Google Cloud OAuth **Web application** untuk produksi, dengan redirect URI `https://DOMAIN/api/auth/callback`; aktifkan Gmail API, Drive API, dan Sheets API.
- Google OAuth consent screen sesuai pengguna yang akan login. Scope Gmail read dan Drive penuh yang dipakai proyek mungkin memerlukan verifikasi Google untuk pengguna publik. Status External Testing dapat membuat refresh token berumur tujuh hari.
- Ruang disk untuk SQLite, flyer, EML, PNG, image container, dan backup. Worker menjalankan Chromium headless di dalam container.

## 1. Siapkan kode dan konfigurasi

```bash
git clone --branch deploy https://github.com/rivall02/OutReachFlow.git
cd OutReachFlow
cp deploy.env.example deploy.env
```

Isi `deploy.env` di server:

```dotenv
APP_DOMAIN=outreach.domain-anda.com
APP_URL=https://outreach.domain-anda.com
ALLOWED_GOOGLE_EMAILS=admin@domain-anda.com
GOOGLE_CLIENT_ID=client-id-produksi
GOOGLE_CLIENT_SECRET=client-secret-produksi
APP_ENCRYPTION_KEY=kunci-acak-minimal-32-karakter
SEARCH_API_KEY=
SEND_INTERVAL_SECONDS=60
```

Jangan salin contoh rahasia di atas secara harfiah. Gunakan kunci enkripsi acak. Jika Anda membawa database lokal dengan token Google terenkripsi, **gunakan `APP_ENCRYPTION_KEY` lama yang sama**. Jika memakai OAuth client Google yang berbeda, keluar dari sesi yang terbawa lalu login ulang di server agar refresh token sesuai client produksi. `deploy.env` diabaikan Git; batasi izinnya:

```bash
chmod 600 deploy.env
mkdir -p runtime/data runtime/uploads runtime/evidence
sudo chown -R 1000:1000 runtime
docker compose --env-file deploy.env build
```

Compose memakai image yang sama untuk web dan worker. Caddy meminta sertifikat HTTPS dan meneruskan trafik ke web. Saat pertama kali dijalankan, DNS harus sudah mengarah ke server.

## 2. Pindahkan data lokal yang sudah ada (opsional)

Lakukan tahap ini **sebelum** `docker compose up`. Di komputer lama, tunggu batch selesai, hentikan web dan worker, lalu jalankan:

```powershell
node scripts/export-local-data.mjs
```

Perintah membuat folder bertanggal di `deploy-export/` berisi snapshot SQLite yang dibuat melalui backup API, `uploads/`, dan `evidence/`. Folder ini berisi token Google terenkripsi dan konten email; kirim melalui jalur privat, jangan unggah ke Git atau ruang publik.

Salin isi folder ekspor ke VPS sehingga tersusun seperti ini:

```text
runtime/data/outreachflow.db
runtime/uploads/<user-id>/<batch-id>/...
runtime/evidence/<user-id>/<batch-id>/...
```

Jangan salin file `.db-wal` atau `.db-shm` dari komputer lama; gunakan snapshot `outreachflow.db` dari ekspor. Setelah semua berkas tersalin:

```bash
sudo chown -R 1000:1000 runtime
docker compose --env-file deploy.env run --rm --no-deps -e ALLOW_DATA_REBASE=yes web node scripts/rebase-storage-paths.mjs
```

Skrip migrasi memeriksa keberadaan setiap flyer, EML, dan PNG lebih dulu, lalu mengubah path Windows yang tersimpan di SQLite menjadi path `/app/...` dalam satu transaksi. Anda dapat menjalankannya ulang jika diperlukan.

## 3. Nyalakan layanan

```bash
docker compose --env-file deploy.env up -d
docker compose --env-file deploy.env ps
docker compose --env-file deploy.env logs --tail=100 web worker caddy
```

Buka `APP_URL` dengan HTTPS, login memakai email yang diizinkan, dan periksa halaman **Pengaturan**: akun, folder Drive, tab Sheets, dan worker. Uji **dry-run** terlebih dahulu, lalu satu pesan nyata ke alamat Anda sendiri. Periksa Gmail Sent, EML, PNG, Drive, dan readback Sheets sebelum menjalankan batch lain.

## Backup dan pemulihan

Untuk backup konsisten yang sederhana pada satu VPS, hentikan kedua proses yang mengubah database dan berkas, arsipkan `runtime/`, lalu nyalakan lagi:

```bash
docker compose --env-file deploy.env stop worker web
tar -czf "outreachflow-backup-$(date +%Y%m%d-%H%M%S).tar.gz" runtime
docker compose --env-file deploy.env start web worker
```

Pindahkan arsip terenkripsi ke lokasi backup terpisah, batasi aksesnya, dan uji pemulihan secara berkala. Backup ini berisi token OAuth terenkripsi, email asli, dan lampiran; simpan juga `APP_ENCRYPTION_KEY` secara terpisah di tempat aman. Untuk pemulihan, hentikan layanan, pulihkan `runtime/` dari arsip, sesuaikan kepemilikan ke UID 1000, lalu nyalakan kembali. Jangan menggabungkan dua snapshot database yang berbeda.

## Pembaruan kode

Tunggu batch selesai atau **jeda** batch sebelum mengganti image, terutama bila ada status pengiriman yang belum pasti:

```bash
git pull origin deploy
docker compose --env-file deploy.env build
docker compose --env-file deploy.env up -d
docker compose --env-file deploy.env ps
```

Worker menangani `SIGTERM` dan menyelesaikan tahap yang sedang diproses sebelum keluar. Compose memberi waktu hingga tiga menit. Jika proses terputus saat Gmail menerima request tetapi sebelum message ID tersimpan, status akan meminta rekonsiliasi Gmail Sent; sistem tidak mengirim ulang otomatis.

## Batasan versi ini

- Hanya satu VPS dan satu worker; SQLite WAL serta direktori berkas harus berada pada disk persisten di host yang sama.
- PNG adalah render aplikasi dari MIME Gmail Sent, bukan tangkapan layar antarmuka Gmail. PDF perantara hanya ada dalam memori.
- Google OAuth untuk pengguna publik memerlukan pekerjaan verifikasi dan kebijakan data. Deploy ini ditujukan untuk akun yang ada dalam daftar izin.
- Docker belum tersedia pada mesin pengembangan saat branch ini disiapkan, jadi build image dan uji HTTPS pertama harus dilakukan di VPS.
