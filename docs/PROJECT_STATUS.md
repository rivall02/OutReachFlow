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

## Belum teruji dengan Google nyata

- OAuth login dan refresh token.
- Kecocokan akun Gmail browser dan screenshot Gmail asli.
- Pengiriman Gmail dengan lampiran, upload Drive, dan tulis Sheets.

## Masalah dan batasan yang diketahui

- Google OAuth client, APP_ENCRYPTION_KEY, dan sesi browser Gmail belum tersedia di lingkungan ini.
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

- `npm run typecheck`: lulus.
- `npm run lint`: lulus tanpa temuan.
- `npm run build`: lulus.
- `npm test`: 3 tes lulus. Tiga instansi dry-run diproses berurutan tanpa artefak nyata; checkpoint message ID yang sudah ada tidak memicu pengiriman ulang; MIME berisi satu penerima, wording, dan lampiran.
- `npm audit`: 0 kerentanan setelah pembaruan dependency.
- UI desktop dan ponsel diperiksa melalui screenshot lokal. Pengujian itu memakai sesi lokal sementara yang sudah dihapus.
- Belum ada pengujian OAuth atau workflow Google nyata.

## Tugas berikutnya

Uji OAuth dan Gmail browser dengan akun uji, perbaiki selector screenshot berdasarkan tampilan Gmail aktual, lalu jalankan acceptance test tiga penerima uji hingga Sheets readback selesai.
