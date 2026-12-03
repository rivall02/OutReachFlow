import { google } from 'googleapis';
import nodemailer from 'nodemailer';
import fs from 'node:fs';
import { googleClient } from '../lib/auth';
import { db, type Batch, type Institution } from '../lib/db';

type User={id:string;email:string;token_cipher:string};
export class PreSendError extends Error {}
export async function getUser(batch:Batch):Promise<User> {
  const user=db.prepare('SELECT id,email,token_cipher FROM users WHERE id=?').get(batch.user_id) as User|undefined;
  if(!user) throw new Error('Akun pengirim tidak ditemukan.');
  return user;
}
export async function sendOne(batch:Batch,row:Institution) {
  let user:User, gmail:ReturnType<typeof google.gmail>, raw:string;
  try {
    user=await getUser(batch);
    const client=await googleClient(user);
    gmail=google.gmail({version:'v1',auth:client});
    const profile=await gmail.users.getProfile({userId:'me'});
    if(profile.data.emailAddress?.toLowerCase()!==user.email.toLowerCase()) throw new Error('Identitas Gmail API tidak cocok dengan akun login.');
    if(!row.email) throw new Error('Penerima belum dipilih.');
    const files=db.prepare('SELECT * FROM attachments WHERE batch_id=?').all(batch.id) as {original_name:string;storage_path:string;mime:string}[];
    if(!files.length) throw new Error('Flyer/lampiran tidak tersedia.');
    const messageId=`<${row.id}.${batch.id}@outreachflow.local>`;
    raw=await new Promise<string>((resolve,reject)=>{
      const mail={from:user.email,to:row.email!,subject:batch.subject,text:batch.body_text,html:batch.body_html,messageId,attachments:files.map(f=>({filename:f.original_name,content:fs.createReadStream(f.storage_path),contentType:f.mime}))};
      nodemailer.createTransport({streamTransport:true,buffer:true}).sendMail(mail,(err,info)=>err?reject(err):resolve((info.message as Buffer).toString('base64url')));
    });
  } catch(e) {throw new PreSendError((e as Error).message);}
  return gmail.users.messages.send({userId:'me',requestBody:{raw}});
}
export async function verifySent(batch:Batch,row:Institution) {
  if(!row.message_id) throw new Error('Gmail message ID tidak tersedia.');
  const client=await googleClient(await getUser(batch));
  const gmail=google.gmail({version:'v1',auth:client});
  const response=await gmail.users.messages.get({userId:'me',id:row.message_id,format:'metadata',metadataHeaders:['From','To','Subject','Message-ID']});
  if(!response.data.labelIds?.includes('SENT')) throw new Error('Pesan belum ditemukan dalam Gmail Sent.');
  const headers=Object.fromEntries((response.data.payload?.headers||[]).map(h=>[h.name?.toLowerCase(),h.value]));
  if(!headers.to?.toLowerCase().includes(row.email?.toLowerCase()||'__missing__') || headers.subject!==batch.subject) throw new Error('Metadata pesan Gmail tidak cocok.');
  return headers['message-id']||'';
}
export async function uploadEvidence(batch:Batch,row:Institution) {
  if(!batch.folder_id||!row.screenshot_path) throw new Error('Folder atau screenshot tidak tersedia.');
  const client=await googleClient(await getUser(batch));
  const drive=google.drive({version:'v3',auth:client});
  const name=row.screenshot_path.split(/[\\/]/).pop()!;
  const response=await drive.files.create({requestBody:{name,parents:[batch.folder_id]},media:{mimeType:'image/png',body:fs.createReadStream(row.screenshot_path)},fields:'id,webViewLink'});
  if(!response.data.id) throw new Error('Drive tidak mengembalikan file ID.');
  return {id:response.data.id,url:response.data.webViewLink||`https://drive.google.com/file/d/${response.data.id}/view`};
}
export async function reportEvidence(batch:Batch,row:Institution) {
  if(!batch.sheet_id||!batch.sheet_tab||!row.drive_url||!batch.name_column||!batch.link_column) throw new Error('Konfigurasi Sheets belum lengkap.');
  const client=await googleClient(await getUser(batch));
  const sheets=google.sheets({version:'v4',auth:client});
  const tab=`'${batch.sheet_tab.replace(/'/g,"''")}'`;
  const range=`${tab}!A:ZZ`;
  const existing=await sheets.spreadsheets.values.get({spreadsheetId:batch.sheet_id,range});
  const col=(s:string)=>s.split('').reduce((v,c)=>v*26+c.charCodeAt(0)-64,0)-1;
  const nameIndex=col(batch.name_column),linkIndex=col(batch.link_column);
  const rows=existing.data.values||[];
  const matches=rows.map((values,index)=>({values,index})).filter(({values})=>String(values[nameIndex]||'').trim().toLowerCase()===row.name.trim().toLowerCase());
  if(matches.length>1) throw new Error('Beberapa baris spreadsheet cocok; perlu pemeriksaan manual.');
  if(matches.length===1) {
    const match=matches[0];
    const old=String(match.values[linkIndex]||'');
    if(old && old!==row.drive_url) throw new Error('Link bukti yang sudah ada berbeda; tidak ditimpa.');
    if(!old) await sheets.spreadsheets.values.update({spreadsheetId:batch.sheet_id,range:`${tab}!${batch.link_column}${match.index+1}`,valueInputOption:'RAW',requestBody:{values:[[row.drive_url]]}});
    const read=await sheets.spreadsheets.values.get({spreadsheetId:batch.sheet_id,range:`${tab}!A${match.index+1}:ZZ${match.index+1}`});
    const saved=read.data.values?.[0]||[];
    if(saved[nameIndex]!==row.name||saved[linkIndex]!==row.drive_url) throw new Error('Verifikasi baris spreadsheet gagal.');
    return `${match.index+1}`;
  }
  const values=Array(Math.max(nameIndex,linkIndex)+1).fill('');
  values[nameIndex]=row.name;values[linkIndex]=row.drive_url;
  const append=await sheets.spreadsheets.values.append({spreadsheetId:batch.sheet_id,range,valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values:[values]}});
  const match=append.data.updates?.updatedRange?.match(/(\d+)$/);
  if(!match) throw new Error('Sheets tidak mengembalikan nomor baris.');
  const read=await sheets.spreadsheets.values.get({spreadsheetId:batch.sheet_id,range:`${tab}!A${match[1]}:ZZ${match[1]}`});
  const saved=read.data.values?.[0]||[];
  if(saved[nameIndex]!==row.name||saved[linkIndex]!==row.drive_url) throw new Error('Verifikasi tulis spreadsheet gagal.');
  return match[1];
}
