import {openDB} from 'idb';

export type Settings={folderId:string;sheetId:string;sheetTab:string;nameColumn:string;linkColumn:string;startRow:number};
export type Attachment={id:string;name:string;type:string;size:number;blob:Blob};
export type RecipientStatus='draft'|'approved'|'skipped'|'queued'|'sending'|'send_status_unknown'|'email_sent'|'evidence_captured'|'evidence_uploading'|'evidence_uploaded'|'report_pending'|'completed'|'dry_run_complete'|'failed';
export type Recipient={id:string;name:string;social:string;website:string;email:string;approved:boolean;status:RecipientStatus;messageId?:string;threadId?:string;rfcMessageId?:string;eml?:Blob;png?:Blob;drivePendingId?:string;driveFileId?:string;driveUrl?:string;sheetRow?:number;error?:string};
export type Activity={id:string;at:string;batchId:string;recipientId?:string;stage:string;detail:string};
export type Batch={id:string;name:string;notes:string;subject:string;body:string;mode:'live'|'dry-run';state:'draft'|'running'|'paused'|'finished'|'needs_attention'|'stopped';createdAt:string;settings:Settings;attachments:Attachment[];recipients:Recipient[];activity:Activity[]};
export type Workspace={email:string;settings:Settings;batches:Batch[]};

export const defaultSettings:Settings={folderId:'',sheetId:'',sheetTab:'',nameColumn:'A',linkColumn:'B',startRow:1};
const database=openDB('outreachflow-browser-v1',1,{upgrade(db){db.createObjectStore('workspaces');}});

export async function readWorkspace(email:string):Promise<Workspace>{
  const value=await (await database).get('workspaces',email.toLowerCase()) as Workspace|undefined;
  return value||{email:email.toLowerCase(),settings:{...defaultSettings},batches:[]};
}
export async function writeWorkspace(value:Workspace){await (await database).put('workspaces',value,value.email.toLowerCase());}
export async function mutateWorkspace(email:string,change:(value:Workspace)=>void){
  const db=await database,tx=db.transaction('workspaces','readwrite');
  const value=(await tx.store.get(email.toLowerCase()) as Workspace|undefined)||{email:email.toLowerCase(),settings:{...defaultSettings},batches:[]};
  change(value);await tx.store.put(value,email.toLowerCase());await tx.done;return value;
}
export async function saveBatchState(email:string,batch:Batch){await mutateWorkspace(email,value=>{const index=value.batches.findIndex(item=>item.id===batch.id);if(index<0)throw new Error('Batch tidak ditemukan saat menyimpan checkpoint.');value.batches[index]=batch;});}
export function addActivity(batch:Batch,stage:string,detail:string,recipientId?:string){batch.activity.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),batchId:batch.id,recipientId,stage,detail});}
export function extractGoogleId(value:string,kind:'folder'|'sheet'){
  const match=value.match(kind==='folder'?/\/folders\/([a-zA-Z0-9_-]+)/:/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if(match)return match[1];
  if(/^[a-zA-Z0-9_-]{15,}$/.test(value.trim()))return value.trim();
  throw new Error(kind==='folder'?'URL folder Drive tidak valid.':'URL Google Sheets tidak valid.');
}
export function validEmail(value:string){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());}
