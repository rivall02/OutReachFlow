import { describe,it,expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { simpleParser } from 'mailparser';
import { composeRaw } from '../worker/google';
import type { Batch, Institution } from '../lib/db';

describe('individual Gmail MIME',()=>{
  it('contains exactly one recipient, original wording, and the flyer attachment',async()=>{
    const dir=mkdtempSync(path.join(tmpdir(),'outreachflow-mime-'));
    try {
      const flyer=path.join(dir,'flyer.png');
      writeFileSync(flyer,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZkAAAAASUVORK5CYII=','base64'));
      const batch={id:'batch',subject:'Invitation',body_text:'Hello Institution.\nPlease join us.',body_html:'<p>Hello Institution.</p><p>Please join us.</p>'} as Batch;
      const row={id:'institution',email:'contact@example.com'} as Institution;
      const raw=await composeRaw(batch,row,'sender@example.com',[{original_name:'flyer.png',storage_path:flyer,mime:'image/png'}]);
      const message=await simpleParser(Buffer.from(raw,'base64url'));
      expect(message.to && !Array.isArray(message.to) && message.to.value.map(x=>x.address)).toEqual(['contact@example.com']);
      expect(message.cc).toBeUndefined();
      expect(message.bcc).toBeUndefined();
      expect(message.from?.value[0].address).toBe('sender@example.com');
      expect(message.subject).toBe('Invitation');
      expect(message.text).toContain('Hello Institution.');
      expect(message.attachments.map(x=>x.filename)).toEqual(['flyer.png']);
      expect(message.messageId).toContain('institution.batch@outreachflow.local');
    } finally {rmSync(dir,{recursive:true,force:true});}
  });
  it('sends existing drafts with visible HTML line breaks',async()=>{
    const dir=mkdtempSync(path.join(tmpdir(),'outreachflow-mime-'));
    try {
      const flyer=path.join(dir,'flyer.png');
      writeFileSync(flyer,Buffer.from('file'));
      const batch={id:'batch',subject:'Invitation',body_text:'Line one.\n\nLine two.',body_html:'Line one.\n\nLine two.'} as Batch;
      const row={id:'institution',email:'contact@example.com'} as Institution;
      const raw=await composeRaw(batch,row,'sender@example.com',[{original_name:'flyer.png',storage_path:flyer,mime:'image/png'}]);
      const message=await simpleParser(Buffer.from(raw,'base64url'));
      expect(message.html).toContain('Line one.<br><br>Line two.');
      expect(message.text).toContain('Line one.\n\nLine two.');
    } finally {rmSync(dir,{recursive:true,force:true});}
  });
});
