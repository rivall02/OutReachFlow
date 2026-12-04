# Status proyek

## Milestone saat ini

Fondasi lokal dan alur batch pertama diimplementasikan. Bukti baru berupa PNG dari PDF hasil menu Cetak Gmail yang diunggah pengguna setelah verifikasi Sent. Tahap bukti memerlukan tindakan manual per instansi. Belum siap produksi.

## Selesai di kode

- Next.js, UI responsif berbahasa Indonesia, login OAuth Google, sesi dan token terenkripsi.
- SQLite untuk pengguna, batch, instansi, kandidat email, lampiran, log, dan checkpoint.
- Input manual, tempel tabel, impor CSV/XLSX, editor email, lampiran, draft, tinjau penerima, dan persetujuan.
- Form media sosial memiliki pilihan platform dan username; URL profil dibentuk otomatis dan ditampilkan sebelum draft disimpan. Impor URL lengkap tetap didukung, sedangkan username impor memerlukan pilihan platform.
- Pilihan platform pada salah satu baris diterapkan ke seluruh daftar dan menjadi pilihan awal bagi baris baru serta username yang diimpor. URL lengkap yang diimpor tetap memakai mode URL langsung sampai pilihan bersama diganti.
- Verifikasi akses folder Drive dan tab Sheets; snapshot tujuan pada batch.
- Pengaturan baris awal Sheets (default 1) disimpan ke snapshot batch. Pencarian nama dan penulisan bukti dibatasi mulai baris itu; baris di atasnya tidak diubah. Data baru ditulis ke baris eksplisit setelah data terakhir, dengan pemeriksaan sebelum tulis dan verifikasi baca ulang.
- Discovery dari URL publik dan Brave Search API opsional, ekstraksi alamat, serta pemeriksaan MX.
- Worker tunggal: Gmail API send → verifikasi MIME dan label Sent → menunggu PDF Cetak Gmail per instansi → validasi PDF → PNG bukti → Drive → Sheets → verifikasi ulang.
- Baris baru pada teks editor dikonversi menjadi tag `<br>` dalam HTML email saat draft dibuat dan sekali lagi sebelum mengirim draft lama. Teks, format tebal/tautan, dan lampiran tetap dipertahankan.
- Pengunci worker, pemeriksaan identitas Gmail API sebelum send, rekonsiliasi status kirim tidak pasti, dan peringatan kontak yang pernah dihubungi.
- Upload Drive memakai ID yang dicatat sebelum request agar timeout dapat direkonsiliasi tanpa membuat file ganda.
- Worker memuat `.env.local` secara eksplisit melalui `@next/env`.
- Pause, resume, stop, retry tahap gagal, deteksi worker, serta mode simulasi yang diberi label.

## Integrasi Google yang sudah diuji

- Proyek Google Cloud `development` memiliki OAuth Web client dengan callback lokal `http://localhost:3000/api/auth/callback` dan satu akun uji.
- Gmail API, Google Drive API, dan Google Sheets API terdaftar sebagai layanan aktif.
- Login OAuth berhasil: satu pengguna dan satu sesi tersimpan di SQLite. Tujuh scope yang diminta aplikasi tercakup dalam token yang diberikan.
- Panggilan baca ke profil Gmail dan profil Drive berhasil. Database lokal kini mencatat satu batch live dengan satu instansi selesai, tetapi pesan itu dikirim sebelum perbaikan format baris baru; artefak Gmail/Drive/Sheets belum diaudit ulang secara manual.

## Belum teruji dengan Google nyata

- Refresh token setelah access token kedaluwarsa.
- Pengiriman baru setelah perbaikan format HTML, beserta inspeksi nyata Gmail, Drive, Sheets, dan readback.
- Kualitas PNG dari pesan terkirim nyata dengan HTML dan lampiran yang bervariasi.

## Masalah dan batasan yang diketahui

- OAuth client dan kunci enkripsi sudah tersimpan di `.env.local` yang diabaikan Git.
- PNG baru merender seluruh halaman PDF Cetak Gmail yang diunggah; PDF sumber disimpan lokal dan dapat diunduh kembali. Gmail API hanya menyediakan MIME pesan, sehingga PDF harus dicetak dari Gmail oleh pengguna. Pemeriksaan subjek/pengirim/penerima mengurangi salah unggah, tetapi tidak membuktikan autentisitas PDF secara kriptografis.
- Bukti PNG untuk email yang sudah terkirim sebelum perbaikan baris baru tetap mengikuti HTML pesan yang benar-benar tersimpan di Gmail; isi email yang sudah terkirim tidak dapat diubah.
- Satu bukti PNG dibatasi maksimal 12 halaman PDF dan tinggi 24.000 piksel; pesan yang lebih panjang akan berhenti pada checkpoint bukti tanpa mengirim ulang email.
- Status kirim tidak pasti memerlukan pemeriksaan manual. Tidak ada tombol rekonsiliasi otomatis.
- Pencarian hanya memproses sumber publik dan hasil search provider. Klasifikasi AI belum diimplementasikan.
- URL profil media sosial yang terbentuk belum menjamin alamat email ditemukan; beberapa platform membatasi pembacaan halaman otomatis. Akun dengan username tanpa platform tidak disimpan sebagai URL yang ditebak.
- Import langsung dari Google Sheets, pemantauan bounce, dan pengaturan berbagi Drive belum ada.
- Penyimpanan SQLite lokal cocok untuk satu worker pada satu komputer; belum untuk deployment web terpisah.

## Kredensial yang diperlukan

Google OAuth client ID/secret, kunci enkripsi lokal, akun Google uji yang mengizinkan scope, folder Drive uji, spreadsheet uji. Brave Search API key opsional.

## Keputusan teknis

SQLite dipilih agar MVP berjalan lokal tanpa kredensial database. Worker long-running terpisah dari Next.js. Pengiriman berurutan dan status tidak pasti gagal secara konservatif untuk mencegah duplikat. Pengguna memilih PNG dari PDF hasil menu Cetak Gmail setelah mengetahui render PDF buatan aplikasi bukan file Gmail asli. Karena login Gmail pada browser worker ditolak, pengguna mengunggah PDF per pesan.

## Hasil pengujian

- Pada 4 Desember 2026 setelah perubahan sumber bukti ke PDF Cetak Gmail yang diunggah, `npm run typecheck`, `npm run lint` (0 temuan), `npm run build`, dan `npm test`: lulus. Total 6 berkas, 17 tes lulus. Tes baru memastikan PDF cocok dengan subjek/pengirim/penerima, semua halaman dirender menjadi PNG, dan worker menunggu PDF tanpa mengirim ulang. Migrasi `source_pdf_path` terverifikasi pada SQLite lokal, worker aktif kembali, dan rute unggah/unduh menjawab 401 tanpa sesi. Cetak PDF nyata dari Gmail dan unggah terautentikasi belum diuji. Pemeriksaan visual Chrome dihentikan oleh alat Computer Use karena URL jendela tidak dapat diverifikasi; audit statis Impeccable hanya melaporkan font Arial lama.
- Pada 4 Desember 2026 setelah perbaikan baris baru email, `npm run typecheck`, `npm run lint` (0 temuan), `npm run build`, dan `npm test`: lulus. Total 6 berkas, 16 tes lulus. Tes MIME baru memastikan draft lama dengan newline mentah dikirim sebagai HTML dengan `<br>` serta teks asli dan lampiran tetap ada. Pemeriksaan metadata batch lokal menunjukkan 26 newline pada teks dan HTML tetapi nol tag pemisah baris pada satu batch live yang telah selesai; ini menjelaskan tampilan satu baris. Worker dimulai ulang dengan kode baru. Pengiriman nyata setelah perbaikan belum diuji.
- Pada 4 Desember 2026 setelah penambahan baris awal Sheets, `npm run typecheck`, `npm run lint` (0 temuan), `npm run build`, dan `npm test`: lulus. Total 5 berkas, 13 tes lulus. Empat tes baru memeriksa baris awal 6, header di atasnya, nama yang sudah ada, dan nama duplikat di area data. Migrasi kolom `start_row` pada SQLite lokal terverifikasi dengan default 1. Worker lokal dimulai ulang dengan kode baru. Penulisan ke Google Sheets nyata belum diuji.
- Pada 4 Desember 2026 setelah sinkronisasi pilihan platform semua baris, `npm run typecheck`, `npm run lint` (0 temuan), `npm run build`, dan `npm test`: lulus. Total 4 berkas, 9 tes lulus; tes baru memastikan pilihan Instagram diterapkan ke seluruh baris tanpa mengubah username. Audit `impeccable detect --changed` tidak menemukan antipola pada perubahan UI.
- Pada 4 Desember 2026 setelah penambahan pilihan platform media sosial, `npm run typecheck`, `npm run lint` (0 temuan), `npm run build`, dan `npm test`: lulus. Total 4 berkas, 8 tes lulus; tes baru mencakup URL Instagram dari username, platform lain, impor URL/username, dan validasi platform.
- Pada 4 Desember 2026 setelah perubahan bukti PNG, `npm run typecheck`, `npm run lint` (0 temuan), dan `npm run build`: lulus.
- Pada 4 Desember 2026, `npm test`: 3 berkas, 4 tes lulus. Tiga instansi dry-run diproses berurutan tanpa artefak nyata; checkpoint message ID yang sudah ada tidak memicu pengiriman ulang; MIME berisi satu penerima, wording, dan lampiran. Tes baru memastikan PDF dirender menjadi PNG beberapa halaman tanpa memuat gambar eksternal dari HTML email.
- Contoh PNG satu halaman diperiksa secara visual: subjek, alamat pengirim/penerima, waktu, isi, lampiran, dan ID pesan terbaca. Contoh ini memakai data dummy, bukan bukti pengiriman nyata.
- `npm install` melaporkan 0 kerentanan setelah penambahan `pdfjs-dist` dan `@napi-rs/canvas`.
- UI desktop dan ponsel diperiksa melalui screenshot lokal. Pengujian itu memakai sesi lokal sementara yang sudah dihapus.
- OAuth dan panggilan baca Gmail/Drive sudah diuji. Workflow kirim hingga Sheets belum diuji.

## Tugas berikutnya

Jalankan acceptance test dengan penerima uji yang disetujui hingga unggahan Drive dan Sheets readback selesai. Periksa hasil PNG dari email nyata yang berisi lampiran dan isi panjang sebelum penggunaan produksi.
