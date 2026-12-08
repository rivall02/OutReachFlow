# Status proyek — branch deploy

## Perubahan 8 Desember 2026

- Branch `local` dibuat dari versi server lokal terdahulu, dilengkapi `/privacy` dan `/terms`, diuji, dan didorong ke GitHub. Versi tersebut tetap menggunakan Next.js, SQLite, dan worker lokal.
- Branch `deploy` berisi website statis Vite/React. Pengguna membuka URL publik, memberi izin Google, lalu Web Worker di browsernya memproses antrean Gmail → verifikasi Sent/MIME → EML → PDF sementara → PNG → Drive → Sheets. Data batch, lampiran, dan checkpoint berada di IndexedDB browser per akun Google. Token akses berada hanya di memori tab.
- Pengiriman individual memakai Web Locks untuk mencegah dua worker pada akun/browser yang sama. Status `sending` tanpa message ID dipulihkan menjadi `send_status_unknown`; rekonsiliasi Gmail Sent tidak melakukan send ulang. Drive memakai ID yang dipesan sebelum upload; Sheets membaca ulang baris setelah menulis. Mode dry-run berhenti sebelum efek nyata.
- Logo yang disediakan pengguna dipasang sebagai logo utama dan favicon. Halaman privasi dan ketentuan versi browser tersedia tanpa login. Panduan Firebase Hosting Spark berada di `docs/DEPLOY.md`.

## Hosting uji, 9 Desember 2026

- Firebase ditambahkan ke proyek Google Cloud `development` (`dev-75173`) dengan Google Analytics nonaktif. Proyek tertera pada paket Spark.
- Build `deploy` diunggah ke Firebase Hosting `https://dev-75173.web.app`. CLI melaporkan rilis berhasil; HTTP untuk `/`, `/privacy`, dan `/terms` masing-masing 200.
- Situs sudah dapat dibuka publik, tetapi login dari domain Hosting belum dinyatakan berhasil sampai Authorized JavaScript origin OAuth tersimpan dan diuji. Scope Google masih berstatus Testing; uji Gmail nyata pada versi browser belum dilakukan.

## Verifikasi

- `npm run typecheck` — lulus.
- `npm run lint` — lulus.
- `npm run build` — lulus; Vite memperingatkan ukuran chunk ExcelJS dan perender PDF/PNG yang dimuat saat digunakan.
- `npm test` — 3 berkas, 12 tes lulus.
- `npm audit --omit=dev` melaporkan 7 temuan pada rantai dependensi `exceljs` untuk impor XLSX (2 high, 5 moderate). Impor XLSX saat ini dijalankan di browser, tetapi dependensi tersebut perlu diganti atau diperbarui sebelum klaim siap produksi.
- Uji Chromium lokal dengan Google API tiruan: login, membuat draft, menyetujui satu penerima, lalu menyelesaikan dry-run tanpa galat JavaScript. Uji ini tidak mengirim email nyata.
- Uji PNG sintetik pada Chromium lokal menghasilkan PNG dari PDF sementara dengan teks Unicode, emoji, dan baris baru yang terbaca; ini belum menguji Gmail nyata.

## Batasan sebelum penggunaan publik

- Pengiriman Gmail nyata pada arsitektur browser **belum diuji end-to-end**. Jangan menyebut versi ini siap produksi sampai uji satu penerima milik sendiri berhasil dari Gmail hingga Sheets.
- Google OAuth origin produksi belum dikonfigurasi. Verifikasi scope Gmail/Drive untuk publik belum selesai. Hosting statis tidak menghilangkan syarat Google tersebut.
- Browser harus tetap terbuka dan perangkat aktif. Token model browser tidak menyediakan refresh token; pengguna perlu memberi izin ulang saat token habis.
- Pencarian email otomatis dari situs luar tidak tersedia pada arsitektur tanpa backend. Tombol pencarian membuka sumber publik untuk tinjau manual.
- Data batch bersifat lokal per browser/perangkat. Tidak ada sinkronisasi cloud atau migrasi otomatis dari database SQLite branch `local`.
