import { NextRequest, NextResponse } from 'next/server';
import { currentUser, googleClient } from '@/lib/auth';
import { db, id, log, type Batch, type Institution } from '@/lib/db';
import { batchInput, googleId } from '@/lib/validation';
import { google } from 'googleapis';
import sanitizeHtml from 'sanitize-html';
import { preserveEmailLineBreaks } from '@/lib/email-html';
import { retryStage } from '@/lib/retry-stage';

function ownBatch(batchId:string,userId:string) { return db.prepare('SELECT * FROM batches WHERE id=? AND user_id=?').get(batchId,userId) as Batch|undefined; }
function error(message:string,status=400) {return NextResponse.json({error:message},{status});}
export async function POST(request:NextRequest) {
  const user=await currentUser();
  if(!user) return error('Sesi habis. Masuk kembali.',401);
  if(request.headers.get('origin') && request.headers.get('origin')!==new URL(process.env.APP_URL||'http://localhost:3000').origin) return error('Origin tidak diizinkan.',403);
  try {
    const input=await request.json();
    const action=String(input.action||'');
    if(action==='settings') {
      const folder=googleId(String(input.folder||''),'folders');
      const sheet=googleId(String(input.sheet||''),'spreadsheets');
      const tab=String(input.tab||'').trim();
      const nameCol=String(input.nameColumn||'A').toUpperCase();
      const linkCol=String(input.linkColumn||'B').toUpperCase();
      const startRow=Number(input.startRow);
      if(!tab || !/^[A-Z]{1,3}$/.test(nameCol) || !/^[A-Z]{1,3}$/.test(linkCol) || nameCol===linkCol) return error('Tab atau pemetaan kolom tidak valid.');
      if(!Number.isSafeInteger(startRow) || startRow<1 || startRow>100000) return error('Baris awal harus bilangan bulat antara 1 dan 100000.');
      const client=await googleClient(user);
      const drive=google.drive({version:'v3',auth:client});
      const sheets=google.sheets({version:'v4',auth:client});
      const [folderResult,sheetResult]=await Promise.all([drive.files.get({fileId:folder,fields:'id,name,mimeType,capabilities(canAddChildren)'}),sheets.spreadsheets.get({spreadsheetId:sheet,fields:'spreadsheetId,properties(title),sheets(properties(title))'})]);
      if(folderResult.data.mimeType!=='application/vnd.google-apps.folder' || !folderResult.data.capabilities?.canAddChildren) return error('Folder Drive tidak dapat ditulisi oleh akun ini.');
      if(!sheetResult.data.sheets?.some(s=>s.properties?.title===tab)) return error('Nama tab spreadsheet tidak ditemukan.');
      db.prepare('UPDATE settings SET folder_id=?,sheet_id=?,sheet_tab=?,name_column=?,link_column=?,start_row=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?').run(folder,sheet,tab,nameCol,linkCol,startRow,user.id);
      return NextResponse.json({ok:true,folderName:folderResult.data.name,sheetName:sheetResult.data.properties?.title});
    }
    if(action==='createBatch') {
      const parsed=batchInput.parse(input.data);
      const unique=new Set<string>();
      for(const item of parsed.institutions) {const key=item.name.toLocaleLowerCase();if(unique.has(key)) return error(`Duplikat instansi: ${item.name}`);unique.add(key);}
      if(!input.data.allowPreviouslyContacted) {
        for(const item of parsed.institutions) {
          const previous=db.prepare('SELECT institutions.id FROM institutions JOIN batches ON batches.id=institutions.batch_id WHERE batches.user_id=? AND institutions.message_id IS NOT NULL AND (LOWER(institutions.name)=? OR (institutions.email IS NOT NULL AND LOWER(institutions.email)=?)) LIMIT 1').get(user.id,item.name.toLowerCase(),item.email.toLowerCase());
          if(previous) return error(`${item.name} pernah dihubungi. Centang izin menghubungi ulang sebelum menyimpan batch ini.`);
        }
      }
      const html=preserveEmailLineBreaks(sanitizeHtml(parsed.bodyHtml,{allowedTags:['p','br','strong','b','em','i','ul','ol','li','a','div','span'],allowedAttributes:{a:['href','target'],span:['style']},allowedStyles:{span:{'color':[/^#[0-9a-fA-F]{6}$/]}},allowedSchemes:['https','mailto']}));
      const settings=db.prepare('SELECT * FROM settings WHERE user_id=?').get(user.id) as {folder_id:string|null;sheet_id:string|null;sheet_tab:string|null;name_column:string;link_column:string;start_row:number};
      const bid=id();
      db.transaction(()=>{
        db.prepare('INSERT INTO batches(id,user_id,name,notes,subject,body_html,body_text,mode,folder_id,sheet_id,sheet_tab,name_column,link_column,start_row) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(bid,user.id,parsed.name||`Outreach ${new Date().toLocaleDateString('id-ID')}`,parsed.notes,parsed.subject,html,parsed.bodyText,parsed.mode,settings.folder_id,settings.sheet_id,settings.sheet_tab,settings.name_column,settings.link_column,settings.start_row);
        const insert=db.prepare('INSERT INTO institutions(id,batch_id,name,social,website,email,status) VALUES(?,?,?,?,?,?,?)');
        for(const row of parsed.institutions) insert.run(id(),bid,row.name,row.social,row.website,row.email||null,row.email?'needs_review':'draft');
        log(bid,null,'draft',`${parsed.institutions.length} instansi disimpan.`);
      })();
      return NextResponse.json({ok:true,batchId:bid});
    }
    const batchId=String(input.batchId||'');
    const batch=ownBatch(batchId,user.id);
    if(!batch) return error('Batch tidak ditemukan.',404);
    if(action==='discover') {
      if(batch.state!=='draft') return error('Discovery hanya dapat dimulai pada draft.');
      const result=db.prepare("UPDATE institutions SET status='pending_discovery',updated_at=CURRENT_TIMESTAMP WHERE batch_id=? AND status IN ('draft','needs_review','email_not_found')").run(batchId);
      log(batchId,null,'pending_discovery',`${result.changes} instansi masuk antrean pencarian.`);
      return NextResponse.json({ok:true,count:result.changes});
    }
    if(action==='approve' || action==='reject' || action==='skip') {
      if(batch.state!=='draft') return error('Penerima batch yang berjalan tidak dapat diubah.');
      const ids=Array.isArray(input.ids)?input.ids.map(String):[String(input.institutionId||'')];
      const selected=String(input.email||'').trim().toLowerCase();
      if(selected && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(selected)) return error('Alamat email tidak valid.');
      db.transaction(()=>{
        for(const iid of ids) {
          const row=db.prepare('SELECT * FROM institutions WHERE id=? AND batch_id=?').get(iid,batchId) as {email:string|null}|undefined;
          if(!row) continue;
          if(action==='approve') {
            const email=selected||row.email;
            if(!email) continue;
            db.prepare("UPDATE institutions SET email=?,approved=1,status='approved',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(email,iid);
          } else db.prepare('UPDATE institutions SET approved=0,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(action==='reject'?'rejected':'skipped',iid);
        }
      })();
      return NextResponse.json({ok:true});
    }
    if(action==='start') {
      if(batch.state!=='draft' && batch.state!=='paused') return error('Batch tidak dapat dimulai dari status ini.');
      if(batch.mode==='live' && (!batch.folder_id||!batch.sheet_id||!batch.sheet_tab)) return error('Atur Drive dan Sheets sebelum memulai batch nyata.');
      if(batch.mode==='live') {
        const auth=await googleClient(user);
        const [folderCheck,sheetCheck]=await Promise.all([
          google.drive({version:'v3',auth}).files.get({fileId:batch.folder_id!,fields:'id,mimeType,capabilities(canAddChildren)'}),
          google.sheets({version:'v4',auth}).spreadsheets.get({spreadsheetId:batch.sheet_id!,fields:'sheets(properties(title))'})
        ]);
        if(!folderCheck.data.capabilities?.canAddChildren || !sheetCheck.data.sheets?.some(x=>x.properties?.title===batch.sheet_tab)) return error('Folder Drive atau tab Sheets pada snapshot batch tidak tersedia.');
      }
      const worker=db.prepare('SELECT heartbeat FROM worker WHERE id=1').get() as {heartbeat:string|null};
      if(!worker.heartbeat || Date.now()-Date.parse(worker.heartbeat+'Z')>15000) return error('Worker offline. Pastikan layanan worker berjalan sebelum memulai batch.');
      if(!db.prepare('SELECT id FROM attachments WHERE batch_id=? LIMIT 1').get(batchId)) return error('Unggah flyer atau lampiran sebelum memulai.');
      const approved=db.prepare('SELECT COUNT(*) AS n FROM institutions WHERE batch_id=? AND approved=1').get(batchId) as {n:number};
      if(!approved.n) return error('Setujui setidaknya satu penerima.');
      if(db.prepare("SELECT id FROM batches WHERE user_id=? AND state='running' AND id<>? LIMIT 1").get(user.id,batchId)) return error('Selesaikan atau jeda batch lain terlebih dahulu.');
      db.prepare("UPDATE batches SET state='running' WHERE id=?").run(batchId);
      db.prepare("UPDATE institutions SET status='queued' WHERE batch_id=? AND approved=1 AND status='approved'").run(batchId);
      db.prepare("UPDATE institutions SET status='skipped' WHERE batch_id=? AND approved=0 AND status NOT IN ('rejected','skipped')").run(batchId);
      log(batchId,null,'running','Automasi dimulai oleh pengguna.');
      return NextResponse.json({ok:true});
    }
    if(action==='pause' || action==='resume' || action==='stop') {
      if(action==='pause' && batch.state!=='running' || action==='resume' && batch.state!=='paused' || action==='stop' && !['running','paused'].includes(batch.state)) return error('Transisi status batch tidak valid.');
      if(action==='resume') {
        const blocker=db.prepare("SELECT id FROM institutions WHERE batch_id=? AND approved=1 AND status IN ('failed','send_status_unknown') LIMIT 1").get(batchId);
        if(blocker) return error('Selesaikan instansi gagal atau status kirim tidak pasti sebelum melanjutkan.');
      }
      const state=action==='pause'?'paused':action==='resume'?'running':'stopped';
      db.prepare('UPDATE batches SET state=? WHERE id=?').run(state,batchId);
      log(batchId,null,state,`Batch ${state}.`);
      return NextResponse.json({ok:true});
    }
    if(action==='retry') {
      const iid=String(input.institutionId||'');
      const row=db.prepare("SELECT message_id,screenshot_path,drive_file_id FROM institutions WHERE id=? AND batch_id=? AND status='failed'").get(iid,batchId) as Pick<Institution,'message_id'|'screenshot_path'|'drive_file_id'>|undefined;
      if(!row) return error('Instansi tidak dalam status gagal.');
      const status=retryStage(row);
      db.prepare("UPDATE institutions SET error=NULL,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND batch_id=? AND status='failed'").run(status,iid,batchId);
      log(batchId,iid,status,'Mencoba lagi dari tahap terakhir yang aman.');
      return NextResponse.json({ok:true});
    }
    if(action==='reconcile') {
      const iid=String(input.institutionId||'');
      const row=db.prepare("SELECT id,email,status FROM institutions WHERE id=? AND batch_id=? AND status='send_status_unknown'").get(iid,batchId) as {id:string;email:string;status:string}|undefined;
      if(!row) return error('Instansi tidak dalam status kirim tidak pasti.');
      const gmail=google.gmail({version:'v1',auth:await googleClient(user)});
      const messageId=`${iid}.${batchId}@outreachflow.local`;
      const result=await gmail.users.messages.list({userId:'me',q:`in:sent rfc822msgid:${messageId}`,maxResults:10});
      if(result.data.messages?.length!==1) return error('Tidak ditemukan tepat satu pesan yang cocok di Sent. Periksa Gmail secara manual.');
      const found=await gmail.users.messages.get({userId:'me',id:result.data.messages[0].id!,format:'metadata',metadataHeaders:['To','Subject']});
      const headers=Object.fromEntries((found.data.payload?.headers||[]).map(h=>[h.name?.toLowerCase(),h.value]));
      if(!found.data.labelIds?.includes('SENT')||!headers.to?.toLowerCase().includes(row.email.toLowerCase())||headers.subject!==batch.subject) return error('Pesan Gmail yang ditemukan tidak cocok.');
      db.prepare("UPDATE institutions SET message_id=?,thread_id=?,sent_at=CURRENT_TIMESTAMP,status='email_sent',error=NULL WHERE id=?").run(found.data.id,found.data.threadId||null,iid);
      log(batchId,iid,'email_sent','Pesan ditemukan melalui rekonsiliasi Gmail Sent.');
      return NextResponse.json({ok:true});
    }
    return error('Aksi tidak dikenal.');
  } catch(e) {return error((e as Error).message,500);}
}
