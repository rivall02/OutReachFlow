# Status proyek

## Persiapan repo sumber terbuka, 9 Desember 2026

- Isi branch `local` menjadi branch default `main`; branch lama `local` dihapus dari GitHub. README diperluas menjadi panduan instalasi dan penggunaan; `INSTALLER.txt` mencantumkan prasyarat; lisensi ISC ditambahkan. Branch `deploy` tetap berisi edisi web statis. Repo kini publik, dan kedua branch mewajibkan PR serta review code owner bagi kontributor non-admin.
- Pemeriksaan nama berkas seluruh riwayat Git tidak menemukan `.env.local`, database SQLite, direktori data/unggahan, atau kunci privat yang pernah ditrack. Pencarian pola umum token/kunci pada riwayat Git juga tidak menemukan kecocokan. Pemeriksaan ini bukan jaminan bahwa seluruh konten riwayat bebas data sensitif.
- Pada Windows pengembangan dengan Node.js 24.22.3, `npm ci` gagal karena `better-sqlite3` perlu Visual Studio Build Tools dengan workload Desktop development with C++. `npm ci --ignore-scripts` berhasil untuk pemeriksaan statis, tetapi hasil itu **bukan** instalasi yang dapat menjalankan SQLite. Panduan instalasi menjelaskan kebutuhan Build Tools.
- Dengan dependensi hasil `npm ci --ignore-scripts`, `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus (9 berkas, 23 tes). Pengujian ini tidak membuktikan bahwa aplikasi dapat dijalankan pada Windows ini sampai modul SQLite native terpasang.
- `npm audit --omit=dev` masih melaporkan 7 temuan pada dependensi produksi (5 sedang, 2 tinggi), terutama rantai `exceljs`. Perlu pembaruan dependensi sebelum mengklaim siap produksi; perubahan tersebut belum termasuk dalam persiapan dokumentasi ini.

## Edisi lokal (sekarang branch main), 8 Desember 2026

- Branch `local` mempertahankan versi Next.js, SQLite, dan worker yang berjalan pada komputer pengguna. Halaman `/privacy` dan `/terms` berbahasa Indonesia menjelaskan pemrosesan data serta tanggung jawab pengguna pada versi lokal; tautan tersedia di layar masuk dan sidebar.
- Verifikasi setelah perubahan: `npm run build`, `npm run typecheck`, `npm run lint`, dan `npm test` lulus; 9 berkas tes, 23 tes.
- Logo `logo-nama` dari pengguna kini tampil pada layar masuk, sidebar, dan halaman legal. Logo tanpa nama menjadi favicon tab browser.
- Setelah pemasangan logo: `npm run build`, `npm run typecheck`, dan `npm run lint` lulus; tes murni `social` dan `sheet-layout` lulus (2 berkas, 9 tes). Seluruh tes SQLite tidak dapat dijalankan ulang pada mesin ini karena `better-sqlite3` memerlukan Visual Studio C++ untuk Node 22/24; `npm ci --ignore-scripts` dipakai hanya untuk pemeriksaan kode dan build. Uji lengkap 9 berkas, 23 tes terakhir lulus pada commit sebelumnya.

## Riwayat rancangan VPS sebelum pemisahan branch, 4 Desember 2026

- Branch `deploy` menyiapkan satu VPS dengan Docker Compose: web Next.js, satu worker, Caddy HTTPS, serta bind mount persisten untuk SQLite, flyer, EML, dan PNG.
- Startup produksi memeriksa domain, HTTPS, OAuth client, kunci enkripsi, dan daftar email Google yang boleh login. Worker juga menghentikan batch jika akun pengirim tidak ada dalam daftar izin.
- Chromium Playwright tersedia di image; worker menangani SIGTERM saat container dihentikan. Health check disediakan untuk web dan worker.
- Skrip ekspor menggunakan backup API SQLite. Skrip migrasi memverifikasi semua berkas lalu menyesuaikan path berkas Windows ke path Linux dalam transaksi. Panduan lengkap ada di `docs/DEPLOY.md`.
- Verifikasi lokal akhir: `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus; 9 berkas, 23 tes. Tes mencakup allowlist produksi, ekspor snapshot, dan migrasi yang batal bila berkas hilang. Audit `impeccable detect --changed --json` menghasilkan `[]`. YAML Compose dapat diparse, health check web/worker lulus pada layanan lokal, dan pemeriksaan konfigurasi startup lulus dengan nilai contoh.
- Docker tidak terpasang pada komputer pengembangan, sehingga image/Compose/HTTPS belum dapat diuji secara nyata. Domain, VPS, dan OAuth client produksi belum dikonfigurasi; layanan belum dideploy. Scope Gmail read dan Drive penuh memerlukan peninjauan Google untuk publik. Versi ini dibatasi ke satu server dan akun dalam allowlist.

## Milestone saat ini

Alur otomatis lokal telah diimplementasikan: Gmail API mengirim satu pesan per instansi, memverifikasi MIME dan label Sent, menyimpan byte MIME asli sebagai EML, merender pesan melalui PDF sementara menjadi PNG, mengunggah PNG ke Drive, lalu menulis dan membaca ulang baris Sheets. Instansi berikutnya diproses setelah seluruh tahap selesai. Tidak ada unggah PDF manual. Satu pesan nyata yang sudah terkirim berhasil diproses otomatis dari Gmail Sent sampai Drive dan Sheets; pengiriman baru dari awal dengan kode ini masih perlu diuji sebelum produksi.

## Fitur tersedia

- UI berbahasa Indonesia, OAuth Google, sesi, token terenkripsi, SQLite, snapshot konfigurasi batch, dan worker tunggal.
- Input instansi, impor CSV/XLSX, pilihan platform media sosial bersama, pencarian kontak dari sumber publik, tinjau email, editor pesan, dan lampiran.
- Pengiriman individual dengan concurrency 1, verifikasi Gmail Sent, checkpoint di setiap tahap, serta perlindungan dari pengiriman ulang saat message ID telah ada atau status kirim tidak pasti.
- EML asli disimpan lokal dan dapat diunduh oleh pemilik batch. PNG merupakan render aplikasi dari pesan terverifikasi, bukan screenshot UI Gmail atau PDF dari menu Cetak Gmail. PDF perantara hanya dipakai dalam memori untuk merender PNG.
- Upload Drive memakai ID yang dicatat sebelum request. Penulisan Sheets memeriksa baris awal dan nama instansi, kemudian membaca ulang hasil.
- Mode simulasi tidak membuat email, EML, PNG, file Drive, atau baris Sheets nyata.
- Baris lama yang sudah memiliki PDF bukti tetap dapat mengunduh PDF sumbernya. Status lama `awaiting_gmail_pdf` kini dilanjutkan secara otomatis saat worker diproses.

## Konfigurasi dan batasan

- `.env.local` berisi OAuth client dan kunci enkripsi lokal; file ini diabaikan Git. Brave Search API bersifat opsional.
- Komputer harus tetap hidup selama worker berjalan. Chrome lokal diperlukan untuk render PDF/PNG.
- Render pesan membatasi hasil hingga 12 halaman PDF dan tinggi 24.000 piksel. Konten HTML email disanitasi dan akses jaringan browser renderer diblokir.
- Status kirim tidak pasti memerlukan rekonsiliasi Gmail Sent sebelum tindakan lanjutan. Kegagalan pembuatan PNG, Drive, atau Sheets dapat dicoba lagi tanpa mengirim ulang pesan.
- Pencarian email hanya menggunakan sumber publik yang tersedia dan tidak menjamin alamat ditemukan. Impor langsung Google Sheets, pemantauan bounce, dan penggunaan worker terdistribusi belum tersedia.
- PNG baru bukan tangkapan layar Gmail asli. Persyaratan proyek awal tentang screenshot Gmail asli telah diganti sesuai keputusan pengguna untuk memakai bukti otomatis dari MIME Gmail Sent; EML adalah artefak asli yang disimpan.

## Pengujian terakhir, 4 Desember 2026

- Kegagalan prapengiriman pada batch `b31b4913-a892-44c4-9dd6-51b541c2f7d8` semula dicatat `failed`, tetapi tombol coba lagi keliru mengubah baris tanpa `message_id` menjadi `send_status_unknown` dan menghapus penyebab awal. Alur retry diperbaiki agar baris `failed` tanpa `message_id` kembali ke `queued`; log kegagalan prapengiriman kini menyimpan pesan galat. Untuk instansi terdampak, Gmail profile berhasil diakses dan pencarian Sent berdasarkan RFC Message-ID menghasilkan nol pesan. Baris dikembalikan ke `queued` tanpa mengirim email; batch tetap `paused` sehingga 28 baris tertunda tidak terkirim otomatis.
- Setelah pengguna meminta melanjutkan, batch tersebut diaktifkan kembali. Universitas Muhammadiyah Bulukumba berhasil melalui Gmail Sent, EML, PNG, Drive, dan verifikasi baris 51 Sheets; status `completed` tanpa error. Pada saat pemeriksaan masih ada 27 instansi dalam antrean. `npm run build`, `npm run typecheck`, `npm run lint`, dan `npm test` lulus (7 berkas, 19 tes), termasuk tes baru pemilihan checkpoint aman untuk retry.
- Setelah pengguna melaporkan header masih muncul pada bukti pesan baru, ditemukan worker lama masih berjalan sejak sebelum perubahan template. Worker dimulai ulang dengan kode terbaru. PNG untuk instansi `ce28f16b-07e1-4a99-8565-ab65afd2885a` dirender ulang tanpa mengirim email baru; file Drive dengan ID yang sama diperbarui dan hash MD5-nya cocok dengan PNG lokal. Pemeriksaan visual memastikan header tidak muncul. Tidak ada perubahan kode dalam perbaikan operasional ini.
- Header “OutreachFlow / Bukti pesan terkirim” dan kalimat penjelas di bagian atas PNG dihapus sesuai permintaan pengguna. PNG nyata yang sudah ada dirender ulang; file Drive dengan ID yang sama diperbarui dan hash MD5 Drive cocok dengan PNG lokal. Pemeriksaan visual menunjukkan subjek kini langsung menjadi elemen pertama. Setelah perubahan, `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus (6 berkas, 17 tes); `impeccable detect --changed --json` menghasilkan `[]`.
- `npm run typecheck`: lulus setelah build memperbarui tipe rute Next.js.
- `npm run lint`: lulus, 0 temuan.
- `npm run build`: lulus; rute unggah PDF manual sudah tidak ada.
- `npm test`: 6 berkas, 17 tes lulus. Tes mencakup byte EML asli dan idempotensi, PNG banyak halaman tanpa memuat URL eksternal, dry-run tanpa artefak nyata, dan baris lama yang tidak mengirim ulang.
- Audit statis Impeccable menemukan peringatan font Arial yang telah ada sebelumnya. Perubahan UI hanya menghapus unggah manual dan menjelaskan asal bukti; tidak mengubah gaya visual dasar.
- Uji integrasi nyata pada batch `b307c417-8aca-4109-a3f1-823fe2c36525`: worker mengambil pesan yang sebelumnya berstatus `awaiting_gmail_pdf` tanpa mengirim ulang, menyimpan EML, membuat PNG, mengunggah PNG ke Drive, dan memverifikasi baris 6 Sheets. Status akhir instansi `completed` dan batch `finished`, tanpa error. PNG diperiksa secara visual; paragraf, baris, subjek, pengirim, penerima, dan nama lampiran terbaca. Ini menguji tahap sesudah send, belum send baru dari awal.

## Tugas berikutnya

Jalankan acceptance test pengiriman baru dari awal dengan penerima uji yang disetujui. Periksa pesan panjang, lampiran, refresh token, serta hasil Drive dan Sheets sebelum penggunaan produksi.
