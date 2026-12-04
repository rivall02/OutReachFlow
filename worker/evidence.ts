import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { chromium } from 'playwright';
import sanitizeHtml from 'sanitize-html';
import { safeFilename } from '../lib/validation';
import type { Batch, Institution } from '../lib/db';
import type { VerifiedSentMessage } from './google';

const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));

export async function saveOriginalEml(batch:Batch,row:Institution,rawMime:Buffer,outputRoot=process.cwd()) {
  const outDir=path.join(outputRoot,'evidence',batch.user_id,batch.id);
  await fs.mkdir(outDir,{recursive:true});
  const outPath=path.join(outDir,`${safeFilename(row.name)}-${row.id.slice(0,8)}.eml`);
  try { await fs.writeFile(outPath,rawMime,{flag:'wx'}); }
  catch (error) {
    if((error as NodeJS.ErrnoException).code!=='EEXIST') throw error;
    const existing=await fs.readFile(outPath);
    if(!existing.equals(rawMime)) throw new Error('Berkas EML yang tersimpan berbeda dari pesan Gmail Sent. Periksa secara manual.');
  }
  return outPath;
}

function evidenceHtml(message:VerifiedSentMessage) {
  // The source is the verified Gmail MIME, but its HTML is untrusted in a browser renderer.
  const body=message.html?sanitizeHtml(message.html,{
    allowedTags:['p','br','div','span','strong','b','em','i','u','s','blockquote','ul','ol','li','table','thead','tbody','tr','th','td','a'],
    allowedAttributes:{th:['colspan','rowspan'],td:['colspan','rowspan']},
  }):`<pre>${escapeHtml(message.text)}</pre>`;
  const sentAt=new Intl.DateTimeFormat('id-ID',{dateStyle:'full',timeStyle:'short',timeZone:'Asia/Singapore'}).format(message.sentAt);
  const attachments=message.attachments.length?message.attachments.map(name=>`<li>${escapeHtml(name)}</li>`).join(''):'<li>Tidak ada lampiran</li>';
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
    @page{size:A4;margin:17mm 16mm}*{box-sizing:border-box}body{font:12px/1.55 Arial,Helvetica,sans-serif;color:#1c3029;margin:0}header{border-bottom:1px solid #b7c8bd;padding-bottom:12px;margin-bottom:22px}.brand{font-weight:700;font-size:13px;letter-spacing:.01em}.source{color:#537064;font-size:10px;margin-top:4px}h1{font-size:23px;line-height:1.2;overflow-wrap:anywhere;margin:0 0 20px;font-weight:700}dl{display:grid;grid-template-columns:90px 1fr;gap:7px 12px;margin:0 0 24px;padding:0 0 20px;border-bottom:1px solid #dce5df}dt{color:#537064}dd{margin:0;overflow-wrap:anywhere}.section-label{font-size:11px;font-weight:700;margin:0 0 9px;color:#345e4a}.message{font-size:12px;line-height:1.6;overflow-wrap:anywhere}.message p{margin:0 0 10px}.message pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}.message blockquote{border-left:2px solid #b7c8bd;padding-left:12px;margin:10px 0}.message table{border-collapse:collapse;max-width:100%}.message td,.message th{border:1px solid #dce5df;padding:5px;vertical-align:top}.attachments{margin:24px 0 0;padding-top:16px;border-top:1px solid #dce5df;break-inside:avoid}.attachments ul{margin:0;padding-left:18px}.ids{font-size:9px;color:#61776b;border-top:1px solid #dce5df;margin-top:24px;padding-top:10px;overflow-wrap:anywhere}
  </style></head><body><header><div class="brand">OutreachFlow / Bukti pesan terkirim</div><div class="source">Dibuat dari pesan yang diverifikasi di Gmail API dengan label Sent. Ini adalah render pesan, bukan tampilan Gmail.</div></header><h1>${escapeHtml(message.subject)}</h1><dl><dt>Pengirim</dt><dd>${escapeHtml(message.sender)}</dd><dt>Penerima</dt><dd>${escapeHtml(message.recipient)}</dd><dt>Dikirim</dt><dd>${escapeHtml(sentAt)} (SGT)</dd></dl><section><h2 class="section-label">Isi pesan</h2><div class="message">${body}</div></section><section class="attachments"><h2 class="section-label">Lampiran</h2><ul>${attachments}</ul></section><footer class="ids">Gmail message ID: ${escapeHtml(message.gmailMessageId)}<br>RFC Message-ID: ${escapeHtml(message.rfcMessageId||'Tidak tersedia')}</footer></body></html>`;
}

export async function renderEvidencePng(batch:Batch,row:Institution,message:VerifiedSentMessage,outputRoot=process.cwd()) {
  const browser=await chromium.launch({channel:'chrome',headless:true});
  let pdf:Buffer;
  try {
    const context=await browser.newContext({javaScriptEnabled:false});
    const page=await context.newPage();
    await page.route('**/*',route=>route.abort());
    await page.setContent(evidenceHtml(message),{waitUntil:'load'});
    pdf=await page.pdf({format:'A4',printBackground:true});
  } finally {await browser.close();}

  const loadingTask=getDocument({data:Uint8Array.from(pdf)});
  const document=await loadingTask.promise;
  try {
    if(document.numPages>12) throw new Error('Pesan terlalu panjang untuk satu bukti PNG (maksimal 12 halaman PDF).');
    const pages=[];
    for(let i=1;i<=document.numPages;i++) {
      const page=await document.getPage(i);
      const viewport=page.getViewport({scale:1.6});
      const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
      await page.render({canvasContext:canvas.getContext('2d') as never,viewport,canvas:canvas as never}).promise;
      pages.push(canvas);
    }
    const last=pages.at(-1)!;
    const pixels=last.getContext('2d').getImageData(0,0,last.width,last.height).data;
    let lastContentRow=last.height-1;
    for(let y=last.height-1;y>=0;y--) {
      let found=false;
      for(let x=0;x<last.width;x++) {
        const offset=(y*last.width+x)*4;
        if(pixels[offset]<245||pixels[offset+1]<245||pixels[offset+2]<245) {found=true;break;}
      }
      if(found) {lastContentRow=y;break;}
    }
    const lastHeight=Math.min(last.height,Math.max(480,lastContentRow+65));
    const gap=12,width=Math.max(...pages.map(page=>page.width));
    const height=pages.reduce((sum,page,index)=>sum+(index===pages.length-1?lastHeight:page.height),0)+gap*(pages.length-1);
    if(height>24000) throw new Error('Pesan terlalu panjang untuk satu bukti PNG.');
    const combined=createCanvas(width,height);
    const context=combined.getContext('2d');
    context.fillStyle='#e8eee9';
    context.fillRect(0,0,width,height);
    let top=0;
    for(const [index,page] of pages.entries()) {
      const visibleHeight=index===pages.length-1?lastHeight:page.height;
      context.drawImage(page,0,0,page.width,visibleHeight,Math.floor((width-page.width)/2),top,page.width,visibleHeight);
      top+=visibleHeight+gap;
    }
    const outDir=path.join(outputRoot,'evidence',batch.user_id,batch.id);
    await fs.mkdir(outDir,{recursive:true});
    const outPath=path.join(outDir,`${safeFilename(row.name)}-${row.id.slice(0,8)}.png`);
    await fs.writeFile(outPath,await combined.encode('png'));
    return outPath;
  } finally {await loadingTask.destroy();}
}
