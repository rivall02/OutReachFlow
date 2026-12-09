# Status proyek — branch deploy

## Perubahan 8 Desember 2026

- Branch `local` dibuat dari versi server lokal terdahulu, dilengkapi `/privacy` dan `/terms`, diuji, dan didorong ke GitHub. Versi tersebut tetap menggunakan Next.js, SQLite, dan worker lokal.
- Branch `deploy` berisi website statis Vite/React. Pengguna membuka URL publik, memberi izin Google, lalu Web Worker di browsernya memproses antrean Gmail → verifikasi Sent/MIME → EML → PDF sementara → PNG → Drive → Sheets. Data batch, lampiran, dan checkpoint berada di IndexedDB browser per akun Google. Token akses berada hanya di memori tab.
- Pengiriman individual memakai Web Locks untuk mencegah dua worker pada akun/browser yang sama. Status `sending` tanpa message ID dipulihkan menjadi `send_status_unknown`; rekonsiliasi Gmail Sent tidak melakukan send ulang. Drive memakai ID yang dipesan sebelum upload; Sheets membaca ulang baris setelah menulis. Mode dry-run berhenti sebelum efek nyata.
- Logo yang disediakan pengguna dipasang sebagai logo utama dan favicon. Halaman privasi dan ketentuan versi browser tersedia tanpa login. Panduan Firebase Hosting Spark berada di `docs/DEPLOY.md`.

## Hosting uji, 9 Desember 2026

- Firebase ditambahkan ke proyek Google Cloud `development` (`dev-75173`) dengan Google Analytics nonaktif. Proyek tertera pada paket Spark.
- Build `deploy` diunggah ke Firebase Hosting `https://dev-75173.web.app`. CLI melaporkan rilis berhasil; HTTP untuk `/`, `/privacy`, dan `/terms` masing-masing 200.
- Situs sudah dapat dibuka melalui URL Firebase bawaan. Login dan pengiriman Gmail nyata pada versi browser belum diuji end-to-end.

## Domain dan OAuth, 9 Desember 2026

- Nameserver `byrhys.online` aktif di Vercel, bukan pada zona DNS Jagoan Hosting. CNAME khusus `outreach.byrhys.online` → `dev-75173.web.app` tersimpan di Vercel; Google Public DNS mengembalikan CNAME tersebut dan alamat Firebase `199.36.158.100`.
- Firebase Hosting menampilkan **Minting certificate** setelah halaman dimuat ulang. Akses `https://outreach.byrhys.online` masih memunculkan peringatan sertifikat browser. Pemeriksaan ACME sebelumnya sempat melihat IP wildcard Vercel dan memberi status **Needs setup**; jangan anggap domain sudah siap sampai HTTPS normal.
- Google Auth Platform Branding menyimpan halaman utama `https://outreach.byrhys.online/`, privasi `/privacy`, dan ketentuan `/terms`.
- Klien OAuth menyimpan Authorized JavaScript origins `https://dev-75173.web.app`, `http://localhost:3000`, dan `https://outreach.byrhys.online`; redirect URI lokal `http://localhost:3000/api/auth/callback` dipertahankan dan URI publik `https://outreach.byrhys.online/api/auth/callback` ditambahkan. Versi browser memakai token client tanpa redirect server; URI publik tersebut belum memiliki handler backend.
- Audiens OAuth **External / In production**. Akun baru tidak perlu didaftarkan sebagai test user, tetapi scope sensitif/restricted belum diverifikasi Google dan batas 100 pengguna baru masih berlaku. Google Branding verification gagal karena URL halaman utama dan privasi subdomain belum responsif saat sertifikat HTTPS belum terbit. Data access verification belum dapat dimulai sebelum Branding berhasil.

## Perbaikan akses subdomain, 9 Desember 2026

- Firebase sempat menandai domain **Connected**, tetapi `outreach.byrhys.online` dikonfigurasi sebagai redirect 301 ke `www.outreach.byrhys.online`, sedangkan nama `www` tersebut tidak memiliki DNS. Inilah penyebab browser menampilkan `DNS_PROBE_FINISHED_NXDOMAIN`.
- Pengaturan domain diubah menjadi **Serve traffic from this domain**. Firebase menampilkan **Custom / Connected**. Build yang sama di-deploy ulang ke Firebase Hosting untuk memperbarui respons edge.
- Sesudah deploy ulang, pemeriksaan HTTPS tanpa parameter untuk `/`, `/privacy`, dan `/terms` masing-masing mengembalikan `200 OK`. Browser yang sudah menyimpan redirect 301 lama mungkin masih perlu memakai tab privat atau URL dengan parameter baru sampai cache redirectnya berakhir.
- Permintaan verifikasi ulang Branding Google sudah diajukan setelah ketiga URL responsif; saat pemeriksaan terakhir statusnya **Verification in progress**. Persetujuan Branding dan verifikasi scope belum diklaim selesai.

## Alias www untuk redirect lama, 9 Desember 2026

- Firebase Hosting ditambah domain `www.outreach.byrhys.online` dengan mode redirect ke `outreach.byrhys.online`. Vercel DNS ditambah CNAME `www.outreach` → `dev-75173.web.app` (TTL 60). Nameserver otoritatif Vercel dan Google Public DNS sudah mengembalikan record tersebut.
- Pada pemeriksaan awal Firebase masih menampilkan **Needs setup / Records not yet detected** dan sertifikat alias `www` belum valid. Pada pemeriksaan terbaru, Firebase menampilkan **Connected** untuk domain utama dan alias `www`; HTTPS `www.outreach.byrhys.online` kini merespons `301` ke domain utama tanpa galat sertifikat.
- Alamat utama `https://outreach.byrhys.online/` tetap mengembalikan `200 OK` dengan sertifikat valid. Alias ini ditujukan untuk Chrome yang masih menyimpan redirect 301 lama.

## Verifikasi

- Pemeriksaan setelah penambahan alias `www` 9 Desember 2026: `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus (3 berkas, 12 tes). Build masih memperingatkan ukuran chunk. DNS `www` terbit, tetapi HTTPS alias belum valid dan Firebase masih **Needs setup**.
- Pemeriksaan ulang setelah perbaikan domain 9 Desember 2026: `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus (3 berkas, 12 tes). Build masih memperingatkan ukuran chunk. Pemeriksaan HTTP nyata pada subdomain untuk `/`, `/privacy`, dan `/terms` masing-masing 200; login OAuth dan pengiriman Gmail belum diuji.
- Pemeriksaan ulang 9 Desember 2026 setelah pembaruan konfigurasi OAuth: `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus (3 berkas, 12 tes). Build masih memberi peringatan ukuran chunk untuk dependensi ExcelJS dan PDF/PNG. Pemeriksaan ini tidak menguji login atau pengiriman Gmail nyata pada subdomain.
- `npm run typecheck` — lulus.
- `npm run lint` — lulus.
- `npm run build` — lulus; Vite memperingatkan ukuran chunk ExcelJS dan perender PDF/PNG yang dimuat saat digunakan.
- `npm test` — 3 berkas, 12 tes lulus.
- Pembaca XLSX `exceljs` diganti `read-excel-file/browser` tanpa mengubah format kolom impor. `npm audit --omit=dev` sekarang melaporkan **0 kerentanan**. Typecheck, lint, build, dan 12 tes lulus setelah penggantian. Detector Impeccable pada berkas yang berubah melaporkan `[]`; tidak ada perubahan visual untuk diaudit dengan Unslop. Impor XLSX nyata masih perlu diuji dengan berkas pengguna sebelum klaim siap produksi.
- Uji Chromium lokal dengan Google API tiruan: login, membuat draft, menyetujui satu penerima, lalu menyelesaikan dry-run tanpa galat JavaScript. Uji ini tidak mengirim email nyata.
- Uji PNG sintetik pada Chromium lokal menghasilkan PNG dari PDF sementara dengan teks Unicode, emoji, dan baris baru yang terbaca; ini belum menguji Gmail nyata.

## Batasan sebelum penggunaan publik

- Uji nyata 9 Desember 2026 pada `https://outreach.byrhys.online/` berhasil memproses satu email uji ke alamat milik pengembang: pesan terkirim satu kali, Gmail Sent terverifikasi, bukti PNG dibuat dari PDF sementara pesan, file Drive tersedia, baris Sheets terisi, dan batch berstatus `Selesai`. Pengulangan tahap setelah galat pemuatan aset pada tab lama tidak mengirim ulang email. Uji ini membuktikan satu alur, bukan kesiapan semua akun atau semua kondisi jaringan.
- Pemeriksaan Google Auth Platform terbaru: Branding dan data access masih **under review**. Pusat Verifikasi tetap menampilkan temuan “home page URL is unresponsive” dan “privacy policy URL is unresponsive” dengan tanggal peninjauan 9 Desember 2026. URL yang tersimpan tepat: `https://outreach.byrhys.online/` dan `https://outreach.byrhys.online/privacy`; tautan video demo `https://youtu.be/9HhICRLdcVI` sudah tersimpan. Pada pemeriksaan saat ini, kedua URL memberi `200 OK` lewat IPv4 dan IPv6, DNS Google serta Cloudflare menunjuk ke Firebase, kedua domain Firebase berstatus **Connected**, dan alias `www` merespons redirect ke domain utama. Panel Google meminta balasan pada utas email tim Trust and Safety setelah masalah teratasi; tidak ada tombol pengajuan ulang aktif di Branding. Persetujuan Google belum diterima.

- Pembaruan isi publik 9 Desember 2026: beranda kini menjelaskan alasan izin Gmail, Drive, dan Sheets sebelum login, termasuk keluasan izin Drive/Sheets. Kebijakan Privasi menjelaskan kategori data, penggunaan, pihak penerima, penyimpanan IndexedDB tanpa kedaluwarsa otomatis, perlindungan yang benar-benar tersedia, langkah penghapusan di browser dan Google, pemberitahuan perubahan, serta kontak privat. Teks beranda dirender juga pada HTML awal; halaman privasi tetap HTML statis. Firebase Hosting berhasil di-deploy. Subdomain `/` dan `/privacy` mengembalikan HTTP 200 dan HTML baru yang diperiksa melalui respons publik. `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus (12 tes); build tetap memperingatkan chunk besar. Screenshot desktop/ponsel ditinjau, Impeccable detector `[]`, audit Unslop tidak menemukan pola visual baru. Kepemilikan domain di Search Console dan persetujuan Branding Google belum diverifikasi pada perubahan ini.
- Pemeriksaan khusus masalah verifikasi merek pada 9 Desember 2026: URL beranda dan privasi kini mengembalikan HTTP 200, TLS valid, dan HTML awal berisi konten yang dapat dibaca tanpa JavaScript. Build menyiapkan halaman privasi/ketentuan statis dan Firebase melayaninya pada rute publik. Deploy Firebase berhasil. Pengajuan ulang di Google Auth Platform tetap mengembalikan temuan lama “URL tidak responsif”; status merek di Pusat Verifikasi masih belum disetujui. Formulir banding tambahan terbuka tetapi tombol Konfirmasi tetap nonaktif, sehingga tidak ada banding yang terkirim. Jangan klaim Branding sudah terverifikasi. `npm run typecheck`, `npm run lint`, `npm run build`, dan `npm test` lulus (12 tes); build tetap memperingatkan chunk besar.

- Origin OAuth publik sudah dikonfigurasi dan HTTPS domain kustom merespons normal pada pemeriksaan terbaru, tetapi verifikasi Branding dan scope Gmail/Drive untuk publik belum selesai. Status Production sendiri tidak menghapus peringatan aplikasi belum diverifikasi atau batas 100 pengguna.
- Browser harus tetap terbuka dan perangkat aktif. Token model browser tidak menyediakan refresh token; pengguna perlu memberi izin ulang saat token habis.
- Pencarian email otomatis dari situs luar tidak tersedia pada arsitektur tanpa backend. Tombol pencarian membuka sumber publik untuk tinjau manual.
- Data batch bersifat lokal per browser/perangkat. Tidak ada sinkronisasi cloud atau migrasi otomatis dari database SQLite branch `local`.
