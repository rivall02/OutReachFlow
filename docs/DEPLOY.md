# Deploy website statis OutreachFlow

Branch `deploy` menayangkan antarmuka dan berkas JavaScript saja. Web Worker, checkpoint IndexedDB, komposisi MIME, dan pembuatan PDF→PNG berlangsung pada browser pengguna. Gmail, Drive, dan Sheets diakses langsung dengan token yang diberikan pengguna. Tidak ada server Next.js, SQLite bersama, atau worker yang harus hidup di laptop pengelola.

## 1. Siapkan Google OAuth

- Gunakan proyek Google yang mengaktifkan **Gmail API**, **Google Drive API**, dan **Google Sheets API**.
- Buat OAuth Client ID tipe **Web application**. Masukkan domain final website di **Authorized JavaScript origins**, misalnya `https://nama-proyek.web.app`. Model token browser ini tidak memakai redirect URI server atau Client Secret.
- Atur consent screen untuk pengguna yang dituju. Scope yang dipakai: `gmail.send`, `gmail.readonly`, `drive`, `spreadsheets`. Untuk penggunaan publik, lakukan proses verifikasi Google untuk scope yang diperlukan. Akun dengan status Testing hanya dapat diakses test users dan token dapat perlu diperbarui lebih sering.
- **Jangan** masukkan Client Secret atau refresh token dalam repository, GitHub Actions, maupun berkas website.

## 2. Bangun website

```bash
npm ci
```

Isi `.env.local` dari `.env.example` dengan Client ID. Untuk produksi, set `VITE_GOOGLE_CLIENT_ID` di lingkungan build. Client ID memang terlihat pada JavaScript hasil build; ini normal untuk OAuth aplikasi browser. Pastikan origin yang dilayani cocok dengan daftar origin OAuth.

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

Hasil statis berada di `dist/`. Berkas `dist/` tidak memuat Client Secret, token pengguna, atau data batch.

## 3. Firebase Hosting paket Spark

Firebase Hosting untuk situs statis dapat dipakai pada paket Spark tanpa Cloud Billing, selama berada dalam batas paket. Siapkan proyek Firebase melalui Console, lalu jalankan:

```bash
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy --only hosting
```

Situs uji saat ini memakai proyek Firebase `development` (`dev-75173`) pada paket Spark. Setelah `npm run build`, jalankan `firebase deploy --only hosting --project dev-75173`. URL Hosting: `https://dev-75173.web.app`. Perubahan kode belum terbit sampai build dan deploy diulang.

`firebase.json` melayani `dist/` dan mengarahkan `/privacy` serta `/terms` ke aplikasi web. Setelah deploy, masukkan origin `https://<project-id>.web.app` (dan domain kustom bila ada) ke OAuth Authorized JavaScript origins, lalu uji login dari URL final.

**Jangan mengaktifkan App Hosting atau Cloud Functions** bila Anda ingin tetap pada Spark tanpa billing. Website ini tidak memerlukan keduanya. Jika kuota Firebase Hosting gratis habis, website dapat dibatasi; periksa penggunaan pada Firebase Console.

## 4. Uji penerimaan sebelum publik

1. Periksa `/privacy` dan `/terms` tanpa login.
2. Login dengan akun Google pengirim uji dan simpan pengaturan Drive/Sheets uji.
3. Jalankan dry-run satu penerima. Pastikan tidak ada email, EML, PNG, Drive file, atau baris Sheets nyata.
4. Dengan izin penerima uji milik sendiri, kirim **satu** pesan nyata. Cocokkan Gmail Sent, isi dan lampiran EML, PNG, file Drive, serta baris Sheets.
5. Uji tutup tab ketika tahap aman berjalan dan pastikan checkpoint dapat dilanjutkan. Jangan memaksa uji putus jaringan tepat saat Gmail menerima send pada akun orang lain; gunakan akun sendiri dan periksa status tidak pasti.

## Batasan desain ini

- Browser dan perangkat pengguna harus aktif selama automasi. Pekerjaan tidak berjalan setelah tab ditutup.
- Token browser tidak memiliki refresh token; pengguna perlu memberi izin ulang setelah token habis.
- Data batch dan lampiran berada pada browser/perangkat tempat dibuat, tidak otomatis tersinkron antarperangkat. Pengguna harus melindungi serta mencadangkan data lokalnya.
- Pencarian alamat otomatis dari situs luar belum tersedia. Pengguna membuka sumber publik dan menyetujui alamat sendiri.
- Penggunaan publik bergantung pada persetujuan OAuth Google. Deploy statis yang berhasil belum berarti izin Gmail/Drive sudah disetujui untuk semua pengguna.
