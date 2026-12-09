type LandingProps={onAuthorize?:()=>void;busy?:boolean;error?:string};

export function Landing({onAuthorize,busy=false,error}:LandingProps){
  return <main className="login"><div className="login-content">
    <img className="login-logo" src="/logo-nama.png" alt="OutreachFlow"/>
    <h1>Outreach yang rapi, dijalankan di browser Anda.</h1>
    <p>OutreachFlow membantu Anda menyiapkan kontak, meninjau alamat penerima, mengirim email satu per satu, lalu menyimpan bukti dari pesan terkirim. Anda memilih isi pesan, lampiran, folder Drive, dan spreadsheet tujuan.</p>
    {onAuthorize?<button className="button primary" disabled={busy} onClick={onAuthorize}>{busy?'Menghubungkan...':'Masuk dengan Google'}</button>:<p>Aktifkan JavaScript untuk masuk dengan Google dan menggunakan aplikasi.</p>}
    {error&&<p className="alert" role="alert">{error}</p>}
    <p className="fine">Proses berjalan selama tab dan perangkat Anda aktif. Ruang kerja tersimpan di browser perangkat ini.</p>
    <section className="access-explainer" aria-labelledby="google-access-title"><h2 id="google-access-title">Mengapa perlu izin Google?</h2><ul>
      <li><strong>Gmail:</strong> mengirim pesan yang Anda setujui dan membaca pesan di Gmail Sent untuk memastikan isi serta lampirannya sesuai sebelum membuat bukti.</li>
      <li><strong>Google Drive:</strong> menyimpan PNG bukti pada folder yang Anda pilih.</li>
      <li><strong>Google Sheets:</strong> mencatat instansi dan tautan bukti pada spreadsheet yang Anda pilih.</li>
    </ul><p>Izin Drive dan Sheets yang diminta berlaku luas pada akun Google, meskipun aplikasi menggunakan folder dan spreadsheet pilihan Anda untuk alur ini. <a href="/privacy">Baca cara data digunakan dan disimpan</a>.</p></section>
    <p className="policy-note">Kebijakan Privasi diperbarui pada 9 Desember 2026. <a href="/privacy">Lihat penjelasan terbaru</a>.</p>
    <div className="legal-links"><a href="/privacy">Kebijakan Privasi</a><a href="/terms">Ketentuan Layanan</a></div>
  </div><div className="login-steps"><div><span>01</span><strong>Temukan dan tinjau</strong><p>Masukkan instansi serta alamat yang telah diperiksa.</p></div><div><span>02</span><strong>Kirim individual</strong><p>Satu pesan untuk satu penerima pada satu waktu.</p></div><div><span>03</span><strong>Verifikasi hasil</strong><p>Gmail Sent → PNG → Drive → Sheets.</p></div></div></main>;
}
