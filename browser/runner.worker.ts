import {addActivity,readWorkspace,saveBatchState,type Batch,type Recipient,type Workspace} from './model';
import {composeMime,findSentByRfcId,gmailProfile,reserveDriveId,reportSheet,sendMessage,uploadPng,verifySent,type Verified} from './google';

type Start={type:'start';token:string;email:string;batchId:string};
type Reconcile={type:'reconcile';token:string;email:string;batchId:string;recipientId:string};
type Rendered={type:'rendered';requestId:string;png?:Blob;error?:string};
type Incoming=Start|Reconcile|Rendered|{type:'pause'};
const send=(message:unknown)=>self.postMessage(message);
let stopping=false;
const renders=new Map<string,{resolve:(png:Blob)=>void;reject:(error:Error)=>void}>();
const waitRender=(verified:Verified)=>new Promise<Blob>((resolve,reject)=>{const requestId=crypto.randomUUID();renders.set(requestId,{resolve,reject});send({type:'render',requestId,verified});});
const checkpoint=async(workspace:Workspace)=>{const batch=workspace.batches.find(item=>item.id===activeBatchId);if(!batch)throw new Error('Batch aktif tidak ditemukan.');await saveBatchState(workspace.email,batch);send({type:'update'});};
let activeBatchId='';
const pauseFor=async(workspace:Workspace,batch:Batch,detail:string)=>{batch.state='paused';addActivity(batch,'paused',detail);await checkpoint(workspace);send({type:'notice',message:detail});};

async function processOne(workspace:Workspace,batch:Batch,row:Recipient,token:string,email:string){
  try{
    if(batch.mode==='dry-run'){
      row.status='dry_run_complete';addActivity(batch,'dry_run_complete',`${row.name}: simulasi selesai tanpa mengirim atau membuat bukti.`,row.id);await checkpoint(workspace);return;
    }
    if(!row.messageId){
      if(row.status==='send_status_unknown'||row.status==='sending')return;
      const mime=await composeMime(batch,row,email);
      const profile=await gmailProfile(token);
      if(profile.emailAddress.toLowerCase()!==email.toLowerCase())throw new Error('Akun Gmail API berbeda dari akun yang login.');
      row.status='sending';row.error=undefined;addActivity(batch,'sending',`Mengirim satu pesan kepada ${row.email}.`,row.id);await checkpoint(workspace);
      let sent:{id:string;threadId:string};
      try{sent=await sendMessage(token,mime);}catch(error){row.status='send_status_unknown';row.error=`Respons Gmail tidak pasti: ${(error as Error).message}`;await pauseFor(workspace,batch,`${row.name}: periksa Gmail Sent sebelum melanjutkan.`);return;}
      if(!sent.id){row.status='send_status_unknown';row.error='Gmail tidak mengembalikan message ID.';await pauseFor(workspace,batch,`${row.name}: status kirim tidak pasti.`);return;}
      row.messageId=sent.id;row.threadId=sent.threadId;row.status='email_sent';addActivity(batch,'email_sent',`Gmail message ID ${sent.id}`,row.id);await checkpoint(workspace);
    }
    const verified=await verifySent(token,batch,row,email);
    if(!row.eml){row.eml=verified.eml;row.rfcMessageId=verified.rfcMessageId;addActivity(batch,'verified',`Pesan ${row.name} cocok dengan Gmail Sent.`,row.id);await checkpoint(workspace);}
    if(!row.png){row.png=await waitRender(verified);row.status='evidence_captured';addActivity(batch,'evidence_captured',`PNG dibuat dari PDF pesan Gmail Sent yang terverifikasi.`,row.id);await checkpoint(workspace);}
    if(!row.drivePendingId){row.drivePendingId=await reserveDriveId(token);await checkpoint(workspace);}
    if(!row.driveFileId){row.status='evidence_uploading';await checkpoint(workspace);const uploaded=await uploadPng(token,batch,row,row.png,row.drivePendingId);row.driveFileId=uploaded.id;row.driveUrl=uploaded.url;row.status='evidence_uploaded';addActivity(batch,'evidence_uploaded',`Bukti ${row.name} tersedia di Drive.`,row.id);await checkpoint(workspace);}
    if(!row.sheetRow){row.status='report_pending';await checkpoint(workspace);row.sheetRow=await reportSheet(token,batch,row);row.status='completed';row.error=undefined;addActivity(batch,'completed',`Baris ${row.sheetRow} Sheets terverifikasi untuk ${row.name}.`,row.id);await checkpoint(workspace);}
  }catch(error){row.status=row.messageId?'failed':'failed';row.error=(error as Error).message;await pauseFor(workspace,batch,`${row.name}: ${row.error}`);}
}

async function run(input:Start){
  if(!navigator.locks)throw new Error('Browser ini tidak mendukung Web Locks. Gunakan Chrome atau Edge terbaru.');
  await navigator.locks.request(`outreachflow:${input.email.toLowerCase()}`,{ifAvailable:true},async lock=>{
    if(!lock){send({type:'notice',message:'OutreachFlow sedang berjalan di tab lain.'});return;}
    stopping=false;activeBatchId=input.batchId;const workspace=await readWorkspace(input.email);const batch=workspace.batches.find(item=>item.id===input.batchId);
    if(!batch)throw new Error('Batch tidak ditemukan pada browser ini.');
    for(const row of batch.recipients){if(row.status==='sending'&&!row.messageId){row.status='send_status_unknown';row.error='Tab tertutup ketika status Gmail belum tercatat.';batch.state='needs_attention';}}
    await checkpoint(workspace);
    if(batch.state==='needs_attention'){send({type:'notice',message:'Ada pengiriman tidak pasti. Periksa Gmail Sent sebelum melanjutkan.'});return;}
    batch.state='running';batch.recipients.forEach(row=>{if(row.approved&&row.status==='approved')row.status='queued';});await checkpoint(workspace);
    let lastSend=0;
    for(const row of batch.recipients){
      if(stopping||batch.state!=='running')break;
      if(!row.approved||['completed','dry_run_complete','skipped'].includes(row.status))continue;
      if(['send_status_unknown','failed'].includes(row.status)){batch.state='needs_attention';await checkpoint(workspace);break;}
      if(!row.messageId && lastSend){const delay=Math.max(0,60000-(Date.now()-lastSend));if(delay)await new Promise(resolve=>setTimeout(resolve,delay));if(stopping)break;}
      const before=!!row.messageId;
      await processOne(workspace,batch,row,input.token,input.email);
      if(!before&&row.messageId)lastSend=Date.now();
    }
    if(stopping&&batch.state==='running'){batch.state='paused';addActivity(batch,'paused','Dijeda oleh pengguna.');}
    else if(batch.state==='running'){batch.state='finished';addActivity(batch,'finished','Semua penerima yang disetujui selesai.');}
    await checkpoint(workspace);send({type:'done'});
  });
}

async function reconcile(input:Reconcile){
  if(!navigator.locks)throw new Error('Browser tidak mendukung Web Locks.');
  await navigator.locks.request(`outreachflow:${input.email.toLowerCase()}`,{ifAvailable:true},async lock=>{
    if(!lock)throw new Error('Antrean masih berjalan di tab lain.');
    activeBatchId=input.batchId;const workspace=await readWorkspace(input.email),batch=workspace.batches.find(item=>item.id===input.batchId),row=batch?.recipients.find(item=>item.id===input.recipientId);
    if(!batch||!row||row.status!=='send_status_unknown')throw new Error('Penerima tidak memerlukan rekonsiliasi.');
    const result=await findSentByRfcId(input.token,batch,row,input.email);
    if(!result){send({type:'notice',message:'Pesan belum ditemukan di Gmail Sent. Periksa Gmail secara manual; tidak ada pengiriman ulang otomatis.'});return;}
    row.messageId=result.id;row.threadId=result.threadId;row.status='email_sent';row.error=undefined;batch.state='paused';addActivity(batch,'email_sent',`Pesan ${row.name} ditemukan dan diverifikasi di Gmail Sent.`,row.id);await checkpoint(workspace);send({type:'notice',message:'Pesan ditemukan di Gmail Sent. Lanjutkan batch untuk membuat bukti.'});
  });
}

self.onmessage=(event:MessageEvent<Incoming>)=>{
  const input=event.data;
  if(input.type==='pause'){stopping=true;return;}
  if(input.type==='rendered'){const pending=renders.get(input.requestId);if(!pending)return;renders.delete(input.requestId);if(input.error)pending.reject(new Error(input.error));else if(input.png)pending.resolve(input.png);else pending.reject(new Error('PNG tidak tersedia.'));return;}
  const task=input.type==='start'?run(input):reconcile(input);
  task.catch(error=>send({type:'notice',message:(error as Error).message}));
};
