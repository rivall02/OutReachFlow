# Status proyek

## Milestone saat ini

Fondasi lokal dan alur batch pertama diimplementasikan. Belum siap produksi.

## Selesai di kode

- Next.js, UI responsif berbahasa Indonesia, login OAuth Google, sesi dan token terenkripsi.
- SQLite untuk pengguna, batch, instansi, kandidat email, lampiran, log, dan checkpoint.
- Input manual, tempel tabel, impor CSV/XLSX, editor email, lampiran, draft, tinjau penerima, dan persetujuan.
- Verifikasi akses folder Drive dan tab Sheets; snapshot tujuan pada batch.
- Discovery dari URL publik dan Brave Search API opsional, ekstraksi alamat, serta pemeriksaan MX.
- Worker tunggal: Gmail API send → verifikasi MIME dan label Sent → browser Gmail screenshot → Drive → Sheets → verifikasi ulang.
- Pengunci worker, pemeriksaan akun Gmail browser sebelum send, rekonsiliasi status kirim tidak pasti, dan peringatan kontak yang pernah dihubungi.
- Upload Drive memakai ID yang dicatat sebelum request agar timeout dapat direkonsiliasi tanpa membuat file ganda.
- Worker memuat `.env.local` secara eksplisit melalui `@next/env`.
- Pause, resume, stop, retry tahap gagal, deteksi worker, serta mode simulasi yang diberi label.

## Integrasi Google yang sudah diuji

- Proyek Google Cloud `development` memiliki OAuth Web client dengan callback lokal `http://localhost:3000/api/auth/callback` dan satu akun uji.
- Gmail API, Google Drive API, dan Google Sheets API terdaftar sebagai layanan aktif.
- Login OAuth berhasil: satu pengguna dan satu sesi tersimpan di SQLite. Tujuh scope yang diminta aplikasi tercakup dalam token yang diberikan.
- Panggilan baca ke profil Gmail dan profil Drive berhasil. Belum ada operasi Google Sheets atau pengiriman email nyata.

## Belum teruji dengan Google nyata

- Refresh token setelah access token kedaluwarsa.
- Kecocokan akun pada browser Gmail terpisah dan screenshot Gmail asli. Pemeriksaan ulang 4 Desember 2026 mengarah ke `accounts.google.com/v3/signin/identifier`, sehingga profil browser khusus belum memiliki sesi Gmail.
- Pengiriman Gmail dengan lampiran, upload Drive, tulis Sheets, dan verifikasi readback.

## Masalah dan batasan yang diketahui

- OAuth client dan kunci enkripsi sudah tersimpan di `.env.local` yang diabaikan Git. Sesi browser Gmail terpisah belum tersedia.
- Gmail UI bisa berubah; pengambilan screenshot membutuhkan pengujian dengan akun uji.
- Status kirim tidak pasti memerlukan pemeriksaan manual. Tidak ada tombol rekonsiliasi otomatis.
- Pencarian hanya memproses sumber publik dan hasil search provider. Klasifikasi AI belum diimplementasikan.
- Import langsung dari Google Sheets, pemantauan bounce, dan pengaturan berbagi Drive belum ada.
- Penyimpanan SQLite lokal cocok untuk satu worker pada satu komputer; belum untuk deployment web terpisah.

## Kredensial yang diperlukan

Google OAuth client ID/secret, kunci enkripsi lokal, akun Google uji yang mengizinkan scope, folder Drive uji, spreadsheet uji. Brave Search API key opsional.

## Keputusan teknis

SQLite dipilih agar MVP berjalan lokal tanpa kredensial database. Worker long-running terpisah dari Next.js. Pengiriman berurutan dan status tidak pasti gagal secara konservatif untuk mencegah duplikat.

## Hasil pengujian

- Pada 4 Desember 2026, `npm run typecheck`, `npm run lint`, dan `npm run build`: lulus.
- Pada 4 Desember 2026, `npm test`: 2 berkas, 3 tes lulus. Tiga instansi dry-run diproses berurutan tanpa artefak nyata; checkpoint message ID yang sudah ada tidak memicu pengiriman ulang; MIME berisi satu penerima, wording, dan lampiran.
- `npm audit`: 0 kerentanan setelah pembaruan dependency.
- UI desktop dan ponsel diperiksa melalui screenshot lokal. Pengujian itu memakai sesi lokal sementara yang sudah dihapus.
- OAuth dan panggilan baca Gmail/Drive sudah diuji. Workflow kirim hingga Sheets belum diuji.

## Tugas berikutnya

Masuk ke Gmail pada browser terpisah dengan akun pengirim yang sama, verifikasi screenshot Gmail aktual, lalu jalankan acceptance test dengan penerima uji yang disetujui hingga Sheets readback selesai.
