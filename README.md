# OutreachFlow

OutreachFlow mengelola pencarian kontak, persetujuan penerima, pengiriman Gmail individual, bukti PNG dari pesan terkirim yang diverifikasi, unggahan Drive, dan pencatatan Sheets. Setiap instansi diproses sampai checkpoint terakhir sebelum instansi berikutnya. Antarmuka berbahasa Indonesia.

Branch `local` ini digunakan pada komputer Anda sendiri dengan web Next.js, SQLite, dan worker lokal. Untuk website publik tanpa VPS pengelola, gunakan [branch `deploy`](https://github.com/rivall02/OutReachFlow/tree/deploy) yang menjalankan worker di browser pengunjung.

## Menjalankan lokal

1. Gunakan Node.js 22+ dan Chrome yang terpasang di Windows. Pada Windows, pemasangan `better-sqlite3` dari sumber membutuhkan Visual Studio Build Tools dengan workload **Desktop development with C++** bila binary siap pakai tidak tersedia.
2. Jalankan `npm install`.
3. Salin `.env.example` menjadi `.env.local`, lalu isi `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, dan `APP_ENCRYPTION_KEY` (minimal 32 karakter acak). Jangan masukkan file tersebut ke Git.
4. Jalankan `npm run dev` dan buka `http://localhost:3000`.
5. Jalankan `npm run worker` di terminal lain selama automasi berlangsung.

Server web dan worker memuat `.env.local` yang sama. Simpan file ini hanya di komputer Anda.
Setelah memperbarui kode worker atau template bukti, mulai ulang proses `npm run worker`; proses yang sudah berjalan tetap memakai kode lama.

Data SQLite, upload, EML asli, serta bukti PNG disimpan lokal di direktori yang diabaikan Git.

## Google Cloud

Buat OAuth client bertipe Web application dan tambahkan redirect URI `http://localhost:3000/api/auth/callback`. Aktifkan Gmail API, Drive API, dan Sheets API. Konfigurasikan consent screen dan test users sesuai status aplikasi. Login meminta scope Gmail send/read, Drive, dan Sheets. Scope Drive penuh diperlukan pada versi ini agar folder Drive yang dipilih melalui URL dapat diperiksa dan ditulisi. Untuk penggunaan publik, proses verifikasi OAuth Google mungkin diperlukan.

Di Pengaturan, isi URL folder Drive, URL spreadsheet, nama tab, kolom nama instansi, kolom link bukti, dan baris awal data. Misalnya kolom `A` dan `B` dengan baris awal `6` berarti area data dimulai di A6/B6; baris 1–5 dibiarkan. Jika nama instansi sudah ada mulai baris 6, link diisi pada baris itu. Jika belum ada, data baru ditulis setelah baris berisi data terakhir dalam area tersebut. Aplikasi memeriksa akses folder dan tab sebelum menyimpan. Batch menyimpan snapshot tujuan tersebut; perubahan Pengaturan berlaku pada batch baru.

`SEARCH_API_KEY` opsional untuk Brave Search API. Tanpanya, discovery hanya memeriksa situs atau URL media sosial yang diberikan; hasil yang tidak ditemukan harus ditinjau manual. Pencarian tidak menebak alamat email. `SEND_INTERVAL_SECONDS` minimal 30 detik.

## Alur penggunaan

1. Masuk dengan Google dan lengkapi Pengaturan.
2. Buat batch dan isi instansi. Pada kolom media sosial, pilih platform (misalnya Instagram) di salah satu baris: pilihan itu langsung berlaku untuk semua baris dan baris baru. Isi username (`@akun` atau `akun`) masing-masing instansi; URL profil muncul otomatis. Pilih **URL langsung** untuk menempel tautan lengkap.
3. Untuk tempel spreadsheet atau impor CSV/XLSX, urutan kolom: nama, username atau URL media sosial, situs, email. Username mengikuti pilihan platform terakhir; URL lengkap tetap memakai pilihan **URL langsung** sampai Anda mengubah platform bersama.
4. Isi subjek dan isi email, lalu unggah flyer. Simpan draft.
5. Jalankan pencarian, periksa sumber, lalu setujui alamat email. Jika instansi pernah dikirimi email, izinkan secara eksplisit sebelum menyimpan batch baru.
6. Mulai automasi. Worker mengirim satu pesan, memverifikasinya di Gmail Sent, menyimpan MIME asli sebagai `.eml`, membuat PDF sementara dan merendernya menjadi PNG, mengunggah PNG ke Drive, mengisi dan memverifikasi Sheets, lalu mengambil instansi berikutnya. Tidak ada unggah PDF manual.

Mode simulasi tidak membuat email, bukti, file Drive, atau baris Sheets nyata. Statusnya diberi label `Simulasi selesai`.

## Keandalan dan batasan

Jika respons Gmail tidak pasti atau worker mati saat pengiriman, status menjadi `Status kirim tidak pasti`; sistem **tidak** mengirim ulang otomatis. Periksa folder Sent sebelum tindakan lanjutan. Jika pembuatan PNG, Drive, atau Sheets gagal setelah email terkirim, tombol coba lagi melanjutkan dari checkpoint tanpa mengirim ulang email.

EML merupakan data pesan asli yang dikembalikan Gmail API setelah label Sent serta pengirim, penerima, subjek, isi, dan lampiran diverifikasi. PNG adalah render aplikasi dari pesan tersebut melalui PDF sementara, bukan hasil menu Cetak Gmail atau screenshot antarmuka Gmail. EML sumber dapat diunduh dari halaman Bukti. Jangan menggunakan batch nyata sebelum menguji tiga penerima milik sendiri dengan folder Drive dan spreadsheet uji.

Worker berjalan lokal; komputer harus tetap hidup. Database lokal mencatat batch live yang selesai, tetapi salah satu pesan memiliki masalah format sebelum perbaikan baris baru. Pengiriman baru setelah perbaikan dan artefak Gmail/Drive/Sheets masih perlu diperiksa secara nyata; aplikasi belum dinyatakan siap produksi. Belum ada pemantauan bounce otomatis atau impor langsung Google Sheets.

## Pengujian

Jalankan `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test`. Tes simulasi memakai database temporer dan tidak menyentuh Gmail. Tes bukti memastikan byte EML asli tersimpan, PDF sementara dirender menjadi PNG beberapa halaman, dan konten eksternal tidak dimuat. Pengiriman nyata membutuhkan akun serta data uji yang Anda otorisasi.

## Masalah umum

- Login gagal: periksa client ID/secret, redirect URI, dan test user di Google Cloud.
- Drive tidak dapat ditulisi: pastikan folder milik akun login dan izin API telah diberikan.
- Worker offline: jalankan `npm run worker` pada komputer lokal.
- Pembuatan PNG gagal: pastikan Chrome tersedia, lalu coba tahap gagal. Pesan lebih dari 12 halaman akan berhenti tanpa mengirim ulang email.
- Search tidak menemukan email: tambahkan situs resmi atau konfigurasi `SEARCH_API_KEY`, lalu tinjau hasil secara manual.
