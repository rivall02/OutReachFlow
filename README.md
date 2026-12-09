# OutreachFlow — versi web berbasis browser

OutreachFlow adalah website berbahasa Indonesia untuk menyiapkan outreach email individual. Setelah pengguna memberi izin Google dan menekan **Mulai automasi**, Web Worker pada browser pengguna mengirim satu pesan per instansi, memverifikasi isi MIME serta label Gmail Sent, menyimpan EML asli dan PNG hasil render PDF, mengunggah PNG ke Drive, lalu menulis serta membaca ulang baris Sheets.

Branch `deploy` berisi website statis ini. Branch default [`main`](https://github.com/rivall02/OutReachFlow/tree/main) mempertahankan versi Next.js + SQLite + worker lokal yang dijalankan melalui terminal. Baca `INSTALLER.txt` pada `main` sebelum memasang edisi lokal.

## Menjalankan website secara lokal

1. Instal Node.js 24+ dan jalankan `npm ci`.
2. Salin `.env.example` menjadi `.env.local`; isi `VITE_GOOGLE_CLIENT_ID` dengan **Client ID** OAuth tipe **Web application**. Jangan menaruh Client Secret pada website.
3. Pada Google Cloud Console, tambahkan `http://127.0.0.1:5173` ke **Authorized JavaScript origins** untuk OAuth client tersebut. Aktifkan Gmail API, Drive API, dan Sheets API serta atur consent screen.
4. Jalankan `npm run dev`, lalu buka `http://127.0.0.1:5173`.

Google OAuth token model meminta izin dari pengguna di browser. Token akses hanya berada dalam memori tab; saat habis pengguna menekan **Hubungkan ulang Google**. Nama pengguna dipastikan melalui Gmail profile. Ruang kerja per akun disimpan di IndexedDB pada browser; browser lain atau perangkat lain memiliki data terpisah.

## Alur penggunaan

1. Login Google, lalu isi folder Drive, URL Sheets, tab, kolom, dan baris awal pada Pengaturan.
2. Buat batch, pilih satu platform media sosial untuk semua instansi, isi subjek/pesan, dan tambahkan flyer atau lampiran.
3. Tinjau alamat email. Pencarian sumber publik dibuka di tab baru; **alamat harus diisi dan disetujui secara manual** pada versi web ini. Pencarian otomatis dari situs luar belum tersedia tanpa layanan pencarian terpisah.
4. Tekan **Mulai automasi** dan biarkan tab serta perangkat aktif. Worker memproses satu penerima sampai selesai sebelum berpindah ke penerima berikutnya.
5. Lihat EML, PNG, tautan Drive, dan log pada website. PDF hanya menjadi perantara dalam memori sebelum dirender menjadi PNG; PNG bukan screenshot antarmuka Gmail.

Jika tab ditutup, perangkat tidur, atau token habis, automasi berhenti. Saat masuk kembali, pekerjaan dilanjutkan dari checkpoint yang aman. Status `send_status_unknown` **tidak pernah dikirim ulang otomatis**; lakukan pemeriksaan Gmail Sent melalui tombol rekonsiliasi. Data browser dapat hilang bila data situs dibersihkan; simpan hasil penting di Drive/Sheets dan cadangkan data Anda.

Mode simulasi tidak membuat email, EML, PNG, file Drive, atau baris Sheets nyata. Batch menyimpan snapshot tujuan Drive/Sheets ketika draft dibuat. Pengiriman nyata belum diuji end-to-end pada arsitektur browser ini; lakukan uji dengan akun dan penerima milik sendiri sebelum penggunaan publik.

## Menayangkan website tanpa VPS

Lihat [panduan deploy Firebase Hosting Spark](docs/DEPLOY.md). Hosting statis dapat digunakan tanpa server aplikasi yang terus hidup, tetapi izin OAuth Gmail/Drive untuk pengguna publik mungkin memerlukan verifikasi Google. Ketersediaan kuota gratis dan kebijakan Google harus diperiksa sebelum peluncuran.

## Pemeriksaan kode

Jalankan `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test`. Hasil pengujian yang benar dan batasan yang belum tuntas dicatat di [status proyek](docs/PROJECT_STATUS.md).

[Kebijakan Privasi](/privacy) · [Ketentuan Layanan](/terms)
