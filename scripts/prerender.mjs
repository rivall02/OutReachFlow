import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';

const dist=resolve('dist');
const index=await readFile(resolve(dist,'index.html'),'utf8');
const root='<div id="root"></div>';
if(!index.includes(root))throw new Error('Elemen root tidak ditemukan pada hasil build.');

const homepage=`<main class="login"><div class="login-content"><img class="login-logo" src="/logo-nama.png" alt="OutreachFlow"><h1>Outreach yang rapi, dijalankan di browser Anda.</h1><p>Siapkan kontak, tinjau penerima, kirim satu per satu, dan simpan bukti dari pesan Gmail Sent yang terverifikasi.</p><p>Aktifkan JavaScript untuk masuk dengan Google dan menggunakan aplikasi.</p><div class="legal-links"><a href="/privacy">Kebijakan Privasi</a><a href="/terms">Ketentuan Layanan</a></div></div><div class="login-steps"><div><span>01</span><strong>Temukan dan tinjau</strong><p>Masukkan instansi serta alamat yang telah diperiksa.</p></div><div><span>02</span><strong>Kirim individual</strong><p>Satu pesan untuk satu penerima pada satu waktu.</p></div><div><span>03</span><strong>Verifikasi hasil</strong><p>Gmail Sent → PNG → Drive → Sheets.</p></div></div></main>`;
await writeFile(resolve(dist,'index.html'),index.replace(root,`<div id="root">${homepage}</div>`));

const server=await createServer({configFile:resolve('vite.config.ts'),server:{middlewareMode:true},appType:'custom'});
try{
  const {Legal}=await server.ssrLoadModule('/Legal.tsx');
  for(const kind of ['privacy','terms']){
    const content=renderToStaticMarkup(React.createElement(Legal,{kind}));
    const title=kind==='privacy'?'Kebijakan Privasi':'Ketentuan Layanan';
    const page=index.replace('<title>OutreachFlow</title>',`<title>${title} — OutreachFlow</title>`).replace(root,`<div id="root">${content}</div>`);
    await writeFile(resolve(dist,`${kind}.html`),page);
  }
}finally{
  await server.close();
}
