import {afterEach,describe,expect,it,vi} from 'vitest';
import PostalMime from 'postal-mime';
import {composeMime,findSentByRfcId,toBase64Url,verifySent} from '../browser/google';
import type {Batch,Recipient} from '../browser/model';

const row:Recipient={id:'recipient-1',name:'Universitas Contoh',social:'https://www.instagram.com/contoh/',website:'',email:'contact@example.edu',approved:true,status:'queued'};
const batch:Batch={id:'batch-1',name:'Test',notes:'',subject:'Undangan Januari 🌍',body:'Halo,\n\nParagraf pertama.\nParagraf kedua.\n\nSalam.',mode:'live',state:'running',createdAt:'2026-12-08T00:00:00Z',settings:{folderId:'folder',sheetId:'sheet',sheetTab:'Sheet1',nameColumn:'A',linkColumn:'B',startRow:6},attachments:[{id:'attachment-1',name:'Flyer 2027.pdf',type:'application/pdf',size:8,blob:new Blob(['%PDF-1.4'],{type:'application/pdf'})}],recipients:[row],activity:[]};
afterEach(()=>vi.unstubAllGlobals());

describe('pesan dari worker browser',()=>{
  it('menjaga penerima tunggal, baris pesan, dan lampiran dalam MIME',async()=>{
    const mime=await composeMime(batch,row,'sender@example.com');
    const parsed=await PostalMime.parse(mime);
    expect(parsed.to?.length).toBe(1);
    expect(parsed.to?.[0]).toMatchObject({address:'contact@example.edu'});
    expect(parsed.subject).toBe(batch.subject);
    expect(parsed.text).toContain('Paragraf pertama.\nParagraf kedua.');
    expect(parsed.attachments.map(item=>item.filename)).toEqual(['Flyer 2027.pdf']);
    expect(parsed.messageId).toBe('<recipient-1.batch-1@outreachflow.local>');
  });

  it('menolak pesan Gmail yang bukan Sent atau berbeda dari snapshot',async()=>{
    const mime=await composeMime(batch,row,'sender@example.com');
    const raw=toBase64Url(mime);
    const response=(labelIds:string[])=>new Response(JSON.stringify({id:'gmail-id',raw,labelIds,internalDate:'1796688000000'}),{status:200,headers:{'Content-Type':'application/json'}});
    vi.stubGlobal('fetch',vi.fn(async()=>response(['INBOX'])));
    await expect(verifySent('token',batch,{...row,messageId:'gmail-id'},'sender@example.com')).rejects.toThrow('Gmail Sent');
    vi.stubGlobal('fetch',vi.fn(async()=>response(['SENT'])));
    const verified=await verifySent('token',batch,{...row,messageId:'gmail-id'},'sender@example.com');
    expect(verified.text).toContain('Paragraf kedua.');
    expect(verified.eml.type).toBe('message/rfc822');
    await expect(verifySent('token',batch,{...row,email:'wrong@example.edu',messageId:'gmail-id'},'sender@example.com')).rejects.toThrow('tidak cocok');
  });

  it('tidak mengirim ulang saat rekonsiliasi Gmail Sent belum menemukan pesan',async()=>{
    const fetchMock=vi.fn(async(url:RequestInfo|URL)=>{expect(String(url)).toContain('gmail');return new Response(JSON.stringify({messages:[]}),{status:200,headers:{'Content-Type':'application/json'}});});
    vi.stubGlobal('fetch',fetchMock);
    expect(await findSentByRfcId('token',batch,row,'sender@example.com')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('rfc822msgid');
  });
});
