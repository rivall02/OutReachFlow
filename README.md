# OutreachFlow

OutreachFlow membantu menyiapkan outreach email individual: mengelola daftar instansi, meninjau alamat penerima, mengirim lewat Gmail, memverifikasi pesan di Gmail Sent, membuat bukti PNG dari pesan terverifikasi, mengunggahnya ke Google Drive, lalu mencatat hasil di Google Sheets. Antarmuka menggunakan bahasa Indonesia.

**Sebelum memulai, baca [INSTALLER.txt](INSTALLER.txt).** Berkas itu mencantumkan semua perangkat lunak, akun, dan akses yang harus disiapkan. Branch `main` adalah versi Next.js, SQLite, dan worker yang berjalan di komputer Anda. [Branch `deploy`](https://github.com/rivall02/OutReachFlow/tree/deploy) adalah edisi web statis dengan worker di browser pengunjung.

## 1. Siapkan prasyarat

Pasang Git, Node.js 22 atau 24 beserta npm, dan Google Chrome. Node.js 24 LTS dapat dipakai. Pada Windows, siapkan juga Visual Studio Build Tools dengan workload **Desktop development with C++**: instalasi yang diuji di Windows ini memerlukannya untuk membangun `better-sqlite3`. Siapkan akun Google, proyek Google Cloud, folder Drive tujuan, dan spreadsheet tujuan. Brave Search API bersifat opsional. Rincian serta tautan unduh ada di [INSTALLER.txt](INSTALLER.txt).

Komputer harus tetap hidup dan **dua proses** aktif selama automasi: server web serta worker. SQLite, unggahan, EML, dan PNG disimpan di komputer ini. Direktori data dan `.env.local` diabaikan Git.

## 2. Unduh kode dan pasang dependensi

```bash
git clone https://github.com/rivall02/OutReachFlow.git
cd OutReachFlow
npm ci
```

Jika `npm ci` gagal pada `better-sqlite3` di Windows, pasang C++ Build Tools sesuai `INSTALLER.txt`, buka terminal baru, lalu ulangi. Jangan gunakan `npm ci --ignore-scripts` untuk menjalankan aplikasi karena modul SQLite memerlukan binary native.

## 3. Siapkan Google OAuth

1. Buat atau pilih proyek pada [Google Cloud Console](https://console.cloud.google.com/), lalu aktifkan **Gmail API**, **Google Drive API**, dan **Google Sheets API**.
2. Konfigurasikan **Google Auth Platform**: nama aplikasi, email dukungan, audiens, dan cakupan. Bila masih berstatus *Testing*, tambahkan akun yang akan login sebagai test user. Izin Gmail/Drive dapat memerlukan verifikasi Google sebelum tersedia untuk pengguna umum.
3. Buat OAuth Client ID bertipe **Web application**. Tambahkan `http://localhost:3000` pada **Authorized JavaScript origins** dan `http://localhost:3000/api/auth/callback` pada **Authorized redirect URIs**. Simpan Client ID dan Client Secret.

Aplikasi meminta izin `openid`, `email`, `profile`, `gmail.send`, `gmail.readonly`, `drive`, dan `spreadsheets`. Izin Drive dan Sheets saat ini luas karena aplikasi mengakses folder dan spreadsheet yang pengguna pilih. Tinjau izin tersebut di layar Google.

## 4. Isi konfigurasi lokal

Pada PowerShell jalankan `Copy-Item .env.example .env.local`; pada macOS/Linux jalankan `cp .env.example .env.local`. Lalu isi `.env.local`:

```dotenv
APP_URL=http://localhost:3000
GOOGLE_CLIENT_ID=client-id-dari-google
GOOGLE_CLIENT_SECRET=client-secret-dari-google
APP_ENCRYPTION_KEY=kunci-acak-minimal-32-karakter
SEARCH_API_KEY=
SEND_INTERVAL_SECONDS=60
```

Buat kunci acak dengan `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`, lalu tempel hasilnya hanya ke `.env.local`. Jangan gunakan teks contoh atau bagikan rahasia di issue/PR. `SEARCH_API_KEY` adalah kunci Brave Search API opsional. Interval kirim minimal 30 detik. Server dan worker harus membaca konfigurasi yang sama.

## 5. Jalankan aplikasi

Pada terminal pertama jalankan `npm run dev`. Pada terminal kedua, dari folder repo yang sama, jalankan `npm run worker`. Buka `http://localhost:3000` dan klik **Masuk dengan Google**. Biarkan kedua terminal serta komputer aktif. Setelah kode worker berubah, mulai ulang `npm run worker`. Untuk server lokal dengan build produksi, gunakan `npm run build` lalu `npm run start` sebagai pengganti `npm run dev`; worker tetap terpisah.

## 6. Gunakan OutreachFlow

1. Di **Pengaturan**, isi URL folder Drive, URL spreadsheet, nama tab, kolom nama instansi, kolom tautan bukti, dan baris awal data. Misalnya kolom `A` dan `B` dengan baris awal `6` menggunakan A6/B6 dan baris berikutnya; baris 1–5 dibiarkan. Akun login harus punya akses tulis.
2. Klik **Outreach baru**, beri nama batch, lalu masukkan instansi. Pilih platform media sosial untuk semua baris; username akan menjadi URL profil. Anda dapat memakai URL langsung atau impor CSV/XLSX dengan urutan kolom nama, username/URL media sosial, situs, email.
3. Isi subjek dan pesan, tambahkan flyer bila perlu, lalu simpan draft. Tujuan Drive/Sheets disalin ke batch; perubahan Pengaturan berikutnya berlaku pada batch baru.
4. Jalankan pencarian kontak dan buka **Tinjau penerima**. Periksa sumber serta alamat, isi alamat yang belum ditemukan, lalu setujui penerima yang benar. Sistem tidak menebak alamat email. Tanpa Brave Search API, pencarian terbatas pada situs atau URL media sosial yang diberikan.
5. Jalankan **simulasi** dahulu. Simulasi tidak membuat email, bukti, file Drive, atau baris Sheets nyata. Setelah benar, mulai automasi nyata. Worker memproses satu penerima sampai semua tahap selesai sebelum berpindah.
6. Periksa **Automasi**, **Bukti**, dan **Riwayat**. Bukti memuat EML asli dari Gmail Sent dan PNG yang dirender dari pesan terverifikasi melalui PDF sementara. PNG **bukan** screenshot Gmail atau hasil menu Cetak Gmail.

Uji pengiriman nyata ke alamat milik sendiri dahulu. Cocokkan Gmail Sent, PNG dan EML, file Drive, serta baris Sheets. Pengiriman baru dari awal dengan kode lokal ini masih membutuhkan uji penerimaan menyeluruh; lihat [status proyek](docs/PROJECT_STATUS.md).

## Jika ada masalah

| Gejala | Yang diperiksa |
| --- | --- |
| Login Google gagal | Client ID/Secret, redirect URI persis sama, status consent screen, dan test user. |
| Worker tidak aktif | Terminal `npm run worker`, `.env.local`, dan komputer tetap menyala. |
| Drive/Sheets gagal | Izin akun, URL folder/spreadsheet, nama tab, serta kolom/baris awal. |
| PNG gagal | Google Chrome terpasang; coba ulang tahap yang gagal. |
| Email tidak ditemukan | Tambahkan situs resmi atau `SEARCH_API_KEY`, lalu tinjau manual. |
| Status kirim tidak pasti | Periksa Gmail Sent melalui rekonsiliasi; sistem tidak mengirim ulang otomatis. |

Jika PNG, Drive, atau Sheets gagal setelah email terkirim, gunakan **Coba tahap gagal** untuk melanjutkan checkpoint tanpa mengirim ulang. Jangan hapus data lokal saat ada batch aktif.

## Pemeriksaan dan kontribusi

Jalankan `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` sebelum mengirim PR. Perubahan kontributor masuk lewat pull request dan memerlukan persetujuan code owner. Jangan sertakan data penerima, token, database, EML, atau bukti nyata dalam commit, issue, maupun PR. Kode berlisensi [ISC](LICENSE). Halaman [privasi](app/privacy/page.tsx) dan [ketentuan layanan](app/terms/page.tsx) tersedia dalam aplikasi.
