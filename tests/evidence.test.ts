import { describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { renderEvidencePng, saveOriginalEml } from '../worker/evidence';
import type { Batch, Institution } from '../lib/db';
import type { VerifiedSentMessage } from '../worker/google';

describe('PNG bukti pesan terkirim',()=>{
  it('merender seluruh halaman PDF tanpa memuat gambar eksternal dari HTML email',async()=>{
    const root=mkdtempSync(path.join(tmpdir(),'outreachflow-evidence-'));
    let requests=0;
    const server=createServer((_request,response)=>{requests++;response.end('private');});
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    const address=server.address();
    if(!address||typeof address==='string') throw new Error('Port uji tidak tersedia.');
    try {
      const batch={id:'batch',user_id:'user'} as Batch;
      const row={id:'institution',name:'Universitas Contoh'} as Institution;
      const text='Undangan kerja sama untuk kompetisi.\n'.repeat(100);
      const message:VerifiedSentMessage={gmailMessageId:'gmail-id',rfcMessageId:'<mail@example.com>',sender:'sender@example.com',recipient:'recipient@example.com',subject:'Undangan Kompetisi',sentAt:new Date('2026-12-04T01:00:00Z'),text,html:`<img src="http://127.0.0.1:${address.port}/private"><script>alert(1)</script>`+'<p>Undangan kerja sama untuk kompetisi.</p>'.repeat(100),attachments:['flyer.pdf'],rawMime:Buffer.from('From: sender@example.com\r\nTo: recipient@example.com\r\nSubject: Undangan Kompetisi\r\n\r\nIsi pesan')};
      const original=await saveOriginalEml(batch,row,message.rawMime,root);
      expect(await readFile(original)).toEqual(message.rawMime);
      expect(await saveOriginalEml(batch,row,message.rawMime,root)).toBe(original);
      await expect(saveOriginalEml(batch,row,Buffer.from('different'),root)).rejects.toThrow('berbeda');
      const file=await renderEvidencePng(batch,row,message,root);
      const png=await readFile(file);
      expect(png.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.readUInt32BE(16)).toBeGreaterThan(800);
      expect(png.readUInt32BE(20)).toBeGreaterThan(2000);
      expect(requests).toBe(0);
    } finally {await new Promise<void>(resolve=>server.close(()=>resolve()));rmSync(root,{recursive:true,force:true});}
  },45000);
});
