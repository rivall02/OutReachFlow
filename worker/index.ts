import { db, id, log, type Batch, type Institution } from '../lib/db';
import { sendOne, verifySent, uploadEvidence, reportEvidence, PreSendError } from './google';
import { renderEvidencePng, saveOriginalEml } from './evidence';
import { discover } from '../lib/discovery';
import nextEnv from '@next/env';
import { googleAccountAllowed } from '../lib/access';

nextEnv.loadEnvConfig(process.cwd());

const workerId=id();
const claimed=db.prepare("UPDATE worker SET owner=?,heartbeat=CURRENT_TIMESTAMP WHERE id=1 AND (owner IS NULL OR heartbeat IS NULL OR heartbeat < datetime('now','-20 seconds'))").run(workerId);
if(!claimed.changes) throw new Error('Worker lain masih aktif. Hanya satu worker outbound diizinkan.');
const heartbeat=setInterval(()=>db.prepare('UPDATE worker SET heartbeat=CURRENT_TIMESTAMP WHERE id=1 AND owner=?').run(workerId),5000);
// A prior process can stop after Gmail accepted a request but before recording its response.
// Reconcile these manually; never issue a second send request automatically.
db.prepare("UPDATE institutions SET status='send_status_unknown',error='Worker berhenti ketika pengiriman belum dipastikan.' WHERE status='sending' AND message_id IS NULL").run();
console.log('OutreachFlow worker aktif. Pengiriman diproses satu per satu.');
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
let stopping=false;
process.on('SIGINT',()=>{stopping=true;});
process.on('SIGTERM',()=>{stopping=true;});
const interval=Math.max(30,Number(process.env.SEND_INTERVAL_SECONDS||60))*1000;
let lastSend=0;
async function processOne(batch:Batch,row:Institution) {
  const refresh=()=>db.prepare('SELECT * FROM institutions WHERE id=?').get(row.id) as Institution;
  try {
    const sender=db.prepare('SELECT email FROM users WHERE id=?').get(batch.user_id) as {email:string}|undefined;
    if(!sender || !googleAccountAllowed(sender.email,process.env.NODE_ENV,process.env.ALLOWED_GOOGLE_EMAILS)) {
      db.prepare("UPDATE batches SET state='paused' WHERE id=?").run(batch.id);
      log(batch.id,row.id,'paused','Akun pengirim tidak ada dalam daftar izin server.');
      return;
    }
    if(!row.message_id) {
      if(row.status==='send_status_unknown') return;
      if(batch.mode==='dry-run') {
        db.prepare("UPDATE institutions SET status='dry_run_complete',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(row.id);
        log(batch.id,row.id,'dry_run_complete','Simulasi selesai; tidak ada email, bukti PNG, upload, atau perubahan Sheets nyata.');
        return;
      }
      if(Date.now()-lastSend<interval) await sleep(interval-(Date.now()-lastSend));
      if((db.prepare('SELECT state FROM batches WHERE id=?').get(batch.id) as {state:string}).state!=='running') return;
      db.prepare("UPDATE institutions SET status='sending',updated_at=CURRENT_TIMESTAMP WHERE id=? AND message_id IS NULL").run(row.id);
      let sent;
      try {sent=await sendOne(batch,row);} catch(e) {
        const safe=e instanceof PreSendError;
        db.prepare("UPDATE institutions SET status=?,error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(safe?'failed':'send_status_unknown',(e as Error).message,row.id);
        log(batch.id,row.id,safe?'failed':'send_status_unknown',safe?`Pengiriman belum dimulai: ${(e as Error).message}`:'Respons Gmail gagal atau tidak pasti. Periksa Sent sebelum tindakan lanjutan.');
        db.prepare("UPDATE batches SET state='paused' WHERE id=?").run(batch.id);
        return;
      }
      lastSend=Date.now();
      if(!sent.data.id) {
        db.prepare("UPDATE institutions SET status='send_status_unknown',error='Gmail tidak mengembalikan message ID.' WHERE id=?").run(row.id);
        db.prepare("UPDATE batches SET state='paused' WHERE id=?").run(batch.id);
        return;
      }
      db.prepare("UPDATE institutions SET status='email_sent',message_id=?,thread_id=?,sent_at=CURRENT_TIMESTAMP,error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(sent.data.id,sent.data.threadId||null,row.id);
      log(batch.id,row.id,'email_sent',`Gmail message ID ${sent.data.id}`);
      row=refresh();
    }
    const verified=await verifySent(batch,row);
    if(!row.source_eml_path) {
      const emlPath=await saveOriginalEml(batch,row,verified.rawMime);
      db.prepare("UPDATE institutions SET source_eml_path=?,status='evidence_capturing',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(emlPath,row.id);
      log(batch.id,row.id,'evidence_capturing','MIME asli pesan Gmail Sent tersimpan sebagai EML.');
      row=refresh();
    }
    if(!row.screenshot_path) {
      const pngPath=await renderEvidencePng(batch,row,verified);
      db.prepare("UPDATE institutions SET screenshot_path=?,status='evidence_captured',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(pngPath,row.id);
      log(batch.id,row.id,'evidence_captured','PNG turunan EML Gmail Sent dibuat otomatis.');
      row=refresh();
    }
    if(!row.drive_file_id) {
      db.prepare("UPDATE institutions SET status='evidence_uploading' WHERE id=?").run(row.id);
      const uploaded=await uploadEvidence(batch,row);
      db.prepare("UPDATE institutions SET drive_file_id=?,drive_url=?,status='evidence_uploaded',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(uploaded.id,uploaded.url,row.id);
      log(batch.id,row.id,'evidence_uploaded',`Drive file ID ${uploaded.id}`);
      row=refresh();
    }
    if(!row.sheet_row) {
      db.prepare("UPDATE institutions SET status='report_pending' WHERE id=?").run(row.id);
      const sheetRow=await reportEvidence(batch,row);
      db.prepare("UPDATE institutions SET sheet_row=?,status='completed',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(sheetRow,row.id);
      log(batch.id,row.id,'completed',`Baris spreadsheet ${sheetRow} diverifikasi.`);
    }
  } catch(e) {
    const message=(e as Error).message;
    db.prepare("UPDATE institutions SET status='failed',error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(message,row.id);
    log(batch.id,row.id,'failed',message);
    db.prepare("UPDATE batches SET state='paused' WHERE id=?").run(batch.id);
  }
}
while(!stopping) {
  const lease=db.prepare('SELECT owner FROM worker WHERE id=1').get() as {owner:string};
  if(lease.owner!==workerId) throw new Error('Lease worker hilang; proses dihentikan.');
  const discovery=db.prepare("SELECT institutions.* FROM institutions JOIN batches ON batches.id=institutions.batch_id WHERE batches.state='draft' AND institutions.status='pending_discovery' ORDER BY institutions.created_at,institutions.id LIMIT 1").get() as Institution|undefined;
  if(discovery) {
    db.prepare("UPDATE institutions SET status='discovering' WHERE id=?").run(discovery.id);
    await discover(discovery);
    if(process.argv.includes('--once')) break;
    continue;
  }
  const batch=db.prepare("SELECT * FROM batches WHERE state='running' ORDER BY created_at LIMIT 1").get() as Batch|undefined;
  if(batch) {
    const row=db.prepare("SELECT * FROM institutions WHERE batch_id=? AND approved=1 AND status IN ('queued','sending','email_sent','awaiting_gmail_pdf','evidence_capturing','evidence_captured','evidence_uploading','evidence_uploaded','report_pending') ORDER BY created_at,id LIMIT 1").get(batch.id) as Institution|undefined;
    if(row) await processOne(batch,row);
    else {
      const pending=db.prepare("SELECT COUNT(*) AS n FROM institutions WHERE batch_id=? AND approved=1 AND status IN ('failed','send_status_unknown')").get(batch.id) as {n:number};
      db.prepare('UPDATE batches SET state=? WHERE id=?').run(pending.n?'needs_attention':'finished',batch.id);
    }
  }
  if(process.argv.includes('--once')) break;
  await sleep(2000);
}
clearInterval(heartbeat);
db.prepare('UPDATE worker SET owner=NULL,heartbeat=NULL WHERE id=1 AND owner=?').run(workerId);
